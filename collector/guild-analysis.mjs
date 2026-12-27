import {normalizeGear} from './normalize.mjs';
export const guildIdentity=(name,server)=>JSON.stringify([String(name??'').toLocaleLowerCase(),String(server??'').toLocaleLowerCase()]);
export function guildRoleFor(player){
 const spec=player.className+':'+player.specName;
 if(['Warrior:Protection','Paladin:Protection','Druid:Guardian'].includes(spec))return 'tank';
 if(['Paladin:Holy','Priest:Holy','Priest:Discipline','Shaman:Restoration','Druid:Restoration'].includes(spec))return 'healer';
 if(['Hunter','Rogue','Mage','Warlock'].includes(player.className)||['Warrior:Arms','Warrior:Fury','Paladin:Retribution','Priest:Shadow','Shaman:Elemental','Shaman:Enhancement','Druid:Balance','Druid:Feral'].includes(spec))return 'damage';
 return null;
}
export function detailPlayers(value){const root=value?.data?.playerDetails??value?.playerDetails??value?.data??value;return Array.isArray(root)?root:Object.values(root??{}).flatMap(v=>Array.isArray(v)?v:[]);}
const entries=value=>value?.data?.entries??[];
export const fightPerformanceVersion=1;
export const needsFightPerformance=(fight,now=Date.now())=>fight.performanceVersion!==fightPerformanceVersion&&(fight.performanceRetryAt??0)<=now;
export const performanceTables='damage:table(fightIDs:[$fight],dataType:DamageDone) healing:table(fightIDs:[$fight],dataType:Healing)';
export const performanceQuery='query($code:String!,$fight:Int!){reportData{report(code:$code){'+performanceTables+'}}}';
export function applyFightPerformance(fight,data){
 if(!Array.isArray(data?.damage?.data?.entries)||!Array.isArray(data?.healing?.data?.entries))return false;
 const damage=new Map(entries(data.damage).map(row=>[row.id,row])),healing=new Map(entries(data.healing).map(row=>[row.id,row]));
 const amount=value=>Number.isFinite(value)&&value>=0?value:null;
 for(const player of fight.players){
  const dealt=damage.get(player.actorID),healed=healing.get(player.actorID);
  player.performance={damage:amount(dealt?.total),healing:amount(healed?.total),
   damageActiveMs:amount(dealt?.activeTime),healingActiveMs:amount(healed?.activeTime),overheal:amount(healed?.overheal)};
 }
 fight.performanceVersion=fightPerformanceVersion;
 delete fight.performanceRetryAt;
 return true;
}
export function equipmentItemLevel(equipment){const items=Object.entries(equipment??{}).filter(([slot])=>!['shirt','tabard'].includes(slot)).flatMap(([,items])=>items).map(i=>Number(i.itemLevel)).filter(n=>Number.isFinite(n)&&n>0);return {itemLevel:items.length?Math.round(items.reduce((a,b)=>a+b,0)/items.length*10)/10:null,itemLevelSource:'equipment',itemLevelCount:items.length};}
export function applyFightItemLevels(fight,source={}){for(const p of fight.players){const index=(source.friendlyPlayers??[]).indexOf(p.actorID),level=source.friendlyItemLevels?.[index];if(typeof level==='number'&&Number.isFinite(level)&&level>0)Object.assign(p,{itemLevel:level,itemLevelSource:'warcraftlogs'});else if(!Number.isFinite(p.itemLevel))Object.assign(p,equipmentItemLevel(p.equipment));}return fight;}
export function applyFightRaid(fight,catalog){const matches=catalog.filter(z=>z.encounters?.some(e=>e.id===fight.encounterID||e.name===fight.name));if(matches.length===1){fight.zoneID=matches[0].id;fight.raidName=matches[0].name;}return fight;}
export function normalizeFight(report,fight,data){
 const damage=new Map(entries(data.damage).map(p=>[p.id,p])),healing=new Map(entries(data.healing).map(p=>[p.id,p]));
 const actors=new Map((report.masterData?.actors??[]).filter(a=>a.type==='Player').map(a=>[a.id,a]));
 const details=new Map(detailPlayers(data.playerDetails).map(p=>[p.id,p]));
 const ids=fight.friendlyPlayers??[...details.keys()],duration=fight.endTime-fight.startTime;
 const players=ids.map((id,index)=>{const a=actors.get(id)??details.get(id)??{},p=details.get(id)??{},server=typeof a.server==='string'?a.server:a.server?.name??p.server??'';
  return {key:guildIdentity(a.name??p.name,server),actorID:id,name:a.name??p.name??`#${id}`,server,className:a.subType??p.type??'',specName:fight.friendlySpecs?.[index]??p.specs?.[0]?.spec??p.spec??'',equipment:normalizeGear(p.combatantInfo?.gear??p.gear)??{},gearAvailable:!!normalizeGear(p.combatantInfo?.gear??p.gear),build:{talents:p.combatantInfo?.talents??null,talentTree:p.combatantInfo?.talentTree??null},dps:damage.has(id)&&duration>0?Number(damage.get(id).total)*1000/duration:null,hps:healing.has(id)&&duration>0?Number(healing.get(id).total)*1000/duration:null};});
 const abilities=new Map((report.masterData?.abilities??[]).map(a=>[a.gameID,a.name]));
 const result={id:fight.id,key:`${report.code}:${fight.id}`,reportCode:report.code,name:fight.name,encounterID:fight.encounterID,difficulty:fight.difficulty,kill:fight.kill,startTime:fight.startTime,endTime:fight.endTime,date:report.startTime+fight.startTime,durationMs:duration,bossPercentage:fight.bossPercentage,wipeCalledTime:fight.wipeCalledTime,players,deathsComplete:Array.isArray(data.deaths?.data)&&!data.deaths?.nextPageTimestamp,deaths:(data.deaths?.data??[]).filter(e=>e.type==='death'&&ids.includes(e.targetID)).map(e=>({actorID:e.targetID,timeMs:e.timestamp-fight.startTime,ability:e.killingAbility?.name??e.ability?.name??abilities.get(e.killingAbilityGameID)??null,abilityID:e.killingAbilityGameID??e.killingAbility?.guid??e.ability?.guid??null}))};
 result.resurrections=(data.deaths?.data??[]).filter(e=>e.type==='resurrect'&&ids.includes(e.targetID)).map(e=>({actorID:e.targetID,timeMs:e.timestamp-fight.startTime}));result.deaths=classifyDeaths(result);applyFightPerformance(result,data);return applyFightItemLevels(result,fight);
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
 return deaths.map((death,index)=>{const dead=new Set();const events=[...deaths.filter(d=>d.timeMs<death.timeMs).map(d=>({...d,type:'death'})),...(fight.resurrections??[]).filter(e=>e.timeMs<death.timeMs).map(e=>({...e,type:'resurrect'}))].sort((a,b)=>a.timeMs-b.timeMs);for(const event of events){if(event.type==='resurrect')dead.delete(event.actorID);else dead.add(event.actorID);}dead.delete(death.actorID);const raidLoss=fight.players.length>0&&dead.size/fight.players.length>=.25;return {...death,deadBeforeCount:dead.size,order:index+1,remainingMs:Math.max(0,duration-death.timeMs),status:!fight.deathsComplete?'incomplete':!fight.kill&&cutoff!==null&&death.timeMs>=cutoff?'wipe':grouped.has(death)?'group':duration<minimumFightMs?'short':raidLoss?'raid-loss':duration-death.timeMs>=remainingMs?'review':'late'};});
}
export function buildGuildReview(report){
 const fights=report.fights??[],eligible=fights.filter(f=>f.deathsComplete&&f.durationMs>=60000),findings=[],patterns=new Map();
 for(const f of eligible){
  const grouped=f.deaths.filter(d=>d.status==='group'),used=new Set();
  for(const d of grouped){if(used.has(d))continue;const group=grouped.filter(e=>e.timeMs>=d.timeMs&&e.timeMs<=d.timeMs+8000&&e.abilityID===d.abilityID);group.forEach(e=>used.add(e));const actors=[...new Set(group.map(e=>e.actorID))];if(actors.length<3)continue;
   findings.push({type:'group-death',title:'Групповая потеря игроков',reportCode:f.reportCode??report.code,fightID:f.id,boss:f.name,timeMs:d.timeMs,ability:d.ability,abilityID:d.abilityID,affected:actors.length,participants:f.players.length,remainingMs:f.durationMs-d.timeMs,players:actors.map(id=>f.players.find(p=>p.actorID===id)?.name).filter(Boolean)});
  }
  for(const d of f.deaths.filter(d=>d.status==='review'&&d.abilityID)){
   const p=f.players.find(p=>p.actorID===d.actorID);if(!p)continue;const key=JSON.stringify([p.key,f.name,f.difficulty,p.specName,d.abilityID]);const pattern=patterns.get(key)??{type:'repeated-early-death',playerKey:p.key,player:p.name,boss:f.name,difficulty:f.difficulty,specName:p.specName,ability:d.ability,abilityID:d.abilityID,cases:[]};const reportCode=f.reportCode??report.code;if(!pattern.cases.some(e=>e.fightID===f.id&&e.reportCode===reportCode))pattern.cases.push({reportCode,fightID:f.id,timeMs:d.timeMs});patterns.set(key,pattern);
  }
 }
 for(const pattern of patterns.values()){
  const denominator=eligible.filter(f=>f.name===pattern.boss&&f.difficulty===pattern.difficulty&&f.players.some(p=>p.key===pattern.playerKey&&p.specName===pattern.specName)).length;
  if(pattern.cases.length>=3&&denominator>=5)findings.push({...pattern,eligibleAttempts:denominator,title:'Повторяющиеся ранние смерти'});
 }
 const participants=fights.flatMap(f=>f.players),chemistry=participants.filter(p=>p.consumables?.status==='available');
 return {version:1,complete:fights.length===(report.fightCatalog?.length??fights.length),fights:fights.length,expectedFights:report.fightCatalog?.length??fights.length,kills:fights.filter(f=>f.kill).length,wipes:fights.filter(f=>!f.kill).length,participants:new Set(participants.map(p=>p.key)).size,eligibleAttempts:eligible.length,chemistryChecked:chemistry.length,chemistryExpected:participants.length,findings};
}
