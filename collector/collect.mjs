import {createAPI,QuotaPause,stageBudget,waitingForReset,rememberQuotaWindow,diagnostics} from './api.mjs';
import {readJSON,writeJSON,loadDataset} from './dataset.mjs';
import {makeTargets,dueTargets,collectTarget,targetKey,migrateMetrics,coverageSummary} from './queue.mjs';
import {directGear,detailsPlayer,detailsGear} from './normalize.mjs';
import {mergeGearEnchants,backfillTopEnchants} from './top-enchants.mjs';
import {prefetchReports} from './report-batch.mjs';
const config=await readJSON('collector/config.json'),dataset=await loadDataset();
const state=await readJSON('.queue/state.json',{version:1,jobs:{}});
if(waitingForReset(state)){console.log(`Waiting for API reset at ${new Date(state.cooldownUntil).toISOString()}`);process.exit(0);}
const api=await createAPI(config,{state,bucket:'top',save:()=>writeJSON('.queue/state.json',state)});
let catalog=state.catalog;
if(!catalog||Date.now()-(state.catalogAt??0)>7*24*3600000){
 catalog=[];for(const id of config.zones){const data=await api.query('query($id:Int!){worldData{zone(id:$id){id name encounters{id name}}}}',{id});const zone=data.worldData?.zone;if(!zone?.encounters?.length)throw Error('Missing Forever raid catalog');catalog.push(zone);}
 state.catalog=catalog;state.catalogAt=Date.now();
}
const targets=makeTargets(catalog,config),previousSnapshots=new Map(dataset.snapshots.map(s=>[targetKey(s),s]));
const snapshots=new Map(migrateMetrics(targets,state,dataset.snapshots).map(s=>[targetKey(s),s]));
const reports=await readJSON('.cache/report-details.json',{});
api.gate.stage(stageBudget('rankings',config,api.gate.quota,state));
console.log(`Ranking budget: ${api.gate.stageLimit} of ${api.gate.quota.limitPerHour} hourly application points.`);
let checkpointMs=0,checkpointCount=0;
const checkpoint=async()=>{const started=Date.now();await writeJSON('.queue/state.json',state);checkpointMs+=Date.now()-started;checkpointCount++;};
let completed=0,paused=null,retryUntil=0;const visited=new Set();
while(true){
 const target=dueTargets(targets,state,[...snapshots.values()],config).find(t=>!visited.has(`${targetKey(t)}:${t.requestedDepth}`));if(!target)break;
 visited.add(`${targetKey(target)}:${target.requestedDepth}`);
 const key=targetKey(target),job=state.jobs[key]??={};
 try{
  const snapshot=await collectTarget(target,job,config,{
   previous:snapshots.get(key)?.players??previousSnapshots.get(key)?.players??[],checkpoint,
   prefetch:rows=>prefetchReports(rows,reports,api),
   rankings:async(t,page)=>{const data=await api.query('query($id:Int!,$className:String!,$specName:String!,$page:Int!,$metric:CharacterRankingMetricType!){worldData{encounter(id:$id){characterRankings(className:$className,specName:$specName,metric:$metric,page:$page,includeCombatantInfo:true)}}}',{id:t.encounterID,className:t.className,specName:t.specName,page,metric:t.metric},6,5);return data.worldData?.encounter?.characterRankings;},
   details:async(row,ref)=>{
    const cacheKey=`${ref.code}:${ref.fightID}`;let data=reports[cacheKey]?.data;
    if(!data){const result=await api.query('query($code:String!,$fight:Int!){reportData{report(code:$code){playerDetails(fightIDs:[$fight],includeCombatantInfo:true)}}}',{code:ref.code,fight:ref.fightID},2);data=result.reportData?.report?.playerDetails;reports[cacheKey]={savedAt:Date.now(),data};}
    const player=detailsPlayer(data,row);if(!player)throw Error('Player not uniquely matched in report');
    const equipment=mergeGearEnchants(directGear(row)??detailsGear(data,row),detailsGear(data,row));
    return {equipment,gearAvailable:!!equipment,actorID:Number.isInteger(player.id)?player.id:null,build:{talents:player.combatantInfo?.talents??row.talents??null,talentTree:player.combatantInfo?.talentTree??null}};
   }
  });
  snapshots.set(key,snapshot);completed++;console.log(`Collected ${key} ${target.className}/${target.specName}: ${snapshot.players.length} players; coverage ${snapshot.coverageDepth}/${config.limit}`);
 }catch(error){if(error instanceof QuotaPause){paused=error.message;retryUntil=error.retryAt??0;break;}job.error=error.message;job.retryAt=Date.now()+3600000;console.warn(`Deferred ${key}: ${error.message}`);}
 finally{await checkpoint();}
}
if(!paused)await backfillTopEnchants([...snapshots.values()],reports,api,checkpoint);
dataset.catalog=catalog;dataset.snapshots=[...snapshots.values()];dataset.targets=targets;dataset.generatedAt=new Date().toISOString();dataset.limits={equipment:config.limit,consumables:config.consumableLimit};
const progress=coverageSummary(targets,dataset.snapshots,config.limit,config.batchSize);
dataset.collection={total:targets.length,completed:progress.coverage[config.limit],pending:targets.length-progress.coverage[config.limit],...progress,visited:dataset.snapshots.length,updatedThisRun:completed,paused,checkedAt:dataset.generatedAt,applicationSpent:api.gate.spent,quota:api.gate.quota};
dataset.collection.diagnostics=diagnostics(api,config,paused,{checkpointMs,checkpointCount});console.log('COLLECTION DIAGNOSTICS',JSON.stringify(dataset.collection.diagnostics));
rememberQuotaWindow(state,api.gate,config);
if(retryUntil)state.cooldownUntil=Math.max(state.cooldownUntil??0,retryUntil);
await checkpoint();await writeJSON('.cache/report-details.json',Object.fromEntries(Object.entries(reports).sort((a,b)=>b[1].savedAt-a[1].savedAt).slice(0,300)));
await writeJSON('data/live.json',dataset);console.log(`Queue: ${dataset.collection.completed}/${targets.length} visited; ${completed} updated; paused: ${paused??'no'}.`);
