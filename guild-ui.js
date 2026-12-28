'use strict';
globalThis.GuildView=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=n=>Number.isFinite(n)?Math.round(n).toLocaleString(globalThis.I18n?.locale??'ru-RU'):'—';
 const date=n=>new Date(n).toLocaleString(globalThis.I18n?.locale??'ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 function fightHeadingDate(timestamp){
  const parts=new Intl.DateTimeFormat(globalThis.I18n?.locale??'en-GB',{
   day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }).formatToParts(timestamp);
  const part=type=>parts.find(entry=>entry.type===type).value;
  return `${part('day')} ${part('month')}, ${part('year')}, ${part('hour')}:${part('minute')}`;
 }
 const time=n=>`${Math.floor(n/60000)}:${String(Math.floor(n/1000)%60).padStart(2,'0')}`;
 const healer=p=>['Paladin:Holy','Priest:Holy','Priest:Discipline','Shaman:Restoration','Druid:Restoration'].includes(p.className+':'+p.specName);
 function qualityClass(item){const qualities=['poor','common','uncommon','rare','epic','legendary','artifact'];const raw=Number.isInteger(item.quality)?qualities[item.quality]:item.quality;const quality=qualities.includes(raw)?raw:typeof ItemTooltips!=='undefined'?ItemTooltips.quality(item.itemID):'unknown';return 'q-'+(qualities.includes(quality)?quality:'unknown');}
 const parseValue=record=>record?.compare==='Parses'&&record.version===6&&record.timeframe==='Today'?record.value:undefined;
 const slotNames={head:'Голова',neck:'Шея',shoulders:'Плечи',shirt:'Рубашка',chest:'Грудь',waist:'Пояс',legs:'Ноги',feet:'Ступни',wrists:'Запястья',hands:'Кисти рук',rings:'Кольца',trinkets:'Аксессуары',back:'Спина',weapon:'Правая рука',offhand:'Левая рука',relic:'Дальний бой / реликвия',tabard:'Гербовая накидка'};
 const labels={'raid-loss':'После потерь рейда',review:'Для разбора',group:'Групповая смерть',wipe:'Завершение вайпа',short:'Короткая попытка',late:'В конце боя',incomplete:'События загружены частично'};
 const state={index:null,error:null,loading:false,reports:new Map(),failures:new Set(),pending:new Set(),staleReports:new Set(),selected:null,search:'',role:'',rosterClass:'',rosterSpec:'',includeOffSpec:false,profileTab:'character',scoreRaid:'',raid:'',boss:'',spec:'',difficulty:'',result:'',fight:null,autoWeek:true,mode:'players',lockout:'current',battleOverview:true,battlePanels:['results','damage','healing','utility','timeline','actions','mechanics','targets'],battleMechanic:'',reviewAll:false,reviewContext:false,reviewCase:null,reviewSort:'affected',performanceSort:'damage',performanceDirection:'desc',battleRaid:'',battleReport:null,battleBoss:'',battleResult:'',battleFight:null,battleSort:'dps',battleDirection:'desc',battleTargets:null,targetSort:'damage',targetDirection:'desc'};
 const level=p=>Number.isFinite(p.itemLevel)?p.itemLevel.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1}):'—';
 let host=null,pollTimer=null,polling=false,renderedPeriod=null,armoryRequested=false,armoryLoading=false;
 const portraits=new Map(),armoryGear=new Map(),failedPlayerImages=new Set(),scoreMetricByPlayer=new Map();
 const url=f=>`https://forever.warcraftlogs.com/reports/${f.reportCode}#fight=${f.id}`;
 function canonicalFights(fights){
  const out=[];for(const f of [...fights].sort((a,b)=>a.date-b.date)){
   const keys=new Set(f.players.map(p=>p.key));const old=out.slice(-6).find(o=>o.name===f.name&&o.difficulty===f.difficulty&&o.kill===f.kill&&Math.abs(o.date-f.date)<5000&&Math.abs(o.durationMs-f.durationMs)<5000&&o.players.length&&o.players.filter(p=>keys.has(p.key)).length/Math.max(keys.size,o.players.length)>=.9);
   if(!old)out.push(f);else{const score=x=>x.players.filter(p=>p.consumables?.status==='available').length+x.players.filter(p=>p.buildView).length;const selected=score(f)>score(old)?f:old,other=selected===f?old:f;
    for(const p of selected.players){const source=other.players.find(s=>s.key===p.key);if(!source)continue;
     if(source.consumables?.status==='available'){
      const current=p.consumables?.status==='available'?p.consumables:null,effects=new Map((current?.effects??[]).map(e=>[Number(e.spellID),{...e}]));
      for(const effect of source.consumables.effects??[]){const key=Number(effect.spellID),previous=effects.get(key);effects.set(key,previous?{...effect,...previous,observedBuff:!!(previous.observedBuff||effect.observedBuff),activeAtStart:!!(previous.activeAtStart||effect.activeAtStart),casts:Math.max(previous.casts??0,effect.casts??0)}:{...effect});}
      p.consumables={...source.consumables,...current,status:'available',castsAvailable:!!(current?.castsAvailable||source.consumables.castsAvailable),effects:[...effects.values()]};
     }
     if(!source.parses)continue;p.parses??={};for(const timeframe of ['Historical','Today'])for(const metric of ['dps','hps']){const record=source.parses[timeframe]?.[metric];if(!Number.isFinite(parseValue(record)))continue;p.parses[timeframe]??={};if(!Number.isFinite(parseValue(p.parses[timeframe][metric]))||Date.parse(record.fetchedAt)>Date.parse(p.parses[timeframe][metric].fetchedAt))p.parses[timeframe][metric]=record;}}
    out[out.indexOf(old)]=selected;
   }
  }return out;
 }
 function history(){return canonicalFights([...state.reports.values()].flatMap(r=>r.fights??[])).filter(f=>f.players.some(p=>p.key===state.selected));}
 function periodHistory(){return GuildLockouts.filter(history(),state.lockout);}

 function chart(fights,metric,percentile=false){
  if(!state.boss||!state.spec||!state.difficulty)return '<p class="description">Для графика выбери одного босса, специализацию и сложность.</p>';
  if(percentile&&fights.length&&!fights.some(f=>f.kill))return '<p class="description">Parse % доступен для убийств босса.</p>';
  const value=p=>percentile?(parseValue(p.parses?.Today?.[metric])):p[metric];
  const points=fights.map(f=>{const p=f.players.find(p=>p.key===state.selected),peers=f.players.filter(x=>x.key!==p.key&&x.className===p.className&&x.specName===p.specName&&Number.isFinite(value(x))).map(value).sort((a,b)=>a-b);return {f,p,value:value(p),median:peers.length?peers.length%2?peers[Math.floor(peers.length/2)]:(peers[peers.length/2-1]+peers[peers.length/2])/2:null};});
  const good=points.filter(p=>Number.isFinite(p.value));if(!good.length)return '<p class="description">'+(percentile?'Parse % для этих боёв ещё не получен.':'Результаты для графика ещё не загружены.')+'</p>';
  const max=percentile?100:Math.max(1,...points.flatMap(p=>[p.value,p.median].filter(Number.isFinite)))*1.1,minDate=Math.min(...points.map(p=>p.f.date)),maxDate=Math.max(...points.map(p=>p.f.date));
  const x=p=>50+(maxDate===minDate?320:(p.f.date-minDate)/(maxDate-minDate)*640),y=v=>190-v/max*160;
  const dots=good.map(p=>`<a href="${url(p.f)}" target="_blank" rel="noopener" data-guild-point="${esc(p.f.key)}" aria-label="${esc(p.f.name)} ${esc(date(p.f.date))}: ${number(p.value)}"><circle cx="${x(p)}" cy="${y(p.value)}" r="5"><title>${esc(date(p.f.date))} · ${number(p.value)}${percentile?'%':''} · ${p.f.kill?'Убийство':'Вайп'} · ${time(p.f.durationMs)} · ilvl ${level(p.p)}</title></circle></a>`).join('');
  const peers=percentile?'':points.filter(p=>Number.isFinite(p.median)).map(p=>`<circle class="peer" cx="${x(p)}" cy="${y(p.median)}" r="3"><title>Медиана других игроков той же специализации в рейде: ${number(p.median)}</title></circle>`).join('');
  return `<svg class="guild-chart" viewBox="0 0 740 225" role="img" aria-label="История ${percentile?'Parse %':metric.toUpperCase()}">${[0,.5,1].map(t=>`<line x1="50" y1="${y(max*t)}" x2="710" y2="${y(max*t)}"/><text x="42" y="${y(max*t)+4}" text-anchor="end">${number(max*t)}</text>`).join('')}${dots}${peers}<text x="50" y="217">${esc(date(minDate))}</text><text x="710" y="217" text-anchor="end">${esc(date(maxDate))}</text></svg>${percentile?'':'<p class="description">Золотые точки — игрок · серые — медиана других игроков той же специализации в этом рейде.</p>'}`;
 }
 function deathChart(fights,earlyOnly=false){
  if(!fights.length)return '<p class="description">Нет боёв с выбранными фильтрами.</p>';
  const points=fights.map(f=>{const p=f.players.find(p=>p.key===state.selected);return {f,p,deaths:f.deaths.filter(d=>d.actorID===p.actorID&&(!earlyOnly||d.status==='review'))};}),max=Math.max(1,...points.filter(p=>p.f.deathsComplete).map(p=>p.deaths.length)),minDate=Math.min(...fights.map(f=>f.date)),maxDate=Math.max(...fights.map(f=>f.date));
  const x=p=>50+(earlyOnly?(points.length===1?320:points.indexOf(p)/(points.length-1)*640):(maxDate===minDate?320:(p.f.date-minDate)/(maxDate-minDate)*640)),y=v=>190-v/max*160,barWidth=Math.max(5,Math.min(18,500/fights.length));
  const marks=points.map(p=>{const title=esc(date(p.f.date))+' · '+(p.f.deathsComplete?p.deaths.length+' событий смерти'+(p.deaths.length?' · '+p.deaths.map(d=>time(d.timeMs)+' '+labels[d.status]).join(', '):''):'События загружены частично');let total=0;
   const bars=p.f.deathsComplete?p.deaths.map(d=>{const top=y(++total);return `<rect class="death-${esc(d.status)}" x="${x(p)-barWidth/2}" y="${top}" width="${barWidth}" height="${160/max}"/>`;}).join(''):'';
   return `<a href="${url(p.f)}" data-guild-point="${esc(p.f.key)}" aria-label="${title}"><title>${title}</title>${bars||`<circle class="${p.f.deathsComplete?'death-none':'death-incomplete'}" cx="${x(p)}" cy="190" r="4"/>`}</a>`;
  }).join('');
  const ticks=[...new Set([0,Math.ceil(max/2),max])];return `<svg class="guild-chart guild-death-chart" viewBox="0 0 740 225" role="img" aria-label="${earlyOnly?'Ранние смерти по всем боям':'Смерти по попыткам'}">${ticks.map(n=>`<line x1="50" x2="710" y1="${y(n)}" y2="${y(n)}"/><text x="42" y="${y(n)+4}" text-anchor="end">${n}</text>`).join('')}${marks}<text x="50" y="217">${esc(date(minDate))}</text><text x="710" y="217" text-anchor="end">${esc(date(maxDate))}</text></svg><p class="guild-death-legend"><span class="death-review">Ранние</span>${earlyOnly?'':'<span class="death-group">Групповые</span><span class="death-wipe">Финал вайпа</span><span class="death-raid-loss">После потерь рейда</span><span class="death-late">Прочие</span>'}</p>`;
 }
 const parseRoles={tank:{label:'Танки',color:'#bcabff'},healer:{label:'Хилы',color:'#58dfc6'},damage:{label:'ДД',color:'var(--accent)'}};
 const parseRole=p=>healer(p)?'healer':['Warrior:Protection','Paladin:Protection','Druid:Guardian'].includes(p.className+':'+p.specName)?'tank':'damage';
 function resultsChart(fights){
  if(!fights.length)return '<p class="description">Нет боёв с выбранными фильтрами.</p>';
  const points=[...fights].sort((a,b)=>a.date-b.date).map((f,i)=>{const p=f.players.find(p=>p.key===state.selected),metric=healer(p)?'hps':'dps';return {f,p,i,metric,role:parseRole(p),parse:parseValue(p.parses?.Today?.[metric])};}),roles=Object.keys(parseRoles).filter(role=>points.some(p=>p.role===role)),lowerLevel=40,upperLevel=80;
  const x=p=>50+(points.length===1?310:p.i/(points.length-1)*620),parseY=n=>190-n/100*160,levelY=n=>190-(Math.max(lowerLevel,Math.min(upperLevel,n))-lowerLevel)/(upperLevel-lowerLevel)*160,step=points.length>1?620/(points.length-1):80,labelStep=Math.max(1,Math.ceil(points.length/8));
  function line(value,y,bridge=false){let started=false;return points.map(p=>{const n=value(p);if(!Number.isFinite(n)){if(!bridge)started=false;return '';}const path=(started?'L':'M')+x(p)+' '+y(n);started=true;return path;}).join(' ');}
  const killBands=points.filter(p=>p.f.kill).map(p=>`<rect class="guild-kill-band" x="${x(p)-Math.min(step*.4,20)}" y="25" width="${Math.min(step*.8,40)}" height="170"/><text class="guild-kill-label" x="${x(p)}" y="19" text-anchor="middle">✓</text>`).join('');
  const dots=(series,role)=>points.filter(p=>!role||p.role===role).map(p=>`<a href="${url(p.f)}" data-guild-point="${esc(p.f.key)}" aria-label="${esc(p.f.name)} · ${esc(date(p.f.date))}"><title>${esc(p.f.name)} · ${esc(date(p.f.date))} · ${p.f.kill?'Убийство':'Вайп'} · ${esc(parseRoles[p.role].label)} · ${esc(specName(p.p.specName))} · Parse ${Number.isFinite(p.parse)?p.parse+'%':'—'} · ${p.metric.toUpperCase()} ${number(p.p[p.metric])} · ilvl ${level(p.p)}</title>${series==='parse'&&Number.isFinite(p.parse)?`<circle class="guild-parse-dot" cx="${x(p)}" cy="${parseY(p.parse)}" r="5"/>${points.length<=20||p.i%labelStep===0||p.i===points.length-1?`<text class="guild-parse-value" x="${x(p)}" y="${parseY(p.parse)-10}" text-anchor="middle">${number(p.parse)}%</text>`:''}`:''}${series==='level'&&Number.isFinite(p.p.itemLevel)?`<circle class="guild-level-dot" cx="${x(p)}" cy="${levelY(p.p.itemLevel)}" r="3"/>`:''}</a>`).join('');
  const annotations=points.filter(p=>p.i===points.length-1||(p.i%labelStep===0&&(points.length-1-p.i>=labelStep||p.i===0))).map(p=>`<text class="guild-result-number" x="${x(p)}" y="218" text-anchor="middle">${p.metric.toUpperCase()} ${number(p.p[p.metric])}</text><text x="${x(p)}" y="238" text-anchor="middle">${esc(date(p.f.date))}</text>`).join('');
  return `<svg class="guild-chart guild-results-chart" viewBox="0 0 740 255" role="img" aria-label="История Parse % и ilvl, DPS или HPS под точками">${[0,.5,1].map(t=>`<line x1="50" x2="670" y1="${parseY(t*100)}" y2="${parseY(t*100)}"/><text class="guild-level-axis" x="42" y="${parseY(t*100)+4}" text-anchor="end">${number(lowerLevel+t*(upperLevel-lowerLevel))}</text><text x="681" y="${parseY(t*100)+4}">${t*100}%</text>`).join('')}<text class="guild-level-axis" x="5" y="16">ilvl</text><text x="681" y="16">Parse %</text>${killBands}<g class="guild-level-series"><path class="guild-level-line" d="${line(p=>p.p.itemLevel,levelY)}"/>${dots('level')}</g>${roles.map(role=>`<g class="guild-parse-series" data-parse-role="${role}" style="--parse-color:${parseRoles[role].color}"><path class="guild-parse-line" d="${line(p=>p.role===role?p.parse:undefined,parseY,true)}"/>${dots('parse',role)}</g>`).join('')}${annotations}</svg><p class="guild-results-legend">${roles.map(role=>`<span data-parse-legend="${role}" style="color:${parseRoles[role].color}">● Parse % · ${parseRoles[role].label}</span>`).join('')}<span class="guild-level-axis">● ilvl</span><span class="guild-kill-label">✓ Убийство</span></p>`;
 }
 function parseProgress(fights){const kills=fights.filter(f=>f.kill),pending=kills.filter(f=>{const p=f.players.find(p=>p.key===state.selected),metric=healer(p)?'hps':'dps',record=p.parses?.Today?.[metric];return !Number.isFinite(parseValue(record));});return pending.length?`<p class="description">Parse %: ${kills.length-pending.length}/${kills.length} убийств · ожидаем Parse от WCL: ${pending.length}.</p>`:'';}
 function overview(all=periodHistory()){return `<section class="guild-overview"><h3>${state.lockout==='all'?'Общая история':'История за выбранное КД'}</h3><div class="guild-graphs"><section><h3>Parse % и ilvl · все рейды и боссы</h3>${resultsChart(all)}${parseProgress(all)}</section><section><h3>Ранние смерти · все рейды и боссы</h3>${deathChart(all,true)}</section></div></section>`;}
 const classSearchNames={Warrior:'воин воины',Paladin:'паладин паладины',Hunter:'охотник охотники',Rogue:'разбойник разбойники',Priest:'жрец жрецы',Shaman:'шаман шаманы',Mage:'маг маги',Warlock:'чернокнижник чернокнижники',Druid:'друид друиды'};
 const matchesPlayer=(player,query)=>(player.name+' '+player.className+' '+(classSearchNames[player.className]??'')).toLocaleLowerCase().replace(/ё/g,'е').includes(String(query).trim().toLocaleLowerCase().replace(/ё/g,'е'));
 const specsByClass={
  Warrior:['Arms','Fury','Protection'],Paladin:['Holy','Protection','Retribution'],
  Hunter:['BeastMastery','Marksmanship','Survival'],Rogue:['Assassination','Combat','Subtlety'],
  Priest:['Discipline','Holy','Shadow'],Shaman:['Elemental','Enhancement','Restoration'],
  Mage:['Arcane','Fire','Frost'],Warlock:['Affliction','Demonology','Destruction'],
  Druid:['Balance','Feral','Guardian','Restoration']
 };
 const specKey=name=>name.replace(/\s/g,'');
 const rosterClassMatches=player=>!state.rosterClass||player.className===state.rosterClass;
 function legacyRosterReports(){
  if(!state.index)return [];
  const codes=new Set(state.index.players.filter(p=>rosterClassMatches(p)&&!(p.specHistory??[]).some(entry=>entry.length>=3)).flatMap(p=>p.reports??[]));
  return (state.index.reports??[]).filter(r=>codes.has(r.code)&&GuildLockouts.reportMatches(r,state.lockout)).map(r=>r.code);
 }
 const rankUsage=counts=>[...counts].sort(([a,left],[b,right])=>
  right.count-left.count||right.lastSeen-left.lastSeen||a.localeCompare(b));
 function summarizeRosterHistory(history,lockout=state.lockout){
  const counts=new Map();
  let itemLevel=null,levelDate=-Infinity;
  for(const [date,name,ilvl] of history){
   if(!GuildLockouts.contains(date,lockout))continue;
   if(Number.isFinite(ilvl)&&date>=levelDate){itemLevel=ilvl;levelDate=date;}
   if(!name)continue;
   const key=specKey(name);
   const record=counts.get(key)??{count:0,lastSeen:0};
   record.count++;
   record.lastSeen=Math.max(record.lastSeen,date);
   counts.set(key,record);
  }
  const [main]=rankUsage(counts);
  return {main:main?.[0],itemLevel,counts};
 }
 function matchesRosterHistory(summary,selected){
  return state.includeOffSpec?summary.counts.has(selected):summary.main===selected;
 }
 function legacyRosterHistory(){
  const legacyHistory=new Map();
  for(const code of legacyRosterReports()){
   if(state.staleReports.has(code))continue;
   for(const fight of GuildLockouts.filter(state.reports.get(code)?.fights??[],state.lockout)){
    for(const player of fight.players){

     if(!legacyHistory.has(player.key))legacyHistory.set(player.key,[]);
     legacyHistory.get(player.key).push([fight.date,player.specName,player.itemLevel]);
    }
   }
  }
  return legacyHistory;
 }
 function rosterSummary(player,legacy){
  const recorded=legacy.get(player.key)??[];
  const summary=summarizeRosterHistory(player.specHistory??recorded);
  if(summary.itemLevel===null&&player.specHistory&&recorded.length){
   summary.itemLevel=summarizeRosterHistory(recorded).itemLevel;
  }
  return summary;
 }
 function characterSpecSummary(player,fights){
  const recorded=fights.flatMap(fight=>{
   const fought=fight.players.find(entry=>entry.key===player.key);
   return fought?[[fight.date,fought.specName,fought.itemLevel]]:[];
  });
  const summary=summarizeRosterHistory(player.specHistory?.length?player.specHistory:recorded,'all');
  const specs=rankUsage(summary.counts);
  const roles=new Map();
  for(const [spec,usage] of specs){
   const role=parseRole({className:player.className,specName:spec});
   const total=roles.get(role)??{count:0,lastSeen:0};
   total.count+=usage.count;
   total.lastSeen=Math.max(total.lastSeen,usage.lastSeen);
   roles.set(role,total);
  }
  const role=rankUsage(roles)[0]?.[0];
  const names=specs.map(([spec])=>spec);
  const main=names.find(spec=>parseRole({className:player.className,specName:spec})===role);
  return {main,offSpecs:names.filter(spec=>spec!==main),role,
   itemLevel:summary.itemLevel??summarizeRosterHistory(recorded,'all').itemLevel};
 }
 function renderProfileDetails(player,summary){
  const specs=[summary.main,...summary.offSpecs].filter(Boolean).map(spec=>{
   const icon=player.className&&globalThis.GuildSpecIcon?.(player.className,spec);
   const label=spec===summary.main?'':' <span class="guild-profile-off-spec">(вторичная специализация)</span>';
   return (icon?`<img src="${esc(icon)}" alt="" width="18" height="18">`:'')+esc(specName(spec))+label;
  });
  const details=[esc(player.className),...specs,'ilvl '+esc(level(summary))].filter(Boolean);
  return `<p class="guild-profile-details">${details.map((detail,index)=>
   `<span>${index?'<span aria-hidden="true">·</span>':''}${detail}</span>`).join('')}</p>`;
 }
 function rosterPlayers(legacy=legacyRosterHistory()){
  return (state.index?.players??[]).filter(player=>{
   if(!matchesPlayer(player,state.search))return false;
   if(state.role)return matchesRosterHistory(summarizeRosterHistory(player.roleHistory??[]),state.role);
   if(!rosterClassMatches(player))return false;
   if(!state.rosterSpec)return true;
   return matchesRosterHistory(rosterSummary(player,legacy),state.rosterSpec);
  });
 }
 function rosterSpecOptions(className,selected){
  const observed=state.index.players.filter(p=>p.className===className)
   .flatMap(p=>(p.specHistory??[]).map(([,name])=>name).filter(Boolean).map(specKey));
  return options(className?[...(specsByClass[className]??[]),...observed]:[],selected,'Все специализации',specName);
 }
 function openRosterFilters(){
  if(document.querySelector('.guild-roster-dialog'))return;
  const classes=state.index.players.map(p=>p.className).filter(Boolean);
  const popup=document.createElement('dialog');
  popup.className='guild-roster-dialog';
  popup.setAttribute('aria-labelledby','guildRosterFiltersTitle');
  popup.innerHTML=`<form method="dialog">
   <h2 id="guildRosterFiltersTitle">Фильтры</h2>
   <fieldset class="guild-roster-filter-type">
    <legend class="sr-only">Тип фильтра</legend>
    <label><input type="radio" name="guildFilterType" class="sr-only" value="spec" ${state.role?'':'checked'}><span>Специализация</span></label>
    <label><input type="radio" name="guildFilterType" class="sr-only" value="role" ${state.role?'checked':''}><span>Роль</span></label>
   </fieldset>
   <div class="guild-roster-filter-fields" data-filter-fields="spec" ${state.role?'hidden':''}>
    <label>Класс<select id="guildRosterClass">${options(classes,state.rosterClass,'Все классы')}</select></label>
    <label>Специализация<select id="guildRosterSpec" ${state.rosterClass?'':'disabled'}>${rosterSpecOptions(state.rosterClass,state.rosterSpec)}</select></label>
   </div>
   <div class="guild-roster-filter-fields" data-filter-fields="role" ${state.role?'':'hidden'}>
    <label>Роль<select id="guildRole">${options(['tank','healer','damage'],state.role,'Все роли',role=>parseRoles[role].label)}</select></label>
   </div>
   <label class="guild-roster-offspec"><input id="guildIncludeOffSpec" type="checkbox" ${state.includeOffSpec?'checked':''}>Учитывать вторичные специализации</label>
   <p class="description">Основная специализация или роль определяется по числу боёв за выбранное КД.</p>
   <div class="guild-roster-dialog-actions">
    <button type="button" data-roster-cancel>Отмена</button>
    <button type="submit">Применить</button>
   </div>
  </form>`;
  const classSelect=popup.querySelector('#guildRosterClass');
  const specSelect=popup.querySelector('#guildRosterSpec');
  const roleSelect=popup.querySelector('#guildRole');
  const offSpec=popup.querySelector('#guildIncludeOffSpec');
  const form=popup.querySelector('form');
  const filterType=form.elements.guildFilterType;
  function syncFilterFields(){
   for(const fields of popup.querySelectorAll('[data-filter-fields]'))fields.hidden=fields.dataset.filterFields!==filterType.value;
   offSpec.disabled=!(filterType.value==='role'?roleSelect.value:specSelect.value);
  }
  for(const radio of filterType)radio.onchange=syncFilterFields;
  classSelect.onchange=()=>{
   specSelect.innerHTML=rosterSpecOptions(classSelect.value,'');
   specSelect.disabled=!classSelect.value;
   syncFilterFields();
  };
  specSelect.onchange=roleSelect.onchange=syncFilterFields;
  syncFilterFields();
  const cancel=()=>popup.close();
  popup.querySelector('[data-roster-cancel]').onclick=cancel;
  function isBackdrop(event){
   if(event.target!==popup)return false;
   const {left,right,top,bottom}=popup.getBoundingClientRect();
   return event.clientX<left||event.clientX>=right||event.clientY<top||event.clientY>=bottom;
  }
  let pressedBackdrop=false;
  popup.addEventListener('pointerdown',event=>{pressedBackdrop=isBackdrop(event);});
  popup.addEventListener('click',event=>{
   if(pressedBackdrop&&isBackdrop(event))cancel();
   pressedBackdrop=false;
  });
  form.onsubmit=event=>{
   event.preventDefault();
   const byRole=filterType.value==='role';
   const role=byRole?roleSelect.value:'';
   const roleChanged=!!role&&(state.role!==role||state.includeOffSpec!==offSpec.checked);
   Object.assign(state,{rosterClass:byRole?'':classSelect.value,rosterSpec:byRole?'':specSelect.value,
    role,
    includeOffSpec:!offSpec.disabled&&offSpec.checked});
   popup.close();
   const found=roleChanged?rosterPlayers():[];
   if(found.length&&!found.some(p=>p.key===state.selected))select(found[0].key);
   else loadReports();
  };
  popup.addEventListener('close',()=>{
   popup.remove();
   host.querySelector('#guildRosterFilters')?.focus({preventScroll:true});
  },{once:true});
  document.body.append(popup);
  popup.showModal();
 }
 const classIcon=name=>globalThis.GuildBattle?.classIcon?.(name)??'';
 function playerImage(player,summary,size=32){
  const portrait=portraits.get(player.key);
  const spec=summary.main&&globalThis.GuildSpecIcon?.(player.className,summary.main);
  const sources=[portrait,spec].filter(src=>src&&!failedPlayerImages.has(src));
  if(!sources.length)return classIcon(player.className);
  return `<img class="guild-class-icon guild-player-portrait" alt="" width="${size}" height="${size}" loading="${size===32?'lazy':'eager'}" decoding="async" referrerpolicy="no-referrer" src="${esc(sources[0])}" data-spec-icon="${esc(sources[1]??'')}" data-player-class="${esc(player.className)}">`;
 }
 const armorySlots={
  HEAD:'head',NECK:'neck',SHOULDER:'shoulders',BACK:'back',CHEST:'chest',SHIRT:'shirt',TABARD:'tabard',
  WRIST:'wrists',HANDS:'hands',WAIST:'waist',LEGS:'legs',FEET:'feet',
  FINGER_1:'rings',FINGER_2:'rings',TRINKET_1:'trinkets',TRINKET_2:'trinkets',MAIN_HAND:'weapon',OFF_HAND:'offhand',RANGED:'relic'
 };
 const armoryLeft=['HEAD','NECK','SHOULDER','BACK','CHEST','SHIRT','TABARD','WRIST'];
 const armoryRight=['HANDS','WAIST','LEGS','FEET','FINGER_1','FINGER_2','TRINKET_1','TRINKET_2'];
 const armoryWeapons=['MAIN_HAND','OFF_HAND','RANGED'];
 const enchantableSlots=new Set(['HEAD','NECK','SHOULDER','BACK','CHEST','WRIST','HANDS','LEGS','FEET','MAIN_HAND','OFF_HAND']);
 const armoryItems=data=>(data?.gear??[]).filter(item=>item&&Number.isSafeInteger(item.itemID)&&item.itemID>0);
 function missingArmoryEnchant(slotKey,item){
  const enchantable=enchantableSlots.has(slotKey)||slotKey==='RANGED'&&/\b(?:bows?|crossbows?|guns?)\b/i.test(item.tooltip?.subtype??'');
  return enchantable&&!(item.hasPermanentEnchant??!!item.enchantments?.length);
 }
 function armoryItem(slotKey,item,recommendation=''){
  const slot=esc(slotNames[armorySlots[slotKey]]??item?.slotName??slotKey);
  if(!item)return `<li class="guild-armory-item guild-armory-empty"><span class="item-icon" aria-hidden="true"></span><small>${slot} · —</small></li>`;
  const icon=/^https:\/\/render\.worldofwarcraft\.com\/forever-eu\/icons\/\d+\/[\w-]+\.(?:jpg|png)$/.test(item.iconURL)
   ?`<img src="${esc(item.iconURL)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'';
  const levelBadge=Number.isFinite(item.itemLevel)?`<span class="guild-armory-ilvl" aria-label="Уровень предмета ${number(item.itemLevel)}">${number(item.itemLevel)}</span>`:'';
  const name=esc(item.name);
  const link=typeof ItemLinks!=='undefined'?ItemLinks.render(item,name,'class="guild-armory-item-name"'):name;
  const missing=missingArmoryEnchant(slotKey,item);
  const enchants=(item.enchantments??[]).map(enchant=>`<small class="guild-armory-enchant">${esc(enchant)}</small>`).join('');
  const missingLabel=missing?'<small class="guild-armory-missing-enchant">Нет чар</small>':'';
  const tooltipID='armory-'+slotKey+'-'+item.itemID;
  globalThis.ItemTooltips?.register({[tooltipID]:{...item,kind:'armory',slot,missingEnchant:missing}});
  return `<li class="guild-armory-item ${qualityClass(item)}" data-tooltip-item="${esc(tooltipID)}"><span class="item-icon">${icon}${levelBadge}</span><div>
   ${link}<small class="guild-armory-slot">${slot}</small>${enchants}${missingLabel}${armoryEnchantAdvice(item,recommendation,missing)}
  </div></li>`;
 }
 function renderArmory(player,fallbackSpec,data=armoryGear.get(player.key)){
  const specialization=armorySpecialization(data,fallbackSpec);
  const card=(slot,item)=>armoryItem(slot,item,item?preferredArmoryEnchant(item,player.className,specialization):'');
  const slug=encodeURIComponent(player.name.trim().toLowerCase().replace(/\s+/g,'-'));
  const items=armoryItems(data);
  const equipped=new Map(items.map(item=>[item.slot,item]));
  const heading=`<div class="guild-armory-heading"><h3>Арсенал Blizzard</h3><a href="https://worldofwarcraft.blizzard.com/en-gb/forever/eu/armory/character/${esc(slug)}" target="_blank" rel="noopener noreferrer">Открыть в Blizzard ↗</a></div>`;
  if(!items.length)return heading+`<p class="description">${armoryLoading?'Загружается снаряжение Blizzard…':'Снаряжение Blizzard пока недоступно.'}</p>`;
  const stamp=Number.isFinite(data?.gearUpdatedAt)&&data.gearUpdatedAt>0?`<p class="description">Снаряжение по состоянию на ${esc(date(data.gearUpdatedAt))}</p>`:'';
  const extras=items.filter(item=>!Object.hasOwn(armorySlots,item.slot)).map(item=>card(item.slot,item)).join('');
  const model=/^https:\/\/render\.worldofwarcraft\.com\/forever-eu\/character\/[\d/]+-main(?:-sd)?-raw\.png$/.test(data?.modelURL)
   ?`<img src="${esc(data.modelURL)}" alt="Снимок персонажа: ${esc(player.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:'';
  return heading+stamp+`<div class="guild-armory-layout">
   <figure class="guild-armory-model">${model}<p class="description" ${model?'hidden':''}>Снимок персонажа недоступен.</p></figure>
   <ul class="guild-armory-items guild-armory-left">${armoryLeft.map(slot=>card(slot,equipped.get(slot))).join('')}</ul>
   <ul class="guild-armory-items guild-armory-right">${armoryRight.map(slot=>card(slot,equipped.get(slot))).join('')}${extras}</ul>
   <ul class="guild-armory-items guild-armory-weapons">${armoryWeapons.map(slot=>card(slot,equipped.get(slot))).join('')}</ul>
  </div>`;
 }
 function profileTalentPanel(player){
  const build=armoryGear.get(player.key)?.talents?.main;
  if(!build){
   const message=armoryLoading?'Загружаются таланты Blizzard…':'Таланты Blizzard пока недоступны.';
   return `<p class="description">${message}</p>`;
  }
  const mainTree=build.trees.reduce((best,tree)=>tree.points>best.points?tree:best);
  const source=build.source==='api'?'Blizzard API':'Арсенал Blizzard';
  const trees=globalThis.TalentView?.renderBlizzard(player.className,build);
  return `<p class="description"><strong>${esc(specName(mainTree.name))}</strong> · ${source}${build.active?' · Активный билд':''}</p>
   ${trees||'<p class="description">Деревья талантов пока недоступны.</p>'}`;
 }
 function renderProfileTalents(player){
  return `<h3>Таланты</h3>${profileTalentPanel(player)}`;
 }
 function profileProfessions(player){
  const professions=armoryGear.get(player.key)?.professions??[];
  if(!professions.length)return '';
  return `<ul aria-label="Основные профессии">${professions.map(profession=>{
   const icon=/^https:\/\/render\.worldofwarcraft\.com\/forever-eu\/icons\/\d+\/[\w-]+\.(?:jpg|png)$/.test(profession.iconURL)
    ?`<img src="${esc(profession.iconURL)}" alt="" width="20" height="20" decoding="async" referrerpolicy="no-referrer">`:'';
   const skill=Number.isFinite(profession.skill)?`<small>${number(profession.skill)}${Number.isFinite(profession.maxSkill)?'/'+number(profession.maxSkill):''}</small>`:'';
   return `<li>${icon}<span>${esc(profession.name)}</span>${skill}</li>`;
  }).join('')}</ul>`;
 }
 function bindArmoryModel(){
  const image=host.querySelector('.guild-armory-model img');
  if(!image)return;
  function revealFallback(){
   image.hidden=true;
   if(image.nextElementSibling)image.nextElementSibling.hidden=false;
  }
  image.onerror=revealFallback;
  if(image.complete&&!image.naturalWidth)revealFallback();
 }
 async function loadRosterArmory(){
  if(armoryRequested)return;
  armoryRequested=armoryLoading=true;
  try{
   const response=await fetch('./data/guild/portraits.json',{cache:'no-cache'});
   if(!response.ok)return;
   const data=await response.json();
   for(const [key,entry] of Object.entries(data.players??{})){
    if(!entry||typeof entry!=='object')continue;
    armoryGear.set(key,entry);
    if(/^https:\/\/render\.worldofwarcraft\.com\/forever-eu\/character\/[\d/]+-avatar\.jpg$/.test(entry.url))portraits.set(key,entry.url);
   }
  }catch{}finally{
   armoryLoading=false;
   if(state.mode==='players'&&host){
    const player=state.index?.players.find(p=>p.key===state.selected);
    const summary=player&&characterSpecSummary(player,history());
    const avatar=host.querySelector('.guild-profile-avatar');
    if(player&&avatar){
     avatar.innerHTML=playerImage(player,summary,96);
     bindPlayerImages(avatar);
    }
    const armory=host.querySelector('.guild-armory');
    if(player&&armory){
     armory.innerHTML=renderArmory(player,summary.main);
     bindArmoryModel();
    }
    const improveEnchants=host.querySelector('[data-guild-improve-enchants]');
    if(player&&improveEnchants)improveEnchants.innerHTML=renderImprovementEnchants(player,summary.main);
    const professions=host.querySelector('.guild-profile-professions');
    const talents=host.querySelector('.guild-profile-talents');
    if(player&&professions)professions.innerHTML=profileProfessions(player);
    if(player&&talents)talents.innerHTML=renderProfileTalents(player);
    renderPlayers();
   }
  }
 }
 function renderPlayers(){
  const list=host.querySelector('#guildPlayers');
  if(!list)return;
  const scrollTop=list.scrollTop,legacy=legacyRosterHistory(),found=rosterPlayers(legacy);
  const missing=legacyRosterReports().filter(code=>!state.reports.has(code)||state.staleReports.has(code));
  const status=missing.some(code=>!state.failures.has(code))?'Загружаются специализации игроков…':missing.length?'Не удалось загрузить все специализации.':'';
  const rows=found.length?found.map(player=>{
   const i=state.index.players.indexOf(player),summary=rosterSummary(player,legacy);
   const details=[player.className,summary.main&&specName(summary.main),'ilvl '+level(summary)].filter(Boolean);
   return `<button class="guild-player ${player.key===state.selected?'active':''}" aria-pressed="${player.key===state.selected}" data-guild-player="${i}">${playerImage(player,summary)}<strong>${esc(player.name)}</strong><small>${esc(details.join(' · '))}</small></button>`;
  }).join(''):'<p class="description">Игроки не найдены.</p>';
  list.innerHTML=(status?`<p class="description" role="status">${status}</p>`:'')+(found.length||!status?rows:'');
  list.scrollTop=scrollTop;
  bindPlayerImages(list);
  list.querySelectorAll('[data-guild-player]').forEach(b=>b.onclick=()=>select(state.index.players[Number(b.dataset.guildPlayer)].key));
 }
 function bindPlayerImages(scope){
  scope.querySelectorAll('.guild-player-portrait').forEach(img=>{
   function useFallback(){
    failedPlayerImages.add(img.src);
    const spec=img.dataset.specIcon;
    if(spec&&!failedPlayerImages.has(spec)){img.dataset.specIcon='';img.src=spec;return;}
    img.outerHTML=classIcon(img.dataset.playerClass);
   }
   img.onerror=useFallback;
   if(img.complete&&!img.naturalWidth)useFallback();
  });
 }
 function options(values,selected,empty,label=v=>v){return `<option value="">${empty}</option>`+[...new Set(values)].sort().map(v=>`<option value="${esc(v)}" ${String(v)===selected?'selected':''}>${esc(label(v))}</option>`).join('');}
 const specNames={Arms:'Оружие',Fury:'Неистовство',Protection:'Защита',Holy:'Свет',Retribution:'Воздаяние',Discipline:'Послушание',Shadow:'Тьма',Elemental:'Стихии',Enhancement:'Совершенствование',Restoration:'Исцеление',Arcane:'Тайная магия',Fire:'Огонь',Frost:'Лёд',Affliction:'Колдовство',Demonology:'Демонология',Destruction:'Разрушение',Balance:'Баланс',Feral:'Сила зверя',Guardian:'Страж',BeastMastery:'Повелитель зверей',Marksmanship:'Стрельба',Survival:'Выживание',Assassination:'Ликвидация',Combat:'Бой',Subtlety:'Скрытность'};
 const specName=value=>specNames[String(value).replace(/\s/g,'')]??value;
 function filterContext(all){
  const complete=!!state.index&&!(state.index.players.find(p=>p.key===state.selected)?.reports??[]).some(code=>!state.reports.has(code)||state.staleReports.has(code));
  const raids=new Map(all.filter(f=>Number.isInteger(f.zoneID)).map(f=>[String(f.zoneID),f.raidName]));
  if(complete&&state.raid&&!raids.has(state.raid))Object.assign(state,{raid:'',boss:''});
  const raidFights=state.raid?all.filter(f=>String(f.zoneID)===state.raid):all;
  const bosses=new Map(state.raid?raidFights.map(f=>[f.name,f.encounterID]):[]);
  if(complete&&state.boss&&!bosses.has(state.boss))state.boss='';
  const bossFights=state.raid&&state.boss?raidFights.filter(f=>f.name===state.boss):raidFights;
  return {raids,bosses,bossFights};
 }
 function historyCards(key,label,items){
  return `<div class="guild-history-cards" role="group" aria-label="${label}">
   ${items.map(([id,name,image])=>`<button type="button" class="guild-history-card" data-history-filter="${key}" data-value="${esc(id)}" aria-pressed="${state[key]===id}">${image?`<img src="${esc(image)}" alt="" width="32" height="32" loading="lazy" referrerpolicy="no-referrer">`:''}<span>${esc(name)}</span></button>`).join('')}
  </div>`;
 }
 function historyFilterSummary(fights){
  let kills=0,deaths=0;
  for(const fight of fights){
   if(fight.kill)kills++;
   const actor=fight.players.find(player=>player.key===state.selected)?.actorID;
   if(actor!=null)deaths+=(fight.deaths??[]).filter(death=>death.actorID===actor).length;
  }
  return `<p class="guild-history-summary"><span>Убийства</span> - <strong>${number(kills)}</strong>, <span>Вайпы</span> - <strong>${number(fights.length-kills)}</strong>, <span>Смерти игрока</span> - <strong${deaths>0?' class="guild-death-count"':''}>${number(deaths)}</strong></p>`;
 }
 function filterControls(context){
  const cdn='https://assets.rpglogs.com/img/warcraft/';
  const raidCards=raids.filter(raid=>context.raids.has(String(raid.zone))).map(raid=>[String(raid.zone),raid.name,cdn+(raid.zone===3001?'bosses/1084-icon.jpg':'zones/zone-'+raid.zone+'.png')]);
  const bossCards=[...context.bosses].map(([name,id])=>[name,name,Number.isSafeInteger(id)&&id>0?cdn+'bosses/'+(id>100000?id%10000:id)+'-icon.jpg':'']);
  return `<div><h3>Рейд</h3>${historyCards('raid','Рейд',[['','Все рейды'],...raidCards])}</div>
   ${state.raid?`<div><h3>Босс</h3>${historyCards('boss','Босс',[['','Все боссы'],...bossCards])}${historyFilterSummary(context.bossFights)}</div>`:''}`;
 }
 function defaultPlayerWeek(fights,now=Date.now()){
  return fights.some(fight=>GuildLockouts.contains(fight.date,'current',now))?'current':'previous';
 }
 function historyDate(timestamp,timeZone){
  const parts=new Intl.DateTimeFormat('en-US',{day:'2-digit',month:'short',year:'2-digit',timeZone}).formatToParts(timestamp);
  return ['day','month','year'].map(type=>parts.find(part=>part.type===type).value).join('-');
 }
 function historyWeekControl(now=Date.now()){
  const reports=state.index?.reports??[],current=GuildLockouts.period('current',now);
  const selected=GuildLockouts.period(state.lockout,now)?.id;
  const choices=[...new Set([...GuildLockouts.choices(reports,now),...(selected?[selected]:[])])].sort().reverse();
  const first=GuildLockouts.period(choices.at(-1),now).start;
  return `<label class="guild-history-week" for="guildLockout"><span>Неделя</span><select id="guildLockout">
   ${choices.map(key=>{
    const week=GuildLockouts.period(key,now);
    const number=1+(week.start-first)/GuildLockouts.WEEK;
    return `<option value="${key}" ${selected===key?'selected':''}>${key===current.id?'(Текущая) ':''}Неделя ${number}: ${historyDate(week.start,'UTC')} - ${historyDate(week.end,'UTC')}</option>`;
   }).join('')}
   <option value="all" ${state.lockout==='all'?'selected':''}>Все недели</option>
  </select></label>`;
 }
 function review(report){
  const r=report?.review;if(!r)return '';
  return `<details data-guild-panel="review" class="guild-auto-review" open><summary>Авторазбор отчёта · ${esc(report.title)}</summary><p>${r.kills} убийств · ${r.wipes} вайпов · ${r.participants} участников${r.complete?'':` · пока обработано ${r.fights} из ${r.expectedFights} боёв`}</p>${r.findings.length?r.findings.map(item=>`<div class="guild-finding"><strong>${esc(item.title)}</strong><p>${item.type==='group-death'?`${esc(item.boss)} · ${time(item.timeMs)} · ${item.affected} из ${item.participants} игроков · до конца ${time(item.remainingMs)}`:`${esc(item.player)} · ${esc(item.boss)} · ${item.cases.length} из ${item.eligibleAttempts} подходящих попыток`}${item.ability?' · '+esc(item.ability):item.abilityID?' · способность #'+Number(item.abilityID):''}</p>${(item.cases??[{reportCode:item.reportCode,fightID:item.fightID}]).map(e=>`<a href="https://forever.warcraftlogs.com/reports/${e.reportCode??report.code}#fight=${Number(e.fightID)}" target="_blank" rel="noopener">Бой ${Number(e.fightID)} ↗</a>`).join(' · ')}</div>`).join(''):'<p class="description">По загруженным боям правила не выделили повторяющихся ранних смертей или групповых потерь.</p>'}<p class="description">Химия: проверено ${r.chemistryChecked} из ${r.chemistryExpected} участий в боях. Правила v${r.version}; каждый эпизод требует контекста лога.</p></details>`;
 }
 function compareLink(f,p){
  const index=f.players.indexOf(p);
  if(index<0||!globalThis.AppRouter?.encode||!/^[a-zA-Z0-9]{16}$/.test(f.reportCode))return '';
  const route=AppRouter.encode({parts:['reports',f.reportCode],params:{aFight:f.id,aPlayer:index,b:f.reportCode,bFight:f.id,compare:'1'}});
  return `<a class="guild-fight-action" href="${esc(route)}">Сравнить игрока</a>`;
 }
 const healerRankMetrics=new Set(['hps','healing']);
 const damageRankMetrics=new Set(['dps','damage']);
 function fightOutputTotal(f,player,metric){
  const amount=player.performance?.[metric==='hps'?'healing':'damage'];
  const rate=player[metric];
  return amount??(Number.isFinite(rate)&&f.durationMs>0?rate*f.durationMs/1000:null);
 }
 function renderFightRoleTable(f,p){
  const role=parseRole(p);
  if(role==='tank')return '';
  const healing=role==='healer',metric=healing?'hps':'dps';
  const rows=f.players.filter(player=>parseRole(player)===role&&player.name&&Number.isFinite(player[metric]))
   .map(player=>({player,rate:player[metric],amount:fightOutputTotal(f,player,metric)}))
   .sort((a,b)=>b.rate-a.rate||(a.player.name??'').localeCompare(b.player.name??''));
  if(!rows.length)return '';
  const title=healing?'Лечение по игрокам':'Урон по игрокам';
  const total=rows.reduce((sum,row)=>sum+(row.amount??0),0),max=Math.max(...rows.map(row=>row.amount??0));
  const percent=value=>value.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1})+'%';
  const week=GuildLockouts.id(f.date);
  return `<section class="guild-output" aria-labelledby="guildOutputTitle"><h3 id="guildOutputTitle">${title}</h3>
   <div class="battle-table-scroll" role="region" aria-labelledby="guildOutputTitle" tabindex="0">
    <table class="battle-table guild-output-table">
     <thead><tr><th scope="col">Игрок</th><th scope="col">Доля</th><th scope="col">Всего</th><th scope="col" aria-sort="descending">${metric.toUpperCase()}</th></tr></thead>
     <tbody>${rows.map(({player,rate,amount})=>{
      const link=globalThis.GuildMechanicView?.playerURL(f,player,week);
      const current=player.key===p.key,share=amount!==null&&total>0?percent(amount*100/total):'—';
      const width=max>0&&amount!==null?Math.max(0,amount)*100/max:0;
      const identity=`${globalThis.GuildBattle?.classIcon(player.className)??''}<span>${esc(player.name)}</span>`;
      return `<tr data-class="${esc(player.className)}"${current?' class="guild-output-current"':''}>
       <th scope="row">${link?`<a class="battle-identity" href="${esc(link)}"${current?' aria-current="page"':''}>${identity}</a>`:identity}</th>
       <td><div class="guild-output-share"><span>${share}</span><span class="guild-output-track" aria-hidden="true"><i style="width:${width.toFixed(2)}%"></i></span></div></td>
       <td>${number(amount)}</td><td>${number(rate)}</td></tr>`;
     }).join('')}</tbody>
    </table>
   </div>
  </section>`;
 }
 function fightPerformance(f,p,packet=null){
  const role=parseRole(p),healing=role==='healer',metric=healing?'hps':'dps';
  const duration=f.durationMs;
  const rows=packet?.status==='available'?globalThis.CombatDetails?.summarize(packet,f):[];
  const events=new Map((rows??[]).map(row=>[row.actorID,row]));
  const deathCounts=new Map();
  for(const death of f.deaths??[])deathCounts.set(death.actorID,(deathCounts.get(death.actorID)??0)+1);
  const percent=(part,total)=>Number.isFinite(part)&&total>0?Math.min(100,part*100/total):null;
  const parse=(player,key)=>{
   const value=parseValue(player.parses?.Today?.[key]);
   return Number.isFinite(value)&&value>=0&&value<=100?value:null;
  };
  function metrics(player){
   const cached=player.performance??{},event=events.get(player.actorID);
   const healingDone=fightOutputTotal(f,player,'hps'),deaths=deathCounts.get(player.actorID)??0;
   return {dps:player.dps,hps:player.hps,dpsParse:parse(player,'dps'),hpsParse:parse(player,'hps'),
    damage:fightOutputTotal(f,player,'dps'),healing:healingDone,
    overhealAmount:cached.overheal,overheal:percent(cached.overheal,healingDone!==null&&cached.overheal!=null?healingDone+cached.overheal:null),
    damageActive:percent(cached.damageActiveMs,duration),healingActive:percent(cached.healingActiveMs,duration),
    damageEstimate:percent(event?.damageActivityMs,duration),healingEstimate:percent(event?.healingActivityMs,duration),
    damageTaken:event?.damageTaken,receivedHealing:event?.receivedHealing,dispels:event?.dispels,interrupts:event?.interrupts,
    deaths:f.deathsComplete||deaths>0?deaths:null};
  }
  const values=metrics(p),peers=f.players.filter(player=>player.actorID!==p.actorID).map(player=>({player,values:metrics(player)}));
  const activePrefix=healing?'healing':'damage',loggedActive=activePrefix+'Active';
  const activeKey=values[loggedActive]!==null?loggedActive:activePrefix+'Estimate';
  const estimated=activeKey.endsWith('Estimate')&&values[activeKey]!==null;
  const otherHealers=healing?peers.map(peer=>peer.player).filter(other=>healer(other)&&other.hps>0).sort((a,b)=>b.hps-a.hps):[];
  function rankFor(key){
   const value=values[key],isOverheal=key==='overheal'||key==='overhealAmount';
   if(!Number.isFinite(value))return null;
   const healerOnly=isOverheal||healerRankMetrics.has(key);
   const damageOnly=role==='damage'&&damageRankMetrics.has(key);
   const comparable=peers.filter(peer=>(!healerOnly||healer(peer.player))&&(!damageOnly||parseRole(peer.player)==='damage'))
    .map(peer=>peer.values[key]).filter(Number.isFinite);
   if(!comparable.length)return null;
   const lowerFirst=isOverheal;
   const ahead=comparable.filter(other=>lowerFirst?other<value:other>value).length;
   const behind=comparable.filter(other=>lowerFirst?other>value:other<value).length;
   const hue=ahead+behind?Math.round(130*behind/(ahead+behind)):null;
   return {place:1+ahead,count:1+comparable.length,lowerFirst,hue};
  }
  return {role,metric,activeKey,estimated,otherHealers,values,rankFor};
 }
 function renderFightPerformance(f,p,packet=null,failed=false){
  const stats=fightPerformance(f,p,packet),v=stats.values;
  const pct=value=>Number.isFinite(value)?value.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1})+'%':'—';
  const read=value=>esc(number(value));
  const activeLabel=stats.estimated?'Активность (оценка)':'Активность';
  const row=(label,key,format=read)=>{
   const rank=stats.rankFor(key),value=format(v[key]);
   const healerMetric=healerRankMetrics.has(key),damageMetric=damageRankMetrics.has(key);
   const colored=stats.role!=='tank'&&(healerMetric||damageMetric)&&Number.isFinite(rank?.hue);
   const rankText=healerMetric?'Место среди лекарей':stats.role==='damage'&&damageMetric?'Место среди бойцов':'Место в рейде';
   return [label,colored?`<span class="guild-fight-ranked-value" style="--fight-rank-hue:${rank.hue}">${value}</span>`:value,rank,rankText];
  };
  const rows=[row(stats.metric.toUpperCase(),stats.metric),row('Parse %',stats.metric+'Parse',scorePercent)];
  if(stats.role==='healer'){
   rows.push(row('Эффективное лечение','healing'),row('Избыточное лечение','overheal',pct),
    row('Объём избыточного лечения','overhealAmount'));
  }else rows.push(row('Нанесено урона','damage'));
  rows.push(row(activeLabel,stats.activeKey,pct),row('Получено урона','damageTaken'));
  if(stats.role==='tank')rows.push(row('Получено лечения','receivedHealing'));
  const deathCount=(v.deaths>0&&!f.deathsComplete?'≥':'')+read(v.deaths);
  const deaths=v.deaths>(f.kill?0:1)?`<span class="guild-death-count">${deathCount}</span>`:deathCount;
  rows.push(row('Диспелы','dispels'),row('Прерывания','interrupts'),['Смерти',deaths]);
  const rankLabel=(rank,label)=>rank?`<small class="guild-fight-rank"${rank.lowerFirst?' title="Меньшее значение занимает более высокое место."':''}><span>${label}</span> #${read(rank.place)} / ${read(rank.count)}</small>`:'';
  const notes=[];
  if(failed)notes.push('Не удалось загрузить события боя.');
  else if(!f.timeline?.file)notes.push('Для этого боя ещё нет событий.');
  else if(!packet)notes.push('Загружаются события боя…');
  else if(packet.status!=='available')notes.push('События боя загружены частично.');
  if(stats.estimated)notes.push('Оценка активности рассчитана по событиям игрока.');
  if(stats.role==='healer'&&v.overhealAmount==null)notes.push('Избыточное лечение зависит от данных таблицы Warcraft Logs.');
  return `<div class="guild-fight-performance-heading"><h3>Показатели боя</h3></div>
   <dl class="guild-fight-performance-metrics">${rows.map(([label,value,rank,rankText])=>`<div><dt>${label}</dt><dd>${value}${rankLabel(rank,rankText)}</dd></div>`).join('')}</dl>
   ${stats.otherHealers.length?`<p class="description guild-fight-healer-peers"><strong>Другие лекари:</strong> ${stats.otherHealers.map(peer=>`${esc(peer.name)} (${read(peer.hps)} HPS)`).join(', ')}</p>`:''}
   ${notes.map(note=>`<p class="description">${note}</p>`).join('')}`;
 }
 function renderFightDeathReview(f,p,packet=null,failed=false,{heading=true,include=()=>true}={}){
  const recaps=(globalThis.CombatDetails?.deathRecaps(packet,f,p.actorID)??[]).filter(recap=>include(recap.death));
  if(!recaps.length)return '';
  const names=new Map((packet?.actors??[]).map(actor=>[actor.id,actor.name]));
  const abilities=new Map((packet?.abilities??[]).map(ability=>[ability.gameID,ability.name]));
  const abilityName=id=>abilities.get(id)??(id===1?'Ближний бой':id?'Способность #'+id:'Неизвестная способность');
  const seconds=value=>value.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:2});
  return `${heading?'<h3>Разбор смертей</h3><p class="description">Полученные урон и лечение за 8 секунд до каждой смерти.</p>':''}
   ${recaps.map(({death,events})=>{
    const killingBlow=death.ability||(death.abilityID?abilityName(death.abilityID):'');
    const note=failed?'Не удалось загрузить события боя.':!f.timeline?.file?'Для этого боя ещё нет событий.':!packet?'Загружаются события боя…':'В доступных событиях за этот интервал нет полученного урона или лечения.';
    return `<div class="guild-death-recap"><strong>${time(death.timeMs)}${death.status&&labels[death.status]?' · '+labels[death.status]:''}</strong>
     ${killingBlow?`<span class="guild-death-blow"><span>Смертельный удар:</span> ${esc(killingBlow)}</span>`:''}
     ${events.length?`<ul>${events.map(event=>{
      const source=names.get(event.sourceID),skill=abilityName(event.abilityID),healing=event.type==='heal';
      return `<li${healing?' class="guild-death-healing"':''}><span>−${seconds((death.timeMs-event.time)/1000)} s</span><span>${esc(skill)}${source?' · '+esc(source):''}</span><strong>${healing&&event.amount!==null?'+':''}${number(event.amount)}</strong></li>`;
     }).join('')}</ul>`:`<p class="description">${note}</p>`}</div>`;
   }).join('')}
   ${packet&&packet.status!=='available'?'<p class="description">События боя загружены частично.</p>':''}`;
 }
 function loadFightPerformance(f,p){
  const section=host.querySelector('.guild-fight-performance');
  if(!section||!f?.timeline?.file||!globalThis.BattleTimeline)return;
  const deathReview=host.querySelector('.guild-fight-death-review');
  const consumables=host.querySelector('.guild-fight .player-consumables');
  function update(packet,failed=false){
   if(!section.isConnected)return;
   section.innerHTML=renderFightPerformance(f,p,packet,failed);
   if(consumables&&packet&&globalThis.ConsumeView){
    const player=ConsumeView.withFightConsumables(p,packet);
    consumables.outerHTML=ConsumeView.player({...player,rank:1,role:parseRole(player)},20,{zoneID:f.zoneID,packet});
   }
   if(deathReview){
    const html=renderFightDeathReview(f,p,packet,failed);
    deathReview.innerHTML=html;
    deathReview.hidden=!html;
   }
  }
  BattleTimeline.load(f).then(packet=>update(packet)).catch(()=>update(null,true));
 }
 function detail(f,p){
  const role=parseRole(p);
  const roleLabel={tank:'Танк',healer:'Лекарь',damage:'DPS'}[role];
  const raidFight=globalThis.AppRouter?.encode({parts:['guild','fights',f.reportCode,f.id],params:{lockout:GuildLockouts.id(f.date),panels:'results'}});
  const deathReview=renderFightDeathReview(f,p);
  const earlier=history().filter(x=>x.date<f.date).sort((a,b)=>b.date-a.date)[0]?.players.find(x=>x.key===p.key);
  const slots=Object.entries(p.equipment??{});
  const enchantDataAvailable=slots.some(([,items])=>items.some(item=>Array.isArray(item.enchants)));
  const equipment=slots.map(([slot,items])=>`<div class="guild-slot"><small>${esc(slotNames[slot]??slot)}</small>
   ${items.map(item=>{
    const changed=earlier?.gearAvailable&&!earlier.equipment?.[slot]?.some(old=>old.itemID===item.itemID);
    const image=item.iconURL&&/^https:\/\/wow\.zamimg\.com\/images\/wow\/icons\/large\/[a-zA-Z0-9_]+\.jpg$/.test(item.iconURL)
     ?`<img src="${esc(item.iconURL)}" alt="">`:'';
    const enchants=globalThis.EnchantDisplay?EnchantDisplay.lines(item):(item.enchants??[]).map(e=>e.kind==='temporary'?'Временные чары: '+(e.name??'#'+e.id):e.name??'#'+e.id);
    const descriptions=enchants.map(enchant=>`<small class="guild-fight-enchant">${esc(enchant)}</small>`).join('');
    const body=`<span class="item-icon">${image}</span><span class="guild-gear-details"><span class="guild-gear-name">${esc(item.name)}</span>
     ${descriptions}${changed?'<small class="guild-gear-change">Изменилось</small>':''}</span>`;
    const attrs=`class="guild-gear ${qualityClass(item)} ${changed?'changed':''}" tabindex="0" data-tooltip-item="${Number(item.itemID)}" data-tooltip-enchants="${esc(JSON.stringify(enchants))}"`;
    return typeof ItemLinks!=='undefined'?ItemLinks.render(item,body,attrs):`<span ${attrs}>${body}</span>`;
   }).join('')||'—'}</div>`).join('');
  return `<section class="guild-fight" data-guild-fight-key="${esc(f.key)}"><div class="section-heading"><div><h2>${esc(f.name)} · ${esc(fightHeadingDate(f.date))}</h2><p class="guild-fight-role"><span class="guild-role-icon" data-role="${role}" aria-hidden="true"></span><span>${roleLabel}</span></p></div><div class="guild-fight-links">${raidFight?`<a class="guild-fight-action" href="${esc(raidFight)}">Посмотреть бой рейда</a>`:''}${compareLink(f,p)}<a href="${url(f)}" target="_blank" rel="noopener">Открыть лог ↗</a></div></div><section class="guild-fight-performance">${renderFightPerformance(f,p)}</section>${renderFightRoleTable(f,p)}${typeof ConsumeView!=='undefined'?ConsumeView.player({...p,rank:1,role},20,{zoneID:f.zoneID}):''}<section class="guild-fight-death-review" ${deathReview?'':'hidden'}>${deathReview}</section>${typeof GuildBattle!=='undefined'?GuildBattle.mechanics(f,p.actorID):''}${review(state.reports.get(f.reportCode))}<details data-guild-panel="gear" open><summary>Экипировка из этого боя</summary>${p.gearAvailable?`${enchantDataAvailable?'':'<p class="description">Данные о чарах в этом бою недоступны.</p>'}<div class="guild-equipment">${equipment}</div>`:'<p class="description">Экипировка не получена.</p>'}</details><details data-guild-panel="talents"><summary>Таланты из этого боя</summary><div id="guildTalents">${globalThis.TalentView?.renderAll(p)||'<p class="description">Таланты для этого боя не получены.</p>'}</div></details></section>`;
 }
 function heading(){
  const q=state.index.queue??{};return `<div class="guild-heading"><h2>I SHO <small>EU · PvP</small></h2><a href="https://forever.warcraftlogs.com/guild/eu/pvp/i%20sho" target="_blank" rel="noopener">Гильдия в Warcraft Logs ↗</a></div><p class="description">${state.index.players.length} участников в загруженных логах · ${state.index.reports.length} отчётов${q.pendingFights?' · ещё '+q.pendingFights+' боёв в очереди':''}${q.pendingConsumables?' · химия догружается':''}</p><div class="guild-view-modes" role="group" aria-label="Анализ гильдии"><button id="guildPlayersMode" class="${state.mode==='players'?'active':''}" aria-pressed="${state.mode==='players'}">Игроки</button><button id="guildFightsMode" class="${state.mode==='fights'?'active':''}" aria-pressed="${state.mode==='fights'}">Бои</button></div>`;}
 function bindModes(){host.querySelector('#guildPlayersMode').onclick=()=>{state.mode='players';loadReports();};host.querySelector('#guildFightsMode').onclick=()=>{state.mode='fights';state.battleOverview=true;state.battleFight=null;render();loadReports();};}
 function lockoutControls(id){const selected=GuildLockouts.period(state.lockout)?.id,choices=[...new Set([...GuildLockouts.choices(state.index?.reports??[]),...(selected?[selected]:[])])].sort().reverse();return `<label class="guild-lockout-control" for="${id}"><span>Рейдовое КД</span><select id="${id}" title="Сброс EU: среда, 04:00 UTC (05:00 CET)."><option value="all" ${state.lockout==='all'?'selected':''}>Все</option>${choices.map(key=>`<option value="${key}" ${selected===key?'selected':''}>${GuildLockouts.range(key)}</option>`).join('')}</select></label>`;}

 function selectLockout(value){state.autoWeek=value==='current';state.lockout=GuildLockouts.normalize(value);Object.assign(state,{raid:'',boss:'',spec:'',difficulty:'',result:value==='current'?'':state.result,fight:null,battleOverview:true,battleReport:null,battleFight:null,battleBoss:'',battleResult:'',battleMechanic:'',reviewCase:null});if(state.index){render();loadReports();}}
 function bindLockout(id){const input=host.querySelector('#'+id);if(input)input.onchange=()=>selectLockout(input.value);}
 function selectAttempt(key){state.battleFight=key||null;state.battleOverview=!key;state.battleTargets=null;state.battleMechanic='';state.reviewCase=null;state.reviewAll=false;}
 function bindBattleJumps(selected){
  const attempts=host.querySelector('.battle-attempts');
  if(!attempts?.insertAdjacentHTML)return;
  const active=attempts.querySelector('[aria-pressed="true"]');
  if(active)attempts.scrollTop=Math.max(0,active.offsetTop-attempts.clientHeight+active.offsetHeight);
  if(!selected)return;
  const panels=[...host.querySelectorAll('[data-battle-panel]')];
  const jumps=panels.map((panel,i)=>`<button data-guild-jump="${i}">${esc(panel.querySelector('summary').textContent)}</button>`).join('');
  attempts.insertAdjacentHTML('afterend',`<nav class="guild-jumps">${jumps}<button id="battleCompare">Сравнить этот бой с другим</button></nav>`);
  host.querySelectorAll('[data-guild-jump]').forEach(button=>button.onclick=()=>{
   const panel=panels[button.dataset.guildJump];
   panel.open=true;
   panel.querySelector('summary').focus({preventScroll:true});
   panel.scrollIntoView({block:'start'});
  });
  host.querySelector('#battleCompare').onclick=()=>{location.hash=AppRouter.encode({parts:['reports',selected.reportCode],params:{aFight:selected.id,compare:'1'}});};
 }
 function renderBattles(){
  const raids=new Map(state.index.reports.flatMap(r=>(r.raids??[]).map(z=>[String(z.id),z.name]))),headers=state.index.reports.filter(r=>!(r.catalogVersion===2&&r.fightCount===0&&r.collectedCount===0)&&GuildLockouts.reportMatches(r,state.lockout)&&(!state.battleRaid||r.raids?.some(z=>String(z.id)===state.battleRaid))).sort((a,b)=>b.startTime-a.startTime);
  if(!headers.some(r=>r.code===state.battleReport))state.battleReport=headers[0]?.code??null;
  const report=state.reports.get(state.battleReport),raidFights=GuildLockouts.filter(report?.fights??[],state.lockout).filter(f=>!state.battleRaid||String(f.zoneID)===state.battleRaid),bosses=[...new Set(raidFights.map(f=>f.name))];
  if(report&&state.battleBoss&&!bosses.includes(state.battleBoss))state.battleBoss='';
  const rawFights=raidFights.filter(f=>(!state.battleBoss||f.name===state.battleBoss)&&(!state.battleResult||f.kill===(state.battleResult==='kill'))).sort((a,b)=>a.date-b.date),selected=state.battleOverview?null:rawFights.find(f=>f.key===state.battleFight);
  if(report&&!state.battleOverview&&!selected){state.battleOverview=true;state.battleFight=null;}
  const scope=state.battleOverview?rawFights:selected?[selected]:[],mechanics=typeof GuildRaidReview!=='undefined'?GuildRaidReview.choices(scope):[];
  if(report&&state.battleMechanic)state.battleMechanic=GuildRaidReview.mechanicKey(scope,state.battleMechanic);
  const fights=typeof GuildRaidReview!=='undefined'?GuildRaidReview.selectMechanic(rawFights,state.battleMechanic):rawFights,mechanicsFight=selected&&typeof GuildRaidReview!=='undefined'?GuildRaidReview.selectMechanic([selected],state.battleMechanic)[0]??selected:selected;
  const battlePanel=(id,title,content)=>`<details class="battle-panel" data-battle-panel="${id}" ${state.battlePanels.includes(id)?'open':''}><summary>${title}</summary><div>${content}</div></details>`;
  const mechanicSelection=`<div class="mechanic-selection"><label for="battleMechanic">Механика для разбора</label><select id="battleMechanic"><option value="">Все механики</option>${mechanics.map(m=>`<option value="${esc(m.key)}" ${m.key===state.battleMechanic?'selected':''}>${esc(m.name)}</option>`).join('')}</select>${state.battleMechanic?`<strong>Показана только выбранная механика</strong>`:''}</div>`;
  host.innerHTML=heading()+`<div class="battle-period">${lockoutControls('battleLockout')}</div><div class="guild-filters battle-filters"><label>Рейд<select id="battleRaid"><option value="">Все рейды</option>${[...raids].map(([id,name])=>`<option value="${esc(id)}" ${id===state.battleRaid?'selected':''}>${esc(name)}</option>`).join('')}</select></label><label>Рейдовый вечер<select id="battleReport">${headers.map(r=>`<option value="${esc(r.code)}" ${r.code===state.battleReport?'selected':''}>${esc(date(r.startTime))} · ${esc(r.title)}</option>`).join('')}</select></label><label>Босс<select id="battleBoss">${options(bosses,state.battleBoss,'Все боссы')}</select></label><label>Результат<select id="battleResult"><option value="" ${!state.battleResult?'selected':''}>Все результаты</option><option value="kill" ${state.battleResult==='kill'?'selected':''}>Убийства</option><option value="wipe" ${state.battleResult==='wipe'?'selected':''}>Вайпы</option></select></label></div><div class="battle-attempts" role="group" aria-label="Попытки"><button data-battle-attempt="" aria-pressed="${state.battleOverview}" class="${state.battleOverview?'active':''}" ${!report?'disabled':''}><strong>Все попытки</strong><small>Сводка</small></button>${rawFights.map((f,i)=>`<button data-battle-attempt="${esc(f.key)}" aria-pressed="${!state.battleOverview&&f===selected}" class="${!state.battleOverview&&f===selected?'active':''} ${f.kill?'kill':'wipe'}"><strong>№${i+1} · ${esc(f.name)}</strong><small>${f.kill?'✓ Убийство':'Вайп'} · ${time(f.durationMs)}${globalThis.GuildBattle?.remainingHealth?.(f)??''}</small></button>`).join('')}</div>${state.failures.has(state.battleReport)?'<p class="plan-warning">Не удалось загрузить отчёт. <button id="battleRetry">Повторить</button></p>':''}${!report?(headers.length?'<p class="description">Загружается отчёт…</p>':'<p class="description">За выбранное КД отчётов пока нет.</p>'):state.battleOverview&&typeof GuildRaidReview!=='undefined'?(GuildBattle.raidSummary(rawFights,{sort:state.performanceSort,direction:state.performanceDirection,specName,lockout:state.lockout,fightParams:{raid:state.battleRaid,boss:state.battleBoss,result:state.battleResult||'all',panels:state.battlePanels.join(','),performanceSort:state.performanceSort,performanceDirection:state.performanceDirection}})+mechanicSelection+(typeof GuildMechanicView!=='undefined'&&!state.battleMechanic?GuildMechanicView.overview(rawFights):typeof GuildMechanicView!=='undefined'&&GuildMechanicView.definition(state.battleMechanic)?GuildMechanicView.render(fights,state.battleMechanic,{showAll:state.reviewAll,includeContext:state.reviewContext,openCase:state.reviewCase,lockout:state.lockout}):GuildRaidReview.render(fights,state.reviewSort))):`${selected&&typeof GuildBattle!=='undefined'?battlePanel('results','Результаты боя',GuildBattle.render(selected,report,{sort:state.battleSort,direction:state.battleDirection,specName}))+battlePanel('damage','Полученный урон','<div data-guild-combat="damage"></div>')+battlePanel('healing','Лечение','<div data-guild-combat="healing"></div>')+battlePanel('utility','Диспелы и прерывания','<div data-guild-combat="utility"></div>')+battlePanel('timeline','Таймлайн боя','<div id="battleTimeline"></div>')+battlePanel('actions','Действия игрока','<div id="playerActions"></div>')+battlePanel('mechanics','Разбор механик',mechanicSelection+GuildBattle.mechanics(mechanicsFight))+battlePanel('targets','Урон по целям',GuildBattle.targetPanel(selected,state.battleTargets,state.targetSort,state.targetDirection)):'<p class="description">Нет боёв с выбранными фильтрами.</p>'}`}`;
  bindBattleJumps(selected);
  const mechanicSelect=host.querySelector('#battleMechanic');if(mechanicSelect)mechanicSelect.onchange=e=>{state.battleMechanic=e.target.value;state.reviewCase=null;state.reviewAll=false;render();};
  host.querySelectorAll('[data-battle-attempt]').forEach(b=>b.onclick=()=>{selectAttempt(b.dataset.battleAttempt);render();});host.querySelectorAll('[data-raid-review-sort]').forEach(b=>b.onclick=()=>{state.reviewSort=b.dataset.raidReviewSort;render();});
  if(selected&&!state.battleOverview&&globalThis.RaidEffects)RaidEffects.mount(host.querySelector('[data-raid-effects]'),selected,report);
  if(selected&&!state.battleOverview&&typeof CombatDetails!=='undefined')for(const view of ['damage','healing','utility'])CombatDetails.mount(host.querySelector('[data-guild-combat="'+view+'"]'),selected,report,{view,onChange:()=>globalThis.AppRouter?.refresh()});
  if(selected&&!state.battleOverview&&typeof BattleTimeline!=='undefined')BattleTimeline.mount(host.querySelector('#battleTimeline'),selected,report,{initialPlayerKey:state.selected,onChange:()=>globalThis.AppRouter?.refresh()});
  if(selected&&!state.battleOverview&&typeof PlayerActions!=='undefined')PlayerActions.mount(host.querySelector('#playerActions'),selected,report,{onChange:()=>globalThis.AppRouter?.refresh()});
  host.querySelectorAll('[data-battle-panel]').forEach(el=>el.addEventListener('toggle',()=>{state.battlePanels=[...host.querySelectorAll('[data-battle-panel]')].filter(d=>d.open).map(d=>d.dataset.battlePanel);if(typeof AppRouter!=='undefined')AppRouter.refresh();}));
  host.querySelectorAll('[data-raid-performance-sort]').forEach(b=>b.onclick=()=>{const key=b.dataset.raidPerformanceSort;state.performanceDirection=state.performanceSort===key&&state.performanceDirection==='desc'?'asc':'desc';state.performanceSort=key;render();});
  host.querySelectorAll('[data-review-mechanic]').forEach(b=>b.onclick=()=>{state.battleMechanic=b.dataset.reviewMechanic;state.reviewAll=false;state.reviewCase=null;render();});
  host.querySelectorAll('[data-mechanic-display]').forEach(input=>input.onchange=()=>{state[input.dataset.mechanicDisplay==='all'?'reviewAll':'reviewContext']=input.checked;state.reviewCase=null;render();});
  host.querySelectorAll('[data-mechanic-case]').forEach(el=>el.addEventListener('toggle',()=>{if(el.open&&state.reviewCase!==el.dataset.mechanicCase){state.reviewCase=el.dataset.mechanicCase;if(typeof AppRouter!=='undefined')AppRouter.refresh();}else if(!el.open&&state.reviewCase===el.dataset.mechanicCase){state.reviewCase=null;if(typeof AppRouter!=='undefined')AppRouter.refresh();}}));
  bindModes();bindLockout('battleLockout');for(const id of ['battleRaid','battleReport','battleBoss','battleResult'])host.querySelector('#'+id).onchange=e=>{state[id]=e.target.value;state.battleMechanic='';state.reviewCase=null;state.reviewAll=false;state.battleOverview=true;state.battleFight=null;state.battleTargets=null;if(id==='battleRaid'){state.battleReport=null;state.battleBoss='';}if(id==='battleReport')state.battleBoss='';render();loadReports();};
  host.querySelectorAll('[data-battle-sort]').forEach(b=>b.onclick=()=>{const key=b.dataset.battleSort;state.battleDirection=state.battleSort===key&&state.battleDirection==='desc'?'asc':'desc';state.battleSort=key;render();});
  host.querySelectorAll('[data-damage-target]').forEach(input=>input.onchange=()=>{state.battleTargets=[...host.querySelectorAll('[data-damage-target]:checked')].map(e=>Number(e.dataset.damageTarget));render();});
  host.querySelectorAll('[data-target-action]').forEach(b=>b.onclick=()=>{state.battleTargets=b.dataset.targetAction==='all'?null:b.dataset.targetAction==='none'?[]:(selected?.targetDamage?.targets??[]).filter(t=>/totem|тотем/i.test(t.name)).map(t=>t.id);render();});
  host.querySelectorAll('[data-target-sort]').forEach(b=>b.onclick=()=>{state.targetDirection=state.targetSort===b.dataset.targetSort&&state.targetDirection==='desc'?'asc':'desc';state.targetSort=b.dataset.targetSort;render();});
  host.querySelectorAll('[data-battle-player]').forEach(b=>b.onclick=()=>{const p=selected?.players[Number(b.dataset.battlePlayer)];if(!p)return;Object.assign(state,{mode:'players',profileTab:'history',search:'',selected:p.key,autoWeek:false,raid:selected.zoneID?String(selected.zoneID):'',boss:selected.name,spec:p.specName,difficulty:String(selected.difficulty),result:'',fight:selected.key});const equivalent=history().find(f=>f.key===selected.key)||history().find(f=>f.name===selected.name&&f.kill===selected.kill&&Math.abs(f.date-selected.date)<5000&&Math.abs(f.durationMs-selected.durationMs)<5000);if(equivalent)state.fight=equivalent.key;loadReports();host.querySelector('.guild-fight')?.scrollIntoView?.({block:'start'});});
  const retry=host.querySelector('#battleRetry');if(retry)retry.onclick=()=>{state.failures.delete(state.battleReport);loadReports();};
 }
 function parseStats(scores){
  if(!scores.length)return {best:null,median:null};
  scores.sort((a,b)=>a-b);
  const mid=Math.floor(scores.length/2);
  return {best:scores.at(-1),median:scores.length%2?scores[mid]:(scores[mid-1]+scores[mid])/2};
 }
 function averageParseStats(stats){
  const ranked=stats.filter(score=>score.best!==null);
  const average=key=>ranked.length?ranked.reduce((sum,score)=>sum+score[key],0)/ranked.length:null;
  return {best:average('best'),median:average('median')};
 }
 function raidScoreMetrics(fights,playerKey){
  const roles=new Map();
  for(const fight of fights){
   const player=fight.players.find(p=>p.key===playerKey);
   if(!player)continue;
   const role=parseRole(player),stats=roles.get(role)??{count:0,lastSeen:-Infinity};
   stats.count++;
   stats.lastSeen=Math.max(stats.lastSeen,fight.date);
   roles.set(role,stats);
  }
  const ordered=rankUsage(roles);
  return [...new Set(ordered.map(([role])=>role==='healer'?'hps':'dps'))];
 }
 function raidScoreStats(fights,raid,playerKey,{includeTankScores=true,scoreMetric}={}){
  const bossKey=name=>name.toLowerCase().replace(/[’‘]/g,"'");
  const emptyBoss=name=>({name,kills:0,parses:{dps:[],hps:[]},dps:null,hps:null,fastest:null});
  const bosses=new Map(raid.bosses.map(name=>[bossKey(name),emptyBoss(name)]));
  for(const fight of fights){
   if(!fight.kill||Number(fight.zoneID)!==raid.zone)continue;
   const player=fight.players.find(p=>p.key===playerKey);
   if(!player)continue;
   const role=parseRole(player),metric=role==='healer'?'hps':'dps';
   if(scoreMetric&&metric!==scoreMetric)continue;
   const key=bossKey(fight.name);
   if(!bosses.has(key))bosses.set(key,emptyBoss(fight.name));
   const boss=bosses.get(key);
   boss.kills++;
   if(includeTankScores||role!=='tank'){
    const parse=parseValue(player.parses?.Today?.[metric]),rate=player[metric];
    if(Number.isFinite(parse)&&parse>=0&&parse<=100)boss.parses[metric].push(parse);
    if(Number.isFinite(rate)&&rate>=0&&(boss[metric]===null||rate>boss[metric]))boss[metric]=rate;
   }
   if(Number.isFinite(fight.durationMs)&&fight.durationMs>0&&(boss.fastest===null||fight.durationMs<boss.fastest))boss.fastest=fight.durationMs;
  }
  const rows=[...bosses.values()].map(({parses,...boss})=>({
   ...boss,...parseStats([...parses.dps,...parses.hps]),
   metrics:{dps:parseStats(parses.dps),hps:parseStats(parses.hps)}
  }));
  const averages=averageParseStats(rows);
  return {rows,bestAverage:averages.best,medianAverage:averages.median,kills:rows.reduce((sum,row)=>sum+row.kills,0),bossesKilled:rows.filter(row=>row.kills>0).length};
 }
 function currentRaidSummary(fights,currentRaids,playerKey){
  const scores=currentRaids.map(raid=>({raid,rows:raidScoreStats(fights,raid,playerKey,{includeTankScores:false}).rows}));
  const rows=scores.flatMap(score=>score.rows);
  const averages=Object.fromEntries(['dps','hps'].map(metric=>[metric,averageParseStats(rows.map(row=>row.metrics[metric]))]));
  // The raid's encounter list comes first; any additional logged encounters come after it.
  const bossesKilled=scores.reduce((sum,{raid,rows})=>sum+rows.slice(0,raid.bosses.length).filter(row=>row.kills>0).length,0);
  const totalBosses=currentRaids.reduce((sum,raid)=>sum+raid.bosses.length,0);
  return {averages,bossesKilled,totalBosses};
 }
 function profileBestAverages(fights,currentRaids,playerKey,role){
  const {averages,bossesKilled,totalBosses}=currentRaidSummary(fights,currentRaids,playerKey);
  const metrics=['dps','hps'].filter(metric=>averages[metric].best!==null);
  const progressHue=Math.round(130*bossesKilled/totalBosses);
  return `<section class="guild-profile-best">
   ${metrics.length?`<table aria-label="Результаты текущих рейдов">
    <thead><tr><td></td><th scope="col">Среднее лучших %</th><th scope="col">Среднее медиан %</th></tr></thead>
    <tbody>${metrics.map(metric=>`<tr><th scope="row">${metric.toUpperCase()}</th><td>${scorePercent(averages[metric].best)}</td><td>${scorePercent(averages[metric].median)}</td></tr>`).join('')}</tbody>
   </table>`:role==='tank'?'<strong>TANK</strong>':'<p class="description">Нет данных Parse %</p>'}
   <div class="guild-boss-progress" style="--boss-progress-color:hsl(${progressHue} 68% 55%)">
    <div class="guild-boss-progress-label"><span>Боссов убито</span><strong>${number(bossesKilled)} / ${number(totalBosses)}</strong></div>
    <progress aria-label="Боссов убито" value="${bossesKilled}" max="${totalBosses}"></progress>
   </div>
  </section>`;
 }
 function scorePercent(value){
  if(!Number.isFinite(value))return '—';
  const color=value>=99?'pink':value>=95?'orange':value>=75?'purple':value>=50?'blue':value>=25?'green':'grey';
  return `<span class="guild-score-percent" data-parse-color="${color}">${value.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:2})}%</span>`;
 }
 function renderRaidScores(fights,raid,playerKey,metric){
  const stats=raidScoreStats(fights,raid,playerKey,{scoreMetric:metric});
  return `<dl class="guild-score-summary">
   <div><dt>Среднее лучших %</dt><dd>${scorePercent(stats.bestAverage)}</dd></div>
   <div><dt>Среднее медиан %</dt><dd>${scorePercent(stats.medianAverage)}</dd></div>
   <div><dt>Записанные убийства</dt><dd>${number(stats.kills)}</dd></div>
   <div><dt>Боссов убито</dt><dd>${number(stats.bossesKilled)} / ${number(stats.rows.length)}</dd></div>
  </dl>
  <div class="battle-table-scroll" role="region" aria-label="Результаты по боссам" tabindex="0">
   <table class="battle-table guild-score-table">
    <thead><tr><th scope="col">Босс</th><th scope="col">Лучший %</th><th scope="col">Медиана %</th><th scope="col">${metric==='hps'?'Макс. HPS':'Макс. DPS'}</th><th scope="col">Убийства</th><th scope="col">Лучшее время</th></tr></thead>
    <tbody>${stats.rows.map(row=>`<tr><th scope="row">${esc(row.name)}</th><td>${scorePercent(row.best)}</td><td>${scorePercent(row.median)}</td><td>${number(row[metric])}</td><td>${number(row.kills)}</td><td>${row.fastest===null?'—':time(row.fastest)}</td></tr>`).join('')}</tbody>
   </table>
  </div>
  <p class="description">Убийства из отчётов гильдии за все КД. Средние рассчитаны по боссам с Parse %. Для лекарей учитывается HPS, для остальных — DPS.</p>`;
 }
 function profileRaidScores(fights,raid,playerKey,preferredMetric,profileRole){
  const metrics=raidScoreMetrics(fights,playerKey);
  const metric=metrics.includes(preferredMetric)?preferredMetric:(metrics[0]??(profileRole==='healer'?'hps':'dps'));
  return `<section class="guild-raid-scores">
   <div class="guild-score-heading"><h3>Личные результаты Warcraft Logs</h3>
    <div class="guild-score-selectors">
     <label>Рейд<select id="guildScoreRaid">${raids.map(option=>`<option value="${option.zone}"${option.zone===raid.zone?' selected':''}>${esc(option.name)}</option>`).join('')}</select></label>
     <label>Показатель<select id="guildScoreMetric"${metrics.length<2?' disabled':''}>
      ${(metrics.length===2?['dps','hps']:[metric]).map(option=>`<option value="${option}"${option===metric?' selected':''}>${option.toUpperCase()}</option>`).join('')}
     </select></label>
    </div>
   </div>
   <div id="guildScoreResults" aria-live="polite">${renderRaidScores(fights,raid,playerKey,metric)}</div>
  </section>`;
 }
 function improvementFights(fights,key,now=Date.now()){
  const {start}=GuildLockouts.period('previous',now);
  const {end}=GuildLockouts.period('current',now);
  return fights.filter(f=>f.date>=start&&f.date<end).map(f=>({f,p:f.players.find(player=>player.key===key)}))
   .filter(row=>row.p).sort((a,b)=>b.f.date-a.f.date);
 }
 function improvementDeaths(f,p){
  if(f.kill!==true&&(f.kill!==false||!Number.isFinite(f.durationMs)))return [];
  const cutoff=f.kill?Infinity:f.durationMs-15000;
  return (f.deaths??[]).filter(death=>death.actorID===p.actorID&&Number.isFinite(death.timeMs)&&death.timeMs>=0&&death.timeMs<cutoff);
 }
 // Forever raid enchants cross-checked against Method's Restoration guide
 // and Hypewire's per-spec Warcraft Logs sample.
 const shoulderEnchant='Chromatic Mantle of the Dawn';
 const statEnchant='Enchant Chest - Greater Stats';
 const resistanceEnchant='Enchant Cloak - Greater Resistance';
 const speedEnchant='Enchant Boots - Speed';
 const focusArcanum='Arcanum of Focus';
 const rapidityArcanum='Arcanum of Rapidity';
 const agilityArcanum='Lesser Arcane Amalgamation (+8 Agility)';
 const casterKit='Mystic Rugged Armor Kit';
 const tankKit='Wild Leather Armor Kit';
 const strengthEnchants={HEAD:rapidityArcanum,NECK:'Enchant Necklace - Strength',BACK:'Enchant Cloak - Agility',CHEST:statEnchant,
  WRIST:'Enchant Bracer - Superior Strength',HANDS:'Enchant Gloves - Superior Strength',LEGS:rapidityArcanum,FEET:speedEnchant,MAIN_HAND:'Enchant Weapon - Crusader'};
 const agilityEnchants={HEAD:agilityArcanum,NECK:'Enchant Necklace - Agility',BACK:'Enchant Cloak - Agility',CHEST:statEnchant,
  WRIST:'Enchant Bracer - Agility',HANDS:'Enchant Gloves - Greater Agility',LEGS:agilityArcanum,FEET:'Enchant Boots - Greater Agility',MAIN_HAND:'Enchant Weapon - Agility'};
 const enchantProfiles={
  tank:{HEAD:'Arcanum of Protection',NECK:'Enchant Necklace - Deflection',BACK:'Enchant Cloak - Superior Defense',CHEST:'Enchant Chest - Major Stamina',
   WRIST:'Enchant Bracer - Superior Stamina',HANDS:tankKit,LEGS:'Arcanum of Protection',FEET:'Enchant Boots - Greater Stamina',MAIN_HAND:'Enchant Weapon - Recovery'},
  healer:{HEAD:focusArcanum,NECK:'Enchant Necklace - Healing Power',BACK:resistanceEnchant,CHEST:'Enchant Chest - Major Intellect',
   WRIST:'Enchant Bracer - Healing Power',HANDS:'Enchant Gloves - Healing Power',LEGS:focusArcanum,FEET:speedEnchant,MAIN_HAND:'Enchant Weapon - Insight'},
  caster:{HEAD:focusArcanum,NECK:'Enchant Necklace - Spell Power',BACK:resistanceEnchant,CHEST:casterKit,
   WRIST:'Enchant Bracer - Greater Spellpower',HANDS:casterKit,LEGS:focusArcanum,FEET:speedEnchant,MAIN_HAND:'Enchant Weapon - Spell Power'}
 };
 // Effect labels from WoWSims Forever item tables. Only known lower choices are flagged as upgrades.
 const armoryEnchantDetails={
  "Chromatic Mantle of the Dawn":{"description":"+5 All Resistances"},
  "Enchant Chest - Greater Stats":{"description":"All Stats +4","weaker":["All Stats +3","All Stats +2","All Stats +1"]},
  "Enchant Cloak - Greater Resistance":{"description":"+5 All Resistances","weaker":["+3 All Resistances","+2 All Resistances","All Resistances +3","All Resistances +2"]},
  "Enchant Boots - Speed":{"description":"Increases movement speed."},
  "Arcanum of Focus":{"description":"Healing and Spell Damage +8"},
  "Arcanum of Rapidity":{"description":"Haste +1%"},
  "Lesser Arcane Amalgamation (+8 Agility)":{"description":"Adds 8 Agility to a helm or leg item.","weaker":["Agility +5"]},
  "Mystic Rugged Armor Kit":{"description":"+6 Spell Power and +40 Armor. Requires an item of level 35 or higher.","minItemLevel":35},
  "Wild Leather Armor Kit":{"description":"+4 Defense and +10 Stamina. Requires an item of level 45 or higher.","minItemLevel":45},
  "Enchant Necklace - Strength":{"description":"Strength +5"},
  "Enchant Cloak - Agility":{"description":"+5 Agility","weaker":["Agility +3","+3 Agility"]},
  "Enchant Bracer - Superior Strength":{"description":"Strength +9","weaker":["Strength +7","Strength +5","Strength +3"]},
  "Enchant Gloves - Superior Strength":{"description":"Strength +15","weaker":["Strength +7","Strength +5"]},
  "Enchant Weapon - Crusader":{"description":"Melee hits can heal you for 75–125 and grant 100 Strength for 15 seconds."},
  "Enchant Necklace - Agility":{"description":"Agility +5"},
  "Enchant Bracer - Agility":{"description":"+9 Agility","weaker":["Agility +7","Agility +5","Agility +3"]},
  "Enchant Gloves - Greater Agility":{"description":"Agility +10","weaker":["Agility +7","Agility +5"]},
  "Enchant Boots - Greater Agility":{"description":"Agility +7","weaker":["Agility +5","Agility +3","Agility +1"]},
  "Enchant Weapon - Agility":{"description":"Agility +15"},
  "Arcanum of Protection":{"description":"Dodge +1%"},
  "Enchant Necklace - Deflection":{"description":"Defense +5"},
  "Enchant Cloak - Superior Defense":{"description":"Armor +70","weaker":["Armor +50","Armor +30","Armor +20","Armor +10"]},
  "Enchant Chest - Major Stamina":{"description":"+10 Stamina","weaker":["Stamina +8","Stamina +6","Stamina +4"]},
  "Enchant Bracer - Superior Stamina":{"description":"Stamina +9","weaker":["Stamina +7","Stamina +5","Stamina +3"]},
  "Enchant Boots - Greater Stamina":{"description":"Stamina +7","weaker":["Stamina +5","Stamina +3","Stamina +1"]},
  "Enchant Weapon - Recovery":{"description":"When an attack is dodged or parried, restores 5% of maximum health. Can trigger once every 10 seconds."},
  "Enchant Necklace - Healing Power":{"description":"Healing Spells +11, Damage Spells +4"},
  "Enchant Chest - Major Intellect":{"description":"Intellect +10","weaker":["Intellect +8","Intellect +6","Intellect +4"]},
  "Enchant Bracer - Healing Power":{"description":"Healing Spells +24","weaker":["Healing Spells +15","Healing Spells +15, Damage Spells +5"]},
  "Enchant Gloves - Healing Power":{"description":"Healing Spells +35/Damage Spells +12","weaker":["Spell Power +6 and Armor +40","Spell Power +4 and Armor +24"]},
  "Enchant Weapon - Insight":{"description":"Spell casts can double your Spirit for 10 seconds."},
  "Enchant Necklace - Spell Power":{"description":"+6 Spell Power"},
  "Enchant Bracer - Greater Spellpower":{"description":"+16 Spell Power","weaker":["Spell Power +10","Spell Power +12"]},
  "Enchant Weapon - Spell Power":{"description":"Spell Power +30"},
  "SAF-T Ultra Precision Scope":{"description":"+2% ranged critical strike chance"},
  "Enchant Shield - Excellent Stamina":{"description":"+12 Stamina","weaker":["Stamina +7","Stamina +5","Stamina +3"]},
  "Enchant Shield - Critical Strike":{"description":"+1% Critical Strike Chance"},
  "Enchant Off-Hand - Excellent Spirit":{"description":"+12 Spirit"},
  "Enchant Off-Hand - Superior Intellect":{"description":"+9 Intellect"},
  "Enchant 2H Weapon - Mighty Healing Power":{"description":"Healing Spells +100, Damage Spells +34","weaker":["Healing Spells +55, Damage Spells +18","Healing Spells +55"]},
  "Enchant 2H Weapon - Spellblasting":{"description":"+65 Spell Power","weaker":["Spell Power +55"]},
  "Enchant 2H Weapon - Superior Impact":{"description":"Weapon Damage +9","weaker":["Weapon Damage +7","Weapon Damage +5"]},
  "Enchant 2H Weapon - Agility":{"description":"Agility +25","weaker":["Agility +15"]},
  "Enchant Weapon - Revelation":{"description":"After a direct spell fails to crit, it can grant 100% additional critical strike chance to the next eligible spell."},
  "Lesser Arcane Amalgamation (+8 Spirit)":{"description":"Adds 8 Spirit to a helm or leg item.","weaker":["Spirit +5"]},
  "Enchant Boots - Spirit":{"description":"Spirit +5","weaker":["Spirit +3","Spirit +1"]},
  "Enchant Gloves - Arcane Power":{"description":"Arcane Damage +20"},
  "Enchant Gloves - Natural Power":{"description":"Nature Damage +20"}
 };
 function preferredArmoryEnchant(item,className,specialization){
  const spec=specKey(specialization??'');
  const profile=globalThis.RaidConsumables?.specs[className]?.[spec]?.profile;
  if(!profile)return '';
  const identity=className+':'+spec;
  const agility=className==='Rogue'||className==='Hunter'||identity==='Druid:Feral';
  const base=enchantProfiles[profile]??(agility?agilityEnchants:strengthEnchants);
  const {slot}=item,subtype=item.tooltip?.subtype??'';
  if(slot==='SHOULDER')return shoulderEnchant;
  if(slot==='RANGED')return 'SAF-T Ultra Precision Scope';
  if(slot==='OFF_HAND'){
   if(/\bshield\b/i.test(subtype))return profile==='tank'?'Enchant Shield - Excellent Stamina':'Enchant Shield - Critical Strike';
   if(item.tooltip?.weapon||/\b(?:dagger|sword|axe|mace|fist weapon)\b/i.test(subtype))return className==='Rogue'?'Enchant Weapon - Crusader':base.MAIN_HAND;
   if(profile==='healer')return 'Enchant Off-Hand - Excellent Spirit';
   return profile==='caster'?'Enchant Off-Hand - Superior Intellect':'';
  }
  if(slot==='MAIN_HAND'){
   const twoHanded=item.inventoryType==='TWOHWEAPON'||/\b(?:staff|staves|polearm|two.hand(?:ed)?|2h)\b/i.test(subtype);
   if(twoHanded&&profile==='healer')return 'Enchant 2H Weapon - Mighty Healing Power';
   if(twoHanded&&profile==='caster')return 'Enchant 2H Weapon - Spellblasting';
   if(twoHanded&&agility)return identity==='Druid:Feral'?'Enchant 2H Weapon - Superior Impact':'Enchant 2H Weapon - Agility';
   if(identity==='Paladin:Holy')return 'Enchant Weapon - Revelation';
   if(className==='Rogue')return 'Enchant Weapon - Crusader';
  }
  if(identity==='Druid:Restoration'){
   if(slot==='HEAD'||slot==='LEGS')return 'Lesser Arcane Amalgamation (+8 Spirit)';
   if(slot==='FEET')return 'Enchant Boots - Spirit';
  }
  if(identity==='Paladin:Retribution'){
   if(slot==='NECK')return enchantProfiles.caster.NECK;
   if(slot==='WRIST')return enchantProfiles.caster.WRIST;
  }
  if(slot==='HANDS'&&identity==='Mage:Arcane')return 'Enchant Gloves - Arcane Power';
  if(slot==='HANDS'&&['Druid:Balance','Shaman:Elemental'].includes(identity))return 'Enchant Gloves - Natural Power';
  if(slot==='CHEST'&&identity==='Mage:Arcane')return 'Enchant Chest - Major Intellect';
  return base[slot]??'';
 }
 function armoryEnchantAdvice(item,recommendation,missing){
  if(!Object.hasOwn(armoryEnchantDetails,recommendation))return '';
  const details=armoryEnchantDetails[recommendation];
  if(details.minItemLevel&&item.itemLevel>0&&item.itemLevel<details.minItemLevel)return '';
  const normalize=value=>value.replace(/^Enchanted:\s*/i,'').trim().toLowerCase().replace(/^\+(\d+%?) (.+)$/,'$2 +$1');
  const upgrade=details.weaker?.some(effect=>(item.enchantments??[]).some(current=>normalize(current)===normalize(effect)));
  if(!missing&&!upgrade)return '';
  const key='enchant-'+recommendation;
  globalThis.ItemTooltips?.register({[key]:{kind:'enchant',name:recommendation,description:details.description}});
  return '<small class="guild-armory-enchant '+(missing?'':'guild-armory-enchant-upgrade')+'"><span>'+
   (missing?'Рекомендуемые чары':'Более сильные чары')+'</span> · <span class="guild-armory-enchant-tooltip" tabindex="0" data-tooltip-item="'+
   esc(key)+'">'+esc(recommendation)+'</span></small>';
 }
 function armorySpecialization(data,fallbackSpec){
  return (data?.talents?.main?.trees??[]).reduce((best,tree)=>!best||tree.points>best.points?tree:best,null)?.name??fallbackSpec;
 }
 function renderImprovementEnchants(player,fallbackSpec,data=armoryGear.get(player?.key)){
  const heading='<h3>Недостающие чары</h3>';
  const items=armoryItems(data);
  if(!items.length)return heading+'<p class="description">'+(armoryLoading?'Загружается снаряжение Blizzard…':'Снаряжение Blizzard пока недоступно.')+'</p>';
  const specialization=armorySpecialization(data,fallbackSpec);
  const context=[player?.className,specialization&&specName(specialization)].filter(Boolean).join(' · ');
  const note='<p class="description">Текущая экипировка из арсенала Blizzard.'+(context?' '+esc(context):'')+'</p>';
  const missing=items.filter(item=>missingArmoryEnchant(item.slot,item));
  if(!missing.length)return heading+note+'<p class="description">Недостающие чары не найдены в проверенной экипировке.</p>';
  return heading+note+'<ul class="guild-armory-items guild-improve-enchant-items">'+missing.map(item=>
   armoryItem(item.slot,item,preferredArmoryEnchant(item,player?.className,specialization))).join('')+'</ul>';
 }
 function improvementFightLink(f,p){
  const href=globalThis.GuildMechanicView?.playerURL(f,p,GuildLockouts.id(f.date));
  return href?'<a href="'+esc(href)+'">Открыть в истории рейдов</a>':'';
 }
 function improvementFightLabel(f){
  const outcome=f.kill===true?'<span class="guild-improve-outcome kill">Килл</span>':
   f.kill===false?'<span class="guild-improve-outcome wipe">Вайп</span>':'';
  return esc(f.name)+' · '+esc(fightHeadingDate(f.date))+(outcome?' · '+outcome:'');
 }
 function improvementDetails(f,p,body){
  return '<details class="guild-improve-entry"><summary>'+improvementFightLabel(f)+'</summary><div>'+body+improvementFightLink(f,p)+'</div></details>';
 }
 function renderImprovement(fights,key,now=Date.now(),profileRole){
  const rows=improvementFights(fights,key,now);
  const section=(title,note,body,empty)=>'<section class="guild-improve-card"><h3>'+title+'</h3>'+
   (note?'<p class="description">'+note+'</p>':'')+(body||'<p class="description">'+empty+'</p>')+'</section>';
  const profile=state.index?.players.find(player=>player.key===key)??rows[0]?.p;
  const consumableRows=[],deathRows=[];
  const parseBands=[
   {max:50,color:'red',title:'Ниже 50%',cards:[]},
   {max:70,color:'orange',title:'От 50% до 70%',cards:[]},
   {max:80,color:'yellow',title:'От 70% до 80%',cards:[]}
  ];
  const prep=new Map(),combat=new Map(),upgrades=new Map();
  const cards=entries=>globalThis.ConsumeView?.suggestionCards(entries)??'';
  function record(map,entry,fightKey){
   const id=JSON.stringify([entry.item.itemID,entry.replaces??'']);
   if(!map.has(id))map.set(id,{...entry,fights:new Set()});
   map.get(id).fights.add(fightKey);
  }
  const summaryCards=map=>cards([...map.values()].map(entry=>({...entry,fights:entry.fights.size}))
   .sort((a,b)=>b.fights-a.fights||a.item.name.localeCompare(b.item.name)));
  const cardGroup=(label,html)=>html?'<h4>'+label+'</h4>'+html:'';
  const showFights=entries=>entries.length?
   '<details class="guild-improve-fights"><summary>Показать бои <span>('+number(entries.length)+')</span></summary>'+entries.join('')+'</details>':'';
  let consumableChecks=0,parseChecks=0,partialDeaths=0,deathCount=0,wipeCount=0;
  let showParses=profileRole==='damage'||profileRole==='healer';
  for(const {f,p} of rows){
   const player={...p,rank:1,role:parseRole(p)};
   const review=globalThis.ConsumeView?.consumableReview(player,{zoneID:f.zoneID});
   if(review){
    consumableChecks++;
    const fightKey=f.key??f.reportCode+':'+f.id;
    const before=review.prep.map(item=>({item})),during=review.combat.map(item=>({item}));
    const better=[...new Map(review.better.map(entry=>[JSON.stringify([entry.name,entry.item.itemID]),{item:entry.item,replaces:entry.name}])).values()];
    for(const entry of before)record(prep,entry,fightKey);
    for(const entry of during)record(combat,entry,fightKey);
    for(const entry of better)record(upgrades,entry,fightKey);
    const used=cardGroup('Использованные расходники',ConsumeView.recordedConsumables(player,20,{showUpgrades:false}));
    const missing=cardGroup('Перед боем',cards(before))+cardGroup('Во время боя',cards(during));
    const notRecorded=missing||'<p class="description">Нет рекомендаций по проверенным расходникам.</p>';
    const body=used+cardGroup('Рекомендуемые расходники, которых нет в логе',notRecorded)+cardGroup('Более сильные варианты',cards(better));
    consumableRows.push(improvementDetails(f,p,body+(review.incomplete?'<p class="description">Часть данных о расходниках недоступна.</p>':'')));
   }
   if(f.kill===false)wipeCount++;
   const deaths=improvementDeaths(f,p);
   if(typeof f.kill==='boolean'&&f.deathsComplete!==true)partialDeaths++;
   if(deaths.length){
    deathCount+=deaths.length;
    deathRows.push('<details class="guild-improve-entry" data-improve-deaths="'+esc(f.key)+'"><summary>'+improvementFightLabel(f)+' · <strong class="guild-death-count">'+number(deaths.length)+'</strong></summary><div>'+
     improvementFightLink(f,p)+'<div data-improve-recap>'+renderFightDeathReview(f,p,null,false,{heading:false,include:death=>deaths.some(record=>record.timeMs===death.timeMs)})+'</div></div></details>');
   }
   if(player.role==='tank')continue;
   showParses=true;
   const metric=player.role==='healer'?'hps':'dps';
   const parse=f.kill&&parseValue(p.parses?.Today?.[metric]);
   if(!Number.isFinite(parse))continue;
   parseChecks++;
   const band=parseBands.find(band=>parse<band.max);
   if(!band)continue;
   const top=globalThis.AppRouter?.encode({parts:['top','players'],params:{raid:f.zoneID,boss:f.name,class:p.className?.toLowerCase(),spec:specKey(p.specName??'').toLowerCase()}});
   const links=(top&&f.zoneID&&p.specName?'<a href="'+esc(top)+'">Сравнить лучшие логи</a> · ':'')+
     '<a href="'+esc(url(f))+'&amp;type='+(metric==='hps'?'healing':'damage-done')+'" target="_blank" rel="noopener">Открыть лог ↗</a>';
   band.cards.push('<article class="guild-improve-entry guild-improve-parse"><h4>'+esc(f.name)+'</h4>'+
    '<p>'+esc(fightHeadingDate(f.date))+' · '+esc(p.className)+' · '+esc(specName(p.specName??''))+'</p>'+
    '<p class="guild-improve-parse-metric">'+metric.toUpperCase()+' '+scorePercent(parse)+'</p>'+
    '<p>'+links+'</p>'+improvementFightLink(f,p)+'</article>');
  }
  return '<div class="guild-improve"><p class="description">Данные за два последних КД: текущее и предыдущее.</p>'+
   (rows.length?'':'<p class="description">Нет загруженных боёв за этот период.</p>')+
   (state.failures.size?'<p class="description">Часть отчётов не загрузилась. <button id="guildHistoryRetry">Повторить</button></p>':'')+
   '<section class="guild-improve-card" data-guild-improve-enchants>'+renderImprovementEnchants(profile,rows[0]?.p.specName)+'</section>'+
   section('Расходники и более сильные варианты','Оценка по сохранённым данным о расходниках. '+consumableChecks+' / '+rows.length,
    cardGroup('Перед боем',summaryCards(prep))+cardGroup('Во время боя',summaryCards(combat))+
    cardGroup('Более сильные варианты',summaryCards(upgrades))+
    showFights(consumableRows),
    'Нет рекомендаций по проверенным расходникам.')+
   section('Смерти на убийствах и перед вайпами','На убийствах учитываются все смерти игрока. На вайпах последние 15 секунд боя исключаются. Разбор показывает последние 8 секунд перед каждой смертью.',
    '<dl class="guild-improve-death-totals">'+
    '<div><dt>Смертей для разбора</dt><dd class="guild-death-count">'+number(deathCount)+'</dd></div>'+
    '<div><dt>Всего вайпов</dt><dd>'+number(wipeCount)+'</dd></div></dl>'+(partialDeaths?'<p class="description">Бои с неполными данными о смертях: '+partialDeaths+'</p>':'')+
    (showFights(deathRows)||'<p class="description">Подходящих смертей в логах не найдено.</p>'),'')+
   (globalThis.GuildMechanicView?.playerSummary(rows.map(row=>row.f),key,now,{overview:false})??
    section('Разбор механик','','','Данные о механиках недоступны.'))+
   (showParses?section('Парсы',
    (parseBands.some(band=>band.cards.length)?'Сравните логи игроков того же класса и специализации, чтобы улучшить результат. ':'')+'Результатов Warcraft Logs: '+parseChecks,
    parseBands.map(band=>'<section class="guild-improve-parse-band" data-band="'+band.color+'"><h4>'+band.title+'</h4>'+
     (band.cards.length?'<div class="guild-improve-parse-grid">'+band.cards.join('')+'</div>':'<p class="description">Нет результатов в этом диапазоне.</p>')+
     '</section>').join(''),''):'')+'</div>';
 }
 function bindImprovementRecaps(fights,key){
  const byKey=new Map(fights.map(f=>[f.key,f]));
  for(const entry of host.querySelectorAll('[data-improve-deaths]')){
   entry.addEventListener('toggle',()=>{
    const f=byKey.get(entry.dataset.improveDeaths),p=f?.players.find(player=>player.key===key);
    if(!entry.open||entry.dataset.requested||!p||!f.timeline?.file||!globalThis.BattleTimeline)return;
    entry.dataset.requested='true';
    const target=entry.querySelector('[data-improve-recap]');
    const times=new Set(improvementDeaths(f,p).map(death=>death.timeMs));
    const options={heading:false,include:death=>times.has(death.timeMs)};
    const update=(packet,failed=false)=>{
     if(target?.isConnected)target.innerHTML=renderFightDeathReview(f,p,packet,failed,options);
    };
    BattleTimeline.load(f).then(packet=>update(packet)).catch(()=>update(null,true));
   });
  }
 }
 const profileTabs={character:'Обзор персонажа',history:'История рейдов',improve:'Что улучшить'};
 function renderProfileTabs(content){
  const tabs=Object.entries(profileTabs);
  return `<div class="guild-profile-tabs" role="tablist" aria-label="Разделы профиля">
   ${tabs.map(([key,label])=>`<button type="button" role="tab" id="guildProfileTab-${key}" data-guild-profile-tab="${key}" aria-controls="guildProfilePanel-${key}" aria-selected="${key===state.profileTab}" tabindex="${key===state.profileTab?0:-1}">${label}</button>`).join('')}
  </div>
  ${tabs.map(([key])=>`<div class="guild-profile-panel" role="tabpanel" id="guildProfilePanel-${key}" aria-labelledby="guildProfileTab-${key}"${key===state.profileTab?' tabindex="0"':' hidden'}>${key===state.profileTab?content:''}</div>`).join('')}`;
 }
 function bindProfileTabs(focused){
  const tabs=[...host.querySelectorAll('[data-guild-profile-tab]')];
  function activate(tab){
   const key=tab.dataset.guildProfileTab;
   if(state.profileTab===key)return;
   state.profileTab=key;
   render();
   host.querySelector('#'+tab.id)?.focus({preventScroll:true});
  }
  tabs.forEach((tab,i)=>{
   tab.onclick=()=>activate(tab);
   tab.onkeydown=event=>{
    const next={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
    if(next===undefined)return;
    event.preventDefault();
    activate(tabs[next]);
   };
  });
  if(focused)tabs.find(tab=>tab.dataset.guildProfileTab===focused)?.focus({preventScroll:true});
 }
 function renderPlayerHistory(context,fights,selected,p){
  const attempts=[...fights].reverse().map((f,index)=>{
   const start=new Date(f.date).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});
   const latest=index===0&&fights.length>1?'(Последний) ':'';
   const result=f.kill?'Килл':'Вайп'+(globalThis.GuildBattle?.remainingHealth(f,{compact:true})??'');
   return `<option value="${esc(f.key)}" data-result="${f.kill?'kill':'wipe'}" ${f===selected?'selected':''}>${latest}${historyDate(f.date)}, ${start} • ${esc(f.name)} • ${result} • ${time(f.durationMs)}</option>`;
  }).join('');
  return `<div class="guild-history-filters">
   ${historyWeekControl()}
   ${filterControls(context)}
   <div class="guild-history-fight">
    <div><h3>Отдельный бой</h3><label><input id="guildKillsOnly" type="checkbox" ${state.result==='kill'?'checked':''}> Только убийства</label></div>
    <select id="guildFight" aria-label="Выбор попытки" ${attempts?'':'disabled'}>${attempts||'<option>Нет подходящих боёв</option>'}</select>
   </div>
  </div>
  ${state.failures.size?'<p class="plan-warning">Часть отчётов не загрузилась. <button id="guildHistoryRetry">Повторить</button></p>':''}
  ${selected?detail(selected,p):'<div class="empty-state">Нет загруженных боёв с такими фильтрами.</div>'}`;
 }
 function render(){if(typeof AppRouter!=='undefined')AppRouter.refresh();if(!host)return;renderedPeriod=GuildLockouts.period(state.lockout)?.id??'all';
  if(!state.index){host.innerHTML=`<div class="empty-state"><h2>I SHO</h2><p>${state.error?'Не удалось загрузить историю гильдии.':'Загружается история гильдии…'}</p>${state.error?'<button id="guildRetry">Повторить</button>':''}</div>`;host.querySelector('#guildRetry')?.addEventListener('click',load);return;}
  if(state.mode==='fights'){renderBattles();return;}
  const rosterScrollTop=host.querySelector('#guildPlayers')?.scrollTop??0;
  const fullHistory=history();
  if(state.autoWeek)state.lockout=defaultPlayerWeek(fullHistory);
  renderedPeriod=GuildLockouts.period(state.lockout)?.id??'all';
  const all=GuildLockouts.filter(fullHistory,state.lockout),context=filterContext(all),fights=state.result==='kill'?context.bossFights.filter(f=>f.kill):context.bossFights,profile=state.index.players.find(p=>p.key===state.selected),selected=fights.find(f=>f.key===state.fight)??fights.at(-1),p=selected?.players.find(p=>p.key===state.selected);
  const profileSummary=profile&&characterSpecSummary(profile,fullHistory);
  const mainRole=profileSummary?.role;
  const scoreRaid=raids.find(raid=>String(raid.zone)===(state.scoreRaid||state.raid))??raids[0];

  const focusedTab=typeof document!=='undefined'&&document.activeElement?.dataset.guildProfileTab;
  const previousFight=host.querySelector('.guild-fight'),panels=new Map([...(previousFight?.querySelectorAll('details')??[])].map(d=>[d.querySelector('summary')?.textContent,d.open]));
  const focusedSearch=typeof document!=='undefined'&&document.activeElement?.id==='guildSearch'?document.activeElement:null,selection=focusedSearch?[focusedSearch.selectionStart,focusedSearch.selectionEnd]:null;
  if(selected&&(state.index.players.find(p=>p.key===state.selected)?.reports??[]).every(code=>state.reports.has(code)&&!state.staleReports.has(code)))state.fight=selected.key;
  const sections={
   character:()=>`${profileRaidScores(fullHistory,scoreRaid,state.selected,scoreMetricByPlayer.get(state.selected),mainRole)}
    <section class="guild-armory">${renderArmory(profile,profileSummary?.main)}</section>
    <section class="guild-profile-talents">${renderProfileTalents(profile)}</section>`,
   history:()=>renderPlayerHistory(context,fights,selected,p),
   improve:()=>renderImprovement(fullHistory,state.selected,Date.now(),mainRole)
  };
  host.innerHTML=heading()+`<div class="guild-layout"><aside class="guild-roster"><label for="guildSearch">Поиск игрока</label><input id="guildSearch" type="search" placeholder="Имя или класс" value="${esc(state.search)}"><div class="guild-roster-filter-buttons"><button type="button" id="guildRosterFilters" aria-haspopup="dialog">Фильтры</button>${state.rosterClass||state.role?'<button type="button" id="guildClearRosterFilters" aria-label="Сбросить фильтры" title="Сбросить фильтры"><span aria-hidden="true">×</span></button>':''}</div><div id="guildPlayers"></div></aside><div class="guild-profile">${profile?`<div class="guild-profile-heading"><div class="guild-identity"><div class="guild-profile-avatar">${playerImage(profile,profileSummary,96)}</div><div><h2>${esc(profile.name)}</h2>${renderProfileDetails(profile,profileSummary)}<div class="guild-profile-professions">${profileProfessions(profile)}</div>${state.pending.size?'<p class="description">Загружается история…</p>':''}</div></div>${profileBestAverages(fullHistory,raids,state.selected,mainRole)}</div>${renderProfileTabs(sections[state.profileTab]())}`:'<div class="empty-state">Игроки появятся после обработки первых гильдейских отчётов.</div>'}</div></div>`;
  bindPlayerImages(host);
  bindProfileTabs(focusedTab);
  bindArmoryModel();
  loadFightPerformance(selected,p);
  if(state.profileTab==='improve')bindImprovementRecaps(fullHistory,state.selected);
  const scoreSelect=host.querySelector('#guildScoreRaid'),metricSelect=host.querySelector('#guildScoreMetric');
  if(scoreSelect&&metricSelect){
   const updateScores=()=>{
    const raid=raids.find(option=>String(option.zone)===scoreSelect.value);
    if(raid)host.querySelector('#guildScoreResults').innerHTML=renderRaidScores(fullHistory,raid,state.selected,metricSelect.value);
   };
   metricSelect.onchange=()=>{
    scoreMetricByPlayer.set(state.selected,metricSelect.value);
    updateScores();
   };
   scoreSelect.onchange=()=>{
    state.scoreRaid=scoreSelect.value;
    updateScores();
    globalThis.AppRouter?.refresh();
   };
  }
  if(previousFight?.dataset.guildFightKey===selected?.key)host.querySelectorAll('.guild-fight details').forEach(d=>{const key=d.querySelector('summary')?.textContent;if(panels.has(key))d.open=panels.get(key);});
  if(state.routePanels)host.querySelectorAll('.guild-fight [data-guild-panel]').forEach(d=>d.open=state.routePanels.includes(d.dataset.guildPanel));
  bindModes();bindLockout('guildLockout');renderPlayers();host.querySelector('#guildPlayers').scrollTop=rosterScrollTop;const search=host.querySelector('#guildSearch');search.oninput=()=>{state.search=search.value;renderPlayers();};host.querySelector('#guildRosterFilters').onclick=openRosterFilters;
  const clearRosterFilters=host.querySelector('#guildClearRosterFilters');
  if(clearRosterFilters)clearRosterFilters.onclick=()=>{
   Object.assign(state,{rosterClass:'',rosterSpec:'',role:'',includeOffSpec:false});
   loadReports();
   host.querySelector('#guildRosterFilters')?.focus({preventScroll:true});
  };
  if(focusedSearch){search.focus({preventScroll:true});if(selection.every(Number.isInteger))search.setSelectionRange(...selection);}
  host.querySelectorAll('[data-history-filter]').forEach(button=>button.onclick=()=>{
   const {historyFilter:key,value}=button.dataset;
   if(state[key]===value)return;
   state[key]=value;
   if(key==='raid')state.boss='';
   state.fight=null;
   render();
   [...host.querySelectorAll('[data-history-filter]')].find(card=>card.dataset.historyFilter===key&&card.dataset.value===value)?.focus({preventScroll:true});
  });
  const kills=host.querySelector('#guildKillsOnly');
  if(kills)kills.onchange=()=>{
   state.result=kills.checked?'kill':'';
   render();
   host.querySelector('#guildKillsOnly')?.focus({preventScroll:true});
  };
  const fightSelect=host.querySelector('#guildFight');
  if(fightSelect)fightSelect.onchange=()=>{
   state.fight=fightSelect.value;
   render();
  };
  const retry=host.querySelector('#guildHistoryRetry');if(retry)retry.onclick=()=>{state.failures.clear();loadReports();};
 }
 async function loadReports(){const codes=state.mode==='fights'?[state.battleReport].filter(Boolean):state.index?.players.find(p=>p.key===state.selected)?.reports??[];const reportCodes=state.mode==='players'?[...new Set([...codes,...legacyRosterReports()])]:codes;const todo=reportCodes.filter(code=>(!state.reports.has(code)||state.staleReports.has(code))&&!state.pending.has(code)&&!state.failures.has(code));for(const code of todo.slice(0,Math.max(0,3-state.pending.size))){state.pending.add(code);fetch(`./data/guild/${code}.json`,{cache:'no-cache'}).then(async r=>{if(!r.ok)throw Error('HTTP '+r.status);const data=await r.json();if(globalThis.RaidScope)RaidScope.filterReport(data);if(data.code!==code||!Array.isArray(data.fights))throw Error('Invalid guild report');state.reports.set(code,data);state.staleReports.delete(code);}).catch(()=>state.failures.add(code)).finally(()=>{state.pending.delete(code);loadReports();});}render();}
 function select(key){state.selected=key;state.raid='';state.boss='';state.spec='';state.difficulty='';state.fight=null;state.failures.clear();loadReports();}
 async function checkForUpdates(){
  if(polling||state.loading||!state.index||!host||host.hidden)return;polling=true;
  if(renderedPeriod!==(GuildLockouts.period(state.lockout)?.id??'all')){state.battleReport=null;state.battleFight=null;state.fight=null;render();loadReports();}
  try{const response=await fetch('./data/guild/index.json',{cache:'no-cache'});if(!response.ok)return;const data=await response.json();if(globalThis.RaidScope)RaidScope.filterIndex(data);if(data.schemaVersion!==1||data.guild?.id!==841433||!Array.isArray(data.players))return;
   const before=state.index;if(JSON.stringify(data.reports)===JSON.stringify(before.reports))return;
   const previous=new Map(before.reports.map(r=>[r.code,r]));state.index=data;state.failures.clear();
   for(const report of data.reports)if(JSON.stringify(previous.get(report.code))!==JSON.stringify(report))state.staleReports.add(report.code);
   for(const code of state.reports.keys())if(!data.reports.some(r=>r.code===code))state.reports.delete(code);
   if(state.mode==='fights'){render();loadReports();}else if(data.players.some(p=>p.key===state.selected))loadReports();else if(data.players[0])select(data.players[0].key);else render();
  }catch{}finally{
   armoryLoading=false;polling=false;}
 }
 async function load(){if(state.loading)return;state.loading=true;state.error=null;render();try{const r=await fetch('./data/guild/index.json',{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);const data=await r.json();if(globalThis.RaidScope)RaidScope.filterIndex(data);if(data.schemaVersion!==1||data.guild?.id!==841433||!Array.isArray(data.players))throw Error('Invalid guild index');state.index=data;const first=data.players.find(p=>p.key===state.selected)??rosterPlayers()[0]??data.players[0];if(first){state.selected=first.key;loadReports();}else render();}catch(e){state.error=e.message;render();}finally{state.loading=false;}}
 function captureRoute(){
  if(state.mode==='fights'){const code=state.battleReport??'',fight=!state.battleOverview&&state.battleFight?.split(':').at(-1);return {parts:['guild','fights',...(code?[code]:[]),...(fight?[fight]:[])],params:{lockout:state.lockout,raid:state.battleRaid,boss:state.battleBoss,mechanic:state.battleMechanic||undefined,normal:state.reviewAll?'1':undefined,context:state.reviewContext?'1':undefined,case:state.reviewCase||undefined,panels:state.battlePanels.join(','),result:state.battleResult||'all',reviewSort:state.reviewSort,performanceSort:state.performanceSort,performanceDirection:state.performanceDirection,sort:state.battleSort,direction:state.battleDirection,targets:state.battleTargets===null?undefined:state.battleTargets.length?state.battleTargets.join(','):'none',targetSort:state.targetSort,targetDirection:state.targetDirection,...(!state.battleOverview&&typeof BattleTimeline!=='undefined'?BattleTimeline.capture(state.battleFight):{}),...(!state.battleOverview&&typeof PlayerActions!=='undefined'?PlayerActions.capture(state.battleFight):{}),...(!state.battleOverview&&typeof CombatDetails!=='undefined'?CombatDetails.capture(state.battleFight):{})}};}
  let identity=[];try{identity=JSON.parse(state.selected??'[]');}catch{}
  const nodes=host?[...host.querySelectorAll('.guild-fight [data-guild-panel]')]:[];const panels=nodes.length?nodes.filter(d=>d.open).map(d=>d.dataset.guildPanel):state.routePanels;if(nodes.length)state.routePanels=panels;
  return {parts:['guild','players',...(identity[0]?[identity[0]]:[])],params:{lockout:state.autoWeek?'auto':state.lockout,realm:identity[1],raid:state.raid,boss:state.boss,spec:state.spec,result:state.result||'all',fight:state.fight,search:state.search,role:state.role||undefined,profileTab:state.profileTab,scoreRaid:state.scoreRaid||undefined,rosterClass:state.rosterClass||undefined,rosterSpec:state.rosterSpec||undefined,offSpec:state.includeOffSpec?'1':undefined,panels:panels?.join(',')}};
 }
 function applyRoute(route){
  const parts=route?.parts??[],p=route?.params??{},text=v=>typeof v==='string'?v.slice(0,250):'',result=['kill','wipe'].includes(p.result)?p.result:'';
  state.autoWeek=parts[1]!=='fights'&&parts[1]!=='review'&&(p.lockout==='auto'||(!p.lockout&&!p.fight));
  state.lockout=GuildLockouts.normalize(p.lockout??((parts[1]==='fights'||parts[1]==='review')&&parts[2]||p.fight||p.case?'all':'current'));
  state.failures.clear();state.search=text(p.search);state.scoreRaid=/^\d+$/.test(p.scoreRaid)?text(p.scoreRaid):'';state.role=['tank','healer','damage'].includes(p.role)?p.role:'';state.rosterClass=state.role?'':text(p.rosterClass);state.rosterSpec=state.rosterClass?specKey(text(p.rosterSpec)):'';state.includeOffSpec=!!(state.role||state.rosterSpec)&&p.offSpec==='1';
  if(parts[1]==='fights'||parts[1]==='review')Object.assign(state,{mode:'fights',battleOverview:parts[1]==='review'||!(/^[a-zA-Z0-9]{1,32}$/.test(parts[2])&&/^\d+$/.test(parts[3])),battlePanels:p.panels===undefined?['results','damage','healing','utility','timeline','actions','mechanics','targets']:text(p.panels).split(',').filter(v=>['results','damage','healing','utility','timeline','actions','mechanics','targets'].includes(v)),performanceSort:['name','attempts','damage','dps','hps','parse','itemLevel','deaths','early'].includes(p.performanceSort)?p.performanceSort:'damage',performanceDirection:p.performanceDirection==='asc'?'asc':'desc',battleMechanic:text(p.mechanic),reviewAll:p.normal==='1',reviewContext:p.context==='1',reviewCase:text(p.case)||null,reviewSort:['affected','frequency','damage','source','delays','spacing'].includes(p.reviewSort)?p.reviewSort:'affected',battleRaid:text(p.raid),battleReport:/^[a-zA-Z0-9]{1,32}$/.test(parts[2])?parts[2]:null,battleFight:/^[a-zA-Z0-9]{1,32}$/.test(parts[2])&&/^\d+$/.test(parts[3])?parts[2]+':'+parts[3]:null,battleBoss:text(p.boss),battleResult:result,battleSort:['name','dps','hps','parse','deaths','itemLevel','flask'].includes(p.sort)?p.sort:'dps',battleDirection:p.direction==='asc'?'asc':'desc',battleTargets:p.targets===undefined?null:p.targets==='none'?[]:text(p.targets).split(',').map(Number).filter(n=>Number.isSafeInteger(n)&&n>0),targetSort:p.targetSort==='name'?'name':'damage',targetDirection:p.targetDirection==='asc'?'asc':'desc'});
  else Object.assign(state,{mode:'players',profileTab:Object.hasOwn(profileTabs,p.profileTab)?p.profileTab:/^[a-zA-Z0-9]+:\d+$/.test(p.fight)?'history':'character',selected:parts[2]?JSON.stringify([text(parts[2]).toLocaleLowerCase(),text(p.realm||'pvp').toLocaleLowerCase()]):state.index?.players[0]?.key??null,raid:text(p.raid),boss:text(p.boss),spec:text(p.spec),difficulty:'',result:result==='kill'?'kill':'',fight:/^[a-zA-Z0-9]+:\d+$/.test(p.fight)?p.fight:null,routePanels:p.panels===undefined?null:p.panels.split(',').filter(v=>['gear','talents','review'].includes(v))});
  if(parts[1]==='fights'&&state.battleFight&&typeof BattleTimeline!=='undefined')BattleTimeline.restore(state.battleFight,p);
  if(parts[1]==='fights'&&state.battleFight&&typeof PlayerActions!=='undefined')PlayerActions.restore(state.battleFight,p);
  if(parts[1]==='fights'&&state.battleFight&&typeof CombatDetails!=='undefined')CombatDetails.restore(state.battleFight,p);
  if(state.index){render();loadReports();}
 }
 return {specName,captureRoute,applyRoute,mount(element){host=element;if(typeof window!=='undefined')loadRosterArmory();if(!pollTimer)pollTimer=setInterval(checkForUpdates,300000);if(state.index){render();checkForUpdates();}else load();},canonicalFights,fightPerformance,renderImprovement,renderImprovementEnchants,renderArmory,raidScoreStats,profileRaidScores,characterSpecSummary,renderProfileDetails,currentRaidSummary,profileBestAverages,scorePercent,chart,resultsChart,deathChart,overview,review,qualityClass,filterControls,filterContext,defaultPlayerWeek,historyWeekControl,periodHistory,lockoutControls,matchesPlayer,rosterPlayers,selectAttempt,openCurrent:()=>selectLockout('current'),state};
})();
