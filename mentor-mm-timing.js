'use strict';
globalThis.MarksmanshipTiming=(()=>{
 const VERSION='marksmanship-timing-1';
 const definitions=[
  {id:'mm-delay-arcane',type:'mm-basic',label:'Долго возвращается к «Чародейскому выстрелу»',advice:'Сокращать повторяющиеся задержки «Чародейского выстрела», когда мана и задача боя позволяют. Показаны окна продолжающейся стрельбы после базового КД 6 с; время других кастов и запас на GCD вычтены. Это измеренная задержка, а не доказанный пропуск доступной по мане кнопки.'},
  {id:'mm-delay-aimed-multi',type:'mm-basic',label:'Задерживает «Прицельный выстрел» / «Залп»',advice:'Регулярнее возвращаться к паре «Прицельный выстрел» / «Залп» на одной цели. У них общий КД: любое применение одного начинает отсчёт заново. В примерах вычтены другие касты и запас на GCD; мана до применения неизвестна.'},
  {id:'mm-delay-sniper',type:'mm-basic',label:'Долго возвращается к «Снайперскому выстрелу»',advice:'Сокращать длинные задержки «Снайперского выстрела» при возможности продолжать ротацию. Считаем от предыдущего завершённого применения и базового КД 15 с до начала следующего; время других кастов вычтено. Выбор момента под механику и ресурс лог полностью не объясняет.'},
  {id:'mm-auto-only',type:'mm-basic',label:'Длинные паузы в способностях при автовыстрелах',advice:'Сокращать повторяющиеся окна, где остаётся только автовыстрел. Здесь между двумя основными способностями не менее 10 с без ручных нажатий и начатых кастов, при продолжающихся попаданиях по одному боссу. Экономия маны возможна; такие окна не называются AFK или доказанной ошибкой без ресурса.'}
 ];
 const families=[['arcane shot'],['aimed shot','multi-shot'],['sniper shot']],coreNames=new Set([...families.flat(),'serpent sting']),allowed=new Set([...coreNames,'auto shot']);
 function analyze(packet,fight,p,names={}){
  const out={version:VERSION,complete:false,rules:definitions.map(d=>({...d,opportunities:0,incidents:[]}))};
  if(p.className!=='Hunter'||p.specName!=='Marksmanship'||!Number.isFinite(p.actorID)||packet?.status!=='available'||!Array.isArray(packet.events))return out;
  if(packet.fightID!==undefined&&packet.fightID!==fight.id||packet.reportCode&&fight.reportCode&&packet.reportCode!==fight.reportCode||packet.endTime!==undefined&&fight.endTime!==undefined&&packet.endTime!==fight.endTime)return out;
  const labels=new Map([...(fight.masterData?.abilities??[]),...(packet.abilities??[])].map(a=>[a.gameID,a.name])),name=id=>String(names[id]?.en??labels.get(id)??'').replace(/\s*\(Rank \d+\)$/i,'').trim().toLowerCase();
  const events=packet.events.map((r,i)=>({time:r[0],type:r[1],source:r[2],target:r[3],abilityID:r[4],amount:r[5],tick:r[8]===1,instance:r[11]??null,index:i})).filter(e=>Number.isFinite(e.time)&&e.time>=0&&e.time<=fight.durationMs).sort((a,b)=>a.time-b.time||a.index-b.index),own=e=>e.source===p.actorID;
  const actors=new Map([...(fight.masterData?.actors??[]),...(packet.actors??[])].map(a=>[a.id,a])),boss=id=>actors.get(id)?.type==='NPC'&&(actors.get(id)?.subType==='Boss'||actors.get(id)?.name===fight.name),key=e=>JSON.stringify([e.target,e.instance]);
  const casts=events.filter(e=>own(e)&&e.type==='cast'&&name(e.abilityID)!=='auto shot'),shots=casts.filter(e=>coreNames.has(name(e.abilityID))),begins=events.filter(e=>own(e)&&e.type==='begincast'&&name(e.abilityID)!=='auto shot');
  // Auto Shot begin/cast events can interleave with Aimed/Sniper casts. Never
  // let an automatic wind-up overwrite the actual hard-cast start.
  const paired=new Map(),claimed=new Set();for(const c of shots){const b=begins.filter(b=>b.abilityID===c.abilityID&&b.time<c.time&&c.time-b.time<=6000&&!claimed.has(b.index)).at(-1);if(b){paired.set(c.index,b);claimed.add(b.index);}}
  const busy=[];for(const c of shots){const b=paired.get(c.index);if(b)busy.push([b.time,c.time]);busy.push([c.time,c.time+1500]);}
  // Cancelled/failed casts are still an attempt, not idle time. Without a stop
  // event reserve up to six seconds or the next manual begin, whichever is first.
  for(let i=0;i<begins.length;i++)if(!claimed.has(begins[i].index))busy.push([begins[i].time,Math.min(begins[i].time+6000,begins[i+1]?.time??Infinity)]);
  function occupied(start,end){const merged=[];for(const [a,b] of busy.map(([a,b])=>[Math.max(a,start),Math.min(b,end)]).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0])){const prev=merged.at(-1);if(prev&&a<=prev[1])prev[1]=Math.max(prev[1],b);else merged.push([a,b]);}return merged.reduce((n,[a,b])=>n+b-a,0);}
  function context(start,end,target){
   if(end-start<6000||end-start>60000||start<10000||fight.durationMs-end<5000)return null;
   const window=events.filter(e=>e.time>=start-200&&e.time<=end+200),debuffs=new Set(),dead=new Set(),raid=new Set((fight.players??[]).map(p=>p.actorID));
   for(const e of events){if(e.time>start)break;if(e.target===p.actorID){if(['applydebuff','refreshdebuff','applydebuffstack'].includes(e.type))debuffs.add(e.abilityID);if(e.type==='removedebuff')debuffs.delete(e.abilityID);}if(e.type==='death')dead.add(e.target);if(e.type==='resurrect')dead.delete(e.target);}
   if(debuffs.size||dead.has(p.actorID))return null;
   const raidLost=()=>raid.size>=5&&[...dead].filter(id=>raid.has(id)).length>=Math.ceil(raid.size*.25);if(raidLost())return null;
   for(const e of window){if(e.type==='death')dead.add(e.target);if(e.type==='resurrect')dead.delete(e.target);if(raidLost())return null;
    if(e.target===p.actorID&&['death','resurrect','applydebuff','refreshdebuff','applydebuffstack'].includes(e.type))return null;
    if(!own(e))continue;
    if(['dispel','interrupt','heal','resurrect','summon'].includes(e.type))return null;
    if(e.type==='cast'&&(!allowed.has(name(e.abilityID))||!boss(e.target)||key(e)!==target))return null;
    if(e.type==='begincast'&&!allowed.has(name(e.abilityID)))return null;
    if(e.type==='damage'&&!e.tick&&e.amount>0&&(!boss(e.target)||key(e)!==target))return null;
   }
   const autos=window.filter(e=>e.time>=start&&e.time<=end&&own(e)&&e.type==='damage'&&!e.tick&&e.amount>0&&name(e.abilityID)==='auto shot'&&key(e)===target);
   const times=[...new Set(autos.map(e=>e.time))];if(times.length<3||times[0]-start>4000||end-times.at(-1)>4000||times.some((t,i)=>i&&t-times[i-1]>4000))return null;
   return {autos,actions:shots.filter(e=>e.time>start+200&&e.time<end-200)};
  }
  const idle=out.rules[3];for(let i=1;i<shots.length;i++){
   const a=shots[i-1],b=shots[i],end=paired.get(b.index)?.time??b.time,start=a.time+1500;if(!boss(a.target)||key(a)!==key(b))continue;idle.opportunities++;
   if(end-start<10000||casts.some(c=>c.time>start&&c.time<end)||begins.some(c=>c.time>=start&&c.time<end))continue;
   const ctx=context(start,end,key(a));if(!ctx)continue;
   idle.incidents.push({start,end,duration:end-start,evidenceStart:a.time,evidenceKind:'mm-idle',autoShots:ctx.autos.length,previousAt:a.time,nextAt:b.time,trace:[a,...ctx.autos,paired.get(b.index),b].filter(Boolean)});
  }
  for(let fi=0;fi<families.length;fi++){
   const r=out.rules[fi],family=families[fi],uses=shots.filter(e=>family.includes(name(e.abilityID)));
   for(let i=1;i<uses.length;i++){
    const a=uses[i-1],b=uses[i];if(!boss(a.target)||key(a)!==key(b))continue;r.opportunities++;
    const nominalCooldownMs=fi===2?15000:6000,start=a.time+nominalCooldownMs,end=paired.get(b.index)?.time??b.time;if(end-start<6000)continue;const occupiedMs=occupied(start,end),freeDelayMs=end-start-occupiedMs;
    if(freeDelayMs<6000||idle.incidents.some(e=>e.start<end&&e.end>start))continue;
    const ctx=context(start,end,key(a));if(!ctx||ctx.actions.filter(e=>!family.includes(name(e.abilityID))).length<2)continue;
    r.incidents.push({start,end,duration:end-start,evidenceStart:a.time,evidenceKind:'mm-delay',abilityID:b.abilityID,previousAt:a.time,nextAt:b.time,nextStart:end,nominalCooldownMs,readyAt:start,occupiedMs,freeDelayMs,autoShots:ctx.autos.length,otherCasts:ctx.actions.length,confidence:'observed-timing',trace:[a,...ctx.autos,...ctx.actions,...begins.filter(e=>e.time>=start&&e.time<=end),b].sort((a,b)=>a.time-b.time||a.index-b.index)});
   }
  }
  out.complete=true;return out;
 }
 return {VERSION,definitions,analyze};
})();
if(typeof module!=='undefined')module.exports=globalThis.MarksmanshipTiming;
