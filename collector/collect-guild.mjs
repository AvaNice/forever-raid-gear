import RaidScope from '../raid-scope.js';
import {intakePending,intakeUpdate} from './import-queue.mjs';
import {createAPI,QuotaPause,waitingForReset,rememberQuotaWindow,diagnostics,stageBudget} from './api.mjs';
import {readJSON,writeJSON} from './dataset.mjs';
import {loadGuild,saveGuild,guildConfig} from './guild-store.mjs';
import {normalizeFight,applyFightPerformance,needsFightPerformance,performanceQuery,performanceTables} from './guild-analysis.mjs';
import {backfillFightEnchants,fightEnchantVersion} from './guild-enchants.mjs';
import {consumableIndex,extractConsumables} from './consumables.mjs';
import {needsParses,applyParses,parseQuery,parseVersion,dueParseFights} from './guild-parses.mjs';
import {needsTargetDamage,applyTargetCatalog,applyTargetDamage,finishTargetDamage,targetCatalogQuery,targetDamageQuery} from './guild-targets.mjs';
import {needsMechanics,mechanicStreams,mechanicRequest,saveMechanicPage,analyzeMechanics} from './guild-mechanics.mjs';
import {mechanicsVersion,mechanicsDataVersion,resolveMechanics} from './mechanics-rules.mjs';
import {needsTimeline,timelineFile,newTimeline,timelineRequest,appendTimelinePage,timelineManifest,timelineVersion} from './guild-timeline.mjs';
import {guildWork,guildPollMs} from './guild-work.mjs';
const config={...await readJSON('collector/config.json'),apiHost:'forever.warcraftlogs.com',runMinutes:4};
const imported=process.env.COLLECT_IMPORTS==='true',folder=imported?'imports':'guild';
const state=await readJSON('.queue/state.json',{jobs:{}}),guild=await loadGuild(folder);
if(imported){const pending=await intakePending(),cache=await loadGuild();for(const item of pending){if(!guild.reports.some(r=>r.code===item.code)){const saved=cache.reports.find(r=>r.code===item.code&&r.visibility==='public'&&!r.inaccessible);if(saved){const copy=structuredClone(saved);for(const f of copy.fights??[]){f.source='imports';if(f.timeline)f.timeline.store='guild';}guild.reports.push(copy);}else guild.reports.push({code:item.code,title:item.code,startTime:0,endTime:0,fights:[]});}} await writeJSON('.queue/import-pending.json',{codes:pending.map(r=>r.code)});}
const work=()=>guildWork(guild,imported?{guild:{listedAt:Date.now(),page:1}}:state);
await saveGuild(guild,folder);
if(waitingForReset(state)){console.log('Guild waits for shared API reset.');process.exit(0);}
if(!work().ready){if(imported)for(const r of guild.reports)await intakeUpdate(r.code,r.inaccessible?'unavailable':r.catalogVersion===2&&!r.fightCatalog.length?'empty':'available');console.log('Report history is current; no API calls required.');process.exit(0);}
const api=await createAPI(config,{state,bucket:'logs',save:()=>writeJSON('.queue/state.json',state)});api.gate.stage(stageBudget('consumables',config,api.gate.quota));
const progress=state[imported?'imports':'guild']??={page:1};let paused=null;
const checkpoint=async()=>{guild.updatedAt=new Date().toISOString();await saveGuild(guild,folder);rememberQuotaWindow(state,api.gate,config);await writeJSON('.queue/state.json',state);};
try{
 if(!imported&&(!progress.listedAt||Date.now()-progress.listedAt>=guildPollMs||progress.page>1)){
  const result=await api.query('query($page:Int!){reportData{reports(guildID:841433,limit:20,page:$page){data{code title startTime endTime visibility} has_more_pages}}}',{page:progress.page},2);
  for(const r of result.reportData?.reports?.data??[])if(r.visibility==='public'){const old=guild.reports.find(e=>e.code===r.code);if(!old)guild.reports.push({...r,fights:[]});else if(old.endTime!==r.endTime){Object.assign(old,r);delete old.fightCatalog;}}
  progress.listedAt=Date.now();progress.page=result.reportData?.reports?.has_more_pages?progress.page+1:1;progress.backfill=progress.page>1;
  await checkpoint();
 }
 for(const r of [...guild.reports].sort((a,b)=>b.startTime-a.startTime)){
  if((r.retryAt??0)>Date.now())continue;
  try{
  if(!r.fightCatalog||r.catalogVersion!==2){const data=await api.query('query($code:String!){reportData{report(code:$code){title startTime endTime visibility masterData{actors{id name type subType server} abilities{gameID name}} fights{id encounterID name startTime endTime kill difficulty friendlyPlayers friendlySpecs friendlyItemLevels bossPercentage wipeCalledTime}}}}',{code:r.code},2);
   const report=data.reportData?.report;if(report?.visibility!=='public'){r.inaccessible=true;continue;}Object.assign(r,{title:report.title,startTime:report.startTime,endTime:report.endTime,visibility:report.visibility});r.masterData=report.masterData;r.fightCatalog=report.fights.filter(RaidScope.isRaidFight);r.catalogVersion=2;await checkpoint();}
  for(const f of r.fightCatalog??[]){if(r.fights.some(s=>s.id===f.id&&s.endTime===f.endTime&&s.kill===f.kill))continue;
   const result=await api.query('query($code:String!,$fight:Int!){reportData{report(code:$code){playerDetails(fightIDs:[$fight],includeCombatantInfo:true) '+performanceTables+' deaths:events(fightIDs:[$fight],dataType:Deaths,limit:10000){data nextPageTimestamp}}}}',{code:r.code,fight:f.id},6);
   const fight=normalizeFight(r,f,result.reportData.report);fight.gearEnchantVersion=fightEnchantVersion;if(imported)fight.source='imports';r.fights=r.fights.filter(s=>s.id!==f.id);r.fights.push(fight);await checkpoint();
  }
  }catch(error){if(error instanceof QuotaPause)throw error;r.retryAt=Date.now()+3600000;r.error=error.message;console.warn(`Guild report ${r.code} deferred: ${error.message}`);}
 }
 // Refresh a small batch of older equipment records using the same quota gate.
 await backfillFightEnchants(guild.reports,api,checkpoint);
 // Complete the small per-fight Parse pass before entering per-player chemistry.
 parsePass:for(const {r,f} of dueParseFights(guild.reports)){
  try{const result=await api.query(parseQuery,{code:r.code,fight:f.id},24,20);const matched=applyParses(f,result.reportData.report);console.log(`Guild Parse ${r.code}:${f.id}: ${matched} parse values stored and rankings refreshed (Today).`);}
  catch(error){if(error instanceof QuotaPause){if(error.message.includes('database')){paused=error.message;break parsePass;}throw error;}f.parsesRetryAt=Date.now()+3600000;f.parsesRetryVersion=parseVersion;f.parsesError=error.message;console.warn('Guild Parse deferred: '+error.message);}
  await checkpoint();
 }
 for(const r of [...guild.reports].sort((a,b)=>b.startTime-a.startTime))for(const f of [...(r.fights??[])].sort((a,b)=>b.date-a.date)){
  if(!needsMechanics(f))continue;
  try{
   const plan=resolveMechanics(r,f);
   if(f.mechanicsEvidence?.version!==mechanicsDataVersion(f))f.mechanicsEvidence={version:mechanicsDataVersion(f),streams:{}};
   for(const spec of mechanicStreams(plan)){
    const stream=f.mechanicsEvidence.streams[spec.key]??={data:[]};
    if(!plan.rules.length||spec.ids?.length===0){stream.complete=true;continue;}
    while(!stream.complete){const request=mechanicRequest(r,f,spec,stream),result=await api.query(request.query,request.variables,3);saveMechanicPage(f,spec.key,result.reportData.report.events,request.variables.start);await checkpoint();}
   }
   f.mechanicReview=analyzeMechanics(r,f,plan);delete f.mechanicsRetryAt;delete f.mechanicsError;await checkpoint();
  }catch(error){if(error instanceof QuotaPause)throw error;f.mechanicsRetryAt=Date.now()+3600000;f.mechanicsError=error.message;console.warn('Guild mechanics deferred: '+error.message);await checkpoint();}
 }
 // Fill table metrics for previously cached fights in small batches.
 let performanceRequests=0;
 performancePass:for(const r of [...guild.reports].sort((a,b)=>b.startTime-a.startTime))for(const f of [...(r.fights??[])].sort((a,b)=>b.date-a.date)){
  if(r.inaccessible||!needsFightPerformance(f))continue;
  if(performanceRequests>=12)break performancePass;
  performanceRequests++;
  try{
   const result=await api.query(performanceQuery,{code:r.code,fight:f.id},3);
   if(!applyFightPerformance(f,result.reportData?.report))f.performanceRetryAt=Date.now()+6*3600000;
  }catch(error){
   if(error instanceof QuotaPause)throw error;
   f.performanceRetryAt=Date.now()+3600000;
   console.warn('Guild fight performance deferred:',error.message);
  }
  await checkpoint();
 }
 // A bounded timeline pass keeps new event data moving without monopolizing
 // the existing chemistry/target queue. Pages resume from durable cursors.
 const remainingTimelineWork=work(),timelinePageBudget=remainingTimelineWork.consumables||remainingTimelineWork.targets?12:200;
 let timelinePages=0;
 timelinePass:for(const r of [...guild.reports].sort((a,b)=>b.startTime-a.startTime))for(const f of [...(r.fights??[])].sort((a,b)=>b.date-a.date)){
  if(!needsTimeline(f))continue;if(timelinePages>=timelinePageBudget)break timelinePass;
  try{const file=`data/${folder}/`+timelineFile(r,f);let packet=await readJSON(f.timeline?.store==='guild'?'data/guild/'+timelineFile(r,f):file,null);if(packet?.version!==timelineVersion||packet.endTime!==f.endTime)packet=newTimeline(r,f);
   while(packet.status!=='available'&&timelinePages<timelinePageBudget){const request=timelineRequest(r,f,packet),result=await api.query(request.query,request.variables,3);appendTimelinePage(packet,f,result.reportData.report.events);await writeJSON(file,packet);f.timeline=timelineManifest(r,f,packet);timelinePages++;await checkpoint();}
  }catch(error){if(error instanceof QuotaPause)throw error;f.timeline={...f.timeline,retryAt:Date.now()+3600000,error:error.message};console.warn('Guild timeline deferred: '+error.message);await checkpoint();}
 }
 const db=await readJSON('.cache/wowsims-db.json',null),index=consumableIndex(db?.data?.consumables??[]);
 for(const r of guild.reports)for(const f of r.fights??[]) {
  for(const p of f.players){if(p.consumables?.status==='available'||(p.consumableRetryAt??0)>Date.now())continue;
   try{const result=await api.query('query($code:String!,$fight:Int!,$source:Int!){reportData{report(code:$code){buffs:table(fightIDs:[$fight],dataType:Buffs,sourceID:$source) casts:table(fightIDs:[$fight],dataType:Casts,sourceID:$source)}}}',{code:r.code,fight:f.id,source:p.actorID},3);
   p.consumables=extractConsumables(result.reportData.report.buffs,result.reportData.report.casts,f,index);if(p.consumables.status!=='available')p.consumableRetryAt=Date.now()+6*3600000;}catch(error){if(error instanceof QuotaPause)throw error;p.consumableRetryAt=Date.now()+3600000;}await checkpoint();
  }
 }
 for(const r of [...guild.reports].sort((a,b)=>b.startTime-a.startTime))for(const f of [...(r.fights??[])].sort((a,b)=>b.date-a.date)){
  if(!needsTargetDamage(f))continue;
  try{
   if(!f.targetDamage){const result=await api.query(targetCatalogQuery,{code:r.code,fight:f.id},3);applyTargetCatalog(f,result.reportData.report.targets);await checkpoint();}
   for(const target of f.targetDamage.targets){if(Array.isArray(target.players))continue;const result=await api.query(targetDamageQuery,{code:r.code,fight:f.id,target:target.id},3);applyTargetDamage(f,target.id,result.reportData.report.damage);await checkpoint();}
   finishTargetDamage(f);await checkpoint();
  }catch(error){if(error instanceof QuotaPause)throw error;f.targetDamageRetryAt=Date.now()+3600000;f.targetDamageError=error.message;await checkpoint();}
 }
}catch(error){if(error instanceof QuotaPause)paused=error.message;else{paused=error.message;console.warn('Guild collection deferred: '+error.message);}}
guild.queue={backfill:!!progress.backfill,pendingReports:guild.reports.filter(r=>!r.fightCatalog).length,pendingFights:guild.reports.reduce((n,r)=>n+(r.fightCatalog?.length??0)-(r.fights?.length??0),0),pendingConsumables:guild.reports.reduce((n,r)=>n+(r.fights??[]).reduce((a,f)=>a+f.players.filter(p=>p.consumables?.status!=='available').length,0),0),paused};
guild.queue.pendingParses=guild.reports.reduce((n,r)=>n+(r.fights??[]).filter(f=>f.kill&&f.parseStatus?.state!=='available').length,0);
guild.queue.dueParses=guild.reports.reduce((n,r)=>n+(r.fights??[]).filter(f=>needsParses(f)).length,0);
await checkpoint();console.log('GUILD DIAGNOSTICS',JSON.stringify({...diagnostics(api,config,paused),reports:guild.reports.length,players:(await readJSON(`data/${folder}/index.json`)).players.length,queue:guild.queue}));

if(imported)for(const r of guild.reports){const w=guildWork({reports:[r]},{guild:{listedAt:Date.now(),page:1}});await intakeUpdate(r.code,r.inaccessible?'unavailable':r.catalogVersion===2&&!r.fightCatalog.length?'empty':w.ready?'loading':'available');}
