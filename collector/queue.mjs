import {identity,reportRef,groups} from './normalize.mjs';
import {QuotaPause} from './api.mjs';
export const targetKey=t=>`${t.zoneID}-${t.encounterID}-${t.classIndex}-${t.specIndex}`;
export const playerKey=p=>`${p.report?.code}:${p.report?.fightID}:${p.name}`;
const healers=new Set(['Paladin:Holy','Priest:Discipline','Priest:Holy','Shaman:Restoration','Druid:Restoration']);
export const metricFor=(className,specName)=>healers.has(`${className}:${specName}`)?'hps':'dps';
export function makeTargets(catalog,config){
 return catalog.flatMap(zone=>zone.encounters.flatMap(encounter=>config.classes.flatMap((c,classIndex)=>c.specs.map((specName,specIndex)=>({zoneID:zone.id,encounterID:encounter.id,encounterName:encounter.name,className:c.name,specName,classIndex,specIndex,metric:metricFor(c.name,specName)})))));
}
export function migrateMetrics(targets,state,snapshots){
 const byKey=new Map(snapshots.map(s=>[targetKey(s),s]));
 for(const t of targets){const key=targetKey(t),snapshot=byKey.get(key),job=state.jobs[key];if((job?.metric??snapshot?.metric??'dps')!==(t.metric??'dps'))state.jobs[key]={metric:t.metric,priority:!!snapshot};}
 return snapshots.filter(s=>{const target=targets.find(t=>targetKey(t)===targetKey(s));return target&&(s.metric??'dps')===target.metric;});
}
export function coverageDepth(snapshot,limit=50){
 if(!snapshot)return 0;
 const ranks=new Set((snapshot.players??[]).map(p=>p.rank));let depth=0;while(depth<limit&&ranks.has(depth+1))depth++;
 if(snapshot.rankingExhausted&&depth>=(snapshot.availableCount??Infinity))return limit;
 return depth;
}
export function coverageSummary(targets,snapshots,limit=50,batchSize=10){
 const data=new Map(snapshots.map(s=>[targetKey(s),s])),coverage={};
 for(let depth=batchSize;depth<=limit;depth+=batchSize)coverage[depth]=targets.filter(t=>coverageDepth(data.get(targetKey(t)),limit)>=depth).length;
 const roundDepth=Object.keys(coverage).map(Number).find(depth=>coverage[depth]<targets.length)??limit;
 return {coverage,roundDepth};
}
export function dueTargets(targets,state,snapshots,config,now=Date.now()){
 const data=new Map(snapshots.map(s=>[targetKey(s),s])),batch=config.batchSize??10;
 const eligible=targets.filter(t=>(state.jobs[targetKey(t)]?.retryAt??0)<=now);
 const min=Math.min(config.limit,...eligible.map(t=>coverageDepth(data.get(targetKey(t)),config.limit)));
 const roundDepth=Math.min(config.limit,(Math.floor(min/batch)+1)*batch);
 return eligible.filter(t=>{
  const snapshot=data.get(targetKey(t)),depth=coverageDepth(snapshot,config.limit);
  if(depth<roundDepth)return true;
  if(min<config.limit)return false;
  const ttl=(snapshot?.players?.length===0?config.emptyRefreshHours:config.refreshHours)*3600000;
  return now-Date.parse(snapshot?.rankingFetchedAt??snapshot?.updatedAt??0)>ttl;
 }).sort((a,b)=>{
  const ja=state.jobs[targetKey(a)]??{},jb=state.jobs[targetKey(b)]??{};
  return Number(!ja.priority)-Number(!jb.priority)||(Date.parse(ja.lastVisitedAt)||0)-(Date.parse(jb.lastVisitedAt)||0);
 }).map(t=>({...t,requestedDepth:roundDepth}));
}
function cachedMatches(player,row){
 if(player.characterKey)return player.characterKey===identity(row);
 if(player.characterID!=null&&row.id!=null)return Number(player.characterID)===Number(row.id);
 return (player.realm??'')===(row.server?.name??'');
}
function materialize(row,detail,rank,metric){
 const ref=reportRef(row),equipment=detail.equipment??Object.fromEntries(groups.map(slot=>[slot,[]]));
 const {dps:oldDps,hps:oldHps,score:oldScore,...cachedDetail}=detail;
 return {...cachedDetail,rank,characterKey:identity(row),characterID:row.id??null,name:row.name,guild:row.guild?.name??detail.guild??'—',realm:row.server?.name??'',score:Number(row.amount),[metric]:Number(row.amount),equipment,gearAvailable:detail.gearAvailable??Object.values(equipment).some(items=>items.length),build:detail.build??{talents:row.talents??null,talentTree:row.talentTree??null},report:ref,reportURL:`https://forever.warcraftlogs.com/reports/${ref.code}#fight=${ref.fightID}`};
}
export async function collectTarget(target,job,config,{rankings,details,prefetch,checkpoint,previous=[]}){
 const metric=target.metric??'dps',batch=config.batchSize??10;
 const requestedDepth=Math.min(config.limit,target.requestedDepth??batch);
 const candidates=[...previous,...((job.pending?.metric??'dps')===metric?job.pending?.players??[]:[])];
 // Always take a fresh ranking on each visit. An interrupted visit contributes only immutable fight data.
 const rows=[],seen=new Set();let page=1,exhausted=false;
 while(rows.length<config.limit&&!exhausted&&page<=config.maxPages){
  const result=await rankings(target,page++);if(!Array.isArray(result?.rankings))throw Error('Unexpected rankings shape');
  const normalize=value=>String(value??'').replace(/[^a-z]/gi,'').toLowerCase();
  if(result.rankings.some(row=>row.spec&&normalize(row.spec)!==normalize(target.specName)||row.class&&normalize(row.class)!==normalize(target.className)))throw Error('Ranking class/spec does not match the requested filter');
  for(const row of result.rankings){const key=identity(row);if(seen.has(key))continue;seen.add(key);if(!Number.isFinite(Number(row.amount)))throw Error('Invalid ranking score');rows.push(row);if(rows.length===config.limit)break;}
  exhausted=!result.hasMorePages;
 }
 const rankingFetchedAt=new Date().toISOString(),cached=new Map();
 for(const player of candidates){const key=playerKey(player);if(!cached.has(key))cached.set(key,[]);cached.get(key).push(player);}
 const known=new Map();
 rows.forEach((row,index)=>{const ref=reportRef(row);if(!ref)return;const entry=(cached.get(playerKey({name:row.name,report:ref}))??[]).find(p=>p.gearAvailable&&cachedMatches(p,row));if(entry)known.set(index+1,materialize(row,entry,index+1,metric));});
 job.metric=metric;
 job.pending={version:2,metric,requestedDepth,rankingFetchedAt,players:[...known.values()]};
 await checkpoint();
 if(prefetch){try{await prefetch(rows.slice(0,requestedDepth).filter((row,index)=>!known.has(index+1)&&reportRef(row)).slice(0,batch));}catch(error){if(error instanceof QuotaPause)throw error;}}
 let fetched=0;const unavailable=[];
 for(let index=0;index<Math.min(requestedDepth,rows.length)&&fetched<batch;index++){
  if(known.has(index+1))continue;
  const row=rows[index],ref=reportRef(row);if(!ref)continue;
  fetched++;let detail;try{detail=await details(row,ref);}catch(error){if(error instanceof QuotaPause)throw error;unavailable.push(index+1);continue;}
  known.set(index+1,materialize(row,detail,index+1,metric));job.pending.players=[...known.values()];await checkpoint();
 }
 const players=[...known.values()].sort((a,b)=>a.rank-b.rank);
 const snapshot={...target,limit:config.limit,batchSize:batch,rankingFetchedAt,updatedAt:new Date().toISOString(),players,rankingExhausted:exhausted,availableCount:rows.length,warnings:!exhausted&&rows.length<config.limit?['Ranking page budget reached; sample is smaller than requested.']:[]};
 snapshot.coverageDepth=coverageDepth(snapshot,config.limit);
 job.lastVisitedAt=snapshot.updatedAt;job.coverageDepth=snapshot.coverageDepth;
 if(snapshot.coverageDepth>=config.limit)job.completedAt=snapshot.updatedAt;else delete job.completedAt;
 delete job.pending;delete job.retryAt;delete job.error;delete job.priority;
 if(rows.slice(0,requestedDepth).some(row=>!reportRef(row))||unavailable.length)job.retryAt=Date.now()+3600000;
 return snapshot;
}
