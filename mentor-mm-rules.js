'use strict';
globalThis.MarksmanshipRules=(()=>{
 const VERSION='marksmanship-basic-2';
 const basicDefinitions=[
  {id:'mm-no-arcane',type:'mm-basic',label:'За бой не использован «Чародейский выстрел»',advice:'Проверить «Чародейский выстрел» на панели и в основном приоритете Method. За длинную попытку по одной цели записаны другие платные выстрелы и автоатаки, но нет ни начала, ни завершения, ни попадания этой способности. Отдельные задержки и остаток маны не оцениваются.'},
  {id:'mm-no-aimed-or-multi',type:'mm-basic',label:'За бой нет ни «Прицельного», ни «Залпа»',advice:'Проверить использование пары «Прицельный выстрел» / «Залп». Они делят кулдаун, поэтому проверяется отсутствие ОБОИХ за длинный активный бой, а не обязательное применение каждого.'},
  {id:'mm-no-sniper',type:'mm-basic',label:'Взят «Снайперский выстрел», но за бой он не использован',advice:'Проверить применение взятого «Снайперского выстрела». Нужен полный подтверждённый билд и длинная атака по одной цели с другими завершёнными кастами. Это полный пропуск за бой, не расчёт потерянных применений по кулдауну.'},
  {id:'mm-lower-rank',type:'mm-basic',label:'Использует младший ранг выстрела после старшего',advice:'Проверить ранг в макросе и на панели: старший ранг того же выстрела уже записан в этой попытке. Учитываются только выстрелы по боссу после первых 10 с; низкий ранг для первоначального пула не оценивается.'}
 ];
 const definitions=[...basicDefinitions,...(globalThis.MarksmanshipTiming?.definitions??[])];
 const ladders=[[3044,14281,14282,14283,14284,14285,14286,14287],[19434,20900,20901,20902,20903,20904]];
 function analyze(packet,fight,p,names={}){
  const out={version:VERSION,complete:false,rules:definitions.map(d=>({...d,opportunities:0,incidents:[]}))};
  if(p.className!=='Hunter'||p.specName!=='Marksmanship'||!Number.isFinite(p.actorID)||packet?.status!=='available'||!Array.isArray(packet.events))return out;
  if(packet.fightID!==undefined&&packet.fightID!==fight.id||packet.reportCode&&fight.reportCode&&packet.reportCode!==fight.reportCode||packet.endTime!==undefined&&fight.endTime!==undefined&&packet.endTime!==fight.endTime)return out;
  const labels=new Map([...(fight.masterData?.abilities??[]),...(packet.abilities??[])].map(a=>[a.gameID,a.name])),name=id=>String(names[id]?.en??labels.get(id)??'').replace(/\s*\(Rank \d+\)$/i,'').trim().toLowerCase();
  const events=packet.events.map((r,i)=>({time:r[0],type:r[1],source:r[2],target:r[3],abilityID:r[4],amount:r[5],tick:r[8]===1,instance:r[11]??null,index:i})).filter(e=>Number.isFinite(e.time)&&e.time>=0&&e.time<=fight.durationMs).sort((a,b)=>a.time-b.time||a.index-b.index),own=e=>e.source===p.actorID;
  const actors=new Map([...(fight.masterData?.actors??[]),...(packet.actors??[])].map(a=>[a.id,a])),boss=id=>actors.get(id)?.type==='NPC'&&(actors.get(id)?.subType==='Boss'||actors.get(id)?.name===fight.name),target=e=>JSON.stringify([e.target,e.instance]);
  const casts=events.filter(e=>own(e)&&e.type==='cast'),hits=events.filter(e=>own(e)&&e.type==='damage'&&!e.tick&&e.amount>0),autos=hits.filter(e=>boss(e.target)&&name(e.abilityID)==='auto shot');
  const dead=events.some(e=>e.target===p.actorID&&e.type==='death'),single=new Set(hits.filter(e=>actors.get(e.target)?.type==='NPC').map(target)).size===1;
  const used=spell=>events.some(e=>own(e)&&name(e.abilityID)===spell&&['cast','begincast','damage','miss'].includes(e.type));
  const count=spell=>casts.filter(e=>name(e.abilityID)===spell&&boss(e.target)).length;
  const eligible=!dead&&single&&fight.durationMs>=90000&&autos.length>=30&&autos.at(-1).time-autos[0].time>=60000;
  function omission(index,otherCasts){const r=out.rules[index];r.opportunities=1;r.incidents.push({start:autos[0].time,end:autos.at(-1).time,duration:autos.at(-1).time-autos[0].time,otherCasts,attacks:autos.length,evidenceKind:'mm-omission',trace:[...autos.slice(0,2),...casts.filter(e=>['aimed shot','multi-shot','arcane shot','sniper shot'].includes(name(e.abilityID))).slice(0,6),...autos.slice(-2)].sort((a,b)=>a.time-b.time)});}
  if(eligible){
   const others=count('aimed shot')+count('multi-shot');if(others>=6){out.rules[0].opportunities=1;if(!used('arcane shot'))omission(0,others);}
   const arcane=count('arcane shot');if(arcane>=8){out.rules[1].opportunities=1;if(!used('aimed shot')&&!used('multi-shot'))omission(1,arcane);}
   const full=p.buildView?.status==='complete'&&!p.buildView.unresolved?.length,ranks=Object.assign({},...(p.buildView?.trees??[]).map(t=>t.ranks??{}));
   if(full&&ranks[134462]>0&&count('aimed shot')>=8){out.rules[2].opportunities=1;if(!used('sniper shot'))omission(2,count('aimed shot'));}
  }
  const r=out.rules[3],known=new Map();for(const e of casts){const ids=ladders.find(ids=>ids.includes(e.abilityID));if(!ids)continue;const rank=ids.indexOf(e.abilityID)+1,old=known.get(ids);if(!old||rank>old.rank){known.set(ids,{rank,event:e});continue;}r.opportunities++;if(rank===old.rank||e.time<10000)continue;
   const hit=events.find(h=>own(h)&&['damage','miss'].includes(h.type)&&h.abilityID===e.abilityID&&boss(h.target)&&h.time>=e.time-200&&h.time<=e.time+2000);if(!hit)continue;
   r.incidents.push({start:e.time,end:e.time,duration:0,evidenceStart:old.event.time,family:names[e.abilityID]?.en??labels.get(e.abilityID),rank,knownRank:old.rank,trace:[old.event,e,hit]});
  }
  if(globalThis.MarksmanshipTiming){const timing=MarksmanshipTiming.analyze(packet,fight,p,names);out.rules=[...out.rules.slice(0,basicDefinitions.length),...timing.rules];}
  out.complete=true;return out;
 }
 return {VERSION,definitions,ladders,analyze};
})();
if(typeof module!=='undefined')module.exports=globalThis.MarksmanshipRules;
