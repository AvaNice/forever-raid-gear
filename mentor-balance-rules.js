'use strict';
globalThis.BalanceRules=(()=>{
 const VERSION='balance-basic-1';
 const definitions=[
  {id:'balance-moonfire-gap',effect:'Moonfire',type:'balance-basic',label:'Продолжает кастовать без «Лунного огня»',advice:'Поддерживать «Лунный огонь» на основной цели. В примерах эффект явно снят, а затем минимум 10 с продолжаются завершённые «Гнев» / «Звёздный огонь» по тому же боссу без попытки обновить этот DoT.'},
  {id:'balance-insect-swarm-gap',effect:'Insect Swarm',type:'balance-basic',label:'Продолжает кастовать без «Роя насекомых»',advice:'Поддерживать «Рой насекомых» на основной цели. Учитываются только подтверждённые отрезки кастов по тому же боссу после снятия собственного эффекта; движение, помощь рейду и переключения не суммируются.'},
  {id:'balance-starfire-no-eclipse',effect:'Eclipse',spender:'Starfire',type:'balance-basic',label:'Начинает «Звёздный огонь» без «Затмения»',advice:'Использовать «Звёздный огонь» под «Затмением», как в приоритете Method; вне усиления — «Гнев». Здесь усиление явно снято до начала завершённого каста. Экономная ротация с редким «Звёздным огнём» допустима и отдельно не штрафуется.'}
 ];
 const ECLIPSE=408255; // 408248 is the passive talent, not the consumable buff.
 const canonical=s=>String(s??'').replace(/\s*\(Rank \d+\)$/i,'').trim().toLowerCase();
 function analyze(packet,fight,p,names={}){
  const out={version:VERSION,complete:false,rules:definitions.map(d=>({...d,opportunities:0,incidents:[]}))};
  if(p.className!=='Druid'||p.specName!=='Balance'||!Number.isFinite(p.actorID)||packet?.status!=='available'||!Array.isArray(packet.events))return out;
  if(packet.fightID!==undefined&&packet.fightID!==fight.id||packet.reportCode&&fight.reportCode&&packet.reportCode!==fight.reportCode||packet.endTime!==undefined&&fight.endTime!==undefined&&packet.endTime!==fight.endTime)return out;
  const labels=new Map([...(fight.masterData?.abilities??[]),...(packet.abilities??[])].map(a=>[a.gameID,a.name])),name=id=>canonical(names[id]?.en??labels.get(id));
  const events=packet.events.map((r,i)=>({time:r[0],type:r[1],source:r[2],target:r[3],abilityID:r[4],amount:r[5],stack:r[7],tick:r[8]===1,instance:r[11]??null,index:i})).filter(e=>Number.isFinite(e.time)&&e.time>=0&&e.time<=fight.durationMs).sort((a,b)=>a.time-b.time||a.index-b.index);
  const actors=new Map([...(fight.masterData?.actors??[]),...(packet.actors??[])].map(a=>[a.id,a])),boss=id=>actors.get(id)?.type==='NPC'&&(actors.get(id)?.subType==='Boss'||actors.get(id)?.name===fight.name),own=e=>e.source===p.actorID,key=e=>JSON.stringify([e.target,e.instance]);
  const filler=e=>['wrath','starfire'].includes(name(e.abilityID)),dots=['moonfire','insect swarm'];
  // Pair a completed cast with its actual start. A new begin replaces an
  // interrupted/cancelled begin; projectile damage is never a new cast.
  const paired=new Map();let begin=null;
  for(const e of events){if(e.target===p.actorID&&['death','resurrect'].includes(e.type))begin=null;if(!own(e))continue;if(e.type==='begincast')begin=e;if(e.type==='cast'){if(begin&&begin.abilityID===e.abilityID&&e.time-begin.time>=300&&e.time-begin.time<=6000)paired.set(e.index,begin);begin=null;}}
  for(let di=0;di<dots.length;di++){
   const effect=dots[di],r=out.rules[di],pending=new Map();let alive=true;
   function close(k,end,restore=null){
    const removal=pending.get(k);if(!removal)return;pending.delete(k);r.opportunities++;
    const clusters=[];let current=null;
    for(const e of events){if(e.time<=removal.time||e.time>=end||!own(e))continue;
     if(['heal','dispel','interrupt','resurrect'].includes(e.type)||e.type==='cast'&&(!boss(e.target)||key(e)!==k||![...dots,'wrath','starfire'].includes(name(e.abilityID))||name(e.abilityID)===effect)||e.type==='damage'&&!e.tick&&e.amount>0&&(!boss(e.target)||key(e)!==k)){current=null;continue;}
     if(e.type!=='cast'||!filler(e)||key(e)!==k)continue;const b=paired.get(e.index);if(!b||b.time<removal.time){current=null;continue;}
     if(!current||b.time-current.at(-1).time>4000){current=[e];clusters.push(current);}else current.push(e);
    }
    const windows=clusters.filter(c=>c.length>=4&&c.at(-1).time-paired.get(c[0].index).time>=10000&&fight.durationMs-paired.get(c[0].index).time>=30000).map(c=>({start:paired.get(c[0].index).time,end:c.at(-1).time,events:c.length,trace:c.flatMap(e=>[paired.get(e.index),e])}));
    if(windows.length)r.incidents.push({start:windows[0].start,end:windows.at(-1).end,duration:windows.at(-1).end-windows[0].start,activeMs:windows.reduce((n,w)=>n+w.end-w.start,0),removedAt:removal.time,removedAbilityID:removal.abilityID,restoredAt:restore?.time??null,evidenceKind:'balance-dot-gap',windows:windows.map(({trace,...w})=>w),trace:[removal,...windows.flatMap(w=>w.trace),...(restore?[restore]:[])]});
   }
   for(const e of events){if(e.target===p.actorID&&e.type==='death'){for(const k of [...pending.keys()])close(k,e.time);alive=false;continue;}if(e.target===p.actorID&&e.type==='resurrect'){alive=true;pending.clear();continue;}if(!alive||!own(e)||!boss(e.target)||name(e.abilityID)!==effect)continue;const k=key(e);if(e.type==='removedebuff'&&!pending.has(k))pending.set(k,e);if(['applydebuff','refreshdebuff'].includes(e.type))close(k,e.time,e);}
   for(const k of [...pending.keys()])close(k,fight.durationMs);
  }
  const r=out.rules[2],buffs=new Set((packet.initialAuras??[]).filter(a=>a.actorID===p.actorID).map(a=>a.abilityID));let absent=null,alive=true;
  for(const e of events){
   if(e.target===p.actorID){if(e.type==='death'||e.type==='resurrect'){alive=e.type==='resurrect';absent=null;buffs.clear();}
    if(['applybuff','refreshbuff','applybuffstack','removebuffstack'].includes(e.type)){buffs.add(e.abilityID);if(e.abilityID===ECLIPSE)absent=null;}
    if(e.type==='removebuff'){buffs.delete(e.abilityID);if(e.abilityID===ECLIPSE)absent=e;}
   }
   if(!alive||!own(e)||e.type!=='begincast'||name(e.abilityID)!=='starfire')continue;
   const cast=events.find(c=>paired.get(c.index)===e&&boss(c.target));if(!cast)continue;r.opportunities++;
   // Explicitly known absence only. Exclude pull precasts, same-timestamp
   // consumption, instant/free-cast exceptions and any buff transition in cast.
   if(!absent||e.time-absent.time<=250||e.time<10000||[16870,17116].some(id=>buffs.has(id)))continue;
   if(events.some(x=>x.time>=e.time-200&&x.time<=cast.time+200&&(x.target===p.actorID&&(x.abilityID===ECLIPSE&&['applybuff','refreshbuff','applybuffstack','removebuffstack','removebuff'].includes(x.type)||['death','resurrect'].includes(x.type)||[16870,17116].includes(x.abilityID)&&['applybuff','removebuff','refreshbuff'].includes(x.type))||own(x)&&x.type==='cast'&&x.time>e.time+200&&x.time<cast.time&&x!==cast)))continue;
   r.incidents.push({start:e.time,end:cast.time,duration:cast.time-e.time,evidenceStart:absent.time,evidenceKind:'balance-no-eclipse',removedAt:absent.time,trace:[absent,e,cast]});
  }
  out.complete=true;return out;
 }
 return {VERSION,definitions,analyze};
})();
if(typeof module!=='undefined')module.exports=globalThis.BalanceRules;
