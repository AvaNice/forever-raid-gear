'use strict';
globalThis.CombatDetails=(()=>{
 const states=new Map(),types=['damage','healing','utility'],esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=n=>Number.isFinite(n)?n.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1}):'—',text=s=>globalThis.I18n?.text(s)??s;
 const stamp=t=>Math.floor(t/60000)+':'+String(Math.floor(t/1000)%60).padStart(2,'0');
 const fields={damage:['name','damageTaken','dtps','hits','receivedHealing'],healing:['name','healingDone','hps','receivedHealing'],utility:['name','dispels','interrupts','steals']};
 const defaults={damage:'damageTaken',healing:'healingDone',utility:'dispels'};
 function summarize(packet,f){
  const rows=new Map((f.players??[]).map(p=>[p.actorID,{...p,damageTaken:0,receivedHealing:0,healingDone:0,hits:0,dispels:0,interrupts:0,steals:0,damageActivityMs:0,healingActivityMs:0,unknownDamage:false,unknownReceived:false,unknownHealing:false,damageDetails:new Map(),healingDetails:new Map(),utilityDetails:new Map()}]));
  const add=(map,id,e)=>{let item=map.get(id);if(!item){item={abilityID:e.abilityID,extraAbilityID:e.extraAbilityID,sourceID:e.sourceID,targetID:e.targetID,type:e.type,amount:0,unknown:false,count:0,first:e.time};map.set(id,item);}item.count++;if(Number.isFinite(e.amount))item.amount+=Math.max(0,e.amount);else item.unknown=true;};
  // Use short gaps between the player's output events as a fallback when the table has no active time.
  const last=new Map();
  for(const tuple of packet.events){const e=BattleTimeline.decode(tuple),source=rows.get(e.sourceID),target=rows.get(e.targetID),amount=Number.isFinite(e.amount)?Math.max(0,e.amount):0;
   if(source&&(e.type==='heal'||e.type==='damage')){
    const key=e.sourceID+':'+e.type,previous=last.get(key),gap=e.time-previous;
    if(gap>0&&gap<=10000)source[e.type==='heal'?'healingActivityMs':'damageActivityMs']+=gap;
    last.set(key,e.time);
   }
   if(e.type==='damage'&&target){target.damageTaken+=amount;target.hits++;target.unknownDamage||=!Number.isFinite(e.amount);add(target.damageDetails,e.sourceID+':'+e.abilityID,e);}
   if(e.type==='heal'){
    if(target){target.receivedHealing+=amount;target.unknownReceived||=!Number.isFinite(e.amount);}
    if(source){source.healingDone+=amount;source.unknownHealing||=!Number.isFinite(e.amount);add(source.healingDetails,e.abilityID+':'+e.targetID,e);}
   }
   if(source&&['dispel','interrupt','steal'].includes(e.type)){source[e.type==='dispel'?'dispels':e.type==='interrupt'?'interrupts':'steals']++;add(source.utilityDetails,[e.type,e.abilityID,e.extraAbilityID,e.targetID].join(':'),e);}
  }
  for(const row of rows.values()){if(row.unknownDamage)row.damageTaken=null;if(row.unknownReceived)row.receivedHealing=null;if(row.unknownHealing)row.healingDone=null;row.dtps=packet.status==='available'&&f.durationMs>0&&row.damageTaken!==null?row.damageTaken*1000/f.durationMs:null;row.hps=packet.status==='available'&&f.durationMs>0&&row.healingDone!==null?row.healingDone*1000/f.durationMs:null;}
  return [...rows.values()];
 }
 function deathRecaps(packet,f,actorID){
  const deaths=new Map((f.deaths??[]).filter(death=>death.actorID===actorID&&Number.isFinite(death.timeMs)).map(death=>[death.timeMs,death]));
  const deathIndices=new Map(),incoming=[];
  for(const [index,row] of (packet?.events??[]).entries()){
   if(row[1]==='death'&&(row[3]??row[2])===actorID&&Number.isFinite(row[0])){
    deathIndices.set(row[0],index);
    if(!deaths.has(row[0]))deaths.set(row[0],{timeMs:row[0]});
   }else if((row[1]==='damage'||row[1]==='heal')&&row[3]===actorID&&Number.isFinite(row[0])){
    const event=BattleTimeline.decode(row);
    if(event.amount===null||event.amount>0)incoming.push({...event,index});
   }
  }
  const ordered=[...deaths.values()].sort((a,b)=>a.timeMs-b.timeMs);
  return ordered.map((death,i)=>{
   const previous=ordered[i-1]?.timeMs??-Infinity,endIndex=deathIndices.get(death.timeMs)??Infinity;
   const recent=incoming.filter(event=>event.time>=Math.max(0,death.timeMs-8000)&&event.time>previous&&
    (event.time<death.timeMs||(event.time===death.timeMs&&event.index<endIndex)));
   return {death,events:recent.sort((a,b)=>a.time-b.time||a.index-b.index)};
  });
 }
 function restore(key,params){for(const view of types){const prefix='combat'+view;states.set(key+':'+view,{sort:fields[view].includes(params[prefix+'Sort'])?params[prefix+'Sort']:defaults[view],direction:params[prefix+'Direction']==='asc'?'asc':'desc',search:String(params[prefix+'Search']??'').slice(0,200)});}}
 function capture(key){const result={};for(const view of types){const s=states.get(key+':'+view);if(s){const prefix='combat'+view;result[prefix+'Sort']=s.sort;result[prefix+'Direction']=s.direction;if(s.search)result[prefix+'Search']=s.search;}}return result;}
 function mount(root,f,report,{view='damage',onChange}={}){
  if(!root||!types.includes(view))return;const key=(f.key??f.reportCode+':'+f.id)+':'+view;let s=states.get(key);if(!s){s={sort:defaults[view],direction:'desc',search:''};states.set(key,s);}let packet=null,error=false;
  const name=id=>(packet?.actors??report.masterData?.actors??[]).find(a=>a.id===id)?.name??f.players.find(p=>p.actorID===id)?.name??(id==null?'—':'#'+id);
  const ability=id=>text((packet?.abilities??report.masterData?.abilities??[]).find(a=>a.gameID===id)?.name??(id===1?'Ближний бой':'Способность #'+id));
  const spell=id=>id>1&&globalThis.ItemLinks?ItemLinks.render({spellID:id},esc(ability(id))+' ↗', 'title="Wowhead"'):esc(ability(id));
  const details=row=>{const entries=[...(view==='damage'?row.damageDetails:view==='healing'?row.healingDetails:row.utilityDetails).values()].sort((a,b)=>view==='utility'?b.count-a.count:b.amount-a.amount);return `<details class="combat-player"><summary>${esc(row.name)}</summary><div class="combat-events">${entries.map(e=>{const type=view==='damage'?'damage-taken':view==='healing'?'healing':e.type==='interrupt'?'interrupts':e.type==='steal'?'buffs':'dispels',url=`https://forever.warcraftlogs.com/reports/${f.reportCode}#fight=${Number(f.id)}&type=${type}&${view==='damage'?'target':'source'}=${row.actorID}&ability=${Number(e.abilityID)}`;return `<div>${spell(e.abilityID)}${e.extraAbilityID?` · ${spell(e.extraAbilityID)}`:''} · <a href="${esc(url)}" target="_blank" rel="noopener">WCL ↗</a><small>${view==='damage'?'Источник: ':'Цель: '}${esc(name(view==='damage'?e.sourceID:e.targetID))} · ${view==='utility'?num(e.count):num(e.unknown?null:e.amount)+' · '+num(e.count)+' '+text('событий')} · ${stamp(e.first)}</small></div>`;}).join('')||'<span>События не зарегистрированы.</span>'}</div></details>`;};
  function render(){if(root.isConnected===false)return;const labels={name:'Игрок',damageTaken:'Получено урона',dtps:'DTPS',hits:'Попадания',receivedHealing:'Получено лечения',healingDone:'Исходящее лечение',hps:'HPS',dispels:'Диспелы',interrupts:'Прерывания',steals:'Похищения эффектов'};
   const rows=packet?summarize(packet,f).filter(r=>r.name.toLocaleLowerCase().includes(s.search.toLocaleLowerCase())).sort((a,b)=>{if(s.sort==='name')return (s.direction==='asc'?1:-1)*a.name.localeCompare(b.name);if(a[s.sort]===null)return b[s.sort]===null?0:1;if(b[s.sort]===null)return -1;return(s.direction==='asc'?1:-1)*(a[s.sort]-b[s.sort]);}):[];
   root.innerHTML=`<label class="combat-search">Поиск игрока<input type="search" data-combat-search value="${esc(s.search)}" placeholder="Имя игрока"></label>${error?'<p role="status">Не удалось загрузить события. <button data-combat-retry>Повторить</button></p>':!packet?`<p role="status">${f.timeline?.file?'Загружаются события боя…':'События боя в очереди сбора.'}</p>`:`${packet.status!=='available'?'<p class="description">События догружаются; показаны загруженные значения.</p>':''}${view==='healing'?'<p class="description">Лечение по событиям; поглощения не включены.</p>':''}<div class="battle-table-scroll"><table class="battle-table combat-table"><thead><tr>${fields[view].map(field=>`<th scope="col" aria-sort="${s.sort===field?s.direction==='asc'?'ascending':'descending':'none'}"><button data-combat-sort="${field}">${labels[field]}${s.sort===field?s.direction==='asc'?' ↑':' ↓':''}</button></th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${fields[view].map(field=>`<td>${field==='name'?details(row):num(row[field])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}`;
  }
  const load=()=>{error=false;render();BattleTimeline.load(f).then(data=>{packet=data;render();}).catch(()=>{error=true;render();});};
  root.onclick=e=>{const button=e.target.closest('[data-combat-sort]');if(button){const value=button.dataset.combatSort;s.direction=s.sort===value&&s.direction==='desc'?'asc':'desc';s.sort=value;render();onChange?.();}if(e.target.closest('[data-combat-retry]'))load();};
  root.oninput=e=>{if(!e.target.hasAttribute('data-combat-search'))return;s.search=e.target.value;const cursor=e.target.selectionStart;render();const input=root.querySelector('[data-combat-search]');input?.focus();if(cursor!=null)input?.setSelectionRange(cursor,cursor);onChange?.();};
  load();
 }
 return {summarize,deathRecaps,restore,capture,mount};
})();
