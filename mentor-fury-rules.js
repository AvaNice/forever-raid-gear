'use strict';
globalThis.FuryRules=(()=>{
 const VERSION='fury-basic-1';
 const source={url:'https://www.method.gg/wow-forever/class-guides/fury-warrior/rotation-and-playstyle',patch:'1.60.1',updated:'2026-12-26'};
 const definitions=[
  {id:'fury-shout-gap',type:'fury-basic',label:'Продолжает атаковать без «Боевого крика»',advice:'Обеспечить «Боевой крик» во время атаки: обновлять свой или договориться с воином своей группы. По логу не назначаем ответственного за бафф.'},
  {id:'fury-missing-bloodthirst',type:'fury-basic',label:'За бой не использована «Кровожадность»',advice:'Проверить привязку «Кровожадности» и включить её в основной приоритет. По Method это одна из основных атак фури; здесь проверяется полный пропуск, а не задержка отдельного применения.'},
  {id:'fury-missing-whirlwind',type:'fury-basic',label:'За бой не использован «Вихрь»',advice:'Проверить, изучен ли «Вихрь», его привязку и использование в стойке берсерка. По Method это основная атака фури после «Кровожадности»; отдельные задержки без ярости не оцениваются.'},
  {id:'fury-lower-rank',type:'fury-basic',label:'Использует младший ранг уже применённой способности',advice:'Проверить ранги на панели и в макросах. В этом же бою ранее уже был применён старший ранг той же способности; правило не касается намеренного даунранка вспомогательных умений.'}
 ];
 // Client rank ladders. Only these three damaging families, with unchanged base
 // rage cost between ranks, are checked. Execute/utility downranking is excluded.
 const ladders=[{name:'Bloodthirst',ids:[23881,23892,23893,23894]},{name:'Heroic Strike',ids:[78,284,285,1608,11564,11565,11566,11567]},{name:'Overpower',ids:[7384,7887,11584,11585]}];
 const normalize=s=>String(s??'').replace(/\s*\(Rank \d+\)$/i,'').trim().toLowerCase();
 function analyze(packet,fight,p,names={},options={}){
  const out={version:VERSION,profile:'fury-warrior',source,complete:false,rules:definitions.map(d=>({...d,opportunities:0,incidents:[]})),idle:[],limits:['Текущая ярость, GCD и доступность цели не восстановлены. Проверки отдельных задержек и приоритета выключены.','Отсутствие баффа подтверждается на персонаже; ответственный за его поддержание не устанавливается.'],coverage:{shoutObserved:false,coreEligible:false,rankEligible:false}};
  if(p.className!=='Warrior'||!(p.specName==='Fury'||options.shoutOnly&&p.specName==='Arms')||packet?.status!=='available'||!Array.isArray(packet.events)||!Number.isFinite(p.actorID))return out;
  if(packet.fightID!==undefined&&packet.fightID!==fight.id||packet.reportCode&&fight.reportCode&&packet.reportCode!==fight.reportCode||packet.endTime!==undefined&&fight.endTime!==undefined&&packet.endTime!==fight.endTime)return out;
  const rules=new Map(out.rules.map(r=>[r.id,r])),labels=new Map([...(fight.masterData?.abilities??[]),...(packet.abilities??[])].map(a=>[a.gameID,a.name]));
  const name=id=>normalize(names[id]?.en??labels.get(id)),actors=new Map([...(fight.masterData?.actors??[]),...(packet.actors??[])].map(a=>[a.id,a]));
  const events=packet.events.map((r,i)=>({time:r[0],type:r[1],source:r[2],target:r[3],abilityID:r[4],amount:r[5],stack:r[7],tick:r[8]===1,hit:r[9],instance:r[11]??null,index:i})).filter(e=>Number.isFinite(e.time)&&e.time>=0&&e.time<=fight.durationMs).sort((a,b)=>a.time-b.time||a.index-b.index);
  const own=e=>e.source===p.actorID,boss=id=>actors.get(id)?.type==='NPC'&&(actors.get(id)?.subType==='Boss'||actors.get(id)?.name===fight.name),targetKey=e=>JSON.stringify([e.target,e.instance]);
  const landed=e=>own(e)&&e.type==='damage'&&!e.tick&&e.amount>0&&![0,7,8,10,14].includes(e.hit);
  const trace=e=>({time:e.time,type:e.type,abilityID:e.abilityID,stacks:e.stack??null});
  const autos=events.filter(e=>landed(e)&&e.abilityID===1&&boss(e.target)),casts=events.filter(e=>own(e)&&e.type==='cast');
  const shout=rules.get('fury-shout-gap'),active=new Set();let alive=true,missing=null;
  for(const a of packet.initialAuras??[])if(a.actorID===p.actorID&&name(a.abilityID)==='battle shout'){active.add(a.abilityID);out.coverage.shoutObserved=true;}
  function closeShout(end,restored=null){
   if(!missing)return;shout.opportunities++;
   const hits=missing.hits.filter(e=>e.time<end-200),clusters=[];let current=null;
   for(const hit of hits){if(hit.break){current=null;continue;}if(!current||targetKey(current.at(-1))!==targetKey(hit)||hit.time-current.at(-1).time>6000){current=[hit];clusters.push(current);}else current.push(hit);}
   const good=clusters.filter(c=>c.length>=5&&c.at(-1).time-c[0].time>=10000);
   if(good.length){const first=good[0][0],last=good.at(-1).at(-1),windows=good.map(c=>({start:c[0].time,end:c.at(-1).time,attacks:c.length}));shout.incidents.push({start:first.time,end:last.time,duration:last.time-first.time,activeMs:windows.reduce((n,w)=>n+w.end-w.start,0),removedAt:missing.removal.time,restoredAt:restored?.time??null,attacks:good.reduce((n,c)=>n+c.length,0),windows,trace:[trace(missing.removal),...good.flat().map(trace),...(restored?[trace(restored)]:[])]});}
   missing=null;
  }
  for(const e of events){
   if(e.target===p.actorID&&e.type==='death'){closeShout(e.time);alive=false;active.clear();missing=null;continue;}
   if(e.target===p.actorID&&e.type==='resurrect'){alive=true;active.clear();missing=null;continue;}
   if(e.target===p.actorID&&name(e.abilityID)==='battle shout'){
    out.coverage.shoutObserved=true;
    if(['applybuff','refreshbuff'].includes(e.type)){if(alive)closeShout(e.time,e);active.add(e.abilityID);}
    if(e.type==='removebuff'){active.delete(e.abilityID);if(alive&&!active.size&&!missing)missing={removal:e,hits:[]};}
   }
   if(missing&&alive&&landed(e)&&e.abilityID===1){if(boss(e.target))missing.hits.push(e);else missing.hits.push({...e,break:true});}
  }
  // A non-boss swing breaks a cluster, but is never evidence for a raid boss.
  if(missing)closeShout(fight.durationMs);
  if(options.shoutOnly){out.rules=[shout];out.complete=true;return out;}
  const full=p.buildView?.status==='complete'&&!p.buildView.unresolved?.length;
  const ranks=Object.assign({},...(p.buildView?.trees??[]).map(t=>t.ranks??{}));
  const tanking=casts.some(e=>['taunt','mocking blow','challenging shout','defensive stance','shield block'].includes(name(e.abilityID)))||(packet.initialAuras??[]).some(a=>a.actorID===p.actorID&&a.abilityID===71);
  const deaths=events.some(e=>e.type==='death'&&e.target===p.actorID);
  const firstExecute=events.find(e=>own(e)&&['cast','damage'].includes(e.type)&&name(e.abilityID)==='execute'&&(boss(e.target)||e.target==null));
  const phaseEnd=firstExecute?.time??fight.durationMs,phaseAutos=autos.filter(e=>e.time<phaseEnd),berserker=(packet.initialAuras??[]).some(a=>a.actorID===p.actorID&&a.abilityID===2458)||events.some(e=>e.time<phaseEnd&&e.target===p.actorID&&e.abilityID===2458&&e.type==='applybuff');
  const coreEligible=full&&ranks[135461]>0&&!tanking&&!deaths&&phaseEnd>=60000&&phaseAutos.length>=25&&phaseAutos.at(-1).time-phaseAutos[0].time>=45000&&berserker;
  out.coverage.coreEligible=!!coreEligible;
  if(coreEligible){
   const bt=casts.filter(e=>name(e.abilityID)==='bloodthirst'),ww=casts.filter(e=>name(e.abilityID)==='whirlwind');
   for(const [id,primary,other] of [['fury-missing-bloodthirst',bt,ww],['fury-missing-whirlwind',ww,bt]]){
    const r=rules.get(id),witness=other.filter(e=>e.time<phaseEnd);r.opportunities=1;
    if(primary.length===0&&witness.length>=6)r.incidents.push({start:phaseAutos[0].time,end:phaseAutos.at(-1).time,duration:phaseAutos.at(-1).time-phaseAutos[0].time,otherCasts:witness.length,attacks:phaseAutos.length,trace:[...witness.slice(0,3),...witness.slice(-3)].map(trace)});
   }
  }
  if(!tanking){
   out.coverage.rankEligible=true;const r=rules.get('fury-lower-rank'),highest=new Map();
   for(const e of casts){const family=ladders.find(f=>f.ids.includes(e.abilityID));if(!family)continue;const rank=family.ids.indexOf(e.abilityID)+1,old=highest.get(family.name);if(!old||rank>old.rank){highest.set(family.name,{rank,event:e});continue;}
    r.opportunities++;if(rank>=old.rank)continue;const hit=events.find(x=>own(x)&&['damage','miss'].includes(x.type)&&x.abilityID===e.abilityID&&boss(x.target)&&Math.abs(x.time-e.time)<=200);if(!hit)continue;
    r.incidents.push({start:e.time,end:e.time,duration:0,family:family.name,rank,knownRank:old.rank,trace:[trace(old.event),trace(e),...(hit===e?[]:[trace(hit)])]});
   }
  }
  out.complete=true;return out;
 }
 const analyzeBattleShout=(packet,fight,p,names={})=>analyze(packet,fight,p,names,{shoutOnly:true});
 return {VERSION,source,definitions,ladders,analyze,analyzeBattleShout};
})();
if(typeof module!=='undefined')module.exports=globalThis.FuryRules;
