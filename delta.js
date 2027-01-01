'use strict';
globalThis.Delta=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=(n,sign=false)=>Number.isFinite(n)?n.toLocaleString(globalThis.I18n?.locale,{maximumFractionDigits:1,signDisplay:sign?'exceptZero':'auto'}):'—';
 const stamp=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
 const cdn='https://wow.zamimg.com/images/wow/icons/large/';
 const iconName=name=>/^[a-z0-9_]+(?:\.jpg)?$/i.test(name??'')?name.toLowerCase().replace(/\.jpg$/,''):'';
 const image=name=>iconName(name)&&!['temp','inv_misc_questionmark'].includes(iconName(name))?`<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${cdn+iconName(name)}.jpg">`:'';
 // Only request visible icons. Never insert remote tooltip HTML.
 const cache=new Map(),pending=new Set();
 let loading=0;
 function spellDetails(data){
  if(typeof data?.tooltip!=='string')return {};
  const template=document.createElement('template');
  template.innerHTML=data.tooltip;
  const content=template.content;
  const label=content.querySelector('.q0')?.textContent??'';
  const rank=label.match(/\bRank\s+(\d+)/i)?.[1];
  const description=content.querySelector('div.q')?.textContent?.replace(/\s+/g,' ').trim();
  return {rank,description};
 }
 function applyTooltip(el,data){
  if(!el.isConnected||!data)return;
  const icon=image(el.dataset.spellIcon??data.icon);
  if(!el.hasAttribute('data-delta-spell-details')){if(icon)el.innerHTML=icon;return;}
  const meta=spellDetails(data);
  const iconSlot=el.querySelector('.delta-icon');
  if(icon&&iconSlot)iconSlot.innerHTML=icon;
  const fallback=el.querySelector('[data-spell-value]');
  const tooltipRank=el.dataset.spellRank??(fallback?meta.rank:undefined);
  if(fallback&&tooltipRank){
   fallback.textContent=tooltipRank;
   fallback.parentElement.hidden=false;
  }
  globalThis.ItemTooltips?.register({[el.dataset.tooltipItem]:{kind:'spell',name:el.dataset.spellName,
   description:meta.description,rank:tooltipRank}});
 }
 function drain(){
  while(loading<4&&pending.size){
   const el=pending.values().next().value;
   pending.delete(el);
   if(!el.isConnected)continue;
   const id=el.dataset.deltaSpell??el.dataset.deltaItem;
   const key=(el.hasAttribute('data-delta-item')?'item/':'spell/')+id;
   if(!/^[1-9]\d{0,7}$/.test(id))continue;
   if(!cache.has(key)){
    loading++;
    cache.set(key,fetch('https://nether.wowhead.com/forever/tooltip/'+key,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)})
     .then(r=>r.ok?r.json():null).catch(()=>null)
     .finally(()=>{loading--;drain();}));
   }
   cache.get(key).then(data=>applyTooltip(el,data));
  }
 }
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
   observer.unobserve(entry.target);pending.add(entry.target);
  }
  drain();
 });
 function watch(root){
  if(!observer||!root)return;
  for(const node of root.querySelectorAll('[data-delta-spell],[data-delta-item]'))observer.observe(node);
 }
 function spellIcon(id,name,icon,lookup=true){
  const html=image(icon);
  return `<span class="delta-icon" ${html||!lookup?'':`data-delta-spell="${Number(id)}"`}>${html||esc(String(name||'?').slice(0,2))}</span>`;
 }
 function spell(cast,compact=false){
  const {id,name,icon,time}=cast;
  const title=(compact?stamp(time)+' · ':'')+name+' · Wowhead';
  return ItemLinks.render({spellID:id},spellIcon(id,name,icon)+(compact?'':`<span>${esc(name)}</span>`),
   `class="delta-spell" data-ability="${id}" title="${esc(title)}" aria-label="${esc(title)}"`);
 }
 function score(profiles,metric){
  const values=profiles.map(({player})=>player[metric]);
  const cards=profiles.map(({side,player,fight},i)=>`<div class="delta-card" data-side="${side}">
   ${image('classicon_'+String(player.className).toLowerCase())}
   <div><b>${esc(player.name)}</b><small>${side.toUpperCase()} · ${esc(player.className)} · ${esc(globalThis.GuildView?.specName(player.specName)??player.specName)}</small>
   <small>${esc(fight.name)} · ${stamp(fight.durationMs)}</small></div>
   <strong>${number(values[i])} <small>${metric.toUpperCase()}</small></strong></div>`);
  const diff=values.every(Number.isFinite)?values[0]-values[1]:null;
  return cards.join(`<div class="delta-gap" data-side="${diff<0?'b':'a'}"><small>Δ A − B</small><strong>${number(diff,true)}</strong><small>${diff!==null&&values[1]>0?number(100*diff/values[1],true)+'%':'—'}</small></div>`);
 }
 function equipment(profiles,labels,catalog){
  const dolls=profiles.map((p,i)=>Doll.render({player:p.player,other:profiles[1-i].player,labels,catalog,side:p.side})).join('');
  return `<div class="delta-block delta-gear"><div class="delta-head"><h3>Экипировка</h3><label><input type="checkbox" data-only> Только различия</label></div>
   <p class="description">Цветной рамкой выделены вещи, которых нет у второго игрока.</p><div class="doll-pair">${dolls}</div></div>`;
 }
 // Both series start at pull. Shorten the last bucket, never pad a shorter fight with zeroes.
 function series(packet,actor,duration,step,metric){
  const bins=Array(Math.ceil(duration/step)).fill(0),casts=[],counts=new Map();
  const abilities=new Map((packet.abilities??[]).map(a=>[a.gameID,a]));
  for(const tuple of packet.events){
   const e=BattleTimeline.decode(tuple);
   if(e.sourceID!==actor||!Number.isFinite(e.time)||e.time<0||e.time>=duration)continue;
   if(e.type===(metric==='hps'?'heal':'damage')){
    const i=Math.floor(e.time/step);
    if(!Number.isFinite(e.amount))bins[i]=NaN;
    else bins[i]+=e.amount*1000/Math.min(step,duration-i*step);
   }
   if(e.type!=='cast'||!Number.isSafeInteger(e.abilityID)||e.abilityID<=1)continue;
   const id=e.abilityID,ability=abilities.get(id);
   const name=ability?.name??('Способность #'+id);
   if(!counts.has(id))counts.set(id,{id,name,icon:ability?.icon,count:0});
   const record=counts.get(id);
   record.count++;casts.push({...record,time:e.time});
  }
  return {bins,casts,counts};
 }
 function applications(data,profiles){
  const ids=[...new Set(data.flatMap(d=>[...d.counts.keys()]))];
  const rows=ids.map(id=>{
   const records=data.map(d=>d.counts.get(id)),values=records.map(r=>r?.count??0);
   return {cast:records.find(Boolean),values,peak:Math.max(...values)};
  }).sort((a,b)=>b.peak-a.peak);
  const max=rows[0]?.peak;
  return `<div class="delta-head"><h3>Применения</h3><small>Количество кастов</small></div>
   <div class="delta-counts delta-labels"><span>Способность</span>${profiles.map(p=>`<b data-side="${p.side}">${esc(p.player.name)}</b>`).join('')}<span>Δ A − B</span></div>
   ${rows.map(({cast,values})=>`<div class="delta-counts">${spell(cast)}${values.map((n,i)=>`<div data-side="${profiles[i].side}">${n}<div class="delta-meter"><i style="width:${100*n/max}%"></i></div></div>`).join('')}<b data-side="${values[0]>=values[1]?'a':'b'}">${number(values[0]-values[1],true)}</b></div>`).join('')||'<p>Нет событий с выбранными фильтрами.</p>'}`;
 }
 function chart(root,profiles,packets,metric){
  const duration=Math.min(...profiles.map(p=>p.fight.durationMs));
  const step=Math.max(1000,Math.ceil(duration/96000)*1000);
  const data=packets.map((packet,i)=>series(packet,profiles[i].player.actorID,duration,step,metric));
  const diff=data[0].bins.map((v,i)=>v-data[1].bins[i]);
  const max=Math.max(1,...diff.filter(Number.isFinite).map(Math.abs));
  const graph=root.querySelector('.delta-graph');
  graph.innerHTML=`<div class="delta-head"><h3><span>Разница</span> ${metric.toUpperCase()}</h3>
   <div class="delta-key">${profiles.map(p=>`<b data-side="${p.side}">${esc(p.player.name)}</b>`).join('')}</div></div>
   <div class="delta-bars">${diff.map(d=>`<div data-side="${d>=0?'a':'b'}" ><i style="${d>=0?'bottom':'top'}:50%;height:${Number.isFinite(d)?Math.abs(d)/max*47:0}%"></i></div>`).join('')}
   <input type="range" min="0" max="${diff.length-1}" value="0" aria-label="Интервал боя"><output></output></div>
   <div class="delta-axis">${Array.from({length:7},(_,i)=>`<span>${stamp(i*duration/6)}</span>`).join('')}</div>
   <div class="delta-head"><h3>Заклинания</h3><small class="delta-window"></small></div><div class="delta-lanes"></div>
   <small><span>Только события игрока за общий отрезок боя</span> · 0:00 – ${stamp(duration)} · <span>Шаг</span> ${step/1000} <span>сек.</span></small>`;
  const bars=graph.querySelector('.delta-bars'),slider=bars.querySelector('input'),out=bars.querySelector('output');
  const lanes=graph.querySelector('.delta-lanes');
  let last=-1;
  function show(index){
   const time=index*step;
   const readout=stamp(time)+' – '+stamp(Math.min(duration,time+step))+' · '+number(diff[index],true)+' '+metric.toUpperCase();
   out.textContent=readout;slider.value=index;slider.setAttribute('aria-valuetext',readout);
   const pos=(index+.5)*100/diff.length;
   out.style.left=pos+'%';out.style.transform='translateX('+(-pos)+'%)';
   bars.style.setProperty('--pos',pos+'%');
   const from=Math.min(Math.max(0,time-15000),Math.max(0,duration-30000)),to=Math.min(duration,from+30000);
   if(last===from)return;
   last=from;
   graph.querySelector('.delta-window').textContent=stamp(from)+' – '+stamp(to);
   lanes.innerHTML=data.map(({casts},i)=>{
    const visible=casts.filter(e=>e.time>=from&&e.time<to);
    return `<div data-side="${profiles[i].side}" class="delta-track"><b>${esc(profiles[i].player.name)}</b><div>${visible.map(e=>spell(e,true)).join('')||'—'}</div></div>`;
   }).join('');
   watch(lanes);
  }
  slider.oninput=()=>show(+slider.value);
  slider.onpointermove=e=>{
   if(e.pointerType!=='mouse')return;
   const bounds=bars.getBoundingClientRect();
   show(Math.max(0,Math.min(diff.length-1,Math.floor((e.clientX-bounds.left)/bounds.width*diff.length))));
  };
  show(0);
  const list=root.querySelector('.delta-applications');
  list.innerHTML=applications(data,profiles);watch(list);
 }
 async function mount(root,profiles,labels,catalog){
  let metric=profiles.every(p=>(p.player.hps??0)>(p.player.dps??0))?'hps':'dps';
  root.innerHTML=`<div class="delta-head"><h2>Сравнение игроков</h2><div class="delta-switch"><button data-metric="dps">DPS</button><button data-metric="hps">HPS</button></div></div>
   <div class="delta-scores"></div><div class="delta-block delta-graph" >Загружаются события боя…</div>
   <div class="delta-split"><div class="delta-block delta-applications"></div>${equipment(profiles,labels,catalog)}</div>`;
  watch(root.querySelector('.delta-gear'));
  let packets;
  const redraw=()=>{
   root.querySelector('.delta-scores').innerHTML=score(profiles,metric);
   for(const b of root.querySelectorAll('[data-metric]'))b.setAttribute('aria-pressed',String(metric===b.dataset.metric));
   if(packets)chart(root,profiles,packets,metric);
  };
  redraw();
  for(const b of root.querySelectorAll('[data-metric]'))b.onclick=()=>{metric=b.dataset.metric;redraw();};
  root.onmouseover=e=>{
   const id=e.target.closest('[data-ability]')?.dataset.ability;
   if(id)for(const a of root.querySelectorAll('[data-ability]'))a.classList.toggle('linked',a.dataset.ability===id);
  };
  root.onmouseout=()=>root.querySelectorAll('.linked').forEach(el=>el.classList.remove('linked'));
  const loaded=await Promise.all(profiles.map(p=>BattleTimeline.load(p.fight).catch(()=>null)));
  if(!root.isConnected)return;
  if(loaded.some(p=>p?.status!=='available')||profiles.some(p=>!(p.fight.durationMs>0))){
   root.querySelector('.delta-graph').textContent='Для графика и сравнения заклинаний нужны полные события обоих боёв.';
   root.querySelector('.delta-applications').textContent='Для графика и сравнения заклинаний нужны полные события обоих боёв.';
   return;
  }
  packets=loaded;redraw();
 }
 return {mount,series,spellIcon,watch};
})();
