import {identity,reportRef,groups} from './normalize.mjs';
export const targetKey=t=>`${t.zoneID}-${t.encounterID}-${t.classIndex}-${t.specIndex}`;
export const playerKey=p=>`${p.report?.code}:${p.report?.fightID}:${p.name}`;
const healers=new Set(['Paladin:Holy','Priest:Discipline','Priest:Holy','Shaman:Restoration','Druid:Restoration']);
export const metricFor=(className,specName)=>healers.has(`${className}:${specName}`)?'hps':'dps';
export function makeTargets(catalog,config){
 return catalog.flatMap(zone=>zone.encounters.flatMap(encounter=>config.classes.flatMap((c,classIndex)=>c.specs.map((specName,specIndex)=>({zoneID:zone.id,encounterID:encounter.id,encounterName:encounter.name,className:c.name,specName,classIndex,specIndex,metric:metricFor(c.name,specName)})))));
}
export function migrateMetrics(targets,state,snapshots){
 const byKey=new Map(snapshots.map(s=>[targetKey(s),s]));
 for(const t of targets){const key=targetKey(t),snapshot=byKey.get(key),job=state.jobs[key];if((job?.metric??snapshot?.metric??'dps')!==(t.metric??'dps')){state.jobs[key]={metric:t.metric,priority:!!snapshot};}}
 return snapshots.filter(s=>{const target=targets.find(t=>targetKey(t)===targetKey(s));return target&&(s.metric??'dps')===target.metric;});
}
export function dueTargets(targets,state,snapshots,config,now=Date.now()){
 const data=new Map(snapshots.map(s=>[targetKey(s),s]));
 return targets.filter(t=>{const key=targetKey(t),job=state.jobs[key]??{},snapshot=data.get(key);if((job.retryAt??0)>now)return false;if(job.pending)return true;const ttl=(snapshot?.players?.length===0?config.emptyRefreshHours:config.refreshHours)*3600000;return !job.completedAt||snapshot?.limit!==config.limit||(snapshot.metric??'dps')!==(t.metric??'dps')||now-Date.parse(job.completedAt)>ttl;}).sort((a,b)=>{
  const ja=state.jobs[targetKey(a)]??{},jb=state.jobs[targetKey(b)]??{};
  return Number(!ja.priority)-Number(!jb.priority)||Number(!ja.pending)-Number(!jb.pending)||Number(!!ja.completedAt)-Number(!!jb.completedAt)||(Date.parse(ja.completedAt)||0)-(Date.parse(jb.completedAt)||0);
 });
}
export async function collectTarget(target,job,config,{rankings,details,checkpoint,previous=[]}){
 const metric=target.metric??'dps';
 if(job.pending&&(job.pending.metric??'dps')!==metric)delete job.pending;
 job.metric=metric;
 const pending=job.pending??={metric,rows:[],players:[],page:1,exhausted:false};
 while(pending.rows.length<config.limit&&!pending.exhausted){
  const result=await rankings(target,pending.page);
  if(!Array.isArray(result?.rankings))throw Error('Unexpected rankings shape');
  const normalize=value=>String(value??'').replace(/[^a-z]/gi,'').toLowerCase();
  if(result.rankings.some(row=>row.spec&&normalize(row.spec)!==normalize(target.specName)||row.class&&normalize(row.class)!==normalize(target.className)))throw Error('Ranking class/spec does not match the requested filter');
  const seen=new Set(pending.rows.map(identity));
  for(const row of result.rankings){if(seen.has(identity(row)))continue;seen.add(identity(row));if(!reportRef(row)||!Number.isFinite(Number(row.amount)))continue;pending.rows.push(row);if(pending.rows.length===config.limit)break;}
  pending.page++;pending.exhausted=!result.hasMorePages||pending.page>config.maxPages;
  await checkpoint();
 }
 const previousPlayers=new Map(previous.map(p=>[playerKey(p),p]));
 for(let i=pending.players.length;i<pending.rows.length;i++){
  const row=pending.rows[i],ref=reportRef(row),key=playerKey({name:row.name,report:ref}),cached=previousPlayers.get(key);
  const detail=cached?.gearAvailable?cached:await details(row,ref);
  const equipment=detail.equipment??Object.fromEntries(groups.map(slot=>[slot,[]]));
  const {dps:oldDps,hps:oldHps,score:oldScore,...cachedDetail}=detail;
  pending.players.push({...cachedDetail,rank:i+1,name:row.name,characterID:row.id??null,guild:row.guild?.name??detail.guild??'—',realm:row.server?.name??'',score:Number(row.amount),[metric]:Number(row.amount),equipment,gearAvailable:detail.gearAvailable??Object.values(equipment).some(items=>items.length),build:detail.build??{talents:row.talents??null,talentTree:row.talentTree??null},report:ref,reportURL:`https://forever.warcraftlogs.com/reports/${ref.code}#fight=${ref.fightID}`});
  await checkpoint();
 }
 const updatedAt=new Date().toISOString();
 const snapshot={...target,limit:config.limit,updatedAt,players:pending.players,warnings:pending.exhausted&&pending.rows.length<config.limit&&pending.page>config.maxPages?['Ranking page budget reached; sample is smaller than requested.']:[]};
 job.completedAt=updatedAt;delete job.pending;delete job.retryAt;delete job.error;delete job.priority;
 return snapshot;
}
