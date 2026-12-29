import {dispelReview} from './dispel-review.mjs';
import {targetLimitChecks} from './target-limit.mjs';
import MechanicPolicy from '../guild-mechanic-policy.js';
import {mechanicsVersion,mechanicsDataVersion,resolveMechanics} from './mechanics-rules.mjs';
export const mechanicAnalysisVersion=7;
// WCL returns an empty range for startTime without endTime, even with fightIDs.
export const mechanicEventQuery='query($code:String!,$fight:Int!,$kind:EventDataType!,$filter:String,$start:Float!,$end:Float!){reportData{report(code:$code){events(fightIDs:[$fight],dataType:$kind,filterExpression:$filter,startTime:$start,endTime:$end,limit:10000){data nextPageTimestamp}}}}';
export function mechanicRequest(report,f,spec,stream){return {query:mechanicEventQuery,variables:{code:report.code,fight:f.id,kind:spec.kind,filter:mechanicFilter(spec.ids),start:stream.cursor??f.startTime,end:f.endTime}};}
export const mechanicsCurrent=f=>f.mechanicReview?.version===mechanicsVersion&&(f.mechanicReview?.dataVersion??f.mechanicReview?.version)===mechanicsDataVersion(f);
export const needsMechanics=(f,now=Date.now())=>!mechanicsCurrent(f)&&(f.mechanicsRetryAt??0)<=now;
export function mechanicStreams(plan){return [{key:'debuffs',kind:'Debuffs',ids:plan.auraIDs},{key:'buffs',kind:'Buffs',ids:plan.buffIDs},{key:'dispels',kind:'Dispels',ids:plan.auraIDs.length||plan.buffIDs.length?null:[]},{key:'damage',kind:'DamageTaken',ids:plan.damageIDs}];}
export const mechanicFilter=ids=>ids===null?null:ids.map(id=>'ability.id = '+id).join(' OR ');
export function saveMechanicPage(f,key,page,start){
 if(!Array.isArray(page?.data))throw Error('Missing mechanic event page');
 const next=page.nextPageTimestamp;
 if(next!=null&&(!Number.isFinite(next)||next<=(start??f.startTime)))throw Error('Mechanic event cursor did not advance');
 const stream=f.mechanicsEvidence.streams[key]??={data:[]};
 stream.data.push(...page.data.filter(e=>e.timestamp>=f.startTime&&e.timestamp<=f.endTime).map(e=>Object.fromEntries(['timestamp','type','sourceID','targetID','abilityGameID','extraAbilityGameID','isBuff','amount','overkill','stack','tick','hitType','sourceInstance','targetInstance'].filter(k=>e[k]!==undefined).map(k=>[k,e[k]]))));
 stream.cursor=next??null;stream.complete=next==null;
}
function contextAt(f,t){
 if(!f.kill&&(f.wipeCalledTime!=null&&t>=f.wipeCalledTime-f.startTime||f.durationMs-t<10000))return 'wipe-end';
 const dead=new Set();for(const e of [...(f.deaths??[]).map(d=>({timeMs:d.timeMs,id:d.actorID,dead:true})),...(f.resurrections??[]).map(d=>({timeMs:d.timeMs,id:d.actorID,dead:false}))].sort((a,b)=>a.timeMs-b.timeMs)){if(e.timeMs>t)break;if(e.dead)dead.add(e.id);else dead.delete(e.id);}
 return f.players.length&&dead.size/f.players.length>=.25?'raid-loss':null;
}
function windowsFor(f,rule,auras,dispels,playerIDs){
 const active=new Map(),windows=[];
 const timeline=[...auras,...dispels.filter(e=>rule.auraIDs.includes(e.extraAbilityGameID)).map(e=>({...e,abilityGameID:e.extraAbilityGameID})),...(f.deaths??[]).map(d=>({type:'death',timestamp:f.startTime+d.timeMs,targetID:d.actorID}))].sort((a,b)=>a.timestamp-b.timestamp);
 for(const e of timeline){
  if(e.type==='death'){for(const [key,w]of active)if(w.actorID===e.targetID){w.end=e.timestamp;w.endReason='death';active.delete(key);}continue;}
  if(!rule.auraIDs.includes(e.abilityGameID)||!playerIDs.has(e.targetID))continue;
  if((e.type==='applydebuff'||e.type==='applybuff')&&rule.auraType!=='Buffs'&&playerIDs.has(e.sourceID))continue;
  const key=e.targetID+':'+e.abilityGameID;
  if(e.type==='applydebuff'||e.type==='applybuff'){
   if(active.has(key))continue;
   const w={actorID:e.targetID,abilityID:e.abilityGameID,start:e.timestamp,end:f.endTime,endReason:'fight-end'};active.set(key,w);windows.push(w);
  }else if(e.type==='removedebuff'||e.type==='removebuff'||e.type==='dispel'){
   const w=active.get(key);if(!w)continue;w.end=e.timestamp;w.endReason='removed';active.delete(key);
  }
 }
 for(const w of windows){
  const dispel=dispels.find(e=>e.targetID===w.actorID&&e.extraAbilityGameID===w.abilityID&&e.timestamp>=w.start&&Math.abs(e.timestamp-w.end)<=300);
  if(dispel){w.end=dispel.timestamp;w.endReason='dispel';w.dispellerID=dispel.sourceID;w.dispelAbilityID=dispel.abilityGameID;}
  else if((f.deaths??[]).some(d=>d.actorID===w.actorID&&Math.abs(f.startTime+d.timeMs-w.end)<=300))w.endReason='death';
 }
 return windows;
}
const victimsFor=events=>[...events.reduce((map,e)=>{const p=map.get(e.targetID)??{actorID:e.targetID,damage:0,hits:0,overkill:0};p.damage+=e.amount;p.hits++;p.overkill+=Math.max(0,e.overkill??0);map.set(e.targetID,p);return map;},new Map()).values()].sort((a,b)=>b.damage-a.damage);
export function analyzeMechanics(report,f,plan=resolveMechanics(report,f)){
 const streams=f.mechanicsEvidence?.streams??{};
 if(mechanicStreams(plan).some(s=>!streams[s.key]?.complete))return null;
 const playerIDs=new Set(f.players.map(p=>p.actorID)),auras=[...(streams.debuffs?.data??[]),...(streams.buffs?.data??[])].sort((a,b)=>a.timestamp-b.timestamp),dispels=streams.dispels?.data??[],damage=(streams.damage?.data??[]).filter(e=>e.type==='damage'&&playerIDs.has(e.targetID)&&Number.isFinite(e.amount)&&e.amount>0).sort((a,b)=>a.timestamp-b.timestamp),episodes=[],dispelRecords=[],targetChecks=[];
 const damageIDs=new Map(damage.map((e,id)=>[e,id]));
 const base=(rule,t)=>({ruleID:rule.id,mechanic:rule.name,source:plan.boss.source,timeMs:Math.max(0,t-f.startTime),context:contextAt(f,t-f.startTime)});
 for(const rule of plan.rules){
  if(rule.kind==='target-limit'){const checks=targetLimitChecks(f,rule,{auras,damage,rawDamage:streams.damage?.data??[],damageIDs,playerIDs,base});targetChecks.push(...checks);episodes.push(...checks.filter(e=>e.extraTargets>0));continue;}
  const windows=windowsFor(f,rule,auras,dispels,playerIDs);
  if(rule.kind==='dispel')for(const w of windows){
   const duration=w.end-w.start,record={...base(rule,w.start),kind:'dispel',carrierActorID:w.actorID,abilityID:w.abilityID,delayMs:duration,endMs:w.end-f.startTime,endReason:w.endReason,dispellerID:w.dispellerID,dispelAbilityID:w.dispelAbilityID,thresholdMs:rule.reviewAfterMs,deadlineMs:rule.deadlineMs,mode:rule.mode,victims:victimsFor(damage.filter(e=>e.targetID===w.actorID&&rule.damageIDs.includes(e.abilityGameID)&&e.timestamp>=w.start&&e.timestamp<=w.end)),confidence:'observed'};
   Object.assign(record,dispelReview(f,rule,w,auras,dispels));
   record.totalDamage=record.victims.reduce((n,p)=>n+p.damage,0);dispelRecords.push(record);
   record.damageEventIDs=damage.filter(e=>e.targetID===w.actorID&&rule.damageIDs.includes(e.abilityGameID)&&e.timestamp>=w.start&&e.timestamp<=w.end).map(e=>damageIDs.get(e));
   // An aura still present at the end of the log has an unknown actual duration.
   if((duration>rule.reviewAfterMs||record.dispelOutcome==='missed-confirmed')&&w.endReason!=='fight-end')episodes.push({...record,context:contextAt(f,w.end-f.startTime)});
  }
  if(rule.kind==='dispel')continue;
  const packets=[];
  for(const e of damage){if(!rule.damageIDs.includes(e.abilityGameID))continue;
   if(rule.kind==='damage'&&playerIDs.has(e.sourceID))continue;
   let candidates=[];
   if(rule.kind==='carry'){
    // Ongoing intended damage on another marked player is not collateral damage.
    if(windows.some(w=>w.actorID===e.targetID&&e.timestamp>=w.start&&e.timestamp<=w.end+100))continue;
    candidates=windows.filter(w=>rule.window==='removal'?w.endReason!=='fight-end'&&e.timestamp>=w.end-100&&e.timestamp<=w.end+(rule.windowMs??1000):e.timestamp>=w.start&&e.timestamp<=w.end+100);
    // Without an observed matching aura, this hit cannot establish a carried effect.
    if(!candidates.length)continue;
    const direct=candidates.filter(w=>w.actorID===e.sourceID);if(direct.length)candidates=direct;
    if(candidates.some(w=>w.actorID===e.targetID)||rule.excludeDispeller&&candidates.some(w=>w.dispellerID===e.targetID))continue;
   }
   const candidateIDs=[...new Set(candidates.map(w=>w.actorID))].sort((a,b)=>a-b),key=JSON.stringify([rule.id,candidateIDs,e.sourceID??null]);
   let packet=packets.at(-1);
   if(!packet||packet.key!==key||e.timestamp-packet.end>1500){packet={key,start:e.timestamp,end:e.timestamp,candidateIDs,events:[],direct:playerIDs.has(e.sourceID)&&candidateIDs.includes(e.sourceID)};packets.push(packet);}
   packet.events.push(e);packet.end=e.timestamp;
  }
  for(const packet of packets){const victims=victimsFor(packet.events);episodes.push({...base(rule,packet.start),kind:rule.kind==='carry'?'spill':'damage',endMs:packet.end-f.startTime,abilityID:packet.events[0].abilityGameID,carrierActorID:packet.candidateIDs.length===1?packet.candidateIDs[0]:null,candidates:packet.candidateIDs,confidence:rule.kind==='damage'?'observed':packet.direct?'source':packet.candidateIDs.length===1?'time-linked':'unattributed',victims,totalDamage:victims.reduce((n,p)=>n+p.damage,0),damageEventIDs:packet.events.map(e=>damageIDs.get(e)),...(rule.spacing&&(rule.kind==='carry'||victims.length>1)?{spacing:rule.spacing}:{})});}
 }
 return MechanicPolicy.review(f,{version:mechanicsVersion,dataVersion:mechanicsDataVersion(f),targetChecks,analysisVersion:mechanicAnalysisVersion,damageEvents:damage.map((e,id)=>({id,timeMs:e.timestamp-f.startTime,actorID:e.targetID,sourceID:e.sourceID,abilityID:e.abilityGameID,amount:e.amount})),status:plan.boss?'available':'unsupported',checkedAt:new Date().toISOString(),guide:plan.boss?.source??null,guideCheckedAt:plan.boss?.checkedAt??null,note:plan.boss?.note??'',rules:plan.rules.map(r=>({id:r.id,name:r.name,kind:r.kind,thresholdMs:r.reviewAfterMs,mode:r.mode,deadlineMs:r.deadlineMs,observed:r.auraIDs.length>0||r.damageIDs.length>0})),episodes:episodes.sort((a,b)=>a.timeMs-b.timeMs),dispels:dispelRecords});
}
