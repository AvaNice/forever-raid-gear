const abilities={curse:{Mage:['Remove Lesser Curse'],Druid:['Remove Curse']},magic:{Paladin:['Cleanse'],Priest:['Dispel Magic']},disease:{Paladin:['Cleanse','Purify'],Priest:['Cure Disease','Abolish Disease'],Shaman:['Cure Disease','Disease Cleansing Totem']},poison:{Paladin:['Cleanse','Purify'],Druid:['Cure Poison','Abolish Poison'],Shaman:['Cure Poison','Poison Cleansing Totem']}};
function aliveDuration(f,id,start,end){
 if(!f.deathsComplete)return null;
 let alive=true,at=f.startTime,total=0;
 const events=[...(f.deaths??[]).filter(d=>d.actorID===id).map(d=>({at:f.startTime+d.timeMs,alive:false})),...(f.resurrections??[]).filter(d=>d.actorID===id).map(d=>({at:f.startTime+d.timeMs,alive:true}))].sort((a,b)=>a.at-b.at);
 for(const e of [...events.filter(e=>e.at<=end),{at:end,alive:false}]){if(e.at>end)break;if(alive)total+=Math.max(0,Math.min(end,e.at)-Math.max(start,at));alive=e.alive;at=e.at;}
 return total;
}
export function dispelReview(f,rule,w,auras,dispels){
 const end=Math.min(w.end,f.endTime),eligibleDispellers=[];
 for(const p of f.players){const observed=dispels.some(e=>e.sourceID===p.actorID&&f.players.some(target=>target.actorID===e.targetID)&&e.isBuff!==true&&(e.targetID!==p.actorID||w.actorID===p.actorID)&&rule.auraIDs.includes(e.extraAbilityGameID)),spells=abilities[rule.dispelType]?.[p.className];if(!spells&&!observed)continue;
  const aliveMs=aliveDuration(f,p.actorID,w.start,end);eligibleDispellers.push({actorID:p.actorID,className:p.className,spells:spells??[],basis:spells?'class':'observed',aliveMs,status:aliveMs===null?'unknown':aliveMs>0?'alive-during-window':'dead-entire-window'});
 }
 const failure=auras.find(e=>(e.type==='applydebuff'||e.type==='refreshdebuff')&&e.targetID===w.actorID&&(rule.failureAuraIDs??[]).includes(e.abilityGameID)&&e.timestamp>=w.start&&Math.abs(e.timestamp-w.end)<=500);
 const death=(f.deaths??[]).find(d=>d.actorID===w.actorID&&Math.abs(f.startTime+d.timeMs-w.end)<=300);
 const reachedDeadline=rule.required&&Number.isFinite(rule.deadlineMs)&&w.end-w.start>=rule.deadlineMs-250;
 let dispelOutcome=w.endReason==='dispel'?'dispelled':w.endReason==='fight-end'?'incomplete':w.endReason==='death'?'died-with-effect':'removed-no-dispel';
 if(failure)dispelOutcome='missed-confirmed';
 else if(reachedDeadline&&death&&rule.auraIDs.includes(death.abilityID))dispelOutcome='missed-confirmed';
 else if(reachedDeadline&&w.endReason==='removed')dispelOutcome='expired-no-dispel';
 return {required:!!rule.required,dispelType:rule.dispelType??null,dispelOutcome,failureAbilityID:failure?.abilityGameID??null,death:death?{timeMs:death.timeMs,abilityID:death.abilityID,ability:death.ability}:null,eligibleDispellers};
}
