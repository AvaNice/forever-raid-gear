'use strict';
globalThis.ConsumeView=(()=>{
 const itemLink=(item,html,attrs='')=>typeof ItemLinks!=='undefined'?ItemLinks.render(item,html,attrs):`<span ${attrs}>${html}</span>`;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const groups={flask:'Фласки',elixir:'Эликсиры',food:'Еда',weapon:'Усиления оружия',other:'Другие расходники',potion:'Зелья',explosive:'Взрывчатка'};
 function aggregate(players,during){
  const rows=new Map();players.forEach((p,index)=>{if(p.consumables?.status!=='available'||(during&&!p.consumables.castsAvailable))return;const seen=new Set();for(const e of p.consumables.effects??[]){if(during?!(e.casts>0):(!e.observedBuff||e.category==='potion'))continue;const key=e.spellID;if(seen.has(key))continue;seen.add(key);if(!rows.has(key))rows.set(key,{...e,players:[],atStart:0,castsTotal:0});const r=rows.get(key);r.players.push(index);if(e.activeAtStart)r.atStart++;r.castsTotal+=e.casts??0;}});
  return [...rows.values()].sort((a,b)=>b.players.length-a.players.length);
 }
 function render(players){
  const available=players.filter(p=>p.consumables?.status==='available').length;
  if(!available)return '<div class="empty-state">Расходники для этой выборки ещё не загружены.</div>';
  const castAvailable=players.filter(p=>p.consumables?.status==='available'&&p.consumables.castsAvailable).length;
  function section(title,description,during){const rows=aggregate(players,during),denominator=during?castAvailable:available;
   return `<section class="consume-section"><h2>${title}</h2><p class="consume-description">${description}</p>${rows.length?rows.map(row=>{
    const icon=typeof row.iconURL==='string'&&/^https:\/\/wow\.zamimg\.com\/images\/wow\/icons\/large\/[a-zA-Z0-9_]+\.jpg$/.test(row.iconURL)?`<img src="${esc(row.iconURL)}" alt="" decoding="async">`:'';
    const percent=denominator?Math.round(row.players.length/denominator*100):0;
    return `<details class="consume-row"><summary>${itemLink(row,`<span class="item-icon">${icon||"✦"}</span>`,`aria-label="${esc(row.name)} · Wowhead"`)}<span class="consume-name">${itemLink(row,`<strong>${esc(row.name)}</strong>`)}<small>${groups[row.category]??'Расходник'}${!row.itemID?' · точный предмет не определён':''}${!during&&row.atStart?' · с начала боя у '+row.atStart:''}</small><span class="consume-meter" aria-hidden="true"><i style="width:${Math.min(percent,100)}%"></i></span></span><span class="item-count">${percent}%<small>${row.players.length} из ${denominator}</small></span></summary><div class="consume-owners">${row.players.map(index=>`<button data-consumer="${index}">#${players[index].rank} ${esc(players[index].rawName??players[index].name)}</button>`).join('')}</div></details>`;
   }).join(''):'<div class="empty-state">Подтверждённые применения не найдены в доступных данных.</div>'}</section>`;
  }
  return `<div class="section-heading"><div><h2>Расходники топа на этом боссе</h2><p>Раскрой строку, чтобы увидеть игроков.</p></div></div>${section('Подготовка к боссу','Фласки, эликсиры и еда, действовавшие в выбранных боях. Отметка «с начала боя» подтверждает наличие эффекта на старте.',false)}${section('Применения в бою','Зелья и другие расходники с подтверждённым событием применения.',true)}`;
 }
 function player(p,limit=20){
  const heading='<h3>Расходники игрока</h3>';
  if(p.consumables?.status!=='available')return `<section class="player-consumables">${heading}<p class="description">${p.rank>limit?'Расходники собираются для топ‑'+limit+'.':'Расходники ещё не загружены.'}</p></section>`;
  const effects=p.consumables.effects??[];
  function group(title,rows,during=false){
   if(!rows.length)return '';
   return `<div class="player-consume-group"><h4>${title}</h4>${rows.map(e=>{
    const url=typeof e.iconURL==='string'&&/^https:\/\/wow\.zamimg\.com\/images\/wow\/icons\/large\/[a-zA-Z0-9_]+\.jpg$/.test(e.iconURL)?e.iconURL:null;
    return `<div class="player-consume-row">${itemLink(e,`<span class="item-icon">${url?`<img src="${esc(url)}" alt="" decoding="async">`:'✦'}</span>`,`aria-label="${esc(e.name)} · Wowhead"`)}<span class="player-consume-name">${itemLink(e,esc(e.name))}${!e.itemID?'<small>Точный предмет не определён</small>':''}</span>${during?`<span class="player-consume-count">×${Number(e.casts)||1}</span>`:''}</div>`;
   }).join('')}</div>`;
  }
  const body=group('На старте боя',effects.filter(e=>e.observedBuff&&e.activeAtStart))+group('Применения в бою',effects.filter(e=>e.casts>0),true)+group('Эффекты в бою',effects.filter(e=>e.observedBuff&&!e.activeAtStart&&!e.casts));
  return `<section class="player-consumables">${heading}${body||'<p class="description">Распознанные расходники в логе не найдены.</p>'}</section>`;
 }
 return {render,aggregate,player};
})();
