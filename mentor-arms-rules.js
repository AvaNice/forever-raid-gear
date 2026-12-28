'use strict';
globalThis.ArmsRules=(()=>{
 const VERSION='arms-basic-1';
 const definitions=[
  {id:'arms-missing-mortal-strike',type:'arms-basic',label:'За бой не использован «Смертельный удар»',advice:'Проверить привязку «Смертельного удара» и основной приоритет. Отмечается полное отсутствие способности за бой при продолжающейся работе другими атаками; отдельные задержки без ярости не оцениваются.'},
  {id:'arms-missing-slam',type:'arms-basic',label:'За бой на одной цели не использован «Мощный удар»',advice:'Проверить «Мощный удар» в приоритете на одной цели. Условие требует длинной активной атаки без танкования, переключений на других противников и Execute; редкие отдельные задержки не считаются ошибкой.'},
  {id:'arms-lower-rank',type:'arms-basic',label:'Применяет младший ранг после старшего',advice:'Проверить ранги на панели и в макросах. В этом же бою уже применялся старший ранг той же атаки. Вспомогательные умения и Execute не проверяются.'}
 ];
 const ladders=[[12294,21551,21552,21553],[1310196,1310197,1310198,1310199,1310200],[7384,7887,11584,11585],[78,284,285,1608,11564,11565,11566,11567]];
 function analyze(packet,fight,p,names={}){
  const out={version:VERSION,complete:false,rules:definitions.map(d=>({...d,opportunities:0,incidents:[]})),coverage:{coreEligible:false}};
  if(p.className!=='Warrior'||p.specName!=='Arms'||packet?.status!=='available'||!Array.isArray(packet.events))return out;
  if(packet.fightID!==undefined&&packet.fightID!==fight.id||packet.reportCode&&fight.reportCode&&packet.reportCode!==fight.reportCode||packet.endTime!==undefined&&fight.endTime!==undefined&&packet.endTime!==fight.endTime)return out;
  const labels=new Map([...(fight.masterData?.abilities??[]),...(packet.abilities??[])].map(a=>[a.gameID,a.name])),name=id=>String(names[id]?.en??labels.get(id)??'').replace(/\s*\(Rank \d+\)$/i,'').toLowerCase();
  const events=packet.events.map((r,i)=>({time:r[0],type:r[1],source:r[2],target:r[3],abilityID:r[4],amount:r[5],tick:r[8]===1,instance:r[11]??null,index:i})).filter(e=>Number.isFinite(e.time)&&e.time>=0&&e.time<=fight.durationMs).sort((a,b)=>a.time-b.time||a.index-b.index),own=e=>e.source===p.actorID;
  const actors=new Map([...(fight.masterData?.actors??[]),...(packet.actors??[])].map(a=>[a.id,a])),boss=id=>actors.get(id)?.type==='NPC'&&(actors.get(id)?.subType==='Boss'||actors.get(id)?.name===fight.name),target=e=>JSON.stringify([e.target,e.instance]);
  const casts=events.filter(e=>own(e)&&e.type==='cast'),hits=events.filter(e=>own(e)&&e.type==='damage'&&!e.tick&&e.amount>0),autos=hits.filter(e=>e.abilityID===1&&boss(e.target)),trace=e=>({time:e.time,type:e.type,abilityID:e.abilityID});
  const tanking=casts.some(e=>['taunt','mocking blow','challenging shout','defensive stance','shield block','shield slam','revenge'].includes(name(e.abilityID)))||(packet.initialAuras??[]).some(a=>a.actorID===p.actorID&&a.abilityID===71),dead=events.some(e=>e.target===p.actorID&&e.type==='death');
  const full=p.buildView?.status==='complete'&&!p.buildView.unresolved?.length,ranks=Object.assign({},...(p.buildView?.trees??[]).map(t=>t.ranks??{})),ms=casts.filter(e=>name(e.abilityID)==='mortal strike'),slam=casts.filter(e=>name(e.abilityID)==='slam');
  const eligible=full&&ranks[135472]>0&&!tanking&&!dead&&fight.durationMs>=60000&&autos.length>=20&&autos.at(-1).time-autos[0].time>=45000;
  out.coverage.coreEligible=!!eligible;
  if(eligible){const missing=out.rules[0];missing.opportunities=1;if(!ms.length&&slam.length>=6)missing.incidents.push({start:autos[0].time,end:autos.at(-1).time,duration:autos.at(-1).time-autos[0].time,otherCasts:slam.length,attacks:autos.length,evidenceKind:'arms-omission',trace:[...slam.slice(0,3),...slam.slice(-3)].map(trace)});
   const st=hits.filter(e=>actors.get(e.target)?.type==='NPC'),single=new Set(st.map(target)).size===1&&!casts.some(e=>name(e.abilityID)==='execute');
   if(single){const r=out.rules[1];r.opportunities=1;if(!slam.length&&ms.length>=6)r.incidents.push({start:autos[0].time,end:autos.at(-1).time,duration:autos.at(-1).time-autos[0].time,otherCasts:ms.length,attacks:autos.length,evidenceKind:'arms-omission',trace:[...ms.slice(0,3),...ms.slice(-3)].map(trace)});}
  }
  if(!tanking){const known=new Map(),r=out.rules[2];for(const e of casts){const ids=ladders.find(ids=>ids.includes(e.abilityID));if(!ids)continue;const rank=ids.indexOf(e.abilityID)+1,old=known.get(ids);if(!old||rank>old.rank){known.set(ids,{rank,event:e});continue;}r.opportunities++;if(rank===old.rank)continue;const hit=events.find(h=>own(h)&&['damage','miss'].includes(h.type)&&h.abilityID===e.abilityID&&boss(h.target)&&Math.abs(h.time-e.time)<=200);if(!hit)continue;r.incidents.push({start:e.time,end:e.time,duration:0,family:names[e.abilityID]?.en??labels.get(e.abilityID),rank,knownRank:old.rank,trace:[old.event,e,hit].map(trace)});}}
  out.complete=true;return out;
 }
 return {VERSION,definitions,ladders,analyze};
})();
if(typeof module!=='undefined')module.exports=globalThis.ArmsRules;
