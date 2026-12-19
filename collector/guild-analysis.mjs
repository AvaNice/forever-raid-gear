import {normalizeGear} from './normalize.mjs';
export const guildIdentity=(name,server)=>JSON.stringify([String(name??'').toLocaleLowerCase(),String(server??'').toLocaleLowerCase()]);
export function detailPlayers(value){const root=value?.data?.playerDetails??value?.playerDetails??value?.data??value;return Array.isArray(root)?root:Object.values(root??{}).flatMap(v=>Array.isArray(v)?v:[]);}
const entries=value=>value?.data?.entries??[];
export function normalizeFight(report,fight,data){
 const damage=new Map(entries(data.damage).map(p=>[p.id,p])),healing=new Map(entries(data.healing).map(p=>[p.id,p]));
 const actors=new Map((report.masterData?.actors??[]).filter(a=>a.type==='Player').map(a=>[a.id,a]));
 const details=new Map(detailPlayers(data.playerDetails).map(p=>[p.id,p]));
 const ids=fight.friendlyPlayers??[...details.keys()],duration=fight.endTime-fight.startTime;
 const players=ids.map((id,index)=>{const a=actors.get(id)??details.get(id)??{},p=details.get(id)??{},server=typeof a.server==='string'?a.server:a.server?.name??p.server??'';
  return {key:guildIdentity(a.name??p.name,server),actorID:id,name:a.name??p.name??`#${id}`,server,className:a.subType??p.type??'',specName:fight.friendlySpecs?.[index]??p.specs?.[0]?.spec??p.spec??'',equipment:normalizeGear(p.combatantInfo?.gear??p.gear)??{},gearAvailable:!!normalizeGear(p.combatantInfo?.gear??p.gear),build:{talents:p.combatantInfo?.talents??null,talentTree:p.combatantInfo?.talentTree??null},dps:damage.has(id)&&duration>0?Number(damage.get(id).total)*1000/duration:null,hps:healing.has(id)&&duration>0?Number(healing.get(id).total)*1000/duration:null};});
 const abilities=new Map((report.masterData?.abilities??[]).map(a=>[a.gameID,a.name]));
 const result={id:fight.id,key:`${report.code}:${fight.id}`,reportCode:report.code,name:fight.name,encounterID:fight.encounterID,difficulty:fight.difficulty,kill:fight.kill,startTime:fight.startTime,endTime:fight.endTime,date:report.startTime+fight.startTime,durationMs:duration,bossPercentage:fight.bossPercentage,wipeCalledTime:fight.wipeCalledTime,players,deathsComplete:Array.isArray(data.deaths?.data)&&!data.deaths?.nextPageTimestamp,deaths:(data.deaths?.data??[]).filter(e=>e.type==='death'&&ids.includes(e.targetID)).map(e=>({actorID:e.targetID,timeMs:e.timestamp-fight.startTime,ability:e.killingAbility?.name??e.ability?.name??abilities.get(e.killingAbilityGameID)??null,abilityID:e.killingAbilityGameID??e.killingAbility?.guid??e.ability?.guid??null}))};
 result.deaths=classifyDeaths(result);return result;
}
export function classifyDeaths(fight,{minimumFightMs=60000,remainingMs=30000,clusterWindowMs=8000}={}){
 const deaths=[...(fight.deaths??[])].sort((a,b)=>a.timeMs-b.timeMs),duration=fight.durationMs;
 const threshold=Math.max(3,Math.ceil(fight.players.length*.2)),grouped=new Set();
 for(const d of deaths){const group=deaths.filter(e=>e.timeMs>=d.timeMs&&e.timeMs<=d.timeMs+clusterWindowMs);if(new Set(group.map(e=>e.actorID)).size>=threshold)group.forEach(e=>grouped.add(e));}
 const explicit=Number.isFinite(fight.wipeCalledTime)?fight.wipeCalledTime-fight.startTime:null;
 let cutoff=explicit;
 if(!fight.kill&&cutoff===null){
  const cluster=deaths.find(d=>d.timeMs>=duration-30000&&new Set(deaths.filter(e=>e.timeMs>=d.timeMs&&e.timeMs<=d.timeMs+clusterWindowMs).map(e=>e.actorID)).size>=threshold);
  if(cluster)cutoff=cluster.timeMs;
 }
 return deaths.map((death,index)=>({...death,order:index+1,remainingMs:Math.max(0,duration-death.timeMs),status:!fight.deathsComplete?'incomplete':!fight.kill&&cutoff!==null&&death.timeMs>=cutoff?'wipe':grouped.has(death)?'group':duration<minimumFightMs?'short':duration-death.timeMs>=remainingMs?'review':'late'}));
}
