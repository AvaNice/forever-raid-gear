'use strict';
globalThis.GuildBattle=(()=>{
 const itemLink=(item,html,attrs='')=>typeof ItemLinks!=='undefined'?ItemLinks.render(item,html,attrs):`<span ${attrs}>${html}</span>`;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=(n,d=0)=>Number.isFinite(n)?n.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:d}):'—';
 const time=n=>`${Math.floor(n/60000)}:${String(Math.floor(n/1000)%60).padStart(2,'0')}`;
 function remainingHealth(f,{compact=false,valueOnly=false}={}){
  if(f.kill||!Number.isFinite(f.bossPercentage)||f.bossPercentage<0||f.bossPercentage>100)return '';
  const value=num(f.bossPercentage,1)+'%';
  if(valueOnly)return value;
  return compact?' ('+value+' HP)':' · осталось '+value+' босса';
 }
 const healer=p=>['Paladin:Holy','Priest:Holy','Priest:Discipline','Shaman:Restoration','Druid:Restoration'].includes(p.className+':'+p.specName);
 const parse=p=>{const record=p.parses?.Today?.[healer(p)?'hps':'dps'];return record?.compare==='Parses'&&record.version===6&&record.timeframe==='Today'?record.value:undefined;};
 // All eight two-hour flask effects from the Forever client consumable catalog.
 const flaskBuffs=new Set([17626,17627,17628,17629,1293740,1293741,1293742,1293743]);
 const hasFlask=p=>p.consumables?.status==='available'&&(p.consumables.effects??[]).some(e=>e.observedBuff&&flaskBuffs.has(Number(e.spellID)));
 const statuses={'raid-loss':'После потерь рейда',review:'Ранняя смерть',group:'Групповая смерть',wipe:'Финал вайпа',short:'Короткая попытка',late:'В конце боя',incomplete:'Неполные события'};
 const source=f=>/^[a-zA-Z0-9]+$/.test(f.reportCode)?`https://forever.warcraftlogs.com/reports/${f.reportCode}#fight=${Number(f.id)}`:'#';
 function summary(f){const known=key=>f.players.map(p=>p[key]).filter(Number.isFinite),sum=key=>{const values=known(key);return values.length?values.reduce((a,b)=>a+b,0):null;},levels=known('itemLevel');return {players:f.players.length,dps:sum('dps'),hps:sum('hps'),itemLevel:levels.length?levels.reduce((a,b)=>a+b,0)/levels.length:null,levelCount:levels.length,chemistry:f.players.filter(p=>p.consumables?.status==='available').length,flasks:f.players.filter(hasFlask).length,flaskMissing:f.players.filter(p=>p.consumables?.status==='available'&&!hasFlask(p)).map(p=>p.name),flaskUnknown:f.players.filter(p=>p.consumables?.status!=='available').length,deaths:f.deathsComplete?f.deaths.length:null,early:f.deathsComplete?f.players.filter(p=>f.deaths.some(d=>d.actorID===p.actorID&&d.status==='review')).length:null};}
 function sortedPlayers(f,field='dps',direction='desc'){
  const value=p=>field==='flask'?p.consumables?.status==='available'?Number(hasFlask(p)):null:field==='parse'?parse(p):field==='deaths'?f.deathsComplete?f.deaths.filter(d=>d.actorID===p.actorID).length:null:field==='name'?p.name:p[field];
  return f.players.map((p,index)=>({...p,index})).sort((a,b)=>{const x=value(a),y=value(b);if(field==='name')return direction==='asc'?String(x).localeCompare(String(y)):String(y).localeCompare(String(x));if(!Number.isFinite(x))return Number.isFinite(y)?1:0;if(!Number.isFinite(y))return -1;return direction==='asc'?x-y:y-x;});
 }

 function mechanicLink(f,episode){
  if(!/^[a-zA-Z0-9]+$/.test(f.reportCode??''))return '#';
  const start=Math.max(f.startTime,f.startTime+episode.timeMs-3000),end=Math.min(f.endTime,f.startTime+Math.max(episode.endMs??episode.timeMs,episode.timeMs)+3000);
  return 'https://forever.warcraftlogs.com/reports/'+f.reportCode+'#fight='+Number(f.id)+'&type='+(episode.kind==='dispel'?['missed-confirmed','expired-no-dispel','died-with-effect'].includes(episode.dispelOutcome)?'debuffs':'dispels':'damage-taken')+'&start='+Math.floor(start)+'&end='+Math.ceil(end);
 }
 function mechanics(f,actorID=null){
  const current=globalThis.GuildMechanicPolicy?.review(f)??f.mechanicReview,r=current?.version===2?current:null,who=id=>f.players.find(p=>p.actorID===id)?.name??(id?'#'+id:'—'),seconds=ms=>num(ms/1000,1)+' сек.',stamp=ms=>time(ms)+(ms%1000?'.'+Math.floor(ms%1000/100):''),guide=r?.guide&&/^https:\/\//.test(r.guide)?'<a href="'+esc(r.guide)+'" target="_blank" rel="noopener">Гайд ↗</a>':'';
  if(!r)return '<section class="mechanic-review"><h3>Разбор механик</h3><p class="description">'+(f.mechanicsError?'События механик не получены. Повтор запланирован.':'События механик загружаются.')+'</p></section>';
  if(r.status!=='available')return '<section class="mechanic-review"><h3>Разбор механик</h3><p class="description">Правила этого босса ещё не проверены.</p></section>';
  const relevant=e=>actorID===null||e.carrierActorID===actorID||e.dispellerID===actorID||e.candidates?.includes(actorID)||e.victims?.some(p=>p.actorID===actorID),episodes=r.episodes.filter(e=>relevant(e)&&(actorID===null||globalThis.GuildMechanicPolicy?.countsForPlayer(f,e,actorID)!==false)),effects=r.dispels.filter(relevant),labels={'target-limit':'Лишние цели механики',dispel:'Долгий дебафф',spill:'Проверить вынос',damage:'Попадание механики'},contexts={'wipe-end':'Финал вайпа','raid-loss':'После потерь рейда'},ends={dispel:'Диспел',removed:'Снят без события диспела',death:'Смерть', 'fight-end':'До конца лога'};
  return '<section class="mechanic-review"><div class="section-heading"><h3>Разбор механик</h3>'+guide+'</div>'+(r.note?'<p class="description">'+esc(r.note)+'</p>':'')+(!r.rules.length?'<p class="description">Нет подтверждённых правил диспела или выноса для этого боя.</p>':!episodes.length?'<p class="description">Эпизодов по настроенным правилам не найдено.</p>':'')+episodes.map(e=>'<details class="mechanic-episode '+(e.context?'mechanic-context':'')+'"><summary><time>'+stamp(e.timeMs)+'</time><strong>'+(e.kind==='target-limit'?'Лишние цели механики':e.dispelOutcome==='missed-confirmed'?'Пропущен обязательный диспел':e.dispelOutcome==='expired-no-dispel'?'Эффект закончился без диспела':e.spacing?'Проверить дистанцию':labels[e.kind])+' · '+esc(e.mechanic)+'</strong><span>'+num(e.totalDamage)+' урона · '+e.victims.length+' пострадавших'+(e.context?' · '+contexts[e.context]:'')+'</span></summary><div class="mechanic-evidence">'+dispelEvidence(f,e)+targetLimitEvidence(e)+(e.spacing?.yards?'<p class="description">Радиус эффекта по гайду: '+Number(e.spacing.yards)+' ярд.</p>':'')+(e.carrierActorID?'<p>Носитель эффекта: <strong>'+esc(who(e.carrierActorID))+'</strong></p>':e.candidates?.length?'<p>Несколько носителей: '+e.candidates.map(id=>esc(who(id))).join(', ')+'</p>':'')+(e.kind==='spill'?'<p class="description">'+(e.confidence==='source'?'Источник урона указан в логе.':e.confidence==='time-linked'?'Связь с носителем установлена по времени эффекта; положение игрока не подтверждено.':'Связь с конкретным носителем не установлена.')+'</p>':'')+(e.kind==='damage'?'<p class="description">Зафиксированы попадания; виновник по этим событиям не определяется.</p>':'')+(e.kind==='dispel'?'<p>Длительность: '+seconds(e.delayMs)+' · порог разбора: '+seconds(e.thresholdMs)+' · '+ends[e.endReason]+'</p>'+(e.dispellerID?'<p>Диспелил: '+esc(who(e.dispellerID))+' · '+stamp(e.endMs)+'</p>':'')+(e.mode==='move-first'?'<p class="description">По гайду перед снятием нужно выйти из группы.</p>':''):'')+(e.victims.length?'<table class="battle-table"><thead><tr><th>Пострадавший</th><th>Урон по логу</th><th>Попадания</th></tr></thead><tbody>'+e.victims.map(v=>'<tr><td>'+esc(who(v.actorID))+'</td><td>'+num(v.damage)+(Number.isFinite(v.bleedDamage)?'<small>Кровотечение: '+num(v.bleedDamage)+'</small>':'')+'</td><td>'+num(v.hits)+'</td></tr>').join('')+'</tbody></table>':'<p class="description">Урон от отслеживаемого эффекта не зарегистрирован.</p>')+'<p><a href="'+esc(mechanicLink(f,e))+'" target="_blank" rel="noopener">Открыть эпизод в логе ↗</a></p></div></details>').join('')+targetApplications(f,actorID===null?r:{...r,targetChecks:r.targetChecks?.filter(e=>e.victims.some(v=>v.actorID===actorID))})+(effects.length?'<details class="mechanic-dispels"><summary>Длительность эффектов и диспелы · '+effects.length+'</summary><div class="battle-table-scroll"><table class="battle-table"><thead><tr><th>Время</th><th>Эффект</th><th>Игрок</th><th>Длительность</th><th>Снятие</th><th>Диспелил</th></tr></thead><tbody>'+effects.map(e=>'<tr><td><a href="'+esc(mechanicLink(f,e))+'" target="_blank" rel="noopener">'+stamp(e.timeMs)+'</a></td><td>'+esc(e.mechanic)+'</td><td>'+esc(who(e.carrierActorID))+'</td><td>'+(e.endReason==='fight-end'?'≥ ':'')+seconds(e.delayMs)+'</td><td>'+ends[e.endReason]+'</td><td>'+esc(who(e.dispellerID))+'</td></tr>').join('')+'</tbody></table></div></details>':'')+(r.rules.length?'<details class="mechanic-rules"><summary>Проверяемые механики · '+r.rules.length+'</summary><p class="description">Пороги задержки служат для отбора эпизодов, а не для назначения виновного.</p>'+r.rules.map(rule=>'<p>'+esc(rule.name)+(rule.thresholdMs?' · порог разбора '+seconds(rule.thresholdMs):'')+(rule.deadlineMs?' · предел эффекта по гайду '+seconds(rule.deadlineMs):'')+(rule.observed===false?' · эффект не встретился в логе':'')+'</p>').join('')+'</details>':'')+'</section>';
 }


 function dispelEvidence(f,e,{expandCandidates=false}={}){
  if(!e.dispelOutcome)return '';
  const types={curse:'Проклятие',magic:'Магия',disease:'Болезнь',poison:'Яд'},outcomes={'missed-confirmed':'Пропуск подтверждён последствием в логе','expired-no-dispel':'Эффект закончился без зарегистрированного диспела','died-with-effect':'Персонаж умер с активным эффектом','removed-no-dispel':'Эффект снят без события диспела',dispelled:'Снято диспелом',incomplete:'Конец боя: результат неизвестен'},availability={'alive-during-window':'Был жив в окне снятия','dead-entire-window':'Был мёртв всё окно','unknown':'Данные о доступности неполные'},who=id=>f.players.find(p=>p.actorID===id)?.name??'#'+id;
  return '<p><strong>'+esc(outcomes[e.dispelOutcome]??e.dispelOutcome)+'</strong>'+(e.dispelType?' · '+types[e.dispelType]:'')+'</p>'+(e.failureAbilityID?'<p>Зафиксировано последствие: '+(e.failureAbilityID===1289434?'Контроль разума':'эффект #'+Number(e.failureAbilityID))+'</p>':'')+(e.death?'<p>Смерть: '+time(e.death.timeMs)+(e.death.ability?' · '+esc(e.death.ability):'')+'</p>':'')+(e.eligibleDispellers?.length?'<details class="dispel-candidates" '+(expandCandidates?'open':'')+'><summary>Подходящее классовое снятие · '+e.eligibleDispellers.length+'</summary><table class="battle-table"><thead><tr><th>Игрок</th><th>Класс / снятие</th><th>Доступность</th></tr></thead><tbody>'+e.eligibleDispellers.map(p=>'<tr><td>'+esc(who(p.actorID))+'</td><td>'+esc(p.className)+' · '+(p.spells.length?p.spells.map(esc).join(', '):'Снятие зафиксировано в логе')+'</td><td>'+availability[p.status]+'</td></tr>').join('')+'</tbody></table><p class="description">Совместимость по классу; изучение способности, дистанция, видимость, мана и контроль не подтверждены. Список не назначает ответственного.</p></details>':e.dispelType?'<p class="description">В составе нет подходящего классового снятия для этого типа эффекта.</p>':'');
 }
 function targetLimitEvidence(e){return e.kind!=='target-limit'?'':'<p><strong>Задето игроков: '+e.actualTargets+' · допустимо: '+e.allowedTargets+' · лишних целей: '+e.extraTargets+'</strong></p><p>Прямой урон: '+num(e.directDamage)+' · кровотечение: '+num(e.bleedDamage)+'</p>';}
 function targetApplications(f,r){
  const who=id=>f.players.find(p=>p.actorID===id)?.name??'#'+id;
  return !r.targetChecks?.length?'':'<details class="mechanic-rules"><summary>Применения с ограничением целей · '+r.targetChecks.length+'</summary><div class="battle-table-scroll"><table class="battle-table"><thead><tr><th>Время / механика</th><th>Задето / допустимо</th><th>Цели</th><th>Прямой урон</th><th>Кровотечение</th><th>Результат</th></tr></thead><tbody>'+r.targetChecks.map(e=>'<tr><td><a href="'+esc(mechanicLink(f,e))+'" target="_blank" rel="noopener">'+time(e.timeMs)+' · '+esc(e.mechanic)+'</a></td><td>'+e.actualTargets+' / '+e.allowedTargets+'</td><td>'+e.victims.map(v=>esc(who(v.actorID))).join(', ')+'</td><td>'+num(e.directDamage)+'</td><td>'+num(e.bleedDamage)+'</td><td>'+(e.extraTargets?'Лишние цели: '+e.extraTargets:e.actualTargets===1?'Одна цель':'Нет попаданий')+'</td></tr>').join('')+'</tbody></table></div></details>';
 }
 function targetRows(f,ids=null,sort='damage',direction='desc'){
  const targets=(f.targetDamage?.targets??[]).filter(t=>ids===null||ids.includes(t.id)),ready=targets.every(t=>Array.isArray(t.players)),totals=new Map();
  for(const t of targets)for(const p of t.players??[])totals.set(p.actorID,(totals.get(p.actorID)??0)+p.total);
  return f.players.map((p,index)=>({...p,index,damage:ready?(totals.get(p.actorID)??0):null,targetDps:ready&&f.durationMs>0?(totals.get(p.actorID)??0)*1000/f.durationMs:null})).sort((a,b)=>sort==='name'?(direction==='asc'?1:-1)*a.name.localeCompare(b.name):(direction==='asc'?1:-1)*((a.damage??0)-(b.damage??0)));
 }
 function targetPanel(f,ids=null,sort='damage',direction='desc'){
  const targets=f.targetDamage?.targets??[];
  if(!f.targetDamage)return '<section class="battle-targets"><h3>Урон по целям</h3><p class="description">Данные по целям загружаются.</p></section>';
  const selected=ids===null?targets.map(t=>t.id):ids.filter(id=>targets.some(t=>t.id===id)),ready=targets.filter(t=>selected.includes(t.id)).every(t=>Array.isArray(t.players)),rows=targetRows(f,selected,sort,direction),total=rows.reduce((n,p)=>n+(p.damage??0),0);
  return '<section class="battle-targets"><h3>Урон по целям</h3><div class="battle-target-actions"><button data-target-action="all">Выбрать все цели</button><button data-target-action="none">Снять все цели</button>'+(targets.some(t=>/totem|тотем/i.test(t.name))?'<button data-target-action="totems">Все тотемы</button>':'')+'</div><div class="battle-target-options">'+targets.map(t=>'<label><input type="checkbox" data-damage-target="'+t.id+'" '+(selected.includes(t.id)?'checked':'')+'>'+esc(t.name)+'</label>').join('')+'</div>'+(!selected.length?'<p class="description">Выбери цели для сравнения урона.</p>':!ready?'<p class="description">Данные по выбранным целям загружаются.</p>':'<div class="battle-table-scroll"><table class="battle-table guild-output-table"><thead><tr><th><button data-target-sort="name">Игрок</button></th><th><button data-target-sort="damage">Урон'+(sort==='damage'?(direction==='asc'?' ↑':' ↓'):'')+'</button></th><th>DPS</th><th>Доля урона</th></tr></thead><tbody>'+rows.map(p=>'<tr data-class="'+esc(p.className)+'"><th scope="row">'+playerIdentity(f,p)+'</th><td>'+num(p.damage)+'</td><td>'+num(p.targetDps,1)+'</td><td>'+num(total?p.damage/total*100:0,1)+'%</td></tr>').join('')+'</tbody></table></div>')+'</section>';
 }
 function deathGroups(f){const groups=[],used=new Set();for(const d of [...f.deaths].sort((a,b)=>a.timeMs-b.timeMs)){if(used.has(d))continue;const rows=['group','wipe'].includes(d.status)?f.deaths.filter(e=>!used.has(e)&&e.status===d.status&&e.timeMs>=d.timeMs&&e.timeMs<=d.timeMs+8000&&(d.status==='wipe'||e.abilityID===d.abilityID)):[d];rows.forEach(e=>used.add(e));groups.push({timeMs:d.timeMs,status:d.status,ability:d.ability,rows});}return groups;}
 function consumes(p,during){
  if(p.consumables?.status!=='available')return '<span class="battle-unknown">Нет данных</span>';
  const effects=new Map((p.consumables.effects??[]).filter(e=>during?e.casts>0:e.observedBuff&&(e.activeAtStart||flaskBuffs.has(Number(e.spellID))&&!(e.casts>0))).map(e=>[e.spellID,e]));
  if(!effects.size)return '—';
  return `<div class="battle-consumes">${[...effects.values()].map(e=>{
   const icon=globalThis.ConsumeView?.consumableIconURL(e);
   const image=icon?`<img src="${esc(icon)}" alt="${esc(e.name)}" loading="lazy">`:'✦';
   const count=during?`<small>×${Number(e.casts)}</small>`:'';
   const label=esc(e.name)+(during?' ×'+Number(e.casts):'');
   return itemLink(e,`<span class="item-icon q-unknown">${image}</span>${count}`,`class="battle-consume" tabindex="0" title="${label}"`);
  }).join('')}</div>`;
 }
 const raidPlayerKey=p=>p.key??JSON.stringify([p.name?.toLocaleLowerCase(),p.server?.toLocaleLowerCase()]);
 function raidModel(fights){
  const unique=[...new Map(fights.map(f=>[f.reportCode+':'+f.id,f])).values()],players=new Map();
  for(const f of unique)for(const p of f.players){
   const key=raidPlayerKey(p),row=players.get(key)??{key,name:p.name,server:p.server,cases:[]};players.set(key,row);
   row.cases.push({fight:f,player:p,parse:f.kill?parse(p):undefined});
  }
  const rows=[...players.values()].map(row=>{
   const amount=(c,field)=>{if(Number.isFinite(c.player[field]))return c.player[field]*c.fight.durationMs/1000;const targets=c.fight.targetDamage?.targets;if(field==='dps'&&c.fight.targetDamage?.status==='available'&&targets?.length&&targets.every(t=>Array.isArray(t.players)))return targets.reduce((n,t)=>n+t.players.filter(p=>p.actorID===c.player.actorID).reduce((a,p)=>a+p.total,0),0);return null;};const weighted=field=>{const cases=row.cases.filter(c=>Number.isFinite(amount(c,field))&&c.fight.durationMs>0),seconds=cases.reduce((n,c)=>n+c.fight.durationMs/1000,0),total=cases.reduce((n,c)=>n+amount(c,field),0);return {total:cases.length===row.cases.length&&cases.length?total:null,rate:cases.length===row.cases.length&&seconds?total/seconds:null};},damage=weighted('dps'),healing=weighted('hps'),parses=row.cases.map(c=>c.parse).filter(Number.isFinite),levels=row.cases.map(c=>c.player.itemLevel).filter(Number.isFinite),complete=row.cases.every(c=>c.fight.deathsComplete);
   const chemistry=row.cases.filter(c=>c.player.consumables?.status==='available'),effects=new Map();for(const c of chemistry)for(const e of c.player.consumables.effects??[]){const old=effects.get(e.spellID);effects.set(e.spellID,{...e,observedBuff:!!e.observedBuff||!!old?.observedBuff,activeAtStart:!!e.activeAtStart||!!old?.activeAtStart,casts:(e.casts??0)+(old?.casts??0)});}
   return {...row,consumables:{status:chemistry.length?'available':'missing',effects:[...effects.values()]},chemistryCount:chemistry.length,flaskCount:chemistry.filter(c=>hasFlask(c.player)).length,specs:[...new Set(row.cases.map(c=>c.player.specName).filter(Boolean))],attempts:row.cases.length,kills:row.cases.filter(c=>c.fight.kill).length,damage:damage.total,dps:damage.rate,hps:healing.rate,parse:parses.length?parses.reduce((a,b)=>a+b,0)/parses.length:null,parseCount:parses.length,itemLevel:levels.length?levels.reduce((a,b)=>a+b,0)/levels.length:null,deaths:complete?row.cases.reduce((n,c)=>n+(c.fight.deaths??[]).filter(d=>d.actorID===c.player.actorID).length,0):null,early:complete?row.cases.reduce((n,c)=>n+(c.fight.deaths??[]).filter(d=>d.actorID===c.player.actorID&&d.status==='review').length,0):null};
  });
  const values=rows.map(p=>p.damage).filter(Number.isFinite);
  return {fights:unique,rows,kills:unique.filter(f=>f.kill).length,durationMs:unique.reduce((n,f)=>n+f.durationMs,0),damage:values.length&&values.length===rows.length?values.reduce((a,b)=>a+b,0):null,deaths:unique.every(f=>f.deathsComplete)?unique.reduce((n,f)=>n+(f.deaths??[]).length,0):null};
 }
 function classIconURL(name){
  return ['Warrior','Hunter','Paladin','Druid','Rogue','Mage','Shaman','Priest','Warlock'].includes(name)?
   `https://wow.zamimg.com/images/wow/icons/large/classicon_${name.toLowerCase()}.jpg`:'';
 }
 function classIcon(name){
  const url=classIconURL(name);
  return url?`<img class="guild-class-icon" alt="" width="28" height="28" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${url}">`:'';
 }
 function playerHistoryURL(f,p){
  const week=Number.isFinite(f.date)?globalThis.GuildLockouts?.id(f.date):undefined;
  return p.name&&globalThis.GuildMechanicView?.playerURL(f,p,week);
 }
 function playerIdentity(f,p){
  const name=classIcon(p.className)+`<span>${esc(p.name)}</span>`;
  const href=playerHistoryURL(f,p);
  return href?`<a class="battle-identity" href="${esc(href)}">${name}</a>`:name;
 }
 function fightDispels(f,packet){
  if(packet?.status!=='available'||!Array.isArray(packet.events))return null;
  const counts=new Map(f.players.map(player=>[player.actorID,0]));
  for(const [time,type,source] of packet.events){
   if(type==='dispel'&&Number.isFinite(time)&&time>=0&&time<=f.durationMs&&counts.has(source))counts.set(source,counts.get(source)+1);
  }
  return counts;
 }
 const dispelRequests=new Map();
 function loadDispels(f,cache){
  if(!f.timeline?.file||!globalThis.BattleTimeline)return Promise.resolve(null);
  const key=JSON.stringify([f.reportCode,f.id,f.endTime,f.timeline.updatedAt??f.timeline.eventCount]);
  if(!dispelRequests.has(key)){
   const request=BattleTimeline.load(f,{cache}).then(packet=>fightDispels(f,packet)).catch(()=>null).then(counts=>{
    if(!counts)dispelRequests.delete(key);
    return counts;
   });
   dispelRequests.set(key,request);
  }
  return dispelRequests.get(key);
 }
 function mountDispels(root,fights,direction){
  const cells=[...(root?.querySelectorAll('[data-raid-dispels]')??[])];
  if(!cells.length||!fights.length)return;
  const table=cells[0].closest?.('table')??root;
  const totals=new Map(cells.map(cell=>[cell.dataset.raidDispels,{value:0,complete:true}]));
  let next=0;
  async function loadNext(){
   while(table.isConnected!==false&&next<fights.length){
    const fight=fights[next++],counts=await loadDispels(fight,fights.length===1);
    for(const player of fight.players){
     const row=totals.get(raidPlayerKey(player));
     if(!row)continue;
     if(counts)row.value+=counts.get(player.actorID)??0;
     else row.complete=false;
    }
   }
  }
  function load(){
   const workers=Array.from({length:Math.min(3,fights.length)},loadNext);
   return Promise.all(workers).then(()=>{
    if(table.isConnected===false)return;
    for(const cell of cells){
     const row=totals.get(cell.dataset.raidDispels);
     cell.textContent=num(row.complete?row.value:null);
    }
    if(direction){
     const ordered=[...cells].sort((a,b)=>{
      const x=totals.get(a.dataset.raidDispels),y=totals.get(b.dataset.raidDispels);
      if(x.complete!==y.complete)return Number(y.complete)-Number(x.complete);
      return x.complete?(direction==='asc'?x.value-y.value:y.value-x.value):0;
     });
     table.tBodies[0].append(...ordered.map(cell=>cell.parentElement));
    }
   });
  }
  if(typeof IntersectionObserver==='undefined')return load();
  const observer=new IntersectionObserver(entries=>{
   if(table.isConnected===false){observer.disconnect();return;}
   if(!entries.some(entry=>entry.isIntersecting))return;
   observer.disconnect();load();
  },{rootMargin:'200px'});
  observer.observe(table);
 }
 const dispelsCell=player=>`<td data-raid-dispels="${esc(raidPlayerKey(player))}">—</td>`;
 function rateColumns(rows){
  const max=field=>rows.reduce((n,p)=>Number.isFinite(p[field])?Math.max(n,p[field]):n,0);
  const ceiling={dps:max('dps'),hps:max('hps')};
  return p=>['dps','hps'].map(field=>{
   const value=p[field],percent=ceiling[field]&&Number.isFinite(value)?100*Math.max(0,value)/ceiling[field]:0;
   return `<td class="guild-fight-rate">${num(value)}<span class="guild-output-track" aria-hidden="true"><i style="width:${percent.toFixed(2)}%"></i></span></td>`;
  }).join('');
 }
 function raidSummary(fights,{sort='damage',direction='desc',specName=v=>v,lockout='all',fightParams={}}={}){
  const m=raidModel(fights),rows=[...m.rows].sort((a,b)=>{if(sort==='name')return (direction==='asc'?1:-1)*String(a.name).localeCompare(String(b.name));const x=a[sort],y=b[sort];if(!Number.isFinite(x))return Number.isFinite(y)?1:0;if(!Number.isFinite(y))return -1;return (direction==='asc'?1:-1)*(x-y);});
  const rates=rateColumns(rows);
  const th=(field,label)=>`<th scope="col" aria-sort="${sort===field?direction==='asc'?'ascending':'descending':'none'}"><button data-raid-performance-sort="${field}">${label}${sort===field?direction==='asc'?' ↑':' ↓':''}</button></th>`;
  const profile=p=>{
   const latest=p.cases.reduce((a,b)=>b.fight.date>a.fight.date?b:a);
   return playerIdentity(latest.fight,latest.player);
  };
  return `<section class="raid-performance battle-detail"><h2>Результаты рейда</h2><div class="battle-summary"><span>Попытки<strong>${m.fights.length}</strong></span><span>Убийства<strong>${m.kills}</strong></span><span>Урон<strong>${num(m.damage)}</strong></span><span>Время в бою<strong>${time(m.durationMs)}</strong></span><span>Смерти<strong>${num(m.deaths)}</strong></span></div><p class="description">DPS и HPS — с учётом времени участия в боях. Parse — средний по убийствам: HPS для лекарей, DPS для остальных.</p>${rows.length?`<div class="battle-table-scroll"><table class="battle-table raid-performance-table guild-output-table guild-fight-roster-table"><thead><tr>${th('name','Игрок')}${th('attempts','Бои')}${th('damage','Урон')}${th('dps','DPS')}${th('hps','HPS')}${th('parse','Средний Parse %')}${th('itemLevel','ilvl')}${th('deaths','Смерти')}${th('early','Ранние смерти')}${th('dispels','Диспелы')}</tr></thead><tbody>${rows.map(p=>`<tr data-class="${esc(p.cases[0].player.className)}"><th scope="row">${profile(p)}<small>${p.specs.map(v=>esc(specName(v))).join(', ')}</small></th><td>${p.attempts}</td><td>${num(p.damage)}</td>${rates(p)}<td title="${p.parseCount} из ${p.kills} убийств с Parse">${num(p.parse,1)}${Number.isFinite(p.parse)?'%':''}</td><td>${num(p.itemLevel,1)}</td><td>${num(p.deaths)}</td><td>${num(p.early)}</td>${dispelsCell(p)}</tr>`).join('')}</tbody></table></div><details class="raid-performance-attempts"><summary>Результаты по отдельным боям</summary><div class="battle-table-scroll"><table class="battle-table"><thead><tr><th>Босс / бой</th><th>Результат</th><th>Длительность</th><th>DPS рейда</th><th>HPS рейда</th><th>Смерти</th><th></th></tr></thead><tbody>${m.fights.map((f,i)=>{const s=summary(f);return `<tr><td>${i+1} · ${esc(f.name)}</td><td>${f.kill?'✓ Убийство':'Вайп'}${remainingHealth(f)}</td><td>${time(f.durationMs)}</td><td>${num(s.dps)}</td><td>${num(s.hps)}</td><td>${num(s.deaths)}</td><td><a href="#/guild/fights/${esc(f.reportCode)}/${Number(f.id)}?${esc(Object.entries({...fightParams,lockout}).filter(([,v])=>v!==undefined).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&'))}">Открыть бой →</a></td></tr>`;}).join('')}</tbody></table></div></details>`:'<p class="description">Нет боёв с выбранными фильтрами.</p>'}</section>`;
 }
 function fightConsumables(f,{roleFor=()=>undefined,packet}={}){
  const rows=sortedPlayers(f,'name','asc');
  function recommendations(review,phase,href){
   if(!review||!href)return '';
   const missing=review.checks[phase].filter(entry=>!entry.used).length;
   const better=new Set(review.better.filter(entry=>entry[phase]).map(entry=>entry.item.itemID)).size;
   const counts=[missing?'<span>Пропущено</span> '+num(missing):'',better?'<span>Более сильные варианты</span> '+num(better):''].filter(Boolean);
   return counts.length?`<a class="battle-consume-review" href="${esc(href+'&focus=consumables')}">${counts.join(' · ')}</a>`:'';
  }
  return `<div class="battle-table-scroll"><table class="battle-table guild-output-table guild-fight-consumables-table">
   <thead><tr><th scope="col">Игрок</th><th scope="col">На старте</th><th scope="col">В бою</th></tr></thead>
   <tbody>${rows.map(row=>{
    const p=packet&&globalThis.ConsumeView?ConsumeView.withFightConsumables(row,packet):row;
    const review=globalThis.ConsumeView?.consumableReview({...p,role:roleFor(p)},{zoneID:f.zoneID,packet});
    const href=playerHistoryURL(f,p);
    return `<tr data-class="${esc(p.className)}"><th scope="row">${playerIdentity(f,p)}</th>
     <td>${consumes(p,false)}${recommendations(review,'prep',href)}</td><td>${consumes(p,true)}${recommendations(review,'combat',href)}</td></tr>`;
   }).join('')}</tbody>
  </table></div>`;
 }
 function render(f,report,options={}){
  const s=summary(f),sort=options.sort??'dps',direction=options.direction??'desc',spec=options.specName??(v=>v),rows=sortedPlayers(f,sort,direction),findings=(report.review?.findings??[]).filter(item=>item.fightID===f.id||item.cases?.some(c=>c.fightID===f.id&&(!c.reportCode||c.reportCode===report.code)));
  const rates=rateColumns(rows);
  const flaskSummary=options.showFlaskSummary===false?'':`<span title="${esc(s.flaskMissing.length?'Фласка не замечена: '+s.flaskMissing.join(', '):'Фласка замечена у всех игроков с данными')}${s.flaskUnknown?' · Нет данных: '+s.flaskUnknown:''}">Фласка · 2 ч <strong>${s.flasks}/${s.players}</strong>${s.flaskUnknown?`<small>Нет данных: ${s.flaskUnknown}</small>`:''}</span>`;
  const th=(field,label)=>`<th scope="col" aria-sort="${sort===field?direction==='asc'?'ascending':'descending':'none'}"><button data-battle-sort="${field}">${label}${sort===field?direction==='asc'?' ↑':' ↓':''}</button></th>`;
  return `<section class="battle-detail"><div class="section-heading"><div><h2>${esc(f.name)} <span class="battle-outcome ${f.kill?'kill':'wipe'}">${f.kill?'✓ Убийство':'Вайп'}</span></h2><p>${esc(f.raidName)} · ${time(f.durationMs)}${remainingHealth(f)}</p></div><a href="${source(f)}" target="_blank" rel="noopener">Открыть бой ↗</a></div><div class="battle-summary"><span>Участники <strong>${s.players}</strong></span><span>DPS рейда <strong>${num(s.dps)}</strong></span><span>HPS рейда <strong>${num(s.hps)}</strong></span><span title="По ${s.levelCount} участникам с данными">Средний ilvl <strong>${num(s.itemLevel,1)}</strong></span>${flaskSummary}<span>Ранние смерти <strong>${num(s.early)}</strong></span></div>${globalThis.RaidEffects?'<div data-raid-effects></div>':''}${findings.length?`<div class="battle-findings">${findings.map(item=>`<div><strong>${esc(item.title)}</strong><span>${item.type==='group-death'?`${time(item.timeMs)} · ${item.affected} игроков`:`${esc(item.player)} · ${item.cases.length} случаев`}${item.ability?' · '+esc(item.ability):''}</span></div>`).join('')}</div>`:''}<h3>Участники боя</h3><div class="battle-table-scroll"><table class="battle-table guild-output-table guild-fight-roster-table"><thead><tr>${th('name','Игрок')}<th scope="col">Специализация</th>${th('itemLevel','ilvl')}${th('dps','DPS')}${th('hps','HPS')}${th('parse','Parse %')}${th('deaths','Смерти')}${th('dispels','Диспелы')}</tr></thead><tbody>${rows.map(p=>{const deaths=f.deaths.filter(d=>d.actorID===p.actorID),early=deaths.some(d=>d.status==='review');return `<tr data-class="${esc(p.className)}"><th scope="row">${playerIdentity(f,p)}</th><td>${esc(spec(p.specName))}</td><td>${num(p.itemLevel,1)}</td>${rates(p)}<td title="${healer(p)?'HPS':'DPS'}">${num(parse(p))}${Number.isFinite(parse(p))?'%':''}</td><td class="${early?'battle-early':''}" title="${deaths.map(d=>time(d.timeMs)+' '+statuses[d.status]).join(', ')}">${f.deathsComplete?deaths.length:'—'}</td>${dispelsCell(p)}</tr>`;}).join('')}</tbody></table></div>${f.deaths.length?`<details class="battle-deaths"><summary><h3>Хронология смертей</h3> <b>${f.deaths.length}</b></summary><div class="battle-timeline">${deathGroups(f).map(group=>`<details class="battle-death ${esc(group.status)}"><summary><time>${time(group.timeMs)}</time><strong>${statuses[group.status]??'Смерть'}</strong><span>${group.rows.length>1?new Set(group.rows.map(d=>d.actorID)).size+' игроков':esc(f.players.find(p=>p.actorID===group.rows[0].actorID)?.name??'Игрок')}${group.ability?' · '+esc(group.ability):''}</span></summary><div>${group.rows.map(d=>`<p>${time(d.timeMs)} · ${esc(f.players.find(p=>p.actorID===d.actorID)?.name??'Игрок')}${d.ability?' · '+esc(d.ability):''} · до конца ${time(d.remainingMs??Math.max(0,f.durationMs-d.timeMs))}</p>`).join('')}</div></details>`).join('')}</div></details>`:`<h3>Хронология смертей</h3><p class="description">${f.deathsComplete?'Смерти не зарегистрированы.':'События смертей ещё не получены.'}</p>`}</section>`;
 }
 return {classIcon,classIconURL,remainingHealth,render,summary,sortedPlayers,deathGroups,targetPanel,targetRows,mechanics,mechanicLink,dispelEvidence,targetLimitEvidence,targetApplications,raidModel,raidSummary,mountDispels,fightConsumables};
})();
