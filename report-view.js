'use strict';
globalThis.ReportView=(()=>{
 const queueURL='https://forever-log-intake.peppyacorn65536.chatgpt.site',valid=v=>/^[A-Za-z0-9]{16}$/.test(v??'');
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pane=()=>({code:'',boss:'',fight:'all',report:null,status:'',busy:false,sort:'dps',direction:'desc',performanceSort:'damage',performanceDirection:'desc',targets:null,targetSort:'damage',targetDirection:'desc',profile:null,tree:null});
 const state={a:pane(),b:pane(),compare:false,layouts:{},panels:['overview']},reports=new Map();let host=null,timer=null,headers=[],lastPoll=0,sequence=0;
 const date=t=>new Date(t).toLocaleString(globalThis.I18n?.locale??'ru-RU',{dateStyle:'short',timeStyle:'short'});
 const slotNames={shoulders:'Плечи',wrists:'Запястья',rings:'Кольца',trinkets:'Аксессуары',relic:'Дальний бой / реликвия',head:'Голова',neck:'Шея',shoulder:'Плечи',back:'Спина',chest:'Грудь',shirt:'Рубашка',tabard:'Гербовая накидка',wrist:'Запястья',hands:'Кисти рук',waist:'Пояс',legs:'Ноги',feet:'Ступни',finger:'Кольца',trinket:'Аксессуары',weapon:'Правая рука',offhand:'Левая рука',ranged:'Реликвия'};
 const duration=t=>Math.floor(t/60000)+':'+String(Math.floor(t/1000)%60).padStart(2,'0');
 function reportFromURL(value){try{const u=new URL(value);if(u.protocol!=='https:'||u.hostname!=='forever.warcraftlogs.com'||u.username||u.password||!/^\/reports\/[A-Za-z0-9]{16}\/?$/.test(u.pathname))return null;const fight=new URLSearchParams(u.hash.slice(1)).get('fight')??u.searchParams.get('fight');return {code:u.pathname.split('/')[2],fight:/^[1-9]\d*$/.test(fight??'')?fight:'all'};}catch{return null;}}
 const codeFromURL=value=>reportFromURL(value)?.code??null;
 async function openURL(side,value){const link=reportFromURL(value);if(!link||!['a','b'].includes(side))return false;rememberRequest(link.code,'checking','',true);Object.assign(state[side],pane(),link,{report:reports.get(link.code)??null});await load(side,true);return true;}

 const key=(side,f)=>'compare:'+side+':'+f.reportCode+':'+f.id;
 const chosen=p=>p.report?.fights?.find(f=>String(f.id)===p.fight);
 const scope=p=>(p.report?.fights??[]).filter(f=>!p.boss||f.name===p.boss).sort((a,b)=>a.date-b.date);
 const active=()=>state.compare?['a','b']:['a'];
 const layoutFor=type=>state.layouts[type]??'columns';
 let stopRowWatch=()=>{};
 function alignRows(root){
  const pairs=[];
  for(const panel of root.querySelectorAll('.report-pair')){
   const panes=panel.querySelectorAll('.report-pane'),tables=[...panes].map(p=>[...p.querySelectorAll('table.battle-table')]);
   for(const table of tables.flat())for(const row of table.rows)row.style.height='';
   if(panel.dataset.layout!=='columns'||panes.length!==2)continue;
   for(let i=0;i<Math.min(tables[0].length,tables[1].length);i++){
    const a=tables[0][i].rows,b=tables[1][i].rows;
    for(let j=0;j<Math.min(a.length,b.length);j++)pairs.push([a[j],b[j]]);
   }
  }
  const sizes=pairs.map(([a,b])=>Math.max(a.getBoundingClientRect().height,b.getBoundingClientRect().height));
  pairs.forEach(([a,b],i)=>{if(sizes[i]>0)a.style.height=b.style.height=sizes[i]+'px';});
 }
 function watchRows(root){
  alignRows(root);if(typeof ResizeObserver==='undefined'||typeof MutationObserver==='undefined')return;
  let frame=null;const schedule=()=>{if(frame!==null)return;frame=requestAnimationFrame(()=>{frame=null;if(root.isConnected!==false&&!root.hidden)alignRows(root);});};
  const resize=new ResizeObserver(schedule),changes=new MutationObserver(schedule);
  for(const pane of root.querySelectorAll('.report-pane'))resize.observe(pane);
  changes.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['open']});
  stopRowWatch=()=>{resize.disconnect();changes.disconnect();if(frame!==null)cancelAnimationFrame(frame);frame=null;};
 }
 const historyKey='flh-report-requests',requested=new Map();
 try{const saved=JSON.parse(localStorage.getItem(historyKey)??'[]');if(Array.isArray(saved))for(const item of saved.slice(0,200))if(valid(item?.code))requested.set(item.code,{code:item.code,title:String(item.title??'').slice(0,200),requestedAt:Number(item.requestedAt)||0,status:String(item.status??'requested')});}catch{}
 function rememberRequest(code,status='requested',title='',newRequest=false){if(!valid(code)||!newRequest&&!requested.has(code))return;const old=requested.get(code);requested.set(code,{code,status,title:String(title||old?.title||'').slice(0,200),requestedAt:newRequest?Date.now():old?.requestedAt??Date.now()});try{localStorage.setItem(historyKey,JSON.stringify([...requested.values()].sort((a,b)=>b.requestedAt-a.requestedAt).slice(0,200)));}catch{}}
 function reportGroups(list,requests,current={}){
  const cached=new Map(list.filter(h=>valid(h.code)).map(h=>[h.code,h])),mine=new Set(requests.filter(r=>valid(r.code)).map(r=>r.code));
  const option=r=>{const h=cached.get(r.code),isGuild=h?.source==='guild',status=h?.catalogVersion===2&&h.fightCount===0&&h.collectedCount===0?'empty':h?.collectedCount>0?(h.collectedCount<h.fightCount?'loading':'available'):r.status??'requested';return {code:r.code,title:h?.title||r.title||r.code,startTime:h?.startTime||r.requestedAt||0,isGuild,status};};
  const own=requests.filter(r=>valid(r.code)).sort((a,b)=>b.requestedAt-a.requestedAt).map(option),guild=list.filter(h=>h.source==='guild'&&!mine.has(h.code)&&valid(h.code)&&!(h.catalogVersion===2&&h.fightCount===0&&h.collectedCount===0)).map(option),groups=[{label:'Мои запросы',options:own},{label:'Логи I SHO',options:guild}];
  if(valid(current.code)&&!mine.has(current.code)&&!guild.some(r=>r.code===current.code))groups.push({label:'Открыт по ссылке',options:[option({code:current.code,title:current.report?.title,requestedAt:current.report?.startTime,status:'requested'})]});
  return groups.filter(g=>g.options.length);
 }
 function reportOptions(side){const statuses={available:'Загружен',queued:'В очереди',loading:'Загружается',checking:'Запрошен',requested:'Запрошен',empty:'Нет боёв',unavailable:'Недоступен',error:'Ошибка загрузки'};return '<option value="">Выбрать отчёт</option>'+reportGroups(headers,[...requested.values()],state[side]).map(group=>`<optgroup label="${esc(group.label)}">${group.options.map(r=>`<option value="${r.code}" ${r.code===state[side].code?'selected':''}>${r.startTime?esc(date(r.startTime))+' · ':''}${esc(r.title)} · ${r.isGuild?'I SHO':'По ссылке'} · ${statuses[r.status]??'Запрошен'}</option>`).join('')}</optgroup>`).join('');}
 function captureRoute(){const params={compare:state.compare?'1':undefined,b:state.compare?state.b.code||undefined:undefined,panels:state.panels.join(','),layouts:state.compare?Object.entries(state.layouts).filter(([,v])=>['columns','stacked'].includes(v)).map(([k,v])=>k+':'+v).join(',')||undefined:undefined};for(const side of active()){const p=state[side],f=chosen(p);Object.assign(params,{[side+'Boss']:p.boss||undefined,[side+'Fight']:p.fight,[side+'Sort']:p.sort,[side+'Direction']:p.direction,[side+'SummarySort']:p.performanceSort,[side+'SummaryDirection']:p.performanceDirection,[side+'Targets']:p.targets===null?undefined:p.targets.join(',')||'none',[side+'TargetSort']:p.targetSort,[side+'TargetDirection']:p.targetDirection,[side+'Player']:p.profile??undefined,[side+'Tree']:p.tree??undefined});if(f){for(const [k,v]of Object.entries({...BattleTimeline.capture(key(side,f)),...PlayerActions.capture(key(side,f)),...globalThis.CombatDetails?.capture(key(side,f))}))params[side+'_'+k]=v;}}return {parts:['reports',...(state.a.code?[state.a.code]:[])],params};}
 function applyRoute(route){const q=route?.params??{};state.compare=q.compare==='1'||valid(q.b);state.layouts={};for(const value of String(q.layouts??'').slice(0,400).split(',')){const [panel,layout]=value.split(':');if(['results','damage','healing','utility','timeline','actions','mechanics','targets'].includes(panel)&&['columns','stacked'].includes(layout))state.layouts[panel]=layout;}state.panels=[String(q.panels??'').split(',').find(x=>['overview','casts','advice','gear','results','damage','healing','utility','timeline','actions','mechanics','targets'].includes(x))??'overview'];for(const side of ['a','b']){const code=side==='a'?route.parts[1]:q.b,p=state[side];if(p.code!==(valid(code)?code:'')){p.request=++sequence;p.busy=false;}p.code=valid(code)?code:'';p.report=reports.get(p.code)??null;p.boss=String(q[side+'Boss']??'').slice(0,200);p.fight=/^\d+$/.test(q[side+'Fight']??'')?q[side+'Fight']:'all';p.sort=['dps','hps','parse','deaths','itemLevel','name','flask'].includes(q[side+'Sort'])?q[side+'Sort']:'dps';p.direction=q[side+'Direction']==='asc'?'asc':'desc';p.performanceSort=['damage','dps','hps','parse','deaths','early','attempts','itemLevel','name'].includes(q[side+'SummarySort'])?q[side+'SummarySort']:'damage';p.performanceDirection=q[side+'SummaryDirection']==='asc'?'asc':'desc';p.profile=/^\d+$/.test(q[side+'Player']??'')?Number(q[side+'Player']):null;p.tree=/^[012]$/.test(q[side+'Tree']??'')?Number(q[side+'Tree']):null;p.targets=q[side+'Targets']===undefined?null:q[side+'Targets'].split(',').map(Number).filter(n=>Number.isSafeInteger(n)&&n>0);p.targetSort=['damage','dps','name','share'].includes(q[side+'TargetSort'])?q[side+'TargetSort']:'damage';p.targetDirection=q[side+'TargetDirection']==='asc'?'asc':'desc';p.status='';if(p.code&&p.fight!=='all'){const params=Object.fromEntries(Object.entries(q).filter(([k])=>k.startsWith(side+'_')).map(([k,v])=>[k.slice(2),v]));const k='compare:'+side+':'+p.code+':'+p.fight;BattleTimeline.restore(k,params);PlayerActions.restore(k,params);globalThis.CombatDetails?.restore(k,params);}}}
 async function catalog(){try{const results=await Promise.all(['guild','imports'].map(async source=>{const r=await fetch('./data/'+source+'/index.json',{cache:'no-cache'});if(!r.ok)return [];const data=await r.json();return (data.reports??[]).filter(h=>(!globalThis.RaidScope||RaidScope.isRaidHeader(h))&&valid(h.code)&&!(h.catalogVersion===2&&h.fightCount===0&&h.collectedCount===0)).map(h=>({...h,source}));}));headers=[...new Map([...results[1],...results[0]].map(h=>[h.code,h])).values()].sort((a,b)=>b.startTime-a.startTime);}catch{} }
 async function load(side,submit=false){const p=state[side],code=p.code,header=headers.find(h=>h.code===code),revision=header?[header.collectedCount,header.catalogVersion,header.chemistryCount,header.parseUpdatedAt,header.mechanicsUpdatedAt,header.targetDamageUpdatedAt,header.timelineUpdatedAt,header.timelineCollected].join(':'):null;if(!valid(code)||p.busy)return;if(!submit&&p.report&&revision&&p.revision===revision)return;const request=p.request=++sequence;p.busy=true;p.status='Загрузка отчёта…';render();
  try{
   let report=submit?reports.get(code)??null:null,source=report?.source??null;const preferred=headers.find(h=>h.code===code)?.source;for(const folder of report?[]:preferred?[preferred]:['imports','guild']){const r=await fetch(`./data/${folder}/${code}.json?v=${Date.now()}`,{cache:'no-cache'});if(!r.ok)continue;const data=await r.json();if(data.code!==code||!Array.isArray(data.fights)||data.inaccessible)throw Error('Отчёт недоступен.');report=globalThis.RaidScope?RaidScope.filterReport(data):data;source=folder;break;}
   if(p.code!==code||p.request!==request)return;
   if(report){report.source=source;for(const f of report.fights){f.source=source;for(const player of f.players??[])for(const items of Object.values(player.equipment??{}))for(const item of items){const meta=(typeof liveDataset!=='undefined'?liveDataset?.items:null)?.[item.itemID];if(meta)Object.assign(item,meta,{itemID:item.itemID});}}rememberRequest(code,!report.fightCatalog||report.fights.length<report.fightCatalog.length?'loading':report.fightCatalog.length?'available':'empty',report.title);reports.set(code,report);p.report=report;p.revision=revision;p.status=report.catalogVersion===2&&!report.fightCatalog?.length?'В отчёте нет рейдовых боёв.':!report.fightCatalog||report.fights.length<report.fightCatalog.length?'Отчёт ещё загружается. Доступные бои уже можно смотреть.':'';}
   else{
    const r=await fetch(queueURL+(submit?'/reports':'/reports/'+code),{method:submit?'POST':'GET',headers:submit?{'Content-Type':'application/json'}:undefined,body:submit?JSON.stringify({url:'https://forever.warcraftlogs.com/reports/'+code}):undefined,signal:AbortSignal.timeout(20000)});
    if(p.code!==code||p.request!==request)return;if(r.status===429)throw Error('Очередь заполнена. Попробуй позже.');if(r.status===404){p.status='Нажми «Загрузить», чтобы добавить отчёт в очередь.';}else{if(!r.ok)throw Error('Не удалось связаться с очередью. Попробуй позже.');const job=await r.json();rememberRequest(code,job.status);p.status=({queued:'Отчёт в очереди. Проверяем обновления автоматически.',loading:'Загружаем отчёт. Проверяем обновления автоматически.',available:'Отчёт обработан. Ожидается публикация данных.',empty:'В отчёте нет рейдовых боёв.',unavailable:'Отчёт недоступен. Нужна ссылка на публичный отчёт.',error:'Не удалось обработать отчёт.'})[job.status]??'Отчёт в очереди.';}
   }
  }catch(e){if(p.code===code&&p.request===request){p.status=e.message;rememberRequest(code,'error');}}finally{if(p.code===code&&p.request===request){p.busy=false;render();}}
 }
 function profilePicker(side){
  const p=state[side],fight=chosen(p);
  if(!fight)return '<p class="selection-hint">Выбери попытку, чтобы открыть профили игроков.</p>';
  const players=fight.players.map((player,index)=>({player,index})).sort((a,b)=>a.player.name.localeCompare(b.player.name));
  return `<label class="profile-picker">Профиль игрока<select data-profile="${side}">
   <option value="">Выбери игрока</option>
   ${players.map(({player,index})=>`<option value="${index}" ${index===p.profile?'selected':''}>${esc(player.name)} · ${esc(globalThis.GuildView?.specName(player.specName)??player.specName??player.className)}</option>`).join('')}
  </select></label>`;
 }
 function selectedProfiles(){
  return active().map(side=>{
   const fight=chosen(state[side]),player=fight?.players[state[side].profile];
   if(!player)return null;
   return {side,player,fight,deaths:fight.deathsComplete?fight.deaths.filter(d=>d.actorID===player.actorID).length:null};
  }).filter(Boolean);
 }
 function profileSummary(profiles){
  if(!profiles.length)return '';
  const pair=profiles.length===2;
  const format=(n,signed=false)=>Number.isFinite(n)?n.toLocaleString(globalThis.I18n?.locale,{maximumFractionDigits:1,signDisplay:signed?'exceptZero':'auto'}):'—';
  const metrics=[['DPS',p=>p.player.dps],['HPS',p=>p.player.hps],['ilvl',p=>p.player.itemLevel],['Смерти',p=>p.deaths]];
  return `${pair?'<div class="delta-dashboard"></div>':''}<section class="profile-summary">
   <details ${pair?'class="profile-metrics"':'open'}><summary>Показатели игроков</summary>

   <table><thead><tr><th>Показатель</th>${profiles.map(({side,player})=>`<th data-side="${side}">${side.toUpperCase()} · ${esc(player.name)}</th>`).join('')}${pair?'<th>Δ A − B</th>':''}</tr></thead>
   <tbody>${metrics.map(([label,read])=>{
    const values=profiles.map(read),max=Math.max(0,...values.filter(Number.isFinite));
    const delta=values.every(Number.isFinite)?values[0]-values[1]:null;
    return `<tr><th scope="row">${label}</th>${values.map((v,i)=>`<td data-side="${profiles[i].side}" style="--share:${max&&Number.isFinite(v)?100*v/max:0}%">${format(v)}</td>`).join('')}${pair?`<td>${format(delta,true)}</td>`:''}</tr>`;
   }).join('')}</tbody></table></details>
   <div class="profile-details">${profiles.map(({side,fight})=>playerDetail(side,fight,pair)).join('')}</div>
  </section>`;
 }
 const panels={results:'Результаты боя',damage:'Полученный урон',healing:'Лечение',utility:'Диспелы и прерывания',timeline:'Таймлайн боя',actions:'Действия игрока',mechanics:'Разбор механик',targets:'Урон по целям'};
 function selectProfile(side,index){
  const p=state[side],fight=chosen(p);
  p.profile=index;
  p.tree=null;
  if(!fight)return;
  const id=fight.players[index]?.actorID,k=key(side,fight);
  BattleTimeline.restore(k,{...BattleTimeline.capture(k),tlPlayers:id==null?'':String(id),tlEvent:undefined});
  PlayerActions.restore(k,{...PlayerActions.capture(k),actionPlayer:id,actionSearch:''});
 }
 function bindProfiles(){
  host.querySelectorAll('[data-profile]').forEach(select=>select.onchange=()=>{
   selectProfile(select.dataset.profile,select.value===''?null:Number(select.value));
   if(!state.compare&&select.value!==''&&['overview','results','gear'].includes(state.panels[0]))state.panels=['advice'];
   render();
   host.querySelector(`[data-profile="${select.dataset.profile}"]`)?.focus({preventScroll:true});
  });
  host.querySelectorAll('[data-jump]').forEach(button=>button.onclick=()=>{
   const id=button.dataset.jump;
   state.panels=[id];
   host.querySelector('.report-body').dataset.tab=id;
   host.querySelectorAll('[data-jump]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
   host.querySelectorAll('[data-report-panel]').forEach(panel=>panel.open=panel.dataset.reportPanel===id);
   AppRouter.refresh();
  });
  host.querySelectorAll('.report-talents').forEach(container=>container.onclick=event=>{
   const button=event.target.closest('[data-build-tree]');
   if(!button)return;
   const side=button.closest('[data-profile-side]').dataset.profileSide;
   const p=state[side];
   p.tree=Number(button.dataset.buildTree);
   button.closest('.report-talents').innerHTML=TalentView.render(chosen(p).players[p.profile],p.tree);
  });
 }
 function recentReports(side){
  const available=headers.filter(h=>h.source==='guild'&&h.collectedCount>0).slice(0,5);
  if(!available.length)return '';
  return `<div class="recent-reports"><h3>Последние отчёты I SHO</h3>${available.map(h=>`
   <button data-recent="${h.code}" data-side="${side}">
    <span>${esc(h.title||h.code)}</span><small>${esc(date(h.startTime))}</small><b aria-hidden="true">→</b>
   </button>`).join('')}</div>`;
 }
 function controls(side){const p=state[side],fight=chosen(p),fights=scope(p),bosses=[...new Set((p.report?.fights??[]).map(f=>f.name))];return `<section class="report-selector" data-report-selector="${side}"><h3>${state.compare?'Бой '+side.toUpperCase():'Отчёт Warcraft Logs'}</h3>${fight?`<details class="fight-choice"><summary>${esc(fight.name)} · №${fight.id} · ${duration(fight.durationMs)} · <span>Сменить бой</span></summary>`:''}${p.report?`<details class="change-report" ${p.busy?'open':''}><summary>${esc(p.report.title)} · <span>Сменить отчёт</span></summary>`:''}<form data-report-form="${side}"><label>Ссылка на публичный отчёт<input name="url" type="url" required value="${p.code?'https://forever.warcraftlogs.com/reports/'+p.code:''}" placeholder="https://forever.warcraftlogs.com/reports/…"></label><button ${p.busy?'disabled':''}>Загрузить</button></form><label>Загруженные отчёты<select data-report-saved="${side}">${reportOptions(side)}</select></label>${p.report?'</details>':''}${p.status?`<p role="status">${esc(p.status)}</p>`:''}${p.report?`<label>Босс<select data-report-boss="${side}"><option value="">Все боссы</option>${bosses.map(b=>`<option ${b===p.boss?'selected':''} value="${esc(b)}">${esc(b)}</option>`).join('')}</select></label><div class="battle-attempts" role="group" aria-label="Попытки"><button data-report-attempt="all" class="${p.fight==='all'?'active':''}" aria-pressed="${p.fight==='all'}"><strong>Все попытки</strong><small>Сводка</small></button>${fights.map((f,i)=>`<button data-report-attempt="${f.id}" class="${String(f.id)===p.fight?'active':''} ${f.kill?'kill':'wipe'}" aria-pressed="${String(f.id)===p.fight}"><strong>№${i+1} · ${esc(f.name)}</strong><small>${f.kill?'✓ Убийство':'Вайп'} · ${duration(f.durationMs)}${globalThis.GuildBattle?.remainingHealth?.(f)??''}</small></button>`).join('')}</div>${fight?'</details>':''}${profilePicker(side)}`:p.busy?'':recentReports(side)}</section>`;}
 function playerDetail(side,f,paired){const p=state[side],player=f?.players[p.profile];if(!player)return '';const catalog=(typeof liveDataset!=='undefined'?liveDataset?.items:null)??{};return `<details class="report-player" data-profile-side="${side}" ${paired?'':'open'}><summary>${esc(player.name)} · ${paired?'Таланты и расходники':'Экипировка, таланты и расходники'}</summary>${paired?'':Doll.render({player,labels:slotNames,catalog,side})}<div class="report-talents">${TalentView.render(player,p.tree)}</div>${ConsumeView.player(player)}</details>`;}
 function block(type,side){const p=state[side],f=chosen(p);if(!p.report)return '<p class="description">Выбери и загрузи отчёт.</p>';if(!f&&p.fight!=='all')return '<p>Попытка ещё не загружена.</p>';if(type==='results')return f?GuildBattle.render(f,p.report,{sort:p.sort,direction:p.direction,specName:globalThis.GuildView?.specName}):GuildBattle.raidSummary(scope(p),{sort:p.performanceSort,direction:p.performanceDirection,specName:globalThis.GuildView?.specName});if(!f)return '<p class="description">Выбери конкретную попытку.</p>';if(['damage','healing','utility'].includes(type))return `<div data-report-combat="${type}"></div>`;if(type==='timeline')return `<div data-report-timeline="${side}"></div>`;if(type==='actions')return `<div data-report-actions="${side}"></div>`;if(type==='mechanics')return GuildBattle.mechanics(f);return GuildBattle.targetPanel(f,p.targets,p.targetSort,p.targetDirection);}
 function render(){if(!host||host.hidden)return;stopRowWatch();AppRouter.refresh();
  const expanded=[...host.querySelectorAll('[data-profile-side][open]')].map(el=>el.dataset.profileSide);
  const profiles=selectedProfiles(),paired=profiles.length===2;
  const tabs=Object.entries({...(paired?{overview:'Обзор',casts:'Способности'}:{}),...(profiles.length?{advice:'Разбор',gear:'Экипировка'}:{}),...(active().some(side=>chosen(state[side]))?panels:{results:panels.results})});
  const tab=tabs.some(([id])=>id===state.panels[0])?state.panels[0]:['overview','advice','results'].find(id=>tabs.some(([name])=>name===id));
  host.innerHTML=`<div class="section-heading"><div><h2>${paired?esc([...new Set(profiles.map(p=>p.fight.name))].join(' / ')):'Разбор логов'}</h2>${paired?'':'<p>Открой отчёт по ссылке или выбери из списка, затем укажи попытку и игрока.</p>'}</div><div class="report-commands">${paired?'<button data-exchange>⇄ &nbsp; <span>Поменять A и B</span></button>':''}<button id="reportCompare" class="${state.compare?'active':''}" aria-pressed="${state.compare}">${state.compare?'Убрать сравнение':'Сравнить игроков и бои'}</button></div></div><div class="report-selectors ${state.compare?'comparing':''}">${active().map(controls).join('')}</div>
  <div class="report-body" data-tab="${tab}">
  ${active().some(side=>state[side].report)?`<nav class="report-jumps" aria-label="Разделы отчёта">${tabs.map(([id,label])=>`<button data-jump="${id}" aria-pressed="${id===tab}">${label}</button>`).join('')}</nav>`:''}
  ${profiles.length?'<div class="advice"></div>':''}
  ${profileSummary(profiles)}
  ${Object.keys(panels).map(type=>`<details ${active().some(side=>type==='results'?state[side].report:chosen(state[side]))?'':'hidden'} class="battle-panel report-pair ${state.compare?'comparing':''}" data-layout="${layoutFor(type)==='columns'?'columns':'stacked'}" data-report-panel="${type}" ${type==='results'&&state.compare&&['code','fight','boss'].every(k=>state.a[k]===state.b[k])?'data-same':''} ${type===tab?'open':''}><summary>${panels[type]}${state.compare?`<select class="report-layout-control" data-report-layout="${type}" aria-label="Расположение блоков: ${panels[type]}"><option value="stacked" ${layoutFor(type)!=='columns'?'selected':''}>Друг под другом</option><option value="columns" ${layoutFor(type)==='columns'?'selected':''}>Слева / справа</option></select>`:''}</summary><div>${active().map(side=>`<section class="report-pane" data-report-side="${side}">${state.compare?`<div class="report-pane-label"><strong>Бой ${side.toUpperCase()}</strong><span>${esc(state[side].report?.title??state[side].code)}${chosen(state[side])?' · '+esc(chosen(state[side]).name)+' · '+duration(chosen(state[side]).durationMs):''}</span></div>`:''}${block(type,side)}</section>`).join('')}</div></details>`).join('')}</div>`;
  for(const side of expanded){
   const details=host.querySelector(`[data-profile-side="${side}"]`);
   if(details)details.open=true;
  }
  if(paired){
   const root=host.querySelector('.delta-dashboard');
   Delta.mount(root,profiles,slotNames,typeof liveDataset==='undefined'?{}:liveDataset?.items??{});
   host.querySelector('[data-exchange]').onclick=()=>{
    const route=captureRoute(),params={};
    for(const [k,v] of Object.entries(route.params)){
     const name=/^[ab][A-Z_]/.test(k)?(k[0]==='a'?'b':'a')+k.slice(1):k;
     params[name]=v;
    }
    params.b=state.a.code;
    applyRoute({parts:['reports',state.b.code],params});
    render();
   };
  }
  bindProfiles();
  if(profiles.length)globalThis.Delta?.watch(host.querySelector('.profile-details'));
  if(profiles.length){
   const [me,other]=profiles;
   globalThis.Advice?.mount(host.querySelector('.advice'),me.fight,me.player,other?.fight===me.fight?other.player:null);
   host.querySelector('.advice')?.addEventListener('click',e=>{const id=e.target.closest('[data-advice-go]')?.dataset.adviceGo;if(id)host.querySelector(`[data-jump="${id}"]`)?.click();});
  }
  watchRows(host);
  host.querySelectorAll('[data-report-layout]').forEach(input=>{input.onclick=e=>e.stopPropagation();input.onkeydown=e=>e.stopPropagation();input.onchange=()=>{const type=input.dataset.reportLayout;state.layouts[type]=input.value==='columns'?'columns':'stacked';input.closest('[data-report-panel]').dataset.layout=state.layouts[type];alignRows(host);AppRouter.refresh();};});
  host.querySelector('#reportCompare').onclick=()=>{state.compare=!state.compare;
   if(state.compare&&!state.b.code&&state.a.report){
    const {report,code,boss,fight,revision}=state.a;
    Object.assign(state.b,pane(),{report,code,boss,fight,revision});
   }
   render();};
  host.querySelectorAll('[data-report-form]').forEach(form=>form.onsubmit=e=>{e.preventDefault();const side=form.dataset.reportForm,value=new FormData(form).get('url');if(!reportFromURL(value)){form.querySelector('input').setCustomValidity('Нужна ссылка на отчёт forever.warcraftlogs.com');form.reportValidity();return;}openURL(side,value);});
  host.querySelectorAll('[data-report-form] input').forEach(el=>el.oninput=()=>el.setCustomValidity(''));
  host.querySelectorAll('[data-recent]').forEach(button=>button.onclick=()=>{
   const {side,recent}=button.dataset;
   Object.assign(state[side],pane(),{code:recent});
   load(side);
  });
  host.querySelectorAll('[data-report-saved]').forEach(el=>el.onchange=()=>{if(!valid(el.value))return;Object.assign(state[el.dataset.reportSaved],pane(),{code:el.value});load(el.dataset.reportSaved);});
  host.querySelectorAll('[data-report-boss]').forEach(el=>el.onchange=()=>{Object.assign(state[el.dataset.reportBoss],{boss:el.value,fight:'all',profile:null});render();});
  host.querySelectorAll('[data-report-selector]').forEach(el=>el.querySelectorAll('[data-report-attempt]').forEach(b=>b.onclick=()=>{Object.assign(state[el.dataset.reportSelector],{fight:b.dataset.reportAttempt,profile:null,targets:null});render();}));
  host.querySelectorAll('[data-report-side]').forEach(el=>{const side=el.dataset.reportSide,p=state[side],original=chosen(p),f=original?{...original,key:key(side,original),timelineStateKey:key(side,original)}:null;
   if(f){globalThis.RaidEffects?.mount(el.querySelector('[data-raid-effects]'),f,p.report);for(const view of ['damage','healing','utility'])globalThis.CombatDetails?.mount(el.querySelector('[data-report-combat="'+view+'"]'),f,p.report,{view,onChange:()=>AppRouter.refresh()});BattleTimeline.mount(el.querySelector('[data-report-timeline]'),f,p.report,{initialActorID:f.players[p.profile]?.actorID,rangeGroup:state.compare?'report-comparison':undefined,rangeSlot:side,onChange:()=>AppRouter.refresh()});PlayerActions.mount(el.querySelector('[data-report-actions]'),f,p.report,{initialActorID:f.players[p.profile]?.actorID,onChange:()=>AppRouter.refresh()});}
   el.querySelectorAll('[data-battle-player]').forEach(b=>b.onclick=()=>{selectProfile(side,Number(b.dataset.battlePlayer));state.panels=[state.compare?'overview':'advice'];render();host.querySelector('.report-jumps')?.scrollIntoView();});
   for(const attr of ['battleSort','raidPerformanceSort'])el.querySelectorAll('[data-'+attr.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+']').forEach(b=>b.onclick=()=>{const value=b.dataset[attr],field=attr==='battleSort'?'sort':'performanceSort',direction=attr==='battleSort'?'direction':'performanceDirection';p[direction]=p[field]===value&&p[direction]==='desc'?'asc':'desc';p[field]=value;render();});
   el.querySelectorAll('[data-damage-target]').forEach(input=>input.onchange=()=>{p.targets=[...el.querySelectorAll('[data-damage-target]:checked')].map(e=>Number(e.dataset.damageTarget));render();});el.querySelectorAll('[data-target-action]').forEach(b=>b.onclick=()=>{p.targets=b.dataset.targetAction==='all'?null:b.dataset.targetAction==='none'?[]:(f?.targetDamage?.targets??[]).filter(t=>/totem|тотем/i.test(t.name)).map(t=>t.id);render();});el.querySelectorAll('[data-target-sort]').forEach(b=>b.onclick=()=>{p.targetDirection=p.targetSort===b.dataset.targetSort&&p.targetDirection==='desc'?'asc':'desc';p.targetSort=b.dataset.targetSort;render();});
   el.querySelectorAll('a[href^="#/guild/players/"]').forEach(a=>a.onclick=e=>{const route=AppRouter.decode(a.getAttribute('href')),name=route?.parts[2],realm=route?.params.realm;const fight=[...scope(p)].reverse().find(f=>f.players.some(player=>player.name.toLocaleLowerCase()===name&&(!realm||player.server?.toLocaleLowerCase()===realm)));if(fight){e.preventDefault();p.fight=String(fight.id);p.profile=fight.players.findIndex(player=>player.name.toLocaleLowerCase()===name&&(!realm||player.server?.toLocaleLowerCase()===realm));render();}});
   el.querySelectorAll('a[href^="#/guild/fights/"]').forEach(a=>a.onclick=e=>{const r=AppRouter.decode(a.getAttribute('href'));if(r?.parts[2]===p.code&&/^\d+$/.test(r.parts[3]??'')){e.preventDefault();p.fight=r.parts[3];p.profile=null;p.tree=null;render();}});
  });
 }
 async function poll(){if(!host||host.hidden||Date.now()-lastPoll<30000)return;lastPoll=Date.now();await catalog();for(const side of active())if(state[side].code)await load(side);else if(!host.querySelector('input:focus,select:focus'))render();}
 return {state,alignRows,codeFromURL,reportFromURL,openURL,reportGroups,rememberRequest,requests:()=>[...requested.values()],captureRoute,applyRoute,mount(element){const changed=host!==element;host=element;render();if(!timer)timer=setInterval(poll,30000);if(changed||Date.now()-lastPoll>=30000)poll();else for(const side of active())if(state[side].code&&!state[side].report)load(side);}};
})();
