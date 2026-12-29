'use strict';
globalThis.GuildMechanicView=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=n=>Number.isFinite(n)?n.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1}):'—';
 const time=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
 const definitions=[
  {boss:'Sonya Darkhallow',name:'Fan of Knives',kind:'targets',rule:'Одно применение — не больше одной задетой цели. Тики кровотечения относятся к тому же применению.',guide:'https://www.method.gg/wow-forever/raids/the-barrow-deeps/sonya-darkhallow'},
  {boss:'Kathris the Haunted',name:'Tortured Mind',kind:'dispel',rule:'Снять проклятие за 12 секунд, иначе наступает контроль разума. Классовое снятие: маг или друид.',guide:'https://www.method.gg/wow-forever/raids/hyjal-summit/kathris-the-haunted'}
 ];
 const definition=key=>{let pair;try{pair=JSON.parse(key);}catch{return null;}return definitions.find(d=>d.boss===pair?.[0]&&(d.name===pair?.[1]||['dispel:','targets:'].some(prefix=>prefix+d.name===pair?.[1])))??null;};
 const ready=f=>f.mechanicReview?.version===2&&f.mechanicReview.status==='available'&&f.mechanicReview.analysisVersion>=3&&Array.isArray(f.mechanicReview.damageEvents)&&(!definitions.some(d=>d.boss===f.name)||f.mechanicReview.dataVersion===3);
 const caseKey=(f,e)=>JSON.stringify([f.reportCode,f.id,e.ruleID,e.timeMs,e.carrierActorID??null]);
 const player=(f,id)=>f.players.find(p=>p.actorID===id);
 const names=(f,e)=>e.kind==='dispel'?[player(f,e.carrierActorID)?.name??'#'+e.carrierActorID]:(e.victims??[]).map(v=>player(f,v.actorID)?.name??'#'+v.actorID);
 function classify(e,kind){
  if(kind==='targets')return {problem:e.extraTargets>0,status:e.extraTargets>0?'Лишние цели':e.actualTargets===0?'Без попаданий':'Одна цель',certainty:'observed'};
  if(e.dispelOutcome==='missed-confirmed')return {problem:true,status:'Пропуск подтверждён',certainty:'confirmed'};
  if(e.dispelOutcome==='expired-no-dispel')return {problem:true,status:'Окончился без диспела',certainty:'review'};
  if(e.dispelOutcome==='died-with-effect')return {problem:true,status:'Смерть с эффектом',certainty:'review'};
  if(e.dispelOutcome==='incomplete'||e.endReason==='fight-end')return {problem:false,status:'Результат неизвестен',certainty:'unknown'};
  if(e.delayMs>e.thresholdMs)return {problem:true,status:'Долгий эффект',certainty:'review'};
  return {problem:false,status:e.dispelOutcome==='dispelled'?'Снято диспелом':'Эффект снят',certainty:'observed'};
 }
 function model(fights,key,{showAll=false,includeContext=false}={}){
  const d=definition(key);if(!d)return null;
  const seen=new Set(),relevant=fights.filter(f=>{const k=f.reportCode+':'+f.id;if(f.name!==d.boss||seen.has(k))return false;seen.add(k);return true;}).sort((a,b)=>a.date-b.date),entries=[];let pending=0;
  relevant.forEach((f,index)=>{if(!ready(f)){pending++;return;}const r=f.mechanicReview,records=d.kind==='targets'?r.targetChecks??[]:r.dispels??[];
   for(const e of records.filter(e=>e.mechanic===d.name))entries.push({key:caseKey(f,e),fight:f,episode:e,attempt:index+1,...classify(e,d.kind)});
  });
  const contextual=entries.filter(c=>c.episode.context),scored=entries.filter(c=>includeContext||!c.episode.context),problems=scored.filter(c=>c.problem);
  return {definition:d,fights:relevant.length,pending,entries,scored,problems,contextual,visible:scored.filter(c=>showAll||c.problem),confirmed:problems.filter(c=>c.certainty==='confirmed').length,review:problems.filter(c=>c.certainty==='review').length,extraTargets:problems.reduce((n,c)=>n+(c.episode.extraTargets??0),0),problemDamage:problems.reduce((n,c)=>n+(c.episode.totalDamage??0),0)};
 }
 function mechanicURL(f,e,lockout){const params=new URLSearchParams({boss:f.name,mechanic:JSON.stringify([f.name,e.mechanic]),case:caseKey(f,e)});if(e.context)params.set('context','1');if(lockout)params.set('lockout',lockout);return '#/guild/fights/'+encodeURIComponent(f.reportCode)+'?'+params;}
 function playerURL(f,p,lockout){return '#/guild/players/'+encodeURIComponent(p.name.toLocaleLowerCase())+'?'+new URLSearchParams({realm:(p.server??'pvp').toLocaleLowerCase(),boss:f.name,fight:f.reportCode+':'+f.id,profileTab:'history',result:'all',...(lockout?{lockout}:{}),...(f.zoneID?{raid:String(f.zoneID)}:{})});}
 function participants(f,e){return names(f,e).map(esc).join(', ');}
 function evidence(c){
  const f=c.fight,e=c.episode;
  const context=e.context?'<p class="mechanic-case-context">'+(e.context==='wipe-end'?'Финал вайпа':'После потерь рейда')+'</p>':'';
  const body=e.kind==='dispel'?GuildBattle.dispelEvidence(f,e,{expandCandidates:true})+`<p>Эффект держался ${num(e.delayMs/1000)} сек.${Number.isFinite(e.endMs)?' · завершение '+time(e.endMs):''}</p>`:
   `<div class="battle-table-scroll"><table class="battle-table"><thead><tr><th>Игрок</th><th>Прямой урон</th><th>Кровотечение</th><th>Всего</th></tr></thead><tbody>${(e.victims??[]).map(v=>{const p=player(f,v.actorID);return `<tr><td>${p?`<a href="${esc(playerURL(f,p,c.lockout))}">${esc(p.name)}</a>`:esc('#'+v.actorID)}</td><td>${num(v.directDamage)}</td><td>${num(v.bleedDamage)}</td><td>${num(v.damage)}</td></tr>`;}).join('')}</tbody></table></div>`;
  return context+body+`<div class="mechanic-case-links"><a href="${esc(GuildBattle.mechanicLink(f,e))}" target="_blank" rel="noopener">Лог с таймкодом ↗</a><a href="#/guild/fights/${esc(f.reportCode)}/${Number(f.id)}${c.lockout?'?lockout='+encodeURIComponent(c.lockout):''}">Весь бой</a>${e.kind==='dispel'&&player(f,e.carrierActorID)?`<a href="${esc(playerURL(f,player(f,e.carrierActorID),c.lockout))}">Карточка игрока</a>`:''}</div>`;
 }
 function caseRow(c,d,openCase){const e=c.episode;return `<details class="mechanic-case ${c.problem?'has-problem':''} ${e.context?'has-context':''}" name="mechanic-applications" data-mechanic-case="${esc(c.key)}" ${openCase===c.key?'open':''}><summary><span class="mechanic-case-time">Попытка ${c.attempt} · ${time(e.timeMs)}${c.fight.kill?' · ✓':''}</span><strong>${esc(c.status)}${d.kind==='targets'?' · '+e.actualTargets+' / '+e.allowedTargets:''}</strong><span>${participants(c.fight,e)}</span><span>${d.kind==='targets'?num(e.totalDamage)+' урона':num(e.delayMs/1000)+' сек.'}</span></summary><div class="mechanic-case-body">${evidence(c)}</div></details>`;}
 function render(fights,key,options={}){
  const m=model(fights,key,options);if(!m)return '';
  const d=m.definition,stats=d.kind==='targets'?
   [['Проблемные применения',m.problems.length+' / '+m.scored.length],['Лишние цели',num(m.extraTargets)],['Урон этих применений',num(m.problemDamage)]]:
   [['Эффекты на игроках',num(m.scored.length)],['Пропуски подтверждены',num(m.confirmed)],['Другие эпизоды для разбора',num(m.review)]];
  return `<section class="mechanic-workspace"><div class="mechanic-workspace-heading"><div><p class="mechanic-eyebrow">${esc(d.boss)}</p><h2>${esc(d.name)}</h2></div><a href="${esc(d.guide)}" target="_blank" rel="noopener">Гайд ↗</a></div><div class="mechanic-rule"><strong>Правило</strong><p>${esc(d.rule)}</p></div><div class="mechanic-kpis">${stats.map(([label,value])=>`<div><span>${label}</span><strong>${esc(value)}</strong></div>`).join('')}</div>${m.pending?`<p class="description">Ещё боёв в обработке: ${m.pending}. Сводка пока неполная.</p>`:''}<div class="mechanic-display-controls"><label><input type="checkbox" data-mechanic-display="all" ${options.showAll?'checked':''}> Показать все применения</label><label><input type="checkbox" data-mechanic-display="context" ${options.includeContext?'checked':''}> Включить финал вайпа и потери рейда${m.contextual.length?' · '+m.contextual.length:''}</label></div><h3>${options.showAll?'Все применения':'Проблемные применения'} <span>${m.visible.length}</span></h3>${m.visible.length?`<div class="mechanic-cases"><div class="mechanic-case-head"><span>Попытка / время</span><span>Результат</span><span>${d.kind==='targets'?'Кого задело':'Цель эффекта'}</span><span>${d.kind==='targets'?'Урон':'Длительность'}</span></div>${m.visible.map(c=>caseRow({...c,lockout:options.lockout},d,options.openCase)).join('')}</div>`:`<div class="mechanic-empty">${m.pending?'Ожидаем события механики.':'В загруженных применениях проблем по этому правилу не найдено.'}</div>`}</section>`;
 }
 function overview(fights){
  const choices=GuildRaidReview.choices(fights),groups=new Map();
  for(const choice of choices){const [boss,name]=JSON.parse(choice.key),m=model(fights,choice.key),matching=GuildRaidReview.selectMechanic(fights,choice.key),count=m?m.problems.length:matching.reduce((n,f)=>n+((globalThis.GuildMechanicPolicy?.review(f)??f.mechanicReview)?.episodes??[]).filter(e=>!e.context).length,0);let rows=groups.get(boss);if(!rows){rows=[];groups.set(boss,rows);}rows.push({...choice,mechanic:name,count,pending:m?.pending??0,special:!!m});}
  return `<section class="mechanic-overview"><h2>Что разобрать в рейде</h2><p class="description">Выберите босса и механику. Внутри — правило, проблемные применения и детали по клику.</p>${[...groups].map(([boss,rows])=>`<section class="mechanic-boss-group"><h3>${esc(boss)}</h3><div class="mechanic-card-grid">${rows.sort((a,b)=>Number(b.special)-Number(a.special)||b.count-a.count).map(r=>`<button class="mechanic-pick-card ${r.count?'has-problem':''}" data-review-mechanic="${esc(r.key)}"><strong>${esc(r.mechanic)}</strong><span>${r.count?'Для разбора: '+r.count:r.pending?'Ожидаем данные':'Проблемных эпизодов нет'}${r.pending?' · данные догружаются':''}</span><small>${r.special?'Правило и применения':'Открыть разбор'} →</small></button>`).join('')}</div></section>`).join('')||'<p class="description">Механики появятся после загрузки отчёта.</p>'}</section>`;
 }
 function playerModel(fights,playerKey){
  const groups=new Map(),seen=new Set(),damage=new Map(),affectedFights=new Set();let checked=0,pending=0,early=0,involved=0,missed=0;
  for(const f of fights){const p=f.players.find(p=>p.key===playerKey),fightKey=f.reportCode+':'+f.id;if(!p||seen.has(fightKey))continue;seen.add(fightKey);early+=(f.deaths??[]).filter(d=>d.actorID===p.actorID&&d.status==='review').length;
   if(!ready(f)){pending++;continue;}checked++;const r=globalThis.GuildMechanicPolicy?.review(f)??f.mechanicReview,events=new Map((r.damageEvents??[]).map(e=>[e.id,e]));
   for(const e of r.episodes??[]){if(e.context||globalThis.GuildMechanicPolicy?.countsForPlayer(f,e,p.actorID)===false)continue;
    const victim=(e.victims??[]).some(v=>v.actorID===p.actorID),target=e.carrierActorID===p.actorID,source=e.kind==='spill'&&e.confidence==='source'&&target,possible=e.kind==='spill'&&e.confidence!=='source'&&(e.candidates??[]).includes(p.actorID),delayed=e.kind==='dispel'&&target;
    if(!victim&&!source&&!possible&&!delayed)continue;
    const role=delayed?'Эффект на игроке':source?'Источник побочного урона':possible?'Возможный носитель':'Получил урон';
    const key=JSON.stringify([f.name,e.mechanic]),g=groups.get(key)??{key,boss:f.name,name:e.mechanic,cases:[],damage:new Map()};groups.set(key,g);
    g.cases.push({key:caseKey(f,e),fight:f,player:p,episode:e,role});involved++;affectedFights.add(fightKey);
    if(delayed&&e.dispelOutcome==='missed-confirmed')missed++;
    for(const id of e.damageEventIDs??[]){const hit=events.get(id);if(hit?.actorID!==p.actorID)continue;const k=fightKey+':'+id;damage.set(k,hit.amount);g.damage.set(k,hit.amount);}
   }
  }
  return {checked,pending,early,involved,affectedFights:affectedFights.size,missed,damage:[...damage.values()].reduce((a,b)=>a+b,0),groups:[...groups.values()].map(g=>({...g,damage:[...g.damage.values()].reduce((a,b)=>a+b,0)})).sort((a,b)=>b.cases.length-a.cases.length||b.damage-a.damage)};
 }
 function playerSummary(fights,key,now=Date.now(),{overview=true}={}){
  const {start}=GuildLockouts.period('previous',now);
  const {end}=GuildLockouts.period('current',now);
  const scopedFights=overview?fights.filter(fight=>fight.date>=start&&fight.date<end):fights;
  const m=playerModel(scopedFights,key);
  const group=g=>`<details class="player-mechanic-group"><summary><strong>${esc(g.boss)} · ${esc(g.name)}</strong><span>Эпизодов: ${g.cases.length} · ${num(g.damage)} урона</span></summary><div>${g.cases.map(c=>`<p><span>${new Date(c.fight.date).toLocaleDateString(globalThis.I18n?.locale??'ru-RU',{day:'2-digit',month:'2-digit'})} · ${time(c.episode.timeMs)}</span> · ${esc(c.role)} · <a href="${esc(playerURL(c.fight,c.player,GuildLockouts.id(c.fight.date)))}">Разбор</a> · <a href="${esc(GuildBattle.mechanicLink(c.fight,c.episode))}" target="_blank" rel="noopener">Лог ↗</a></p>`).join('')}</div></details>`;
  return `<section class="player-mechanics-summary">${overview?'<p class="description">Данные за два последних КД: текущее и предыдущее.</p>':'<h3>Разбор механик</h3>'}<p class="description">Проверено боёв: ${m.checked}${m.pending?' · ещё загружается: '+m.pending:''}</p><div class="mechanic-kpis"><div><span>Бои с механиками для разбора</span><strong>${m.affectedFights}</strong></div>${overview?`<div><span>Ранние смерти</span><strong>${m.early}</strong></div>`:''}</div>${m.groups.length?m.groups.slice(0,5).map(group).join('')+(m.groups.length>5?`<details class="player-more-mechanics"><summary>Остальные механики · ${m.groups.length-5}</summary>${m.groups.slice(5).map(group).join('')}</details>`:''):'<p class="description">Эпизодов по загруженным правилам не найдено.</p>'}<p class="description">Участие в эпизоде не назначает виновного.</p></section>`;
 }
 return {definition,ready,caseKey,model,mechanicURL,playerURL,render,overview,playerModel,playerSummary};
})();
