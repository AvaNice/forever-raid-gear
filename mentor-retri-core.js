'use strict';
globalThis.RetriAudit=(()=>{
 const VERSION='retri-pilot-2-seals',WEEK=604800000,ANCHOR=Date.UTC(1970,0,7,4);
 const guide={title:'Method · Retribution Paladin Forever',url:'https://www.method.gg/wow-forever/class-guides/retribution-paladin/rotation-and-playstyle',patch:'1.60.1',updated:'2026-11-09'};
 const week=t=>ANCHOR+Math.floor((t-ANCHOR)/WEEK)*WEEK;
 const median=values=>{const a=values.filter(Number.isFinite).sort((a,b)=>a-b),n=a.length;return n?n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2:null;};
 const identity=p=>p.key??JSON.stringify([p.name.toLowerCase(),p.server??'']);
 const ret=p=>p.className==='Paladin'&&p.specName==='Retribution';
 function overlap(a,b){const x=new Set(a.players.map(identity)),y=new Set(b.players.map(identity));return [...x].filter(k=>y.has(k)).length/Math.max(x.size,y.size,1);}
 function uniqueFights(reports){
  const out=[];for(const r of reports)for(const original of r.fights){const f={...original,reportCode:r.code,reportTitle:r.title,masterData:r.masterData,aliases:[{code:r.code,id:original.id,title:r.title}]};
   const old=out.find(g=>g.encounterID===f.encounterID&&g.kill===f.kill&&Math.abs(g.date-f.date)<10000&&Math.abs(g.durationMs-f.durationMs)<3000&&overlap(g,f)>=.85);
   if(old)old.aliases.push(...f.aliases);else out.push(f);
  }return out.sort((a,b)=>a.date-b.date);
 }
 function ranks(p){const result={};for(const tree of p.buildView?.trees??[])for(const [id,n]of Object.entries(tree.ranks??{}))result[id]=n;return result;}
 const nodes=catalog=>catalog.flatMap(t=>(t.nodes??[]).map(n=>({...n,tree:t.name})));
 function variant(p,catalog){const r=ranks(p),has=name=>nodes(catalog).some(n=>n.name===name&&r[n.definitionID]>0);return has('Holy Shock')?'holy-shock':has('Unsealed Wrath')?'unsealed-wrath':'other';}
 function candidates(fights,fight,me,catalog){
  const all=fights.filter(f=>f.encounterID===fight.encounterID&&f.difficulty===fight.difficulty&&f.kill===fight.kill&&f.durationMs/fight.durationMs>=.65&&f.durationMs/fight.durationMs<=1.5&&week(f.date)<=week(fight.date))
   .flatMap(f=>f.players.filter(p=>ret(p)&&identity(p)!==identity(me)).map(p=>({fight:f,player:p,week:week(f.date),sameVariant:variant(p,catalog)===variant(me,catalog)})));
  if(!all.length)return {period:null,players:[],records:[]};const period=Math.max(...all.map(x=>x.week));const records=all.filter(x=>x.week===period);
  const groups=new Map();for(const x of records){const k=identity(x.player);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
  const players=[...groups.values()].map(group=>{const m=median(group.map(x=>x.player.dps));return group.sort((a,b)=>Math.abs(a.player.dps-m)-Math.abs(b.player.dps-m)||Math.abs(a.fight.durationMs-fight.durationMs)-Math.abs(b.fight.durationMs-fight.durationMs))[0];});
  return {period,players,records};
 }
 const decode=r=>({time:r[0],type:r[1],source:r[2],target:r[3],ability:r[4],amount:r[5],tick:r[8]===1,hit:r[9]});
 function intervals(packet,fight,p){
  if(packet?.status!=='available')return null;const out=[];let start=0;
  for(const e of packet.events.map(decode)){if(e.target!==p.actorID)continue;if(e.type==='death'&&start!==null){out.push([start,e.time]);start=null;}if(e.type==='resurrect'&&start===null)start=e.time;}
  if(start!==null)out.push([start,fight.durationMs]);return out.filter(([a,b])=>b>a);
 }
 function measure(packet,fight,p,spellNames={}){
  if(!packet)return null;const alive=intervals(packet,fight,p),aliveMs=alive?.reduce((s,[a,b])=>s+b-a,0)??null,labels=new Map([...(fight.masterData?.abilities??[]),...(packet.abilities??[])].map(a=>[a.gameID,a.name]));
  const name=id=>id===1?'Melee':spellNames[id]?.en??labels.get(id)??'Ability #'+id;
  const abilities=new Map(),events=packet.events.map(decode),offense=[];
  for(const e of events){if(e.source!==p.actorID)continue;const key=e.ability;if(!abilities.has(key))abilities.set(key,{id:key,name:name(key),casts:0,hits:0,crits:0,misses:0,dodges:0,parries:0,damage:0,times:[],damageTimes:[]});const row=abilities.get(key);
   if(e.type==='cast'){row.casts++;row.times.push(e.time);}if(e.type==='damage'||e.type==='miss'){row.damage+=Math.max(0,e.amount??0);row.damageTimes.push(e.time);offense.push(e.time);if([1,2,3,4,5,6,16,17].includes(e.hit))row.hits++;if([2,5,17].includes(e.hit))row.crits++;if(e.hit===0||e.type==='miss'&&!Number.isFinite(e.hit))row.misses++;if(e.hit===7)row.dodges++;if(e.hit===8)row.parries++;}
  }
  const family=regex=>[...abilities.values()].filter(a=>regex.test(a.name.replace(/\s*\(Rank \d+\)/g,'')));
  const families=Object.fromEntries([['Holy Strike',/^Holy Strike$/i],['Judgement',/^Judgement$/i],['Consecration',/^Consecration$/i],['Exorcism',/^Exorcism$/i],['Hammer of Wrath',/^Hammer of Wrath$/i],['Holy Shock',/^Holy Shock$/i]].map(([key,re])=>[key,{casts:family(re).reduce((s,a)=>s+a.casts,0),times:family(re).flatMap(a=>a.times)}]));
  const seals=new Set(),isSeal=id=>/^Seal of (Command|Righteousness|the Crusader|Wisdom|Light|Justice|Fury)(?:$| \()/i.test(name(id));let sealKnown=false;const unsealedSwings=[];
  for(const a of packet.initialAuras??[])if(a.actorID===p.actorID&&isSeal(a.abilityID)){seals.add(a.abilityID);sealKnown=true;}
  let sealObserved=sealKnown;
  for(const e of events){if(e.target===p.actorID&&isSeal(e.ability)){if(['applybuff','refreshbuff'].includes(e.type)){seals.add(e.ability);sealKnown=true;sealObserved=true;}if(e.type==='removebuff'){seals.delete(e.ability);}}
   if(sealKnown&&!seals.size&&e.source===p.actorID&&e.ability===1&&['damage','miss'].includes(e.type))unsealedSwings.push(e.time);
  }
  const totalDamage=[...abilities.values()].reduce((s,a)=>s+a.damage,0);
  return {complete:packet.status==='available',alive,aliveMs,aliveFraction:aliveMs===null?null:aliveMs/fight.durationMs,abilities:[...abilities.values()],families,totalDamage,offense:offense.sort((a,b)=>a-b),events,guide:{sealObserved,unsealedSwings},sealAudit:ret(p)?globalThis.SealRules?.analyze(packet,fight,p,spellNames)??null:null};
 }
 function gaps(metrics,fight,p,threshold=8000){
  if(metrics?.pauses)return metrics.pauses;
  if(!metrics?.complete||!metrics.alive)return [];const bossIDs=new Set((fight.masterData?.actors??[]).filter(a=>a.name===fight.name).map(a=>a.id)),out=[];
  for(const [a,b]of metrics.alive){const times=[a,...metrics.offense.filter(t=>t>a&&t<b),b];for(let i=1;i<times.length;i++){const start=times[i-1],end=times[i];if(end-start<threshold)continue;const support=metrics.events.filter(e=>e.type==='damage'&&e.source!==p.actorID&&e.amount>0&&bossIDs.has(e.target)&&e.time>start+500&&e.time<end-500).length;if(support>=3)out.push({start,end,duration:end-start,raidHits:support});}}
  return out.sort((a,b)=>b.duration-a.duration);
 }
 function talentComparison(me,top,catalog,{share=.8,minSamples=5}={}){
  const valid=(top?.players??[]).filter(p=>p.buildView?.status==='complete'&&!(p.buildView.unresolved?.length)),v=variant(me,catalog),matched=valid.filter(p=>variant(p,catalog)===v),mine=ranks(me),group=matched.length>=minSamples?matched:[],list=nodes(catalog).map(n=>{
   const picked=valid.filter(p=>(ranks(p)[n.definitionID]??0)>0).length,chosen=mine[n.definitionID]??0,distribution=group.map(p=>ranks(p)[n.definitionID]??0),expected=median(distribution),common=group.length?distribution.filter(r=>r>=Math.ceil(expected??0)).length/group.length:0;
   return {...n,mine:chosen,picked,total:valid.length,variantCount:group.length,expected:expected??null,common,missing:group.length>=minSamples&&expected>chosen&&common>=share,rare:valid.length>=10&&chosen>0&&picked===0};
  });return {list,total:valid.length,matched:matched.length,variant:v,complete:me.buildView?.status==='complete'&&!(me.buildView.unresolved?.length)};
 }
 function consumableComparison(me,top,catalog){
  const all=(top?.players??[]).filter(p=>p.consumables?.status==='available'),same=all.filter(p=>variant(p,catalog)===variant(me,catalog)),sample=same.length>=8?same:all;
  const key=e=>['food','flask'].includes(e.category)?e.category:String(e.spellID),observed=e=>e.observedBuff||e.casts>0,mine=new Set((me.consumables?.effects??[]).filter(observed).map(key)),rows=new Map();
  for(const p of sample){const seen=new Set();for(const e of p.consumables.effects??[]){if(!observed(e)||seen.has(key(e)))continue;seen.add(key(e));const r=rows.get(key(e))??{key:key(e),name:e.category==='food'?'Well Fed':e.category==='flask'?'Flask':e.name,spellID:e.spellID,itemID:e.itemID,category:e.category,count:0,casts:[]};r.count++;if(p.consumables.castsAvailable)r.casts.push(e.casts??0);rows.set(r.key,r);}}
  const available=me.consumables?.status==='available';return {available,total:sample.length,sameVariant:same.length>=8,list:[...rows.values()].map(r=>({...r,share:r.count/sample.length,mine:mine.has(r.key),medianCasts:median(r.casts),missing:available&&sample.length>=8&&r.count/sample.length>=.6&&!mine.has(r.key)&&(r.category!=='potion'||me.consumables.castsAvailable)}))};
 }
 function audit({fight,player,metrics,references=[],talents,chemistry,gapMs=8000}){
  const findings=[],add=(id,title,body,evidence=[],kind='review')=>findings.push({id,title,body,evidence,kind});
  if(metrics?.complete&&metrics.aliveFraction<.9&&(fight.kill||(fight.deaths??[]).some(d=>d.actorID===player.actorID&&d.status==='review')))add('survival','Сначала разобрать потерю времени из-за смерти',`Персонаж был жив ${Math.round(metrics.aliveFraction*100)}% боя. Частоту способностей сравниваем отдельно от этой потери.`,(fight.deaths??[]).filter(d=>d.actorID===player.actorID).map(d=>({start:d.timeMs,end:d.timeMs,label:d.ability??'Смерть'})),'fact');
  const pauses=gaps(metrics,fight,player,gapMs);if(pauses.length)add('damage-gaps','Проверить паузы в нанесении урона',`Найдено ${pauses.length} интервалов длиннее ${gapMs/1000} с: персонаж жив, другие игроки продолжают наносить урон этому боссу. Причина движения, ресурсы и назначение по этим событиям не определены.`,pauses.slice(0,8).map(g=>({...g,label:`${(g.duration/1000).toFixed(1)} с · ${g.raidHits} попаданий рейда`})));
  if(globalThis.SealRules)findings.push(...SealRules.findings(metrics?.sealAudit));
  if(metrics?.complete&&metrics.aliveMs>0)for(const key of ['Holy Strike','Judgement','Consecration']){
   const samples=references.filter(r=>r.metrics?.complete&&r.metrics.aliveMs>0&&r.sameVariant).map(r=>({name:r.player.name,rate:r.metrics.families[key].casts*60000/r.metrics.aliveMs}));const baseline=median(samples.map(s=>s.rate)),mine=metrics.families[key].casts*60000/metrics.aliveMs;
   if(samples.length&&baseline>=1&&mine<baseline*.75)add('casts-'+key,`${key}: сравнить частоту применения`,`У игрока ${mine.toFixed(1)} применения/мин живого времени; медиана ${samples.length} других игроков гильдии — ${baseline.toFixed(1)}. Это отличие частоты, а не доказанная ошибка приоритета. Проверить паузы, ману и задачи на боссе.`,samples.map(s=>({label:s.name+' · '+s.rate.toFixed(1)+'/мин'})));
  }
  if(talents?.complete){for(const t of talents.list.filter(t=>t.rare))add('talent-rare-'+t.definitionID,`Редкий выбор: ${t.name}`,`Вложено ${t.mine}/${t.maxPoints}; талант отсутствует у ${t.total} из ${t.total} игроков топ-20 на этом боссе. Сравнить альтернативы и обоснование выбора.`,[], 'talent');for(const t of talents.list.filter(t=>t.missing))add('talent-missing-'+t.definitionID,`Сравнить вложения: ${t.name}`,`У игрока ${t.mine}/${t.maxPoints}; типичное значение в сходном варианте билда — ${Math.ceil(t.expected)}. Доступно ${t.variantCount} сопоставимых билдов топ-20.`,[],'talent');}
  if(chemistry?.available)for(const e of chemistry.list.filter(e=>e.missing))add('consume-'+e.key,`Сравнить усиление: ${e.name}`,`Эффект замечен у ${e.count} из ${chemistry.total} игроков топ-20; у игрока он не записан. ${e.category==='potion'?'Возможен осознанный выбор другого зелья ради маны или выживания.':'Проверить совместимость и альтернативы среди уже использованных усилений.'}`,[],'consumable');
  return {version:VERSION,findings,pauses,coverage:{events:metrics?.complete??false,talents:talents?.complete??false,referencePlayers:references.length},limitations:['Уровень маны и доступность способностей не восстановлены: правило «нужно было нажать прямо сейчас» отключено.','Характеристики и точный потерянный DPS не рассчитываются.','Пауза в уроне не доказывает простой: движение и задача по механике требуют проверки.']};
 }
 function aggregate(records){
  const groups=new Map();for(const record of records)for(const finding of record.result?.findings??[]){let g=groups.get(finding.id);if(!g){g={id:finding.id,title:finding.title,kind:finding.kind,examples:[],checked:0};groups.set(finding.id,g);}g.examples.push({record,finding});}
  for(const g of groups.values()){
   const eligible=r=>{if(g.id.startsWith('seal-'))return r.metrics?.sealAudit?.rules.some(x=>'seal-'+x.id===g.id&&x.enabled&&x.opportunities>0);if(g.id.startsWith('consume-'))return r.chemistry?.available&&r.chemistry.total>=8;if(g.id.startsWith('guide-'))return r.metrics?.complete&&r.metrics.guide?.sealObserved;if(g.id.startsWith('talent-rare-'))return r.talents?.complete&&r.talents.total>=10;if(g.id.startsWith('talent-missing-')){const t=r.talents?.list.find(t=>String(t.definitionID)===g.id.split('-').at(-1));return r.talents?.complete&&t?.variantCount>=5;}if(g.id.startsWith('casts-'))return r.metrics?.complete&&r.references?.some(x=>x.sameVariant&&x.metrics?.complete);return r.metrics?.complete;};
   g.checked=records.filter(eligible).length;g.count=g.examples.length;g.occurrences=g.examples.reduce((n,e)=>n+(e.finding.occurrences??1),0);g.opportunities=g.id.startsWith('seal-')?records.reduce((n,r)=>n+(r.metrics?.sealAudit?.rules.find(x=>'seal-'+x.id===g.id)?.opportunities??0),0):null;g.recurring=g.id.startsWith('seal-')?g.occurrences>=3&&g.count>=2:g.count>1;g.bosses=[...new Set(g.examples.map(e=>e.record.fight.name))];
   g.examples.sort((a,b)=>(b.finding.evidence?.[0]?.duration??0)-(a.finding.evidence?.[0]?.duration??0)||b.record.fight.date-a.record.fight.date);
  }
  return [...groups.values()].sort((a,b)=>Number(b.recurring)-Number(a.recurring)||b.count-a.count||a.id.localeCompare(b.id));
 }
 return {VERSION,guide,WEEK,week,median,identity,ret,overlap,uniqueFights,ranks,variant,candidates,measure,gaps,talentComparison,consumableComparison,audit,aggregate};
})();
if(typeof module!=='undefined')module.exports=globalThis.RetriAudit;
