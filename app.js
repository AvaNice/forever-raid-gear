'use strict';
// Demo records are synthetic; the published app can load a public WCL snapshot. No API credentials in the browser.
const classes = [
  ['Паладин', '#f3a5cc', ['Защита', 'Свет', 'Воздаяние']],
  ['Воин', '#c69b6d', ['Оружие', 'Неистовство', 'Защита']],
  ['Охотник', '#aad372', ['Повелитель зверей', 'Стрельба', 'Выживание']],
  ['Разбойник', '#fff468', ['Ликвидация', 'Бой', 'Скрытность']],
  ['Жрец', '#eeeeee', ['Послушание', 'Свет', 'Тьма']],
  ['Шаман', '#528ce5', ['Стихии', 'Совершенствование', 'Исцеление']],
  ['Маг', '#69ccf0', ['Тайная магия', 'Огонь', 'Лёд']],
  ['Чернокнижник', '#ac8bd4', ['Колдовство', 'Демонология', 'Разрушение']],
  ['Друид', '#ff9c45', ['Баланс', 'Сила зверя', 'Страж', 'Исцеление']]
];
// Encounter names follow the English Warcraft Logs Forever menus, checked 2026-12-18.
const raids = [
  {name:'Hyjal Summit',zone:3002,bosses:['Bandalar, Summit Guardian','Old Gloomlurker','Gharalis the Abyssal','Kathris the Haunted','Ancient of Decay','Time-Lost Battalion','Sylvestris Dusksong','Anara Chillwind','Elder Minderel','Tracker Stillwind','Council of Thorns','Nythus the Dreambound','The Wild King']},
  {name:'Barrow Deeps',zone:3003,bosses:['Chillhowl','Elder Tangleclaw','Khalith the Dreadspinner','Well of Sorrow','Amethrax',"Del’lynar Songwood",'Ravus and Darlissa','Sonya Darkhallow','Umbrinoth']},
  {name:"Onyxia’s Lair",zone:3001,bosses:['Onyxia']}
];
let bosses = raids[0].bosses;
const slots = [
  ['head','Голова','M7 17V9a5 5 0 0 1 10 0v8l-3 3v-6h-4v6z M7 10h10 M12 4v7'],
  ['neck','Шея','M5 5c0 12 14 12 14 0 M12 14l4 4-4 4-4-4z'],
  ['shoulders','Плечи','M3 9l5-4 4 3 4-3 5 4-2 7-5-2-2 3-2-3-5 2z'],
  ['back','Спина','M8 4h8l5 16-9-3-9 3z M8 4l4 13 4-13'],
  ['chest','Грудь','M8 4l4 3 4-3 5 4-3 5-2-2v10H8V11l-2 2-3-5z'],
  ['shirt','Рубашка','M8 4l4 2 4-2 5 5-4 3-1-2v11H8V10l-1 2-4-3z'],
  ['tabard','Гербовая накидка','M7 3h10v18l-5-3-5 3z M9 7h6 M12 7v7'],
  ['wrists','Запястья','M7 3l10 3-2 15-10-3z M6 13l10 3 M7 8l10 3'],
  ['hands','Кисти рук','M6 12V6h3v5-8h3v8-7h3v8-5h3v10l-5 4H8l-5-7 2-2 3 3'],
  ['waist','Пояс','M3 8h18v9H3z M9 7h6v11H9z M11 11h2v3h-2z'],
  ['legs','Ноги','M6 3h12l2 18h-6l-2-11-2 11H4z M6 7h12'],
  ['feet','Ступни','M7 3h9v12l5 3v3H6V10z M7 7h9'],
  ['rings','Кольца','M17 13a6 6 0 1 1-10 0 M8 5h8l2 4-6 6-6-6z M6 9h12 M9 5l3 10 3-10'],
  ['trinkets','Аксессуары','M12 2l8 6-3 12H7L4 8z M12 6l4 5-4 6-4-6z'],
  ['weapon','Правая рука','M5 20L19 4l2-1-1 5L7 21z M5 13l6 6 M3 21l3-3'],
  ['offhand','Левая рука','M12 3l8 3v7c0 5-8 9-8 9s-8-4-8-9V6z M12 6v12 M7 10h10'],
  ['relic','Реликвия','M6 4h12v16H6z M9 8h6 M9 12h6 M9 16h4']
];
const state={classIndex:0,specIndex:0,raid:0,boss:0,slot:'neck',tab:'gear',sampleSize:20,playerPanel:'gear',talentTree:null,detail:'player',player:0,item:null};
try{const saved=Number(localStorage.getItem('forever-gear-sample-size'));if(Number.isInteger(saved)&&saved>=1)state.sampleSize=Math.min(20,saved);}catch{}
let roster=[];
let liveDataset=null,liveStatus='loading',liveRequest=null;
const snapshotRequests=new Map();
const raidPlanState={bosses:new Map(),hours:4,attempts:1,threshold:30,excluded:new Set(),activeRequests:0,plan:null};
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function gearSampleSize(){return roster.filter(p=>p.equipment[state.slot]?.length).length;}
function rankingMetric(){return (state.classIndex===0&&state.specIndex===1||state.classIndex===4&&state.specIndex<2||state.classIndex===5&&state.specIndex===2||state.classIndex===8&&state.specIndex===3)?'hps':'dps';}
function metricLabel(){return rankingMetric().toUpperCase();}
function scoreText(player){return scoreValue(player)?.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1})??'—';}
function realSnapshot(){return liveDataset?.snapshots.find(s=>s.classIndex===state.classIndex&&s.specIndex===state.specIndex&&s.zoneID===raids[state.raid].zone&&s.encounterName===bosses[state.boss]&&(s.metric??'dps')===rankingMetric());}
const $=id=>document.getElementById(id);
function slotLabel(slot){return slot==='relic'&&![0,5,8].includes(state.classIndex)?'Дальний бой':slots.find(s=>s[0]===slot)[1];}
function svg(slot){const path=slots.find(s=>s[0]===slot)[2];return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;}
function itemMetadata(item){return liveDataset?.items?.[String(item.itemID??item.id)];}
function qualityClass(item){const q=itemMetadata(item)?.quality;return ['poor','common','uncommon','rare','epic','legendary','artifact'].includes(q)?'q-'+q:'';}
function tooltipAttrs(item,withEnchants=false){return `data-tooltip-item="${escapeHTML(item.itemID??item.id)}" data-tooltip-name="${item.name}" data-tooltip-level="${Number(item.itemLevel)||''}" data-tooltip-slot="${slotLabel(item.slot)}" data-tooltip-enchants="${escapeHTML(JSON.stringify(withEnchants?(globalThis.EnchantDisplay?.lines??(()=>[]))(item):[]))}"`;}
function icon(item,withEnchants=false){const meta=itemMetadata(item);const url=meta?.iconURL??item.iconURL;const safeURL=typeof url==='string'&&/^https:\/\/(thewowdb\.com|render\.worldofwarcraft\.com|wow\.zamimg\.com)\//.test(url)?url:null;return `<span class="item-icon variant-${item.variant} ${qualityClass(item)}" ${tooltipAttrs(item,withEnchants)}>${svg(item.slot)}${safeURL?'<img src="'+escapeHTML(safeURL)+'" alt="" decoding="async" referrerpolicy="no-referrer">':''}</span>`;}
function generate(){
  if(liveDataset){
    const snapshot=realSnapshot();
    roster=(snapshot?.players??[]).filter(p=>p.rank<=state.sampleSize).map(player=>({...player,className:snapshot.className,rawName:player.name,name:escapeHTML(player.name),guild:escapeHTML(player.guild),realm:escapeHTML(player.realm),equipment:Object.fromEntries(slots.map(([slot])=>[slot,(player.equipment[slot]??[]).map(item=>({...item,name:escapeHTML(item.name),source:escapeHTML(item.source)}))]))}));
    if(typeof AppRoutes!=='undefined')AppRoutes.resolvePlayer();return;
  }
  roster=[];
}

function popularity(){
  const counts=new Map();
  roster.forEach((player,index)=>{
    const seen=new Set();
    player.equipment[state.slot].forEach(item=>{
      if(seen.has(item.id))return;seen.add(item.id);
      if(!counts.has(item.id))counts.set(item.id,{item,players:[]});
      counts.get(item.id).players.push(index);
    });
  });
  return [...counts.values()].sort((a,b)=>b.players.length-a.players.length);
}
function setTab(tab){const top=['gear','players','consumables'].includes(tab);if(top)state.topTab=tab;const previous=state.tab;state.tab=tab;if(tab==='guild'&&previous!=='guild'&&typeof GuildView!=='undefined')GuildView.openCurrent?.();if(top){generate();state.player=Math.max(0,Math.min(state.player,roster.length-1));render();if(liveDataset)ensureSnapshot();}else renderMain();}
function revealTopPanel(panel){
  if(innerWidth<=900||panel.getBoundingClientRect?.().top < -120){
    panel.scrollIntoView({behavior:'smooth',block:'start'});
  }
}
function choosePlayer(index){if(typeof AppRoutes!=='undefined')AppRoutes.clearPendingItem();state.talentTree=null;state.item=null;state.player=index;state.detail='player';renderMain();renderDetail();revealTopPanel($('inspector'));}
function contextChanged(){state.talentTree=null;bosses=raids[state.raid].bosses;state.boss=Math.min(state.boss,bosses.length-1);state.player=0;state.item=null;state.detail='player';generate();render();if(liveDataset)ensureSnapshot();}
async function fetchSnapshot(snapshot){
 if(!snapshot?.dataFile||snapshot.players)return;
 if(snapshotRequests.has(snapshot))return snapshotRequests.get(snapshot);
 if(!/^snapshots\/[0-9-]+\.json$/.test(snapshot.dataFile))return;
 snapshot.fetching=true;
 const pending=(async()=>{
 try{
  const response=await fetch('./data/'+snapshot.dataFile+'?v='+encodeURIComponent(liveDataset.generatedAt),{cache:'no-cache'});if(!response.ok)throw Error('Snapshot unavailable');
  const data=await response.json();if(data.classIndex!==snapshot.classIndex||data.specIndex!==snapshot.specIndex||data.encounterID!==snapshot.encounterID||(data.metric??'dps')!==(snapshot.metric??'dps')||!Array.isArray(data.players))throw Error('Invalid snapshot');
  for(const p of data.players)if(!/^https:\/\/forever\.warcraftlogs\.com\/reports\/[a-zA-Z0-9]+#fight=[0-9]+$/.test(p.reportURL))throw Error('Invalid source');
  Object.assign(snapshot,data,{fetching:false});
  delete snapshot.fetchError;
 }catch{snapshot.fetching=false;snapshot.fetchError=true;}
 })();snapshotRequests.set(snapshot,pending);try{await pending;}finally{snapshotRequests.delete(snapshot);}
}
async function ensureSnapshot(){
 const snapshot=realSnapshot();await fetchSnapshot(snapshot);
 if(realSnapshot()===snapshot){generate();render();}
}
function setRaidAttempts(value,bossID){
 const n=Number(value);if(!Number.isFinite(n))return;
 const selection=raidPlanState.bosses.get(raids[state.raid].zone);if(!selection)return;
 const attempts=Math.max(1,Math.min(20,Math.floor(n)));
 if(bossID===undefined){raidPlanState.attempts=attempts;selection.defaultAttempts=attempts;selection.attempts.clear();}
 else selection.attempts.set(bossID,attempts);
 renderRaidPlan();
}
function renderRaidPlan(){
 if(typeof AppRouter!=='undefined')AppRouter.refresh();
 if(typeof RaidPlan==='undefined')return;
 const raid=raids[state.raid],bossList=liveDataset?.catalog?.find(z=>z.id===raid.zone)?.encounters??raid.bosses.map((name,id)=>({id,name}));
 const signature=bossList.map(b=>b.id).join(',');let selection=raidPlanState.bosses.get(raid.zone);
 if(!selection||selection.signature!==signature){selection={signature,ids:new Set(bossList.map(b=>b.id)),defaultAttempts:raidPlanState.attempts,attempts:new Map()};raidPlanState.bosses.set(raid.zone,selection);}
 if(liveDataset&&raidPlanState.routeSelection?.zone===raid.zone){const pending=raidPlanState.routeSelection,valid=new Set(bossList.map(b=>b.id));selection={signature,ids:new Set([...pending.ids].filter(id=>valid.has(id))),defaultAttempts:pending.defaultAttempts,attempts:new Map([...pending.attempts].filter(([id])=>valid.has(id)))};raidPlanState.bosses.set(raid.zone,selection);raidPlanState.routeSelection=null;}
 const snapshots=bossList.filter(b=>selection.ids.has(b.id)).map(b=>({...b,snapshot:liveDataset?.snapshots.find(s=>s.zoneID===raid.zone&&s.encounterID===b.id&&s.classIndex===state.classIndex&&s.specIndex===state.specIndex&&(s.metric??'dps')===rankingMetric())}));
 const options={...raidPlanState,attempts:selection.defaultAttempts,attemptsByBoss:Object.fromEntries(selection.attempts),top:Math.min(state.sampleSize,liveDataset?.limits?.consumables??20),raidName:raid.name};
 const plan=RaidPlan.build(snapshots.map(b=>({id:b.id,name:b.name,players:b.snapshot?.players??[]})),liveDataset?.consumableCatalog??{},options);raidPlanState.plan=plan;
 const loading=snapshots.filter(b=>b.snapshot?.dataFile&&!b.snapshot.players&&!b.snapshot.fetchError);
 $('raidPlanView').innerHTML=RaidPlan.controls(bossList,selection.ids,plan.options)+RaidPlan.render(plan,raidPlanState.excluded,loading.length);
 const refresh=()=>renderRaidPlan();
 $('planAll').onclick=()=>{selection.ids=new Set(bossList.map(b=>b.id));refresh();};$('planNone').onclick=()=>{selection.ids.clear();refresh();};
 $('planRetry').hidden=!snapshots.some(b=>b.snapshot?.fetchError);$('planRetry').onclick=()=>{snapshots.forEach(b=>{if(b.snapshot)delete b.snapshot.fetchError;});refresh();};
 $('raidPlanView').querySelectorAll('[data-plan-boss]').forEach(input=>input.onchange=()=>{const id=Number(input.dataset.planBoss);input.checked?selection.ids.add(id):selection.ids.delete(id);refresh();});
 $('planAttempts').onchange=e=>setRaidAttempts(e.target.value);
 $('raidPlanView').querySelectorAll('[data-plan-attempts]').forEach(input=>input.onchange=()=>setRaidAttempts(input.value,Number(input.dataset.planAttempts)));
 for(const [id,key,min,max]of [['planHours','hours',.25,12],['planThreshold','threshold',1,100]])$(id).onchange=e=>{const n=Number(e.target.value);if(!Number.isFinite(n))return;raidPlanState[key]=Math.max(min,Math.min(max,key==='hours'?n:Math.floor(n)));refresh();};
 $('raidPlanView').querySelectorAll('[data-plan-item]').forEach(input=>{input.onclick=e=>e.stopPropagation();input.onchange=()=>{const id=Number(input.dataset.planItem);input.checked?raidPlanState.excluded.delete(id):raidPlanState.excluded.add(id);refresh();};});
 const copy=$('planCopy');if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(globalThis.I18n?I18n.text(RaidPlan.copyText(raidPlanState.plan,raidPlanState.excluded)):RaidPlan.copyText(raidPlanState.plan,raidPlanState.excluded));const status=$('planCopyStatus');if(status)status.textContent='Список скопирован.';}catch{const status=$('planCopyStatus');if(status)status.textContent='Не удалось скопировать. Можно выделить список вручную.';}};
 for(const entry of loading.filter(b=>!b.snapshot.fetching).slice(0,Math.max(0,3-raidPlanState.activeRequests))){raidPlanState.activeRequests++;fetchSnapshot(entry.snapshot).finally(()=>{raidPlanState.activeRequests--;if(state.tab==='raidPlan')renderRaidPlan();});}
}
function render(){
  const cls=classes[state.classIndex];
  if(liveDataset){const snapshot=realSnapshot();document.querySelector('.demo-caption').textContent=snapshot?.updatedAt?'Выборка: '+new Date(snapshot.rankingFetchedAt??snapshot.updatedAt).toLocaleString(globalThis.I18n?.locale??'ru-RU'):'Сбор данных по очереди';const progress=liveDataset.collection;if(progress)$('queueStatus').textContent=progress.coverage?`Круг ${Math.ceil(progress.roundDepth/10)} из ${Math.ceil((liveDataset.limits?.equipment??20)/10)} · до ${progress.roundDepth} игроков: обработано ${progress.coverage[progress.roundDepth]} из ${progress.total} выборок`:`Проверено выборок: ${progress.completed} из ${progress.total} · остальные в очереди`;}
  $('raidCrumb').textContent=raids[state.raid].name;
  $('raidArtName').textContent=raids[state.raid].name;
  $('bossCount').textContent='('+bosses.length+')';
  $('bossSelect').innerHTML=bosses.map((boss,i)=>'<option value="'+i+'">'+boss+'</option>').join('');
  $('bossSelect').value=String(state.boss);
  $('bossName').textContent=bosses[state.boss];$('crumb').textContent=bosses[state.boss];
  $('specTag').textContent=`${cls[0]} · ${cls[2][state.specIndex]}`;$('specTag').style.color=cls[1];
  $('bosses').innerHTML=bosses.map((boss,i)=>`<button class="boss-button ${i===state.boss?'active':''}" data-boss="${i}" aria-pressed="${i===state.boss}"><span class="boss-number">${String(i+1).padStart(2,'0')}</span>${boss}<span class="arrow">›</span></button>`).join('');
  $('bosses').querySelectorAll('button').forEach(button=>button.onclick=()=>{state.boss=Number(button.dataset.boss);contextChanged();});
  renderMain();renderDetail();
}
function liveMessage(){return liveStatus==='error'?'<div class="empty-state" role="status"><h2>Не удалось загрузить данные</h2><p>Проверь соединение и попробуй ещё раз.</p><button type="button" data-live-retry>Повторить загрузку</button></div>':'<div class="empty-state" role="status" aria-live="polite"><h2>Загрузка данных…</h2><p>Загружаем реальные данные Warcraft Logs.</p></div>';}
function bindLiveRetry(root){root.querySelectorAll('[data-live-retry]').forEach(button=>button.onclick=()=>loadLiveData());}
function renderMain(){
 if(typeof AppRouter!=='undefined')AppRouter.refresh();
  $('sampleSize').value=String(state.sampleSize);$('sampleSizeValue').textContent='Топ '+state.sampleSize;
  $('playersTab').textContent='Игроки';$('playersHeading').textContent='Топ '+state.sampleSize+' игроков';
  $('rankingLabel').textContent='Рейтинг по '+metricLabel();
  const planning=state.tab==='raidPlan',reportsMode=state.tab==='reports',guildMode=state.tab==='guild',mentorMode=state.tab==='mentor';
  $('mentorView').hidden=!mentorMode;$('mentorTab').classList.toggle('active',mentorMode);$('mentorTab').setAttribute('aria-pressed',mentorMode);document.querySelector('.app').classList.toggle('mentor-mode',mentorMode);$('reportsView').hidden=!reportsMode;$('reportsTab').classList.toggle('active',reportsMode);$('reportsTab').setAttribute('aria-pressed',reportsMode);
  $('topTab').classList.toggle('active',!planning&&!guildMode&&!reportsMode&&!mentorMode);$('topTab').setAttribute('aria-pressed',!planning&&!guildMode&&!reportsMode&&!mentorMode);
  document.querySelector('.app').classList.toggle('guild-mode',guildMode||reportsMode||mentorMode);
  $('guildView').hidden=!guildMode;
  const guildPage=guildMode?globalThis.GuildView?.state.mode:null;
  for(const [id,page] of [['guildTab','players'],['guildFightsTab','fights'],['guildRankingsTab','rankings']]){
   const active=guildPage===page;
   $(id).classList.toggle('active',active);$(id).setAttribute('aria-pressed',active);
  }
  document.querySelector('.sample-control').hidden=planning||guildMode||reportsMode||mentorMode;
  document.querySelector('.app').classList.toggle('planner-mode',planning);
  $('raidPlanView').hidden=!planning;$('raidPlanTab').classList.toggle('active',planning);$('raidPlanTab').setAttribute('aria-pressed',planning);
  $('bossName').textContent=planning?raids[state.raid].name:bosses[state.boss];$('crumb').textContent=planning?'Расходники на рейд':bosses[state.boss];
  $('heroHint').textContent=planning?'Отметь боссов и настрой запас расходников на рейд.':({
    players:'Выбери игрока, чтобы открыть экипировку, таланты и сравнение.',
    consumables:'Открой строку, чтобы увидеть игроков, использовавших расходник.'
  })[state.tab]??'Выбери слот для рейтинга предметов. Нажми на процент, чтобы увидеть владельцев.';
  if(typeof ItemTooltips!=='undefined')ItemTooltips.hide();
  $('gearView').hidden=state.tab!=='gear';$('playersView').hidden=state.tab!=='players';$('consumablesView').hidden=state.tab!=='consumables';
  $('consumablesTab').classList.toggle('active',state.tab==='consumables');$('consumablesTab').setAttribute('aria-pressed',state.tab==='consumables');
  if(typeof ConsumeView!=='undefined'){$('consumables').innerHTML=ConsumeView.render(roster.filter(p=>p.rank<=(liveDataset?.limits?.consumables??20)));$('consumables').querySelectorAll('[data-consumer]').forEach(button=>button.onclick=()=>choosePlayer(Number(button.dataset.consumer)));}
  $('gearTab').classList.toggle('active',state.tab==='gear');$('playersTab').classList.toggle('active',state.tab==='players');
  $('gearTab').setAttribute('aria-pressed',state.tab==='gear');$('playersTab').setAttribute('aria-pressed',state.tab==='players');
  if(mentorMode){$('crumb').textContent='Ментор';$('raidCrumb').textContent='';if(typeof MentorView!=='undefined')MentorView.mount($('mentorView'));return;}
  if(reportsMode){$('crumb').textContent='Логи и сравнение';$('raidCrumb').textContent='';ReportView.mount($('reportsView'));return;}
  if(guildMode){
   $('raidCrumb').textContent='';$('crumb').textContent=globalThis.GuildView?.pageTitle()??'';
   globalThis.GuildView?.mount($('guildView'));return;
  }
  if(!liveDataset){for(const id of ['items','players','consumables','raidPlanView']){$(id).innerHTML=liveMessage();bindLiveRetry($(id));}return;}
  if(planning){renderRaidPlan();return;}
  $('slots').innerHTML=slots.map(([key,label])=>`<button class="slot-button ${state.slot===key?'active':''}" data-slot="${key}" title="${slotLabel(key)}" aria-label="${slotLabel(key)}" aria-pressed="${state.slot===key}">${svg(key)}</button>`).join('');
  $('slots').querySelectorAll('button').forEach(button=>button.onclick=()=>{state.slot=button.dataset.slot;state.item=null;state.detail='player';renderMain();renderDetail();});
  $('slotTitle').textContent=slotLabel(state.slot);
  $('slotTitle').nextElementSibling.textContent=(state.slot==='rings'||state.slot==='trinkets')?'Доля игроков с предметом в любом из двух слотов · сумма может превышать 100%':'Доля персонажей с предметом в выбранном слоте';
  const list=popularity(),sample=gearSampleSize();
  $('items').innerHTML=list.map(({item,players},i)=>`<div class="item-row ${String(state.item)===String(item.id)?'selected':''}" data-item="${i}" ${tooltipAttrs(item)}>${typeof ItemLinks!=='undefined'?ItemLinks.render(item,icon(item)):icon(item)}<span class="item-body">${typeof ItemLinks!=='undefined'?ItemLinks.render(item,item.name,`class="item-name ${qualityClass(item)}"`):`<span class="item-name ${qualityClass(item)}">${item.name}</span>`}<span class="item-meta">${item.itemLevel?'Уровень предмета '+item.itemLevel:slotLabel(item.slot)}</span><span class="bar"><span style="width:${players.length/Math.max(1,sample)*100}%"></span></span></span><button type="button" class="item-owners" aria-label="Показать игроков с ${item.name}"><span class="item-count">${Math.round(players.length/Math.max(1,sample)*100)}%<small>${players.length} из ${sample} с экипировкой</small></span><span class="item-arrow">›</span></button></div>`).join('');
  if(!list.length&&roster.length)$('items').innerHTML='<div class="empty-state">Нет предметов в этом слоте.</div>';
  $('items').querySelectorAll('[data-item]').forEach(button=>button.onclick=event=>{if(event.target.closest?.('a'))return;state.item=list[Number(button.dataset.item)].item.id;state.detail='item';renderMain();renderDetail();revealTopPanel($('inspector'));});
  const bestScore=Math.max(0,...roster.map(scoreValue).filter(Number.isFinite));
  $('players').innerHTML=roster.map((p,i)=>`<button aria-pressed="${state.detail==='player'&&state.player===i}" class="roster-row ${state.detail==='player'&&state.player===i?'selected':''}" data-player="${i}"><span class="rank">${String(p.rank).padStart(2,'0')}</span><span class="player-info"><strong>${p.name}</strong><small>‹${p.guild}› · ${p.realm}</small></span><span class="rank-chart" aria-hidden="true"><i style="width:${bestScore?100*(scoreValue(p)??0)/bestScore:0}%"></i></span><span class="score">${scoreText(p)}<small>${metricLabel()}</small></span><span class="item-arrow">›</span></button>`).join('');
  $('players').querySelectorAll('button').forEach(button=>button.onclick=()=>choosePlayer(Number(button.dataset.player)));
  if(liveDataset){
    if(!roster.length){const message='<div class="empty-state">'+(realSnapshot()?.players?.length?'Для выбранного топ-'+state.sampleSize+' игроки ещё не загружены.':'Для этой комбинации данные ещё не собраны.')+'</div>';$('items').innerHTML=message;$('players').innerHTML=message;}
    document.querySelectorAll('.tag').forEach(el=>el.textContent=roster.length+' из '+state.sampleSize+' игроков · '+gearSampleSize()+' с данными слота');

    $('slotTitle').nextElementSibling.textContent='Доля игроков с предметом среди '+gearSampleSize()+' с доступной экипировкой слота'+((state.slot==='rings'||state.slot==='trinkets')?' · сумма может превышать 100%':'');
  }
}
function renderDetail(){
 if(typeof AppRouter!=='undefined')AppRouter.refresh();
  if(typeof ItemTooltips!=='undefined')ItemTooltips.hide();
  if(!liveDataset){$('inspector').innerHTML=liveMessage();bindLiveRetry($('inspector'));return;}
  if(!roster.length){const snapshot=realSnapshot();$('inspector').innerHTML='<div class="empty-state"><h2>'+(snapshot?.dataFile&&!snapshot.players&&!snapshot.fetchError?'Загрузка данных…':'Нет загруженных комплектов')+'</h2><p>'+(snapshot?.players?.length?'В выбранном топ-'+state.sampleSize+' пока нет загруженных игроков.':snapshot?.fetchError?'Не удалось загрузить выборку. Выбери босса повторно, чтобы попробовать ещё раз.':snapshot?.dataFile&&snapshot.count?'Загружается выбранная выборка…':snapshot?.status==='empty'?'В доступном рейтинге этой специализации пока нет результатов.':'Эта выборка в очереди. Собираем до 20 игроков с вещами, талантами и расходниками.')+'</p></div>';return;}
  if(state.detail==='item'){
    const selected=popularity().find(x=>String(x.item.id)===String(state.item));
    if(!selected){state.detail='player';renderDetail();return;}
    $('inspector').innerHTML=`<div class="inspector-head"><div class="eyebrow">КТО НОСИТ ЭТОТ ПРЕДМЕТ</div><div class="selected-top-item">${icon(selected.item)}<h2 class="${qualityClass(selected.item)}">${typeof ItemLinks!=='undefined'?ItemLinks.render(selected.item,selected.item.name):selected.item.name}</h2></div><p class="description">${slotLabel(state.slot)}${selected.item.source?' · '+selected.item.source:''}</p><span class="stat-chip">${selected.players.length} из ${gearSampleSize()} с экипировкой · ${Math.round(selected.players.length/Math.max(1,gearSampleSize())*100)}%</span></div><div class="inspector-label">ВЫБЕРИ ИГРОКА, ЧТОБЫ УВИДЕТЬ КОМПЛЕКТ</div>${selected.players.map(i=>{const p=roster[i];return `<button class="player-button" data-player="${i}"><span class="rank">#${p.rank}</span><span><strong>${p.name}</strong><small>‹${p.guild}›</small></span><span class="score">${scoreText(p)}</span><span>›</span></button>`;}).join('')}<p class="description">Экипировка из указанного боя Warcraft Logs.</p>`;
    $('inspector').querySelectorAll('[data-player]').forEach(button=>button.onclick=()=>choosePlayer(Number(button.dataset.player)));
    return;
  }
  const p=roster[state.player];
  const panelTabs=`<div class="player-panel-tabs"><button data-player-panel="gear" aria-pressed="${state.playerPanel==='gear'}" class="${state.playerPanel==='gear'?'active':''}">Экипировка</button><button data-player-panel="talents" aria-pressed="${state.playerPanel==='talents'}" class="${state.playerPanel==='talents'?'active':''}">Таланты</button><button data-player-panel="compare" aria-pressed="${state.playerPanel==='compare'}" class="${state.playerPanel==='compare'?'active':''}">Сравнить</button></div>`;
  $('inspector').innerHTML=panelTabs+(state.playerPanel==='compare'?compareGear(p):state.playerPanel==='talents'?playerHeader(p)+(typeof TalentView!=='undefined'?TalentView.render(p,state.talentTree):'<div class="empty-state">Таланты ещё не загружены.</div>'):paperdoll(p)+(typeof ConsumeView!=='undefined'?ConsumeView.player({...p,specName:realSnapshot()?.specName??p.specName},liveDataset?.limits?.consumables??20,{zoneID:raids[state.raid].zone}):''));
  $('inspector').querySelectorAll('[data-top-player]').forEach(select=>select.onchange=()=>{
    const rank=Number(select.value);
    if(select.dataset.topPlayer==='B'){state.peer=rank;renderDetail();return;}
    const peer=Number($('inspector').querySelector('[data-top-player="B"]').value);
    state.peer=rank===peer?p.rank:peer;
    choosePlayer(roster.findIndex(player=>player.rank===rank));
  });
  $('inspector').querySelectorAll('[data-swap-ranks]').forEach(button=>button.onclick=()=>{
    state.peer=p.rank;
    choosePlayer(roster.findIndex(player=>player.rank===Number(button.dataset.swapRanks)));
  });
  $('inspector').querySelectorAll('[data-differences]').forEach(input=>input.onchange=()=>{state.differences=input.checked;});
  $('inspector').querySelectorAll('[data-player-panel]').forEach(button=>button.onclick=()=>{state.playerPanel=button.dataset.playerPanel;renderDetail();});
  $('inspector').querySelectorAll('[data-build-tree]').forEach(button=>button.onclick=()=>{state.talentTree=Number(button.dataset.buildTree);renderDetail();});
  if(liveDataset&&state.playerPanel!=='compare'){
    const link=document.createElement('a');link.textContent='Открыть исходный бой на Warcraft Logs ↗';link.href=p.reportURL;link.target='_blank';link.rel='noreferrer';link.className='report-link';$('inspector').append(link);
  }
  $('inspector').querySelectorAll('[data-gear-slot]').forEach(button=>button.onclick=()=>{state.slot=button.dataset.gearSlot;state.item=null;setTab('gear');revealTopPanel($('gearView'));});
}

function scoreValue(player){
  const value=player.score??player[rankingMetric()];
  return value!=null&&value!==''&&Number.isFinite(Number(value))?Number(value):null;
}
function scoreDelta(a,b){
  if(a===null||b===null)return '—';
  return (a-b).toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1,signDisplay:'exceptZero'});
}
function compareGear(player){
  const others=roster.filter(p=>p.rank!==player.rank);
  const peer=others.find(p=>p.rank===state.peer)??others[0];
  if(!peer)return '<p class="description">Для сравнения нужно минимум два игрока в выборке.</p>';
  const items=list=>list.map(item=>ItemLinks.render(item,`${icon(item,true)}<span>${item.name}${(globalThis.EnchantDisplay?.html??(()=>''))(item)}</span>`,`class="gear-link ${qualityClass(item)}" ${tooltipAttrs(item,true)}`)).join('')||'—';
  const ids=list=>list.map(item=>item.itemID??item.id).sort().join(',');
  const picker=(side,p,options)=>`<label>Игрок ${side}<select data-top-player="${side}">${options.map(o=>`<option value="${o.rank}" ${o===p?'selected':''}>#${o.rank} · ${o.name}</option>`).join('')}</select></label>`;
  const pairs=slots.filter(([slot])=>player.equipment[slot]?.length||peer.equipment[slot]?.length);
  return `<div class="gear-comparison">
    <div class="top-pickers">
      ${picker('A',player,roster)}
      <button data-swap-ranks="${peer.rank}" aria-label="Поменять A и B" title="Поменять A и B"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7h17l-4-4M21 17H4l4 4"/></svg></button>
      ${picker('B',peer,others)}
    </div>
    <div class="top-kpi">
      <span>A · ${metricLabel()} <b>${scoreText(player)}</b></span>
      <span>Δ A − B <b>${scoreDelta(scoreValue(player),scoreValue(peer))}</b></span>
      <span>B · ${metricLabel()} <b>${scoreText(peer)}</b></span>
    </div>
    <label class="difference-filter"><input type="checkbox" data-differences ${state.differences?'checked':''}> Только различия</label>
    ${pairs.map(([slot])=>{
      const a=player.equipment[slot],b=peer.equipment[slot];
      return `<section class="gear-pair" data-same="${ids(a)===ids(b)}"><h3>${slotLabel(slot)}</h3><div>${items(a)}</div><div>${items(b)}</div></section>`;
    }).join('')}
    <div class="top-reports">${[player,peer].map(p=>`<a class="report-link" target="_blank" rel="noopener noreferrer" href="${escapeHTML(p.reportURL)}">${p.name} · WCL ↗</a>`).join('')}</div>
    <p class="identical">${pairs.length?'Экипировка совпадает.':'Нет загруженных комплектов'}</p>
  </div>`;
}

function playerHeader(p){
  const cls=classes[state.classIndex],key=['paladin','warrior','hunter','rogue','priest','shaman','mage','warlock','druid'][state.classIndex];
  const values=roster.map(scoreValue).filter(Number.isFinite);
  const average=values.length?values.reduce((sum,n)=>sum+n,0)/values.length:null;
  return `<div class="inspector-head top-profile">
    <img width="44" height="44" alt="" referrerpolicy="no-referrer" src="https://wow.zamimg.com/images/wow/icons/large/classicon_${key}.jpg">
    <div><div class="player-title">${p.name}<span>#${p.rank} / ${state.sampleSize}</span></div>
    <div class="description"><span style="color:${cls[1]}">${cls[0]} · ${cls[2][state.specIndex]}</span>${p.race?' · '+escapeHTML(p.race):''}${p.guild?' · ‹'+p.guild+'›':''}</div></div>
  </div>
  <div class="top-kpi">
    <span>${metricLabel()} <b>${scoreText(p)}</b></span>
    <span>Среднее по выборке <b>${average===null?'—':average.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1})}</b></span>
    <span>Δ ${metricLabel()} <b>${scoreDelta(scoreValue(p),average)}</b></span>
  </div>`;
}
function paperdoll(p){
  const rows=slots.map(([slot])=>{
    const list=p.equipment[slot],label=slotLabel(slot);
    const buttons=list.map(item=>{
      const attrs=`class="paper-link ${qualityClass(item)}" ${tooltipAttrs(item,true)}`,body=`${icon(item,true)}<span>${item.name}${(globalThis.EnchantDisplay?.html??(()=>''))(item)}</span>`;
      return typeof ItemLinks!=='undefined'?ItemLinks.render(item,body,attrs):`<span ${attrs}>${body}</span>`;
    }).join('');
    return `<div class="top-slot ${state.slot===slot?'current':''}">
      <button data-gear-slot="${slot}" aria-pressed="${state.slot===slot}">${label}</button>
      ${buttons||'<span class="no-item">—</span>'}
    </div>`;
  });
  return `${playerHeader(p)}<div class="paperdoll">${rows.join('')}</div>`;
}

$('classSelect').innerHTML=classes.map(([name],i)=>`<option value="${i}">${name}</option>`).join('');
$('raidSelect').innerHTML=raids.map((raid,i)=>`<option value="${i}">${raid.name}</option>`).join('');
$('bossSelect').onchange=event=>{state.boss=Number(event.target.value);contextChanged();};
$('raidSelect').onchange=event=>{state.raid=Number(event.target.value);state.boss=0;contextChanged();};
function renderSpecs(){$('specSelect').innerHTML=classes[state.classIndex][2].map((name,i)=>`<option value="${i}">${name}</option>`).join('');}
$('classSelect').onchange=event=>{state.classIndex=Number(event.target.value);state.specIndex=liveDataset?.snapshots.find(s=>s.classIndex===state.classIndex)?.specIndex??0;renderSpecs();$('specSelect').value=String(state.specIndex);contextChanged();};
$('specSelect').onchange=event=>{state.specIndex=Number(event.target.value);contextChanged();};
$('consumablesTab').onclick=()=>setTab('consumables');
$('raidPlanTab').onclick=()=>setTab('raidPlan');
$('guildTab').onclick=()=>AppRoutes.apply({parts:['guild','players']});
$('guildFightsTab').onclick=()=>AppRoutes.apply({parts:['guild','fights']});
$('guildRankingsTab').onclick=()=>AppRoutes.apply({parts:['guild','rankings']});
$('mentorTab').onclick=()=>setTab('mentor');
$('reportsTab').onclick=()=>setTab('reports');
$('topTab').onclick=()=>setTab(state.topTab??'gear');
$('sampleSize').oninput=event=>{const size=Number(event.target.value);if(!Number.isInteger(size)||size<1||size>20)return;state.sampleSize=size;try{localStorage.setItem('forever-gear-sample-size',String(size));}catch{}generate();state.player=Math.max(0,Math.min(state.player,roster.length-1));render();};
$('gearTab').onclick=()=>setTab('gear');$('playersTab').onclick=()=>setTab('players');
const brandIcon=$('brandIcon'),siteFavicon=$('siteFavicon');
if(brandIcon&&siteFavicon?.href)brandIcon.src=siteFavicon.href;
renderSpecs();generate();render();

async function loadLiveData(){
  if(liveRequest)return liveRequest;
  if(location.protocol==='file:'){liveStatus='error';render();return;}
  liveStatus='loading';render();
  liveRequest=(async()=>{try{
    const response=await fetch('./data/live.json',{cache:'no-cache'});
    if(!response.ok)throw Error('HTTP '+response.status);
    const data=await response.json();
    if(data.schemaVersion!==1||data.source!=='warcraftlogs'||!Array.isArray(data.snapshots)||!data.snapshots.length||!Array.isArray(data.catalog))throw Error('Unsupported live dataset');
    for(const snapshot of data.snapshots){for(const player of snapshot.players??[]){if(!/^https:\/\/forever\.warcraftlogs\.com\/reports\/[a-zA-Z0-9]+#fight=[0-9]+$/.test(player.reportURL))throw Error('Invalid source link');}}
    liveDataset=data;
    if(typeof ItemTooltips!=='undefined')ItemTooltips.configure(data.items);
    if(typeof TalentView!=='undefined')TalentView.configure(data.talentCatalogs);
    for(const raid of raids){const zone=data.catalog.find(z=>z.id===raid.zone);if(zone?.encounters?.length)raid.bosses=zone.encounters.map(e=>e.name);}
    const first=data.snapshots.find(s=>s.count>0||s.players?.length)??data.snapshots[0];state.raid=raids.findIndex(r=>r.zone===first.zoneID);state.classIndex=first.classIndex;state.specIndex=first.specIndex;
    state.boss=raids[state.raid].bosses.indexOf(first.encounterName);
    liveStatus='ready';generate();
    $('classSelect').value=String(state.classIndex);renderSpecs();$('specSelect').value=String(state.specIndex);$('raidSelect').value=String(state.raid);
    document.querySelector('.demo-caption').textContent='Обновлено: '+new Date(data.generatedAt).toLocaleString(globalThis.I18n?.locale??'ru-RU');
    document.querySelector('#playersView .section-heading p').textContent='Один лучший результат на персонажа · Warcraft Logs';
    if(typeof AppRoutes==='undefined'||!AppRoutes.reapply())contextChanged();
  }catch(error){liveDataset=null;liveStatus='error';roster=[];document.querySelector('.demo-caption').textContent='Не удалось загрузить данные';render();}})();
  try{await liveRequest;}finally{liveRequest=null;}
}
loadLiveData();
