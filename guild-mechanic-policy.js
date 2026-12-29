'use strict';
globalThis.GuildMechanicPolicy=(()=>{
 const wildKingRule='Цепная молния: попадания только по танкам допустимы. Если среди целей есть не-танк, применение нужно разобрать. Неопределённая роль требует проверки.';
 function role(p){
  if(!p)return null;
  const explicit=String(p.role??'').toLowerCase();
  if(explicit==='tank')return 'tank';
  if(['healer','damage','dps'].includes(explicit))return 'non-tank';
  const spec=p.className+':'+p.specName;
  if(['Warrior:Protection','Paladin:Protection','Druid:Guardian'].includes(spec))return 'tank';
  if(['Hunter','Rogue','Mage','Warlock'].includes(p.className)||['Warrior:Arms','Warrior:Fury','Paladin:Retribution','Paladin:Holy','Priest:Holy','Priest:Discipline','Priest:Shadow','Shaman:Elemental','Shaman:Enhancement','Shaman:Restoration','Druid:Balance','Druid:Feral','Druid:Restoration'].includes(spec))return 'non-tank';
  return null;
 }
 function assess(f,e){
  if(f.name!=='The Wild King'||e.kind!=='damage'||!(e.mechanic==='Chain Lightning'||e.ruleID==='damage:Chain Lightning'))return null;
  const ids=[...new Set((e.victims??[]).map(v=>v.actorID))],players=new Map((f.players??[]).map(p=>[p.actorID,p]));
  const tanks=ids.filter(id=>role(players.get(id))==='tank'),nonTanks=ids.filter(id=>role(players.get(id))==='non-tank'),unknown=ids.filter(id=>!role(players.get(id)));
  return {status:nonTanks.length?'non-tank-hit':ids.length&&!unknown.length?'allowed':'roles-unknown',tanks,nonTanks,unknown};
 }
 function review(f,r=f.mechanicReview){
  if(!r||f.name!=='The Wild King')return r;
  const episodes=(r.episodes??[]).flatMap(e=>{const assessment=assess(f,e);return assessment?.status==='allowed'?[]:[assessment?{...e,roleAssessment:assessment}:e];});
  return {...r,episodes,note:r.note?.includes(wildKingRule)?r.note:[r.note,wildKingRule].filter(Boolean).join(' ')};
 }
 // Keep every victim in the application, but do not score allowed tank hits
 // in personal summaries, spacing counts or actor-specific mechanic reviews.
 const countsForPlayer=(f,e,actorID)=>!assess(f,e)?.tanks.includes(actorID);
 return {role,assess,review,countsForPlayer,wildKingRule};
})();
if(typeof module!=='undefined')module.exports=globalThis.GuildMechanicPolicy;
