'use strict';
globalThis.ResourceContext=(()=>{
 const VERSION='resource-context-1';
 // Resource type verified against the real WCL Mana Events CSV, not guessed from amounts.
 const manaSources=new Set([1311077,20352,25894]);
 const excludedAutomatic=new Set([1,20424]);
 function analyze(packet,fight,player){
  const result={version:VERSION,complete:packet?.status==='available',absoluteMana:null,gcd:null,priorityChecked:false,gains:[],unknownResourceEvents:0,judgements:[],intervals:[],nominalCooldownMs:null};
  if(!Array.isArray(packet?.events))return result;
  const events=packet.events.filter(e=>Number.isFinite(e[0])&&e[0]>=0&&e[0]<=fight.durationMs).slice().sort((a,b)=>a[0]-b[0]);
  for(const e of events){
   if(e[1]==='resourcechange'&&e[3]===player.actorID){if(manaSources.has(e[4])&&Number.isFinite(e[5])&&e[5]>=0)result.gains.push({time:e[0],abilityID:e[4],amount:e[5]});else result.unknownResourceEvents++;}
  }
  const build=player.buildView;
  const rank=(build?.trees??[]).reduce((n,t)=>n+(t.ranks?.[135235]??0),0);
  if(build?.status==='complete'&&!build.unresolved?.length&&Number.isInteger(rank)&&rank>=0&&rank<=2)result.nominalCooldownMs=10000-rank*1000;
  const casts=events.filter(e=>e[1]==='cast'&&e[2]===player.actorID&&!excludedAutomatic.has(e[4]));
  result.judgements=casts.filter(e=>e[4]===20271).map(e=>e[0]);
  if(result.complete)for(let i=1;i<result.judgements.length;i++){
   const start=result.judgements[i-1],end=result.judgements[i];
   const died=events.some(e=>e[1]==='death'&&e[3]===player.actorID&&e[0]>=start&&e[0]<=end);
   result.intervals.push({start,end,duration:end-start,nominalCooldownMs:result.nominalCooldownMs,deathBetween:died,actions:casts.filter(e=>e[0]>start&&e[0]<end).map(e=>({time:e[0],abilityID:e[4]})),manaGains:result.gains.filter(e=>e.time>=start&&e.time<=end),classification:'observation'});
  }
  // Gains alone cannot establish balance, affordability, GCD, target range or priority errors.
  return result;
 }
 return {VERSION,analyze};
})();
if(typeof module!=='undefined')module.exports=globalThis.ResourceContext;
