'use strict';
globalThis.GuildRaidReview=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=n=>n.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1});
 function choices(fights){const map=new Map();for(const f of fights)for(const r of f.mechanicReview?.rules??[]){const key=JSON.stringify([f.name,r.name]);if(!map.has(key))map.set(key,{key,name:f.name+' · '+r.name});}return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name));}
 function mechanicKey(fights,key){if(!key)return '';if(choices(fights).some(c=>c.key===key))return key;let pair;try{pair=JSON.parse(key);}catch{return '';}if(!Array.isArray(pair))return '';for(const f of fights)if(f.name===pair[0]){const r=f.mechanicReview?.rules.find(r=>r.id===pair[1]);if(r)return JSON.stringify([f.name,r.name]);}return '';}
 function selectMechanic(fights,key){
  if(!key)return fights;let pair;try{pair=JSON.parse(key);}catch{return fights;}if(!Array.isArray(pair)||pair.length!==2||pair.some(s=>typeof s!=='string'))return fights;
  const [boss,name]=pair;return fights.filter(f=>f.name===boss&&f.mechanicReview?.rules.some(r=>r.id===name||r.name===name)).map(f=>{const rules=f.mechanicReview.rules.filter(r=>r.id===name||r.name===name),ids=new Set(rules.map(r=>r.id));return {...f,mechanicReview:{...f.mechanicReview,rules,episodes:f.mechanicReview.episodes.filter(e=>ids.has(e.ruleID)),dispels:(f.mechanicReview.dispels??[]).filter(e=>ids.has(e.ruleID)),targetChecks:(f.mechanicReview.targetChecks??[]).filter(e=>ids.has(e.ruleID))}};});
 }
 const metrics=()=>({attempts:new Set(),affected:new Set(),hits:new Set(),delays:new Set(),uncertain:new Set(),spacing:new Set(),received:new Map(),caused:new Map(),cases:[]});
 const finish=r=>({...r,attempts:r.attempts.size,affected:r.affected.size,hits:r.hits.size,delays:r.delays.size,uncertain:r.uncertain.size,spacing:r.spacing.size,damage:[...r.received.values()].reduce((a,b)=>a+b,0),sourceDamage:[...r.caused.values()].reduce((a,b)=>a+b,0),frequency:r.attempts.size?r.affected.size/r.attempts.size*100:0});
 function aggregate(fights){
  const players=new Map(),bosses=new Map(),seen=new Set(),spacingEpisodes=[],targetApplications=[],missedDispels=[];let spacingDamage=0,pending=0,unscored=0,checked=0,damage=0,contextDamage=0,ambiguousDamage=0;
  for(const f of fights){
   const key=f.reportCode+':'+f.id;if(seen.has(key))continue;seen.add(key);
   const r=globalThis.GuildMechanicPolicy?.review(f)??f.mechanicReview;if(r?.version!==2||(['Sonya Darkhallow','Kathris the Haunted'].includes(f.name)&&r.dataVersion!==3)||!(r?.analysisVersion>=3)||!Array.isArray(r.damageEvents)){pending++;continue;}
   for(const check of r.targetChecks??[])targetApplications.push({fight:f,check});
   checked++;if(r.status!=='available'||!r.rules.length){unscored++;continue;}
   const boss=bosses.get(f.name)??{name:f.name,attempts:0,episodes:0,damage:0,contextDamage:0,ambiguousDamage:0};bosses.set(f.name,boss);boss.attempts++;
   const byActor=new Map(f.players.map(p=>[p.actorID,p]));
   const rowFor=p=>{let row=players.get(p.key);if(!row){row={...metrics(),key:p.key,name:p.name,bosses:new Map()};players.set(p.key,row);}let b=row.bosses.get(f.name);if(!b){b={...metrics(),name:f.name};row.bosses.set(f.name,b);}return [row,b];};
   for(const p of f.players)for(const row of rowFor(p))row.attempts.add(key);
   const events=new Map(r.damageEvents.map(e=>[e.id,e])),main=new Set(),context=new Set(),uncertain=new Set(),spacingIDs=new Set();
   for(const [index,e]of r.episodes.entries()){
    const ids=(e.damageEventIDs??[]).filter(id=>events.has(id));
    if(e.context){ids.forEach(id=>context.add(id));continue;}
    boss.episodes++;ids.forEach(id=>main.add(id));
    if(e.kind==='spill'&&e.confidence!=='source')ids.forEach(id=>uncertain.add(id));
    const involved=new Map();const involve=(actorID,role)=>{const p=byActor.get(actorID);if(!p||globalThis.GuildMechanicPolicy?.countsForPlayer(f,e,actorID)===false)return;let roles=involved.get(actorID);if(!roles){roles=new Set();involved.set(actorID,roles);}roles.add(role);};
    if(e.kind==='dispel'&&e.required&&['missed-confirmed','expired-no-dispel','died-with-effect'].includes(e.dispelOutcome))missedDispels.push({fight:f,episode:e});
    if(e.kind==='target-limit')for(const v of e.victims)involve(v.actorID,'target-limit');
    if(e.kind==='damage')for(const v of e.victims)involve(v.actorID,'hit');
    if(e.kind==='dispel')involve(e.carrierActorID,'delay');
    if(e.kind==='spill'){
     if(e.confidence==='source'&&e.carrierActorID)involve(e.carrierActorID,'source');
     else for(const actorID of e.candidates??[])involve(actorID,'uncertain');
    }
    if(e.spacing){const participants=[...new Set([...(e.candidates??[]),...(e.carrierActorID?[e.carrierActorID]:[]),...e.victims.map(v=>v.actorID)])].map(id=>byActor.get(id)).filter(Boolean);participants.forEach(p=>involve(p.actorID,'spacing'));ids.forEach(id=>spacingIDs.add(id));spacingEpisodes.push({fight:f,episode:e,participants:participants.map(p=>p.name),damage:ids.reduce((n,id)=>n+events.get(id).amount,0)});}
    for(const [actorID,roles]of involved){const p=byActor.get(actorID);for(const row of rowFor(p)){
     if(roles.has('hit')||roles.has('source')||roles.has('target-limit'))row.affected.add(key);
     if(roles.has('hit')||roles.has('target-limit')){row.hits.add(key+':'+e.ruleID);for(const id of ids){const event=events.get(id);if(event.actorID===actorID)row.received.set(key+':'+id,event.amount);}}
     if(roles.has('source'))for(const id of ids)row.caused.set(key+':'+id,events.get(id).amount);
     if(roles.has('spacing'))row.spacing.add(key+':'+e.ruleID);
     if(roles.has('delay'))row.delays.add(key+':'+e.ruleID+':'+e.timeMs+':'+actorID);
     if(roles.has('uncertain'))row.uncertain.add(key+':'+e.ruleID+':'+e.timeMs);
     // Repeated damage ticks of one mechanic in one attempt form one review case.
     const caseKey=key+':'+e.ruleID+':'+[...roles].sort().join(',');let item=row.cases.find(c=>c.key===caseKey);
     if(!item){item={key:caseKey,fight:f,episode:e,roles:[...roles],count:0};row.cases.push(item);}item.count++;
    }}
   }
   const sum=set=>[...set].reduce((n,id)=>n+events.get(id).amount,0);
   for(const id of main)context.delete(id);for(const id of uncertain)if(!main.has(id))uncertain.delete(id);
   spacingDamage+=sum(spacingIDs);boss.damage+=sum(main);boss.contextDamage+=sum(context);boss.ambiguousDamage+=sum(uncertain);damage+=sum(main);contextDamage+=sum(context);ambiguousDamage+=sum(uncertain);
  }
  return {fights:seen.size,checked,pending,unscored,damage,contextDamage,ambiguousDamage,spacingEpisodes,spacingDamage,targetApplications,missedDispels,players:[...players.values()].map(p=>({...finish(p),bosses:[...p.bosses.values()].map(finish)})),bosses:[...bosses.values()].sort((a,b)=>b.damage-a.damage)};
 }


 function applicationsPanel(s){
  if(!s.targetApplications.length)return '';
  return '<details class="raid-spacing"><summary>Механики с ограничением целей · '+s.targetApplications.filter(c=>c.check.extraTargets>0).length+' нарушений / '+s.targetApplications.length+' применений</summary><p class="description">Цели считаются отдельно на каждом применении. Тики кровотечения не увеличивают число применений. Урон показан по всем задетым целям, включая основную.</p>'+s.targetApplications.map(({fight:f,check:e})=>'<p><strong>'+esc(f.name)+' · '+esc(e.mechanic)+'</strong> · '+Math.floor(e.timeMs/60000)+':'+String(Math.floor(e.timeMs/1000)%60).padStart(2,'0')+' · целей: '+e.actualTargets+' / '+e.allowedTargets+' · '+e.victims.map(v=>esc(f.players.find(p=>p.actorID===v.actorID)?.name??'#'+v.actorID)).join(', ')+' · прямой урон: '+num(e.directDamage)+' · кровотечение: '+num(e.bleedDamage)+' · <a href="'+esc(GuildBattle.mechanicLink(f,e))+'" target="_blank" rel="noopener">Лог с таймкодом ↗</a></p>').join('')+'</details>';
 }
 function missedPanel(s){
  return !s.missedDispels.length?'':'<section class="raid-spacing"><h3>Обязательные диспелы для разбора</h3>'+s.missedDispels.map(({fight:f,episode:e})=>'<details><summary>'+esc(f.name)+' · '+esc(e.mechanic)+' · '+esc(f.players.find(p=>p.actorID===e.carrierActorID)?.name??'#'+e.carrierActorID)+' · '+Math.floor(e.timeMs/60000)+':'+String(Math.floor(e.timeMs/1000)%60).padStart(2,'0')+'</summary>'+GuildBattle.dispelEvidence(f,e)+'<a href="'+esc(GuildBattle.mechanicLink(f,e))+'" target="_blank" rel="noopener">Лог с таймкодом ↗</a></details>').join('')+'</section>';
 }
 function spacingPanel(s){
  if(!s.spacingEpisodes.length)return '';
  const time=t=>Math.floor(t/60000)+':'+String(Math.floor(t/1000)%60).padStart(2,'0');
  return '<details class="raid-spacing"><summary>Проверить дистанцию · '+s.spacingEpisodes.length+' эпизодов · '+num(s.spacingDamage)+' урона</summary><p class="description">Участники эпизода — носители и пострадавшие. Попадания не доказывают, кто именно нарушил дистанцию; для этого нужны координаты. Этот урон уже включён в общий итог.</p><div class="battle-table-scroll"><table class="battle-table"><thead><tr><th>Босс / механика</th><th>Время</th><th>Участники эпизода</th><th>Урон</th><th>Лог</th></tr></thead><tbody>'+s.spacingEpisodes.map(c=>'<tr><td>'+esc(c.fight.name)+' · '+esc(c.episode.mechanic)+(c.episode.spacing.yards?'<small>Радиус эффекта по гайду: '+Number(c.episode.spacing.yards)+' ярд.</small>':'')+'</td><td>'+time(c.episode.timeMs)+'</td><td>'+c.participants.map(esc).join(', ')+'</td><td>'+num(c.damage)+'</td><td><a href="'+esc(GuildBattle.mechanicLink(c.fight,c.episode))+'" target="_blank" rel="noopener">Лог с таймкодом ↗</a></td></tr>').join('')+'</tbody></table></div></details>';
 }
 function sorted(rows,sort='affected'){
  const field={affected:'affected',frequency:'frequency',damage:'damage',source:'sourceDamage',delays:'delays',spacing:'spacing'}[sort]??'affected';
  return [...rows].sort((a,b)=>b[field]-a[field]||b.affected-a.affected||b.attempts-a.attempts||a.name.localeCompare(b.name));
 }
 function render(fights,sort='affected'){
  const s=aggregate(fights),roles={'target-limit':'Лишние цели механики',hit:'Попадание',source:'Источник урона группе',delay:'Долгий дебафф',uncertain:'Проверить вынос',spacing:'Проверить дистанцию'};
  const figures=p=>`<span>${p.affected}/${p.attempts}</span><span>${num(p.frequency)}%</span><span>${num(p.damage)}</span><span>${num(p.sourceDamage)}</span><span>${p.delays}</span><span>${p.uncertain}</span><span>${p.spacing}</span>`;
  const sortButton=(key,label)=>`<button data-raid-review-sort="${key}" title="${esc(({affected:'Бои с попаданиями или подтверждённым источником урона / проверенные бои',frequency:'Доля проверенных боёв с такими эпизодами',damage:'Полученный урон от попаданий отслеживаемых механик',source:'Побочный урон, где игрок явно указан источником в логе',delays:'Долгие эффекты на игроке, без назначения ответственного за диспел',spacing:'Число боёв с механикой, где игрок участвовал в проверке дистанции'})[key])}" aria-pressed="${sort===key}">${label}${sort===key?' ↓':''}</button>`;
  return `<section class="raid-mechanics-review"><h2>Сводка рейда</h2><p class="description">Проверено ${s.checked} из ${s.fights} боёв${s.pending?' · разбор догружается: '+s.pending:''}${s.unscored?' · без настроенных проверок: '+s.unscored:''}</p><div class="guild-stats raid-review-totals"><span>Урон отслеживаемых механик <strong>${num(s.damage)}</strong></span><span>Из него без подтверждённого источника выноса <strong>${num(s.ambiguousDamage)}</strong></span><span>Отдельно после потерь и в финале вайпа <strong>${num(s.contextDamage)}</strong></span></div><p class="description">Частота — доля проверенных боёв с попаданиями или подтверждённым источником урона группе. Долгие дебаффы и возможные носители считаются отдельно.</p><div class="raid-review-scroll"><div class="raid-review-columns raid-review-header"><strong>Игрок</strong>${sortButton('affected','Бои с эпизодами')}${sortButton('frequency','Частота, %')}${sortButton('damage','Получено урона')}${sortButton('source','Урон группе')}${sortButton('delays','Долгие дебаффы')}<strong title="Неоднозначные эпизоды выноса: игрок является возможным носителем">Вынос</strong>${sortButton('spacing','Дистанция')}</div>${sorted(s.players,sort).map(p=>`<details class="raid-review-player"><summary class="raid-review-columns"><strong title="${esc(p.name)}">${esc(p.name)}</strong>${figures(p)}</summary><div class="raid-review-player-body"><table class="battle-table"><thead><tr><th>Босс</th><th>Бои с эпизодами</th><th>Урон от попаданий</th><th>Урон группе: источник</th><th>Долгие дебаффы</th><th>Проверить вынос</th></tr></thead><tbody>${sorted(p.bosses,sort).map(b=>`<tr><td>${esc(b.name)}</td><td>${b.affected}/${b.attempts} · ${num(b.frequency)}%</td><td>${num(b.damage)}</td><td>${num(b.sourceDamage)}</td><td>${b.delays}</td><td>${b.uncertain}</td></tr>`).join('')}</tbody></table>${p.cases.length?`<details><summary>Эпизоды для разбора · ${p.cases.length}</summary>${p.cases.map(c=>`<p><strong>${esc(c.fight.name)} · ${esc(c.episode.mechanic)}</strong> · ${c.roles.map(r=>roles[r]).join(', ')}${c.count>1?' · событий: '+c.count:''} · <a href="${esc(GuildBattle.mechanicLink(c.fight,c.episode))}" target="_blank" rel="noopener">Лог с таймкодом ↗</a> · <a href="#/guild/fights/${esc(c.fight.reportCode)}/${Number(c.fight.id)}">Открыть бой</a></p>`).join('')}</details>`:''}</div></details>`).join('')}</div>${!s.players.length?'<p>Нет обработанных боёв с настроенными проверками.</p>':''}${applicationsPanel(s)}${missedPanel(s)}${spacingPanel(s)}<h3>На каких боссах рейд получает урон</h3><div class="battle-table-scroll"><table class="battle-table"><thead><tr><th>Босс</th><th>Проверено боёв</th><th>Эпизоды</th><th>Урон механик</th><th>Без подтверждённого источника выноса</th></tr></thead><tbody>${s.bosses.map(b=>`<tr><td>${esc(b.name)}</td><td>${b.attempts}</td><td>${b.episodes}</td><td>${num(b.damage)}</td><td>${num(b.ambiguousDamage)}</td></tr>`).join('')}</tbody></table></div><details class="raid-review-notes"><summary>Как читать сводку</summary><p>Урон считается по уникальным событиям лога, даже если событие попало под несколько правил. Урон при долгом дебаффе входит в общий урон механик; нельзя считать весь этот урон предотвратимым. Попадания показывают получившего урон, а источник выноса — только явно указанного в логе игрока. Причина ошибки и положение игрока требуют проверки. Колонки полученного и нанесённого группе урона нельзя складывать.</p><p>Долгий дебафф учитывается у цели эффекта: это не обвинение игрока или диспелящего. События после потери четверти рейда и в финале вайпа исключены из сравнения игроков.</p></details></section>`;
 }
 return {aggregate,sorted,render,choices,selectMechanic,mechanicKey};
})();
