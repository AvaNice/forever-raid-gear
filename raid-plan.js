'use strict';
globalThis.RaidPlan=(()=>{
 const itemLink=(item,html,attrs='')=>typeof ItemLinks!=='undefined'?ItemLinks.render(item,html,attrs):`<span ${attrs}>${html}</span>`;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={flask:'Фласки',elixir:'Эликсиры',food:'Еда',weapon:'Усиления оружия',potion:'Зелья',explosive:'Взрывчатка',other:'Другие расходники'};
 const icon=e=>typeof e.iconURL==='string'&&/^https:\/\/wow\.zamimg\.com\/images\/wow\/icons\/large\/[a-zA-Z0-9_]+\.jpg$/.test(e.iconURL)?`<img src="${esc(e.iconURL)}" alt="" decoding="async">`:'✦';
 function quantile(values){const sorted=[...values].sort((a,b)=>a-b);return sorted.length?sorted[Math.ceil(sorted.length*.75)-1]:0;}
 function attemptCount(value,fallback=1){const n=Number(value);return Number.isFinite(n)?Math.max(1,Math.min(20,Math.floor(n))):fallback;}
 function attemptText(n){return n+' '+(n%100>=11&&n%100<=14?'попыток':n%10===1?'попытка':n%10>=2&&n%10<=4?'попытки':'попыток');}
 function analyzeBoss(boss,catalog,options){
  const players=(boss.players??[]).filter(p=>p.rank<=options.top&&p.consumables?.status==='available');
  const castPlayers=players.filter(p=>p.consumables.castsAvailable),stats=new Map(),unresolved=new Map();
  for(const p of players){
   const own=new Map();
   for(const e of p.consumables.effects??[]){
    if(!e.itemID){if(e.activeAtStart||e.casts>0){const u=unresolved.get(e.spellID)??{...e,players:0};u.players++;unresolved.set(e.spellID,u);}continue;}
    const meta=catalog[e.itemID]??{},buff=meta.buffs?.[e.spellID]??{};
    const entry=own.get(e.itemID)??{...e,...buff,groupKey:meta.groupKey??(e.category==='flask'?'flask':e.category==='food'?'food':`item:${e.itemID}`),start:false,casts:0};
    entry.start||=!!(e.observedBuff&&e.activeAtStart);entry.casts=Math.max(entry.casts,Number(e.casts)||0);own.set(e.itemID,entry);
   }
   for(const [id,e]of own){const stat=stats.get(id)??{...e,prepUsers:0,castUsers:0,casts:[]};if(e.start)stat.prepUsers++;if(p.consumables.castsAvailable&&e.casts>0)stat.castUsers++;stat.casts.push({player:p,number:e.casts});stats.set(id,stat);}
  }
  const prepGroups=new Map(),combat=[];
  for(const stat of stats.values()){
   stat.prepTotal=players.length;stat.castTotal=castPlayers.length;
   if(players.length&&stat.prepUsers/players.length*100>=options.threshold){const previous=prepGroups.get(stat.groupKey);if(!previous||stat.prepUsers>previous.prepUsers||stat.prepUsers===previous.prepUsers&&stat.itemID<previous.itemID)prepGroups.set(stat.groupKey,stat);}
   if(castPlayers.length&&stat.castUsers/castPlayers.length*100>=options.threshold){const values=castPlayers.map(p=>stat.casts.find(c=>c.player===p)?.number??0);combat.push({...stat,perAttempt:Math.max(1,quantile(values))});}
  }
  return {...boss,available:players.length,castsAvailable:castPlayers.length,prep:[...prepGroups.values()],combat,unresolved:[...unresolved.values()].filter(e=>e.players/Math.max(1,players.length)*100>=options.threshold)};
 }
 function build(bosses,catalog={},input={}){
  const options={top:Math.max(1,Math.min(20,Number(input.top)||20)),hours:Math.max(.25,Math.min(12,Number(input.hours)||4)),attempts:Math.max(1,Math.min(20,Math.floor(Number(input.attempts)||1))),threshold:Math.max(1,Math.min(100,Number(input.threshold)||30)),raidName:String(input.raidName??'')};
  options.attemptsByBoss=Object.fromEntries(Object.entries(input.attemptsByBoss??{}).map(([id,value])=>[id,attemptCount(value,options.attempts)]));
  const analyzed=bosses.map(b=>({...analyzeBoss(b,catalog,options),attempts:options.attemptsByBoss[b.id]??options.attempts})),rows=new Map(),active=new Map(),unknown=new Map();
  const totalAttempts=analyzed.reduce((total,b)=>total+b.attempts,0),segment=options.hours*3600/Math.max(1,totalAttempts);let elapsed=0;
  function get(e,boss,phase){
   let row=rows.get(e.itemID);if(!row){row={...e,quantity:0,unknownQuantity:false,bosses:[],unit:e.category==='weapon'?'нанес.':'шт.'};rows.set(e.itemID,row);}
   if(!row.bosses.some(b=>b.id===boss.id&&b.phase===phase))row.bosses.push({id:boss.id,name:boss.name,phase,users:phase==='prep'?e.prepUsers:e.castUsers,total:phase==='prep'?e.prepTotal:e.castTotal});
   return row;
  }
  for(let bi=0;bi<analyzed.length;bi++){
   const boss=analyzed[bi];
   for(const e of boss.unresolved){const u=unknown.get(e.spellID)??{...e,bosses:[]};u.bosses.push(boss.name);unknown.set(e.spellID,u);}
   for(let attempt=0;attempt<boss.attempts;attempt++){
    const start=elapsed,end=start+segment;elapsed=end;
    for(const e of boss.prep){
     const row=get(e,boss,'prep'),duration=Number(e.durationSeconds);
     if(!Number.isFinite(duration)||!(duration>0)){row.unknownQuantity=true;continue;}
     // Short buffs and protective potions receive a per-pull reserve, not full-raid uptime.
     if(duration<300||e.category==='potion'||e.category==='explosive'){row.quantity++;continue;}
     let buff=active.get(e.groupKey);
     if(!buff||buff.itemID!==e.itemID||buff.expires<=start){row.quantity++;buff={itemID:e.itemID,expires:start+duration,survivesDeath:e.survivesDeath};active.set(e.groupKey,buff);}
     while(buff.expires<end-.001){row.quantity++;buff.expires+=duration;}
    }
    for(const e of boss.combat){
     if(boss.prep.some(p=>p.itemID===e.itemID&&p.durationSeconds>=300&&p.category!=='potion'))continue;
     get(e,boss,'combat').quantity+=e.perAttempt;
    }
    if(attempt<boss.attempts-1)for(const [group,buff]of active)if(buff.survivesDeath!==true)active.delete(group);
   }
  }
  return {options,totalAttempts,rows:[...rows.values()].sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name)),unresolved:[...unknown.values()],bosses:analyzed,covered:analyzed.filter(b=>b.available>0).length,missing:analyzed.filter(b=>!b.available).map(b=>b.name),missingCasts:analyzed.filter(b=>b.available&&!b.castsAvailable).map(b=>b.name)};
 }
 function controls(bosses,selected,options){
  return `<div class="plan-heading">
   <h2>Расходники на рейд</h2>
   <p>Химия по топ-${options.top} выбранной специализации</p>
  </div>
  <section class="plan-setup">
   <h3>Настройки рейда</h3>
   <div class="plan-controls">
    <label>Длительность, часов<input id="planHours" type="number" min="0.25" max="12" step="0.25" value="${options.hours}"></label>
    <label>Попытки для всех боссов<input id="planAttempts" type="number" min="1" max="20" step="1" value="${options.attempts}"></label>
    <label>Порог популярности, %<input id="planThreshold" type="number" min="1" max="100" step="1" value="${options.threshold}"></label>
   </div>
   <div class="plan-actions">
    <h3>Боссы рейда <span>${selected.size}/${bosses.length}</span></h3>
    <button id="planAll">Выбрать всех</button><button id="planNone">Снять все</button><button id="planRetry" hidden>Повторить загрузку</button>
   </div>
   <div class="plan-bosses">${bosses.map((b,index)=>`<div class="plan-boss">
    <label class="plan-boss-choice">
     <input type="checkbox" data-plan-boss="${Number(b.id)}" ${selected.has(b.id)?'checked':''}>
     <span class="plan-index" aria-hidden="true">${String(index+1).padStart(2,'0')}</span>
     <span>${esc(b.name)}</span>
    </label>
    <label class="plan-boss-attempts"><span>Попытки</span><input type="number" min="1" max="20" step="1" data-plan-attempts="${Number(b.id)}" aria-label="Попытки: ${esc(b.name)}" value="${attemptCount(options.attemptsByBoss?.[b.id]??options.attempts)}"></label>
   </div>`).join('')}</div>
  </section>`;
 }
 function planItem(row,excluded,totalBosses){
  const count=new Set(row.bosses.map(b=>b.id)).size;
  return `<details class="plan-item ${excluded?'excluded':''}">
   <summary>
    <input type="checkbox" data-plan-item="${row.itemID}" aria-label="Включить ${esc(row.name)}" ${excluded?'':'checked'}>
    ${itemLink(row,icon(row),`class="item-icon" aria-label="${esc(row.name)} · Wowhead" data-tooltip-item="consumable-${row.itemID}"`)}
    <span class="plan-item-name">${itemLink(row,esc(row.name))}<small>${labels[row.category]??'Расходник'} · <span>Боссы рейда</span> ${count}/${totalBosses}</small></span>
    <strong class="plan-quantity">${row.unknownQuantity?'уточнить':row.quantity+' '+row.unit}</strong>
   </summary>
   <div class="plan-evidence">
    ${row.bosses.map(b=>`<div><span>${esc(b.name)}</span><small>${b.phase==='prep'?'на старте':'применяли в бою'}</small><b>${b.users} из ${b.total}</b></div>`).join('')}
    ${row.unknownQuantity?'<p>Длительность эффекта не определена — количество не угадываем.</p>':''}
   </div>
  </details>`;
 }
 function render(plan,excluded=new Set(),loading=0){
  if(!plan.bosses.length)return '<div class="empty-state">Отметь хотя бы одного босса.</div>';
  const records={};
  for(const row of plan.rows)records[`consumable-${row.itemID}`]={id:row.itemID,name:row.name,quality:'common',slot:'Расходник',effects:row.description?[row.description]:[],stats:[],source:'wowsims Forever',sourceURL:'https://github.com/wowsims/forever'};
  if(typeof ItemTooltips!=='undefined')ItemTooltips.register(records);
  const included=plan.rows.filter(row=>!excluded.has(row.itemID)).length;
  return `<section class="plan-result">
   <div class="section-heading">
    <h2>Список покупок</h2>
    <button id="planCopy" ${included&&!loading?'':'disabled'}>
     <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H3V3h13v2"/></svg>Скопировать
    </button>
   </div>
   <div id="planCopyStatus" aria-live="polite"></div>
   <dl class="plan-stats">
    <div><dt>Позиций в списке</dt><dd>${included}</dd></div>
    <div><dt>Боссов с данными</dt><dd>${plan.covered}/${plan.bosses.length}</dd></div>
    <div><dt>Попытки</dt><dd>${plan.totalAttempts}</dd></div>
    <div><dt>Часов в рейде</dt><dd>${plan.options.hours}</dd></div>
   </dl>
   ${loading?`<p class="plan-loading" role="status">Загружаются выборки: ${loading}…</p>`:''}
   ${!loading&&plan.missing.length?`<p class="plan-warning">Расчёт покрывает ${plan.covered} из ${plan.bosses.length} выбранных боссов. Ещё нет данных: ${plan.missing.map(esc).join(', ')}.</p>`:''}
   ${plan.missingCasts.length?`<p class="plan-warning">Применения в бою пока не получены: ${plan.missingCasts.map(esc).join(', ')}.</p>`:''}
   <details class="plan-basis">
    <summary>Как рассчитан запас</summary>
    <p>Расходники, которые используют топ-игроки. Количества указаны как минимальные.</p>
    <p>Это оценка запаса. Время распределено поровну между запланированными попытками. Зелья — по 75-му процентилю применений. Длительные баффы учитываются по времени; повторные попытки считаются вайпами. Для оружейных усилений указаны нанесения.</p>
   </details>
   ${plan.rows.length?`<p class="plan-help">Сними отметку, чтобы не копировать предмет. Раскрой строку, чтобы увидеть данные по боссам.</p>${plan.rows.map(row=>planItem(row,excluded.has(row.itemID),plan.bosses.length)).join('')}`:loading?'':'<div class="empty-state">По доступным данным нет расходников с выбранной популярностью.</div>'}
   ${plan.unresolved.length?`<div class="plan-unresolved"><h3>Уточнить перед рейдом</h3>${plan.unresolved.map(e=>`<p>${itemLink(e,esc(e.name))} — точный предмет не определён (${e.bosses.map(esc).join(', ')}).</p>`).join('')}</div>`:''}
  </section>`;
 }
 function copyText(plan,excluded=new Set()){
  return [`Расходники${plan.options.raidName?' · '+plan.options.raidName:''}: ${plan.options.hours} ч, ${attemptText(plan.totalAttempts)} всего`,`Боссы: ${plan.bosses.map(b=>b.name+' ('+attemptText(b.attempts)+')').join(', ')}`,...plan.rows.filter(r=>!excluded.has(r.itemID)).map(r=>`${r.name} — ${r.unknownQuantity?'количество уточнить':r.quantity+' '+r.unit}`),...(plan.missing.length?[`Нет данных: ${plan.missing.join(', ')}`]:[]),...plan.unresolved.map(e=>`${e.name} — точный предмет уточнить`)].join('\n');
 }
 return {build,controls,render,copyText,quantile};
})();
