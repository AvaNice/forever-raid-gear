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
 const rankingValue=record=>record?.compare==='Rankings'&&record.version===1&&record.timeframe==='Today'?record.value:undefined;
 const validPercentile=value=>Number.isFinite(value)&&value>=0&&value<=100;
 const slotNames={head:'Голова',neck:'Шея',shoulders:'Плечи',shirt:'Рубашка',chest:'Грудь',waist:'Пояс',legs:'Ноги',feet:'Ступни',wrists:'Запястья',hands:'Кисти рук',rings:'Кольца',trinkets:'Аксессуары',back:'Спина',weapon:'Правая рука',offhand:'Левая рука',relic:'Дальний бой / реликвия',tabard:'Гербовая накидка'};
 const labels={'raid-loss':'После потерь рейда',review:'Для разбора',group:'Групповая смерть',wipe:'Завершение вайпа',short:'Короткая попытка',late:'В конце боя',incomplete:'События загружены частично'};
 const state={index:null,error:null,loading:false,reports:new Map(),failures:new Set(),pending:new Set(),staleReports:new Set(),selected:null,search:'',role:'',rosterClass:'',rosterSpec:'',includeOffSpec:false,profileTab:'character',raid:'',boss:'',spec:'',difficulty:'',result:'',fight:null,autoWeek:true,mode:'players',lockout:'current',battlePanels:['results'],battleMechanic:'',battleRaid:'',battleReport:null,battleBoss:'',battleResult:'',battleFight:null,battleSort:'dps',battleDirection:'desc',battleTargets:null,targetSort:'damage',targetDirection:'desc'};
 const level=p=>Number.isFinite(p.itemLevel)?p.itemLevel.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1}):'—';
 let host=null,pollTimer=null,polling=false,renderedPeriod=null,armoryRequested=false,armoryLoading=false;
 const portraits=new Map(),armoryGear=new Map(),failedPlayerImages=new Set(),scoreMetricByPlayer=new Map();
 const url=f=>`https://forever.warcraftlogs.com/reports/${f.reportCode}#fight=${f.id}`;
 function canonicalFights(fights,preferredKey){
  const out=[];for(const f of [...fights].sort((a,b)=>a.date-b.date)){
   const keys=new Set(f.players.map(p=>p.key));const old=out.slice(-6).find(o=>o.name===f.name&&o.difficulty===f.difficulty&&o.kill===f.kill&&Math.abs(o.date-f.date)<5000&&Math.abs(o.durationMs-f.durationMs)<5000&&o.players.length&&o.players.filter(p=>keys.has(p.key)).length/Math.max(keys.size,o.players.length)>=.9);
   if(!old)out.push(f);else{const score=x=>x.players.filter(p=>p.consumables?.status==='available').length+x.players.filter(p=>p.buildView).length;const selected=f.key===preferredKey||old.key!==preferredKey&&score(f)>score(old)?f:old,other=selected===f?old:f;
    for(const p of selected.players){const source=other.players.find(s=>s.key===p.key);if(!source)continue;
     if(source.consumables?.status==='available'){
      const current=p.consumables?.status==='available'?p.consumables:null,effects=new Map((current?.effects??[]).map(e=>[Number(e.spellID),{...e}]));
      for(const effect of source.consumables.effects??[]){const key=Number(effect.spellID),previous=effects.get(key);effects.set(key,previous?{...effect,...previous,observedBuff:!!(previous.observedBuff||effect.observedBuff),activeAtStart:!!(previous.activeAtStart||effect.activeAtStart),casts:Math.max(previous.casts??0,effect.casts??0)}:{...effect});}
      const classBuffsAtPull=current?.classBuffsAtPull&&source.consumables.classBuffsAtPull?
       [...new Set([...current.classBuffsAtPull,...source.consumables.classBuffsAtPull])]:current?.classBuffsAtPull??source.consumables.classBuffsAtPull;
      p.consumables={...source.consumables,...current,...(classBuffsAtPull?{classBuffsAtPull}:{}),status:'available',castsAvailable:!!(current?.castsAvailable||source.consumables.castsAvailable),effects:[...effects.values()]};
     }
     for(const [field,read] of [['parses',parseValue],['rankings',rankingValue]])for(const metric of ['dps','hps']){
      const record=source[field]?.Today?.[metric],current=p[field]?.Today?.[metric];
      if(!validPercentile(read(record))||validPercentile(read(current))&&Date.parse(record.fetchedAt)<=Date.parse(current.fetchedAt))continue;
      p[field]??={};p[field].Today??={};p[field].Today[metric]=record;
     }
    }
    out[out.indexOf(old)]=selected;
   }
  }return out;
 }
 function history(){return canonicalFights([...state.reports.values()].flatMap(r=>r.fights??[]),state.fight).filter(f=>f.players.some(p=>p.key===state.selected));}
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
 const armoryItems=data=>(data?.gear??[]).filter(item=>item&&Number.isSafeInteger(item.itemID)&&item.itemID>0);
 function armoryItem(slotKey,item,review={missing:false,upgrade:false,choices:[]}){
  const slot=esc(slotNames[armorySlots[slotKey]]??item?.slotName??slotKey);
  if(!item)return `<li class="guild-armory-item guild-armory-empty"><span class="item-icon" aria-hidden="true"></span><small>${slot} · —</small></li>`;
  const icon=(/^https:\/\/render\.worldofwarcraft\.com\/forever-eu\/icons\/\d+\/[\w-]+\.(?:jpg|png)$/.test(item.iconURL)||
   /^https:\/\/wow\.zamimg\.com\/images\/wow\/icons\/large\/[a-zA-Z0-9_]+\.jpg$/.test(item.iconURL))
   ?`<img src="${esc(item.iconURL)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'';
  const levelBadge=Number.isFinite(item.itemLevel)?`<span class="guild-armory-ilvl" aria-label="Уровень предмета ${number(item.itemLevel)}">${number(item.itemLevel)}</span>`:'';
  const name=esc(item.name);
  const link=typeof ItemLinks!=='undefined'?ItemLinks.render(item,name,'class="guild-armory-item-name"'):name;
  const {missing}=review;
  const displayEnchants=item.displayEnchants??item.enchantments??[];
  const enchants=displayEnchants.map(enchant=>`<small class="guild-armory-enchant">${esc(enchant)}</small>`).join('');
  const changed=item.changed?'<small class="guild-armory-changed">Изменилось</small>':'';
  const missingLabel=missing?'<small class="guild-armory-missing-enchant">Нет чар</small>':'';
  const tooltipID=(item.snapshotKey?'fight-gear-'+item.snapshotKey+'-':'armory-')+slotKey+'-'+item.itemID;
  globalThis.ItemTooltips?.register({[tooltipID]:{...item,kind:'armory',slot,enchantments:displayEnchants,missingEnchant:missing}});
  return `<li class="guild-armory-item ${qualityClass(item)}" data-tooltip-item="${esc(tooltipID)}"><span class="item-icon">${icon}${levelBadge}</span><div>
   ${link}<small class="guild-armory-slot">${slot}</small>${enchants}${changed}${missingLabel}${armoryEnchantAdvice(review)}
  </div></li>`;
 }
 function armoryLayout(items,card,model=''){
  const equipped=new Map(items.map(item=>[item.slot,item]));
  const extras=items.filter(item=>!Object.hasOwn(armorySlots,item.slot)).map(item=>card(item.slot,item)).join('');
  return `<div class="guild-armory-layout${model?'':' guild-armory-no-model'}">
   ${model}
   <ul class="guild-armory-items guild-armory-left">${armoryLeft.map(slot=>card(slot,equipped.get(slot))).join('')}</ul>
   <ul class="guild-armory-items guild-armory-right">${armoryRight.map(slot=>card(slot,equipped.get(slot))).join('')}${extras}</ul>
   <ul class="guild-armory-items guild-armory-weapons">${armoryWeapons.map(slot=>card(slot,equipped.get(slot))).join('')}</ul>
  </div>`;
 }
 function renderArmory(player,fallbackSpec,data=armoryGear.get(player.key)){
  const specialization=armorySpecialization(data,fallbackSpec);
  const card=(slot,item)=>armoryItem(slot,item,item?globalThis.GuildPveEnchants?.review(item,player.className,specialization):undefined);
  const slug=encodeURIComponent(player.name.trim().toLowerCase().replace(/\s+/g,'-'));
  const items=armoryItems(data);
  const heading=`<div class="guild-armory-heading"><h3>Арсенал Blizzard</h3><a href="https://worldofwarcraft.blizzard.com/en-gb/forever/eu/armory/character/${esc(slug)}" target="_blank" rel="noopener noreferrer">Открыть в Blizzard ↗</a></div>`;
  if(!items.length)return heading+`<p class="description">${armoryLoading?'Загружается снаряжение Blizzard…':'Снаряжение Blizzard пока недоступно.'}</p>`;
  const stamp=Number.isFinite(data?.gearUpdatedAt)&&data.gearUpdatedAt>0?`<p class="description">Снаряжение по состоянию на ${esc(date(data.gearUpdatedAt))}</p>`:'';
  return heading+stamp+armoryLayout(items,card,armoryModel(player,data));
 }
 function armoryModel(player,data,fromFight=false){
  const model=/^https:\/\/render\.worldofwarcraft\.com\/forever-eu\/character\/[\d/]+-main(?:-sd)?-raw\.png$/.test(data?.modelURL)
   ?`<img src="${esc(data.modelURL)}" alt="Снимок персонажа: ${esc(player.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:'';
  const portrait=portraits.get(player.key);
  if(fromFight&&!model&&!portrait)return '';
  const fallback=fromFight&&portrait
   ?`<img class="guild-armory-portrait" src="${esc(portrait)}" alt="Снимок персонажа: ${esc(player.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" ${model?'hidden':''}>`
   :`<p class="description" ${model?'hidden':''}>Снимок персонажа недоступен.</p>`;
  const caption=fromFight?'<figcaption>Текущий облик персонажа</figcaption>':'';
  return `<figure class="guild-armory-model">${model}${fallback}${caption}</figure>`;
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
  const image=host.querySelector('.guild-armory-model img:not(.guild-armory-portrait)');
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
    const fights=player?history():[];
    const summary=player&&characterSpecSummary(player,fights);
    const avatar=host.querySelector('.guild-profile-avatar');
    if(player&&avatar){
     avatar.innerHTML=playerImage(player,summary,96);
     bindPlayerImages(avatar);
    }
    const armory=host.querySelector('.guild-armory:not(.guild-fight-armory)');
    if(player&&armory){
     armory.innerHTML=renderArmory(player,summary.main);
     bindArmoryModel();
    }
    const fightPanel=host.querySelector('.guild-fight');
    const fightArmory=fightPanel?.querySelector('[data-fight-armory]');
    if(fightArmory){
     const fight=fights.find(entry=>entry.key===fightPanel.dataset.guildFightKey);
     const participant=fight?.players.find(entry=>entry.key===state.selected);
     if(participant){
      fightArmory.outerHTML=renderFightArmory(fight,participant);
      bindArmoryModel();
     }
    }
    const improveEnchants=host.querySelector('[data-guild-improve-enchants]');
    if(player&&improveEnchants)improveEnchants.innerHTML=renderImprovementEnchants(player,summary.main,
     armoryGear.get(player.key),improvementFights(fights,player.key),summary.role);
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
 function filterContext(all,filters=state,complete=!!state.index&&!(state.index.players.find(p=>p.key===state.selected)?.reports??[])
  .some(code=>!state.reports.has(code)||state.staleReports.has(code))){
  const raids=new Map(all.filter(f=>Number.isInteger(f.zoneID)).map(f=>[String(f.zoneID),f.raidName]));
  if(complete&&filters.raid&&!raids.has(filters.raid))Object.assign(filters,{raid:'',boss:''});
  const raidFights=filters.raid?all.filter(f=>String(f.zoneID)===filters.raid):all;
  const bosses=new Map(raidFights.map(f=>[f.name,f.encounterID]));
  if(complete&&filters.boss&&!bosses.has(filters.boss))filters.boss='';
  const bossFights=filters.boss?raidFights.filter(f=>f.name===filters.boss):raidFights;
  return {raids,bosses,bossFights};
 }
 function historyCards(key,label,items,selected){
  return `<div class="guild-history-cards" role="group" aria-label="${label}">
   ${items.map(([id,name,image])=>`<button type="button" class="guild-history-card" data-history-filter="${key}" data-value="${esc(id)}" aria-pressed="${Array.isArray(selected)?id?selected.includes(id):selected.length===0:selected===id}">${image?`<img src="${esc(image)}" alt="" width="32" height="32" loading="lazy" referrerpolicy="no-referrer">`:''}<span>${esc(name)}</span></button>`).join('')}
  </div>`;
 }
 function bossPortrait(id){
  return Number.isSafeInteger(id)&&id>0?'https://assets.rpglogs.com/img/warcraft/bosses/'+(id>100000?id%10000:id)+'-icon.jpg':'';
 }
 function filterControls(context,filters=state,{bossCards=[...context.bosses].map(([name,id])=>[name,name,bossPortrait(id)])}={}){
  const cdn='https://assets.rpglogs.com/img/warcraft/';
  const raidCards=raids.filter(raid=>context.raids.has(String(raid.zone))).map(raid=>[String(raid.zone),raid.name,cdn+(raid.zone===3001?'bosses/1084-icon.jpg':'zones/zone-'+raid.zone+'.png')]);
  return `<div><h3>Рейд</h3>${historyCards('raid','Рейд',[['','Все рейды'],...raidCards],filters.raid)}</div>
   <div><h3>Босс</h3>${historyCards('boss','Босс',[['','Все боссы'],...bossCards],filters.boss)}</div>`;
 }
 function defaultPlayerWeek(fights,now=Date.now()){
  return fights.some(fight=>GuildLockouts.contains(fight.date,'current',now))?'current':'previous';
 }
 function historyDate(timestamp,timeZone){
  const parts=new Intl.DateTimeFormat('en-US',{day:'2-digit',month:'short',year:'2-digit',timeZone}).formatToParts(timestamp);
  return ['day','month','year'].map(type=>parts.find(part=>part.type===type).value).join('-');
 }
 function historyWeekControl(now=Date.now(),id='guildLockout'){
  const reports=state.index?.reports??[],current=GuildLockouts.period('current',now);
  const selected=GuildLockouts.period(state.lockout,now)?.id;
  const choices=[...new Set([...GuildLockouts.choices(reports,now),...(selected?[selected]:[])])].sort().reverse();
  const first=GuildLockouts.period(choices.at(-1),now).start;
  return `<label class="guild-history-week" for="${id}"><span>Неделя</span><select id="${id}">
   ${choices.map(key=>{
    const week=GuildLockouts.period(key,now);
    const number=1+(week.start-first)/GuildLockouts.WEEK;
    return `<option value="${key}" ${selected===key?'selected':''}>${key===current.id?'(Текущая) ':''}Неделя ${number}: ${historyDate(week.start,'UTC')} - ${historyDate(week.end,'UTC')}</option>`;
   }).join('')}
   <option value="all" ${state.lockout==='all'?'selected':''}>Все недели</option>
  </select></label>`;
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
 const fightOutputMetrics={
  dtps:{role:'tank',label:'Получено урона',title:'Получено урона по игрокам'},
  hps:{role:'healer',label:'HPS',title:'Лечение по игрокам'},
  dps:{role:'damage',label:'DPS',title:'Урон по игрокам'}
 };
 let fightOutputSelection;
 function renderFightOutputPanel(f,p){
  if(fightOutputSelection?.fightKey!==f.key||fightOutputSelection?.playerKey!==p.key){
   fightOutputSelection={fightKey:f.key,playerKey:p.key,metric:null,showOtherRoles:false};
  }
  const role=parseRole(p);
  const {showOtherRoles}=fightOutputSelection;
  const metric=fightOutputSelection.metric??Object.keys(fightOutputMetrics).find(key=>fightOutputMetrics[key].role===role);
  return `<section class="guild-output" aria-labelledby="guildOutputTitle">
   <div class="guild-output-heading"><h3 id="guildOutputTitle">Показатели рейда</h3>
    <div class="guild-output-controls">
     <label><input id="guildOutputOtherRoles" type="checkbox"${showOtherRoles?' checked':''}>Показать другие роли</label>
     <select id="guildOutputMetric" aria-label="Показатель рейда">${Object.entries(fightOutputMetrics).map(([key,{label}])=>
      `<option value="${key}"${key===metric?' selected':''}>${label}</option>`).join('')}</select>
    </div>
   </div><div data-guild-output-results>${renderFightOutputTable(f,p,metric,{showOtherRoles})}</div>
  </section>`;
 }
 function renderFightOutputTable(f,p,metric,{showOtherRoles=false,combatRows=[],packet=null,failed=false}={}){
  const {role,title}=fightOutputMetrics[metric],tank=metric==='dtps';
  const visible=player=>player.name&&(showOtherRoles||parseRole(player)===role);
  const rows=tank?combatRows.filter(visible).map(player=>({player,rate:player.dtps,amount:player.damageTaken})):
   f.players.filter(player=>visible(player)&&Number.isFinite(player[metric]))
    .map(player=>({player,rate:player[metric],amount:fightOutputTotal(f,player,metric)}));
  rows.sort((a,b)=>(tank?(b.amount??-1)-(a.amount??-1):b.rate-a.rate)||a.player.name.localeCompare(b.player.name));
  if(!rows.length){
   if(!tank||combatRows.length)return '<p class="description">Нет записанных показателей для этой таблицы.</p>';
   const note=failed?'Не удалось загрузить события боя.':!f.timeline?.file?'Для этого боя ещё нет событий.':
    !packet?'Загружаются события боя…':packet.status!=='available'?'События боя загружены частично.':'Данные о полученном уроне недоступны.';
   return `<p class="description">${note}</p>`;
  }
  const showShares=!tank||rows.every(row=>Number.isFinite(row.amount));
  const total=rows.reduce((sum,row)=>sum+(row.amount??0),0),max=Math.max(...rows.map(row=>row.amount??0));
  const percent=value=>value.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1})+'%';
  const week=GuildLockouts.id(f.date);
  return `<div class="battle-table-scroll" role="region" aria-label="${title}" tabindex="0">
    <table class="battle-table guild-output-table">
     <thead><tr><th scope="col">Игрок</th><th scope="col" class="guild-output-share-heading">Доля</th><th scope="col"${tank?' aria-sort="descending"':''}>Всего</th><th scope="col"${tank?'':' aria-sort="descending"'}>${metric.toUpperCase()}</th></tr></thead>
     <tbody>${rows.map(({player,rate,amount})=>{
      const link=globalThis.GuildMechanicView?.playerURL(f,player,week);
      const current=player.key===p.key,share=showShares&&amount!==null&&total>0?percent(amount*100/total):'—';
      const width=showShares&&max>0&&amount!==null?Math.max(0,amount)*100/max:0;
      const identity=`${globalThis.GuildBattle?.classIcon(player.className)??''}<span>${esc(player.name)}</span>`;
      return `<tr data-class="${esc(player.className)}"${current?' class="guild-output-current"':''}>
       <th scope="row">${link?`<a class="battle-identity" href="${esc(link)}"${current?' aria-current="page"':''}>${identity}</a>`:identity}</th>
       <td><div class="guild-output-share"><span>${share}</span><span class="guild-output-track" aria-hidden="true"><i style="width:${width.toFixed(2)}%"></i></span></div></td>
       <td>${number(amount)}</td><td>${number(rate)}</td></tr>`;
     }).join('')}</tbody>
    </table>
   </div>`;
 }
 let fightSpellSelection;
 function renderFightSpells(f,p){
  if(fightSpellSelection?.fightKey!==f.key||fightSpellSelection?.playerKey!==p.key){
   fightSpellSelection={fightKey:f.key,playerKey:p.key,metric:parseRole(p)==='healer'?'hps':'dps'};
  }
  const {metric}=fightSpellSelection;
  return `<section class="guild-output" aria-labelledby="guildFightSpellsTitle">
   <div class="guild-output-heading"><h3 id="guildFightSpellsTitle">Статистика способностей</h3>
    <select id="guildFightSpellMetric" aria-label="Показатель способностей"><option value="dps"${metric==='dps'?' selected':''}>DPS</option><option value="hps"${metric==='hps'?' selected':''}>HPS</option></select>
   </div><div data-guild-fight-spells>${renderFightSpellTable(f,metric,[])}</div>
  </section>`;
 }
 function renderFightSpellTable(f,metric,spells,packet,failed=false){
  if(!packet){
   const note=failed?'Не удалось загрузить события боя.':!f.timeline?.file?'Для этого боя ещё нет событий.':'Загружаются события боя…';
   return `<p class="description">${note}</p>`;
  }
  const healing=metric==='hps',field=healing?'healing':'damage';
  const rows=spells.filter(spell=>healing?spell.heals>0:spell.damageResults>0).sort((a,b)=>b[field]-a[field]||b.casts-a.casts||a.abilityID-b.abilityID);
  const partial=packet.status==='available'?'':'<p class="description">События боя загружены частично.</p>';
  if(!rows.length)return partial+'<p class="description">Нет записанных показателей для этой таблицы.</p>';
  const amounts=rows.reduce((total,spell)=>total+spell[field],0);
  const abilities=new Map((packet.abilities??[]).map(ability=>[ability.gameID,ability]));
  const decimal=new Intl.NumberFormat(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1});
  return partial+`<div class="battle-table-scroll" role="region" aria-labelledby="guildFightSpellsTitle" tabindex="0">
   <table class="battle-table guild-output-table"><thead><tr>
    <th scope="col">Способность</th><th scope="col">Применения</th><th scope="col">${healing?'Эффективное лечение':'Урон'}</th><th scope="col" class="guild-output-share-heading">Доля</th><th scope="col" aria-sort="descending">${metric.toUpperCase()}</th>
   </tr></thead><tbody>${rows.map(spell=>{
    const id=spell.abilityID,ability=abilities.get(id);
    const loggedName=id===1?'Ближний бой':ability?.name??(id?'Способность #'+id:'Неизвестная способность');
    const rankSuffix=loggedName.match(/\s+\((?:Rank|Ранг)\s+(\d+)\)\s*$/i);
    const name=rankSuffix?loggedName.slice(0,rankSuffix.index):loggedName;
    const spellID=id===1?6603:id,key='fight-spell-'+spellID;
    const meleeIcon=id===1?'ability_dualwield':'';
    const icon=globalThis.Delta?.spellIcon(spellID,name,meleeIcon||ability?.icon,false)??'';
    const entry=globalThis.I18n?.spellRank?.(spellID);
    const rank=Number(rankSuffix?.[1])||entry?.[0];
    const rankLabel=entry===0&&!rank?'':
     `<small class="guild-fight-spell-rank"${rank?'':' hidden'}> · <span>Ранг заклинания</span> ${rank??'<span data-spell-value></span>'}</small>`;
    const label=icon+`<span>${esc(name)}${rankLabel}</span>`;
    const attrs=spellID>0?` data-delta-spell="${spellID}" data-delta-spell-details data-spell-name="${esc(name)}"${rank?` data-spell-rank="${rank}"`:''}${meleeIcon?` data-spell-icon="${meleeIcon}"`:''} data-tooltip-item="${key}"`:'';
    if(spellID>0)globalThis.ItemTooltips?.register({[key]:{kind:'spell',name,rank}});
    const identity=spellID>0&&globalThis.ItemLinks?ItemLinks.render({spellID},label,'class="battle-identity"'+attrs):`<span class="battle-identity"${attrs}>${label}</span>`;
    const amount=spell[field],share=amounts>0?decimal.format(amount*100/amounts)+'%':'—';
    const width=rows[0][field]>0?amount*100/rows[0][field]:0;
    const rate=f.durationMs>0?decimal.format(amount*1000/f.durationMs):'—';
    return `<tr><th scope="row">${identity}</th><td>${spell.casts?number(spell.casts):'—'}</td><td>${number(amount)}</td>
     <td><div class="guild-output-share"><span>${share}</span><span class="guild-output-track" aria-hidden="true"><i style="width:${width.toFixed(2)}%"></i></span></div></td><td>${rate}</td></tr>`;
   }).join('')}</tbody></table></div>`;
 }
 function fightEventSummary(f,packet){
  return packet?.status==='available'?globalThis.CombatDetails?.summarize(packet,f)??[]:[];
 }
 function fightPerformance(f,p,packet=null,combatRows=fightEventSummary(f,packet)){
  const role=parseRole(p),healing=role==='healer',metric=healing?'hps':'dps';
  const duration=f.durationMs;
  const events=new Map(combatRows.map(row=>[row.actorID,row]));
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
    damageTaken:event?.damageTaken,dtps:event?.dtps,receivedHealing:event?.receivedHealing,dispels:event?.dispels,interrupts:event?.interrupts,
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
   return {place:1+ahead,count:1+comparable.length,lowerFirst};
  }
  return {role,metric,activeKey,estimated,otherHealers,values,rankFor};
 }
 function renderFightPerformance(f,p,packet=null,failed=false,combatRows){
  const stats=fightPerformance(f,p,packet,combatRows),v=stats.values;
  const pct=value=>Number.isFinite(value)?value.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1})+'%':'—';
  const read=value=>esc(number(value));
  const activeLabel=stats.estimated?'Активность (оценка)':'Активность';
  const row=(label,key,format=read)=>{
   const rank=stats.rankFor(key),value=format(v[key]);
   const healerMetric=healerRankMetrics.has(key),damageMetric=damageRankMetrics.has(key);
   const rankText=healerMetric?'Место среди лекарей':stats.role==='damage'&&damageMetric?'Место среди бойцов':'Место в рейде';
   return [label,value,rank,rankText];
  };
  const rows=[row(stats.metric.toUpperCase(),stats.metric)];
  if(stats.role!=='tank'||Number.isFinite(v.dpsParse))rows.push(row('Parse %',stats.metric+'Parse',scorePercent));
  if(stats.role==='healer'){
   rows.push(row('Эффективное лечение','healing'),row('Избыточное лечение','overheal',pct),
    row('Объём избыточного лечения','overhealAmount'));
  }else rows.push(row('Нанесено урона','damage'));
  rows.push(row(activeLabel,stats.activeKey,pct),row('Получено урона','damageTaken'));
  if(stats.role==='tank')rows.push(row('DTPS','dtps'),row('Получено лечения','receivedHealing'));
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
  return `<div class="guild-fight-performance-heading"><h3>Показатели игрока</h3></div>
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
 function renderFightSupport(f,p,packet,failed=false){
  const {received,given}=globalThis.RaidEffects?.playerSupport(packet,p.actorID,f.durationMs)??{received:[],given:[]};
  const note=failed?'Не удалось загрузить события боя.':!f.timeline?.file?'Для этого боя ещё нет событий.':
   !packet?'Загружаются события боя…':packet.status!=='available'?'События боя загружены частично.':'';
  function playerLabel(actorID){
   if(actorID===p.actorID)return `<span>${esc(p.name)}</span>`;
   const player=f.players.find(entry=>entry.actorID===actorID&&entry.name);
   const name=player?.name??packet?.actors?.find(actor=>actor.id===actorID)?.name??'Неизвестный игрок';
   const url=player&&globalThis.GuildMechanicView?.playerURL(f,player,GuildLockouts.id(f.date));
   return url?`<a href="${esc(url)}">${esc(name)}</a>`:`<span>${esc(name)}</span>`;
  }
  const current=playerLabel(p.actorID);
  function group(title,effects,incoming){
   const empty=note?'':`<p class="description">${incoming?'Полученные усиления не записаны.':'Применённые усиления не записаны.'}</p>`;
   const list=effects.length?`<ul class="guild-fight-support-list">${effects.map(({name,icon,spellID,count,counterparts})=>{
    const others=counterparts.map(({actorID,count:uses})=>playerLabel(actorID)+(counterparts.length>1?' ×'+number(uses):'')).join(' · ');
    return `<li>${globalThis.Delta?.spellIcon(spellID,name,icon)??''}<div><span>${esc(name)}</span>
     <small><span>От кого</span> ${incoming?others:current}</small>
     <small><span>Кому</span> ${incoming?current:others}</small></div><strong>×${number(count)}</strong></li>`;
   }).join('')}</ul>`:empty;
   return `<div class="guild-fight-support-group"><h4>${title}</h4>${list}</div>`;
  }
  return `<h3 id="guildFightSupportTitle">Усиления поддержки</h3>${group('Получено',received,true)}${group('Применено',given,false)}
   ${note?`<p class="description">${note}</p>`:''}`;
 }
 function loadFightPerformance(f,p){
  const section=host.querySelector('.guild-fight-performance');
  if(!f||!p)return;
  const metricSelect=host.querySelector('#guildOutputMetric');
  const otherRoles=host.querySelector('#guildOutputOtherRoles');
  const results=host.querySelector('[data-guild-output-results]');
  const spellSelect=host.querySelector('#guildFightSpellMetric');
  const spellResults=host.querySelector('[data-guild-fight-spells]');
  let combatRows=[],spellRows=[],packet=null,failed=false;
  function updateSpells(){
   if(!spellSelect||!spellResults)return;
   spellResults.innerHTML=renderFightSpellTable(f,spellSelect.value,spellRows,packet,failed);
   globalThis.Delta?.watch(spellResults);
  }
  if(spellResults)globalThis.I18n?.ready?.then(()=>{if(packet&&spellResults.isConnected)updateSpells();});
  if(spellSelect)spellSelect.onchange=()=>{
   if(!['dps','hps'].includes(spellSelect.value))return;
   fightSpellSelection.metric=spellSelect.value;
   updateSpells();
  };
  function updateOutput(){
   if(!metricSelect||!results)return;
   const metric=metricSelect.value;
   if(!Object.hasOwn(fightOutputMetrics,metric))return;
   const {showOtherRoles}=fightOutputSelection;
   results.innerHTML=renderFightOutputTable(f,p,metric,{showOtherRoles,combatRows,packet,failed});
  }
  if(metricSelect)metricSelect.onchange=()=>{
   if(!Object.hasOwn(fightOutputMetrics,metricSelect.value))return;
   fightOutputSelection.metric=metricSelect.value;
   updateOutput();
  };
  if(otherRoles)otherRoles.onchange=()=>{
   fightOutputSelection.showOtherRoles=otherRoles.checked;
   updateOutput();
  };
  if(!section||!f.timeline?.file||!globalThis.BattleTimeline)return;
  const support=host.querySelector('.guild-fight-support');
  const deathReview=host.querySelector('.guild-fight-death-review');
  const consumables=host.querySelector('.guild-fight .player-consumables');
  function update(loadedPacket,loadFailed=false){
   if(!section.isConnected)return;
   packet=loadedPacket;failed=loadFailed;
   combatRows=fightEventSummary(f,packet);
   section.innerHTML=renderFightPerformance(f,p,packet,failed,combatRows);
   if(metricSelect?.value==='dtps')updateOutput();
   if(spellResults){
    spellRows=packet&&Number.isInteger(p.actorID)?globalThis.PlayerActions?.summarize(packet,p.actorID,f.durationMs)??[]:[];
    updateSpells();
   }
   if(consumables&&packet&&globalThis.ConsumeView){
    const player=ConsumeView.withFightConsumables(p,packet);
    consumables.outerHTML=ConsumeView.player({...player,rank:1,role:parseRole(player)},20,{zoneID:f.zoneID,packet,raidHistory:true});
   }
   if(support)support.innerHTML=renderFightSupport(f,p,packet,failed);
   if(deathReview){
    const html=renderFightDeathReview(f,p,packet,failed);
    deathReview.innerHTML=html;
    deathReview.hidden=!html;
   }
  }
  BattleTimeline.load(f).then(packet=>update(packet)).catch(()=>update(null,true));
 }
 function renderFightDescription(f){
  const outcome=f.kill===true?['kill','Килл']:f.kill===false?['wipe','Вайп']:['','Результат неизвестен'];
  const bossHealth=f.kill===false?globalThis.GuildBattle?.remainingHealth(f,{valueOnly:true}):null;
  const facts=[
   ['Результат',outcome[1],outcome[0]],
   ['Длительность',Number.isFinite(f.durationMs)&&f.durationMs>=0?time(f.durationMs):'—'],
   ['Здоровье босса в конце',bossHealth],
   ['Участники',f.players.length?number(f.players.length):null],
   ['Смерти в рейде',f.deathsComplete&&Array.isArray(f.deaths)?number(f.deaths.length):null]
  ];
  return `<section class="guild-fight-description" aria-labelledby="guildFightDescriptionTitle">
   <h3 id="guildFightDescriptionTitle">Описание боя</h3>
   <dl class="guild-fight-facts">${facts.filter(([,value])=>value).map(([label,value,tone])=>
    `<div><dt>${label}</dt><dd${tone?` class="is-${tone}"`:''}>${esc(value)}</dd></div>`
   ).join('')}</dl>
  </section>`;
 }
 function detail(f,p){
  const role=parseRole(p);
  const roleLabel={tank:'Танк',healer:'Лекарь',damage:'DPS'}[role];
  const specialization=p.specName?esc(specName(p.specName)):'Специализация не записана';
  const roleDetails=p.specName?`<span class="guild-fight-role-type"><span class="guild-role-icon" data-role="${role}" aria-hidden="true"></span><span>${roleLabel}</span></span>`:'';
  const raidFight=globalThis.AppRouter?.encode({parts:['guild','fights',f.reportCode,f.id],params:{lockout:GuildLockouts.id(f.date),panels:'results'}});
  const deathReview=renderFightDeathReview(f,p);
  return `<section class="guild-fight" data-guild-fight-key="${esc(f.key)}"><div class="section-heading"><div><h2>${esc(f.name)} · ${esc(fightHeadingDate(f.date))}</h2><p class="guild-fight-role"><strong>${esc(p.name)}</strong><span aria-hidden="true">·</span>${roleDetails?roleDetails+'<span aria-hidden="true">·</span>':''}<span>${specialization}</span></p></div><div class="guild-fight-links">${raidFight?`<a class="guild-fight-action" href="${esc(raidFight)}">Посмотреть бой рейда</a>`:''}${compareLink(f,p)}<a href="${url(f)}" target="_blank" rel="noopener">Открыть лог ↗</a></div></div>${renderFightDescription(f)}<section class="guild-fight-performance">${renderFightPerformance(f,p)}</section>${renderFightOutputPanel(f,p)}${renderFightSpells(f,p)}<section class="guild-fight-support" aria-labelledby="guildFightSupportTitle">${renderFightSupport(f,p)}</section>${typeof ConsumeView!=='undefined'?ConsumeView.player({...p,rank:1,role},20,{zoneID:f.zoneID,raidHistory:true}):''}<section class="guild-fight-death-review" ${deathReview?'':'hidden'}>${deathReview}</section>${typeof GuildBattle!=='undefined'?GuildBattle.mechanics(f,p.actorID):''}${renderFightArmory(f,p)}<section class="guild-fight-talents"><h3>Таланты из этого боя</h3><div id="guildTalents">${globalThis.TalentView?.renderAll(p)||'<p class="description">Таланты для этого боя не получены.</p>'}</div></section></section>`;
 }
 function pageTitle(){return {fights:'Бои',rankings:'Рейтинг',players:'Игроки'}[state.mode];}
 function heading(){return `<div class="guild-heading"><h2>${pageTitle()}</h2></div>`;}


 const battleAttemptPreviewLimit=10;
 let showAllBattleAttempts,consumablesFocus;
 function selectLockout(value){showAllBattleAttempts=undefined;state.autoWeek=value==='current';state.lockout=GuildLockouts.normalize(value);Object.assign(state,{raid:'',boss:'',spec:'',difficulty:'',result:value==='current'?'':state.result,fight:null,battleReport:null,battleFight:null,battleRaid:'',battleBoss:'',battleResult:'',battleMechanic:''});if(state.index){render();loadReports();}}
 function bindLockout(id){const input=host.querySelector('#'+id);if(input)input.onchange=()=>selectLockout(input.value);}
 function selectAttempt(key){if(key)state.battleReport=key.split(':')[0];state.battleFight=key||null;state.battleTargets=null;state.battleMechanic='';}
 function battleReportHeaders(){
  const reports=(state.index?.reports??[]).filter(r=>!(r.catalogVersion===2&&r.fightCount===0&&r.collectedCount===0));
  if(!state.battleFight&&state.lockout==='current'&&!reports.some(r=>GuildLockouts.reportMatches(r,'current')))state.lockout='previous';
  return reports.filter(r=>GuildLockouts.reportMatches(r,state.lockout)).sort((a,b)=>b.startTime-a.startTime);
 }
 function ensureBattleReport(){
  const headers=battleReportHeaders();
  if(state.index&&!headers.some(r=>r.code===state.battleReport)){
   state.battleReport=headers[0]?.code??null;state.battleFight=null;state.battleTargets=null;state.battleMechanic='';
  }
  return headers;
 }
 function renderBattles(){
  const headers=ensureBattleReport(),report=state.reports.get(state.battleReport);
  const ready=!!report&&!state.staleReports.has(state.battleReport);
  const loading=!!state.battleReport&&!ready&&!state.failures.has(state.battleReport);
  const all=GuildLockouts.filter(report?.fights??[],state.lockout);
  const linkedRaid=!state.battleRaid&&state.battleBoss?all.find(f=>f.name===state.battleBoss)?.zoneID:null;
  const filters={raid:state.battleRaid||(linkedRaid?String(linkedRaid):''),boss:state.battleBoss};
  const context=filterContext(all,filters,ready);
  state.battleRaid=filters.raid;state.battleBoss=filters.boss;
  renderedPeriod=GuildLockouts.period(state.lockout)?.id??'all';
  const rawFights=context.bossFights.filter(f=>!state.battleResult||f.kill===(state.battleResult==='kill')).sort((a,b)=>b.date-a.date);
  const requested=rawFights.find(f=>f.key===state.battleFight);
  const selected=requested??(!state.battleFight||!loading?rawFights[0]:null);
  if(!loading){
   state.battleFight=selected?.key??null;
  }
  const expanded=showAllBattleAttempts??(rawFights.indexOf(selected)>=battleAttemptPreviewLimit);
  const hasMore=rawFights.length>battleAttemptPreviewLimit;
  const visibleAttempts=expanded?rawFights:rawFights.slice(0,battleAttemptPreviewLimit);
  const scope=selected?[selected]:[],mechanics=typeof GuildRaidReview!=='undefined'?GuildRaidReview.choices(scope):[];
  if(ready&&state.battleMechanic&&globalThis.GuildRaidReview)state.battleMechanic=GuildRaidReview.mechanicKey(scope,state.battleMechanic);
  const mechanicsFight=selected&&globalThis.GuildRaidReview?GuildRaidReview.selectMechanic(scope,state.battleMechanic)[0]??selected:selected;
  const battlePanel=(id,title,content)=>`<details class="battle-panel" data-battle-panel="${id}" ${state.battlePanels.includes(id)?'open':''}><summary>${title}</summary><div>${content}</div></details>`;
  const mechanicSelection=`<div class="mechanic-selection"><label for="battleMechanic">Механика для разбора</label><select id="battleMechanic"><option value="">Все механики</option>${mechanics.map(m=>`<option value="${esc(m.key)}" ${m.key===state.battleMechanic?'selected':''}>${esc(m.name)}</option>`).join('')}</select>${state.battleMechanic?`<strong>Показана только выбранная механика</strong>`:''}</div>`;
  const filterPanel=`<section class="guild-battle-filters" aria-label="Фильтры">
   ${historyWeekControl(Date.now(),'battleLockout')}
   <label class="guild-history-week guild-battle-report" for="battleReport"><span>Отчёт</span><select id="battleReport" ${headers.length?'':'disabled'}>${headers.map(r=>`<option value="${esc(r.code)}" ${r.code===state.battleReport?'selected':''}>${esc(date(r.startTime))} · ${esc(r.title||r.code)}</option>`).join('')}</select></label>
   ${filterControls(context,filters)}
   <div class="guild-history-fight"><div><h3>Отдельный бой</h3><label><input id="battleKillsOnly" type="checkbox" ${state.battleResult==='kill'?'checked':''}> Только убийства</label></div>
   <div id="guildBattleAttempts" class="battle-attempts" role="group" aria-label="Попытки">
   ${visibleAttempts.map((f,i)=>{
    const health=globalThis.GuildBattle?.remainingHealth(f,{valueOnly:true});
    return `<button data-battle-attempt="${esc(f.key)}" aria-pressed="${f===selected}" class="${f===selected?'active':''} ${f.kill?'kill':'wipe'}" title="${esc(f.name)}"><strong>№${rawFights.length-i} · ${esc(f.name)}</strong><small>${f.kill?'✓ Убийство':'Вайп'} · ${time(f.durationMs)}${health?' · '+health:''}</small></button>`;
   }).join('')}${hasMore&&!expanded?'<span class="battle-attempt-more" aria-hidden="true">...</span>':''}</div>
   ${hasMore?`<button type="button" id="battleShowAttempts" aria-controls="guildBattleAttempts" aria-expanded="${expanded}"><span>${expanded?'Показать меньше боёв':'Показать все бои'}</span></button>`:''}
   ${selected?'<button type="button" id="battleCompare">Сравнить этот бой с другим</button>':''}
   </div>
  </section>`;
  const notices=(state.failures.has(state.battleReport)?'<p class="plan-warning">Не удалось загрузить отчёт. <button id="battleRetry">Повторить</button></p>':'')+
   (loading?'<p class="description">Загружается отчёт…</p>':'');
  let content=loading?'':'<p class="description">Нет боёв с выбранными фильтрами.</p>';
  if(selected&&globalThis.GuildBattle){
   content=battlePanel('results','Результаты боя',GuildBattle.render(selected,report,{sort:state.battleSort,direction:state.battleDirection,specName,showFlaskSummary:false}))+
    battlePanel('consumables','Расходники',`<div data-fight-consumables>${GuildBattle.fightConsumables(selected,{roleFor:parseRole})}</div>`)+
    battlePanel('damage','Полученный урон','<div data-guild-combat="damage"></div>')+
    battlePanel('healing','Лечение','<div data-guild-combat="healing"></div>')+
    battlePanel('utility','Диспелы и прерывания','<div data-guild-combat="utility"></div>')+
    battlePanel('timeline','Таймлайн боя','<div id="battleTimeline"></div>')+
    battlePanel('actions','Действия игрока','<div id="playerActions"></div>')+
    battlePanel('mechanics','Разбор механик',mechanicSelection+GuildBattle.mechanics(mechanicsFight))+
    battlePanel('targets','Урон по целям',GuildBattle.targetPanel(selected,state.battleTargets,state.targetSort,state.targetDirection));
  }
  host.innerHTML=heading()+filterPanel+notices+content;
  if(selected)globalThis.GuildBattle?.mountDispels(host,[selected],state.battleSort==='dispels'?state.battleDirection:null);
  const consumablesTable=host.querySelector('[data-fight-consumables]');
  if(consumablesTable&&selected?.timeline?.file&&globalThis.BattleTimeline&&globalThis.ConsumeView){
   BattleTimeline.load(selected).then(packet=>{
    if(packet&&consumablesTable.isConnected)consumablesTable.innerHTML=GuildBattle.fightConsumables(selected,{roleFor:parseRole,packet});
   }).catch(()=>{});
  }
  const compare=host.querySelector('#battleCompare');
  if(compare)compare.onclick=()=>{location.hash=AppRouter.encode({parts:['reports',selected.reportCode],params:{aFight:selected.id,compare:'1'}});};
  const mechanicSelect=host.querySelector('#battleMechanic');if(mechanicSelect)mechanicSelect.onchange=e=>{state.battleMechanic=e.target.value;render();};
  host.querySelectorAll('[data-battle-attempt]').forEach(b=>b.onclick=()=>{selectAttempt(b.dataset.battleAttempt);render();});
  if(selected&&globalThis.RaidEffects)RaidEffects.mount(host.querySelector('[data-raid-effects]'),selected,report);
  if(selected&&typeof CombatDetails!=='undefined')for(const view of ['damage','healing','utility'])CombatDetails.mount(host.querySelector('[data-guild-combat="'+view+'"]'),selected,report,{view,onChange:()=>globalThis.AppRouter?.refresh()});
  if(selected&&typeof BattleTimeline!=='undefined')BattleTimeline.mount(host.querySelector('#battleTimeline'),selected,report,{initialPlayerKey:state.selected,onChange:()=>globalThis.AppRouter?.refresh()});
  if(selected&&typeof PlayerActions!=='undefined')PlayerActions.mount(host.querySelector('#playerActions'),selected,report,{onChange:()=>globalThis.AppRouter?.refresh()});
  host.querySelectorAll('[data-battle-panel]').forEach(el=>el.addEventListener('toggle',()=>{state.battlePanels=[...host.querySelectorAll('[data-battle-panel]')].filter(d=>d.open).map(d=>d.dataset.battlePanel);if(typeof AppRouter!=='undefined')AppRouter.refresh();}));
  bindLockout('battleLockout');
  const reportSelect=host.querySelector('#battleReport');
  if(reportSelect)reportSelect.onchange=()=>{
   if(reportSelect.value===state.battleReport||!headers.some(r=>r.code===reportSelect.value))return;
   state.battleReport=reportSelect.value;state.battleRaid='';state.battleBoss='';showAllBattleAttempts=undefined;selectAttempt(null);
   render();loadReports();host.querySelector('#battleReport')?.focus?.({preventScroll:true});
  };
  const showAttempts=host.querySelector('#battleShowAttempts');
  if(showAttempts)showAttempts.onclick=()=>{
   showAllBattleAttempts=!expanded;
   render();host.querySelector('#battleShowAttempts')?.focus?.();
  };
  host.querySelectorAll('[data-history-filter]').forEach(button=>button.onclick=()=>{
   const {historyFilter:key,value}=button.dataset;
   if((key==='raid'?state.battleRaid:state.battleBoss)===value)return;
   if(key==='raid'){state.battleRaid=value;state.battleBoss='';}else state.battleBoss=value;
   showAllBattleAttempts=undefined;selectAttempt(null);render();
   [...host.querySelectorAll('[data-history-filter]')].find(card=>card.dataset.historyFilter===key&&card.dataset.value===value)?.focus({preventScroll:true});
  });
  const kills=host.querySelector('#battleKillsOnly');
  if(kills)kills.onchange=()=>{
   showAllBattleAttempts=undefined;
   state.battleResult=kills.checked?'kill':'';
   if(kills.checked&&selected&&!selected.kill)selectAttempt(null);
   render();host.querySelector('#battleKillsOnly')?.focus({preventScroll:true});
  };
  host.querySelectorAll('[data-battle-sort]').forEach(b=>b.onclick=()=>{const key=b.dataset.battleSort;state.battleDirection=state.battleSort===key&&state.battleDirection==='desc'?'asc':'desc';state.battleSort=key;render();});
  host.querySelectorAll('[data-damage-target]').forEach(input=>input.onchange=()=>{state.battleTargets=[...host.querySelectorAll('[data-damage-target]:checked')].map(e=>Number(e.dataset.damageTarget));render();});
  host.querySelectorAll('[data-target-action]').forEach(b=>b.onclick=()=>{state.battleTargets=b.dataset.targetAction==='all'?null:b.dataset.targetAction==='none'?[]:(selected?.targetDamage?.targets??[]).filter(t=>/totem|тотем/i.test(t.name)).map(t=>t.id);render();});
  host.querySelectorAll('[data-target-sort]').forEach(b=>b.onclick=()=>{state.targetDirection=state.targetSort===b.dataset.targetSort&&state.targetDirection==='desc'?'asc':'desc';state.targetSort=b.dataset.targetSort;render();});

  const retry=host.querySelector('#battleRetry');if(retry)retry.onclick=()=>{state.failures.clear();loadReports();};
 }
 function parseStats(scores){
  if(!scores.length)return {best:null,median:null};
  scores.sort((a,b)=>a-b);
  const mid=Math.floor(scores.length/2);
  return {best:scores.at(-1),median:scores.length%2?scores[mid]:(scores[mid-1]+scores[mid])/2};
 }
 const rankings={raid:[],boss:[],classes:[],specs:[],metric:'dps',includeOtherRoles:false,summary:'best',sort:'score',direction:'desc'};
 const rankingClasses=Object.keys(specsByClass).sort();
 function rankingSpecs(classes=rankings.classes){
  return (classes.length?classes:rankingClasses).flatMap(className=>specsByClass[className].map(spec=>({id:className+':'+spec,className,spec})));
 }
 function rankingEncounters(raid=rankings.raid){
  return (globalThis.RaidScope?.raids??[]).filter(zone=>!raid.length||raid.includes(String(zone.id))).flatMap(zone=>zone.encounters);
 }
 function visibleRankingEncounters(raid=rankings.raid,boss=rankings.boss){
  return rankingEncounters(raid).filter(encounter=>!boss.length||boss.includes(String(encounter.id)));
 }
 function rankingSort(value,encounters=visibleRankingEncounters()){
  return ['avg','score'].includes(value)||encounters.some(encounter=>String(encounter.id)===value)?value:'score';
 }
 function rankingReports(){
  return (state.index?.reports??[]).filter(report=>!rankings.raid.length||!report.raids?.length||report.raids.some(zone=>rankings.raid.includes(String(zone.id))));
 }
 function guildRankingRows(players,fights,encounters,{metric,includeOtherRoles,summary,sort,direction,classes,specs}){
  const metricRole=metric==='hps'?'healer':'damage';
  const classFilter=new Set(classes),specFilter=new Set(specs);
  const eligible=new Set(encounters.map(boss=>boss.id));
  const byPlayer=new Map(players.map(player=>[player.key,new Map()]));
  for(const fight of fights){
   if(!fight.kill||!eligible.has(fight.encounterID))continue;
   for(const player of fight.players){
    const scores=byPlayer.get(player.key);
    if(!scores||(!includeOtherRoles&&parseRole(player)!==metricRole))continue;
    if(classFilter.size&&!classFilter.has(player.className))continue;
    if(specFilter.size&&!specFilter.has(player.className+':'+specKey(player.specName??'')))continue;
    const parse=parseValue(player.parses?.Today?.[metric]);
    const rank=summary==='best'?rankingValue(player.rankings?.Today?.[metric]):undefined;
    if(!validPercentile(parse)&&!validPercentile(rank))continue;
    if(!scores.has(fight.encounterID))scores.set(fight.encounterID,[]);
    scores.get(fight.encounterID).push({parse,rank,spec:player.specName});
   }
  }
  const rows=players.map(player=>{
   const scores=new Map([...byPlayer.get(player.key)].map(([id,samples])=>{
    const field=samples.some(sample=>validPercentile(sample.rank))?'rank':'parse';
    const eligibleSamples=samples.filter(sample=>validPercentile(sample[field]));
    const value=parseStats(eligibleSamples.map(sample=>sample[field]))[summary];
    const specs=new Set(eligibleSamples.filter(sample=>summary==='median'||sample[field]===value).map(sample=>sample.spec));
    return [id,{value,spec:specs.size===1?[...specs][0]:null,parseFallback:summary==='best'&&field==='parse'}];
   }));
   const score=scores.size?[...scores.values()].reduce((sum,cell)=>sum+cell.value,0):null;
   return {player,scores,score,avg:score===null?null:score/scores.size};
  });
  const value=row=>sort==='avg'||sort==='score'?row[sort]:row.scores.get(Number(sort))?.value;
  return rows.filter(row=>row.scores.size).sort((a,b)=>{
   const x=value(a),y=value(b);
   return Number(y!=null)-Number(x!=null)||((x??0)-(y??0))*(direction==='asc'?1:-1)||a.player.name.localeCompare(b.player.name);
  });
 }
 function renderRankings(){
  const zones=globalThis.RaidScope?.raids??[];
  const choices=rankingEncounters();
  const context={raids:new Map(zones.map(zone=>[String(zone.id),zone.name]))};
  const bossCards=choices.map(boss=>[String(boss.id),boss.name,bossPortrait(boss.id)]);
  const encounters=visibleRankingEncounters();
  const reports=rankingReports();
  const pending=reports.some(report=>!state.reports.has(report.code)&&!state.failures.has(report.code));
  const failed=reports.some(report=>state.failures.has(report.code));
  const fights=canonicalFights(reports.flatMap(report=>state.reports.get(report.code)?.fights??[]));
  const rows=guildRankingRows(state.index.players,fights,encounters,rankings);
  const specs=rankingSpecs();
  const specCounts=new Map();
  for(const {spec} of specs)specCounts.set(spec,(specCounts.get(spec)??0)+1);
  const specCards=specs.map(({id,className,spec})=>[id,specName(spec)+(specCounts.get(spec)>1?' · '+className:''),globalThis.GuildSpecIcon?.(className,spec)]);
  const align=host.querySelector('.guild-rankings-scroll')?.scrollLeft??0;
  const openSelector=host.querySelector('[data-rankings-selector][open]');
  const selectorScroll=openSelector?.querySelector('.guild-history-cards')?.scrollTop??0;
  function selector(key,label,all,choices){
   const selected=rankings[key];
   const caption=selected.length>1?`<span>Выбрано</span> ${number(selected.length)}`:
    esc(choices.find(([value])=>value===selected[0])?.[1]??all);
   return `<div><h3 id="rankings-filter-${key}">${label}</h3>
    <details class="guild-ranking-selector" data-rankings-selector="${key}"${openSelector?.dataset.rankingsSelector===key?' open':''}>
     <summary aria-labelledby="rankings-filter-${key} rankings-selection-${key}"><span id="rankings-selection-${key}">${caption}</span></summary>
     ${historyCards(key,label,[['',all],...choices],selected)}
    </details></div>`;
  }
  const header=(key,label,body=label)=>`<th scope="col" aria-sort="${key===rankings.sort?(rankings.direction==='asc'?'ascending':'descending'):'none'}"><button type="button" data-rankings-sort="${key}" aria-label="${esc(label)}">${body}${key===rankings.sort?`<span aria-hidden="true">${rankings.direction==='asc'?'↑':'↓'}</span>`:''}</button></th>`;
  const buttons=(key,label,choices)=>`<div><h3>${label}</h3><div class="guild-history-cards" role="group" aria-label="${label}">${choices.map(([value,text,icon])=>
   `<button type="button" class="guild-history-card" data-ranking-option="${key}" data-value="${value}" aria-pressed="${rankings[key]===value}">${icon?`<span class="guild-role-icon" data-role="${icon}" aria-hidden="true"></span>`:''}<span>${text}</span></button>`).join('')}</div></div>`;
  host.innerHTML=heading()+`<section class="guild-battle-filters" aria-label="Фильтры">
   ${filterControls(context,rankings,{showAllBosses:true,bossCards})}
   <div class="guild-ranking-options">
    <div class="guild-ranking-metric">${buttons('metric','Показатель',[['dps','Урон','damage'],['hps','Лечение','healer']])}
     <label><input id="rankingsOtherRoles" type="checkbox"${rankings.includeOtherRoles?' checked':''}>Учитывать другие роли</label>
    </div>
    ${buttons('summary','Тип результата',[['best','Лучший'],['median','Медиана']])}
   </div>
   <div class="guild-ranking-roster-filters">
    ${selector('classes','Класс','Все классы',rankingClasses.map(name=>[name,name,globalThis.GuildBattle?.classIconURL(name)]))}
    ${selector('specs','Специализация','Все специализации',specCards)}
   </div>
  </section>
  ${pending?'<p class="description" role="status">Загружаются отчёты…</p>':''}
  ${failed?'<p class="plan-warning">Часть отчётов не загрузилась. <button id="rankingsRetry">Повторить</button></p>':''}
  <p class="description">Данные Warcraft Logs по зарегистрированным убийствам гильдии. Среднее и сумма рассчитаны по отображаемым результатам по боссам.</p>
  ${rows.some(row=>[...row.scores.values()].some(cell=>cell.parseFallback))?rankFallbackNote():''}
  ${rows.length?`<div class="battle-table-scroll guild-rankings-scroll" role="region" aria-label="Рейтинг" tabindex="0"><table class="battle-table guild-output-table guild-rankings-table">
   <thead><tr><th scope="col">#</th><th scope="col">Игрок</th>${header('score','Очки')}${header('avg','Среднее')}${encounters.map(boss=>header(String(boss.id),boss.name,
    `<img src="${bossPortrait(boss.id)}" alt="" title="${esc(boss.name)}" width="46" height="46" loading="lazy" referrerpolicy="no-referrer">`)).join('')}</tr></thead>
   <tbody>${rows.map(({player,scores,avg,score},index)=>{
    const href=globalThis.AppRouter?.encode({parts:['guild','players',player.name.toLowerCase()],params:{realm:player.server?.toLowerCase()??'pvp'}});
    const name=classIcon(player.className)+'<span>'+esc(player.name)+'</span>';
    return `<tr data-class="${esc(player.className)}"><td>${number(index+1)}</td><th scope="row">${href?`<a href="${esc(href)}" class="battle-identity">${name}</a>`:name}</th>
     <td>${coloredParseScore(score,score/encounters.length)}</td><td>${scorePercent(avg)}</td>
     ${encounters.map(boss=>{
      const cell=scores.get(boss.id),spec=cell?.spec;
      const icon=spec&&globalThis.GuildSpecIcon?.(player.className,spec);
      return `<td>${bestScorePercent(cell?.value,cell?.parseFallback)}${icon?` <img class="guild-ranking-spec" src="${esc(icon)}" alt="${esc(specName(spec))}" title="${esc(specName(spec))}" width="16" height="16" loading="lazy" referrerpolicy="no-referrer">`:''}</td>`;
     }).join('')}</tr>`;
   }).join('')}</tbody></table></div>`:!pending?'<p class="description">Нет результатов для выбранных фильтров.</p>':''}`;
  const scroller=host.querySelector('.guild-rankings-scroll');if(scroller)scroller.scrollLeft=align;
  const selectors=[...host.querySelectorAll('[data-rankings-selector]')];
  for(const menu of selectors){
   const summary=menu.querySelector('summary');
   if(menu.open)menu.querySelector('.guild-history-cards').scrollTop=selectorScroll;
   summary.onclick=()=>{for(const other of selectors)if(other!==menu)other.open=false;};
   menu.onkeydown=event=>{
    if(event.key==='Escape'&&menu.open){event.preventDefault();menu.open=false;summary.focus();}
   };
   menu.onfocusout=event=>{if(!menu.contains(event.relatedTarget))menu.open=false;};
  }
  host.querySelectorAll('[data-history-filter],[data-ranking-option],[data-rankings-sort]').forEach(button=>button.onclick=()=>{
   const {historyFilter,rankingOption,rankingsSort,value}=button.dataset;
   const key=historyFilter??rankingOption;
   if(historyFilter){
    const selected=rankings[key];
    rankings[key]=!value?[]:selected.includes(value)?selected.filter(id=>id!==value):[...selected,value];
    if(key==='raid')rankings.boss=rankings.boss.filter(id=>rankingEncounters().some(boss=>String(boss.id)===id));
    if(key==='classes')rankings.specs=rankings.specs.filter(id=>rankingSpecs().some(spec=>spec.id===id));
    const nextSort=rankingSort(rankings.sort);
    if(nextSort!==rankings.sort){rankings.sort=nextSort;rankings.direction='desc';}
   }else if(rankingOption){
    if(rankings[key]===value)return;
    rankings[key]=value;
   }else{
    rankings.direction=rankings.sort===rankingsSort&&rankings.direction==='desc'?'asc':'desc';
    rankings.sort=rankingsSort;
   }
   if(key==='raid')loadReports();else render();
   const buttons=host.querySelectorAll('[data-history-filter],[data-ranking-option],[data-rankings-sort]');
   [...buttons].find(el=>el.dataset.historyFilter===historyFilter&&el.dataset.rankingOption===rankingOption&&
    el.dataset.rankingsSort===rankingsSort&&el.dataset.value===value)?.focus({preventScroll:true});
  });
  const otherRoles=host.querySelector('#rankingsOtherRoles');
  if(otherRoles)otherRoles.onchange=()=>{
   rankings.includeOtherRoles=otherRoles.checked;
   render();
   host.querySelector('#rankingsOtherRoles')?.focus({preventScroll:true});
  };
  const retry=host.querySelector('#rankingsRetry');if(retry)retry.onclick=()=>{state.failures.clear();loadReports();};
 }
 function averageParseStats(stats){
  const average=key=>{
   const values=stats.map(score=>score[key]).filter(Number.isFinite);
   return values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
  };
  return {best:average('best'),median:average('median')};
 }
 function defaultRaidScoreMetric(fights,playerKey,profileRole){
  const roles=new Map();
  for(const fight of fights){
   const player=fight.players.find(p=>p.key===playerKey);
   if(!player)continue;
   const role=parseRole(player),stats=roles.get(role)??{count:0,lastSeen:-Infinity};
   stats.count++;
   stats.lastSeen=Math.max(stats.lastSeen,fight.date);
   roles.set(role,stats);
  }
  const role=rankUsage(roles)[0]?.[0]??profileRole;
  return role==='healer'?'hps':'dps';
 }
 function scoreStats(parses,ranks){
  const scores=parseStats(parses);
  return {...scores,best:ranks.length?Math.max(...ranks):scores.best,parseFallback:!ranks.length&&scores.best!==null};
 }
 function raidScoreStats(fights,raid,playerKey,{scoreMetric}={}){
  const bossKey=name=>name.toLowerCase().replace(/[’‘]/g,"'");
  const emptyBoss=name=>({name,kills:0,parses:{dps:[],hps:[]},ranks:{dps:[],hps:[]},dps:null,hps:null,fastest:null});
  const bosses=new Map(raid.bosses.map(name=>[bossKey(name),emptyBoss(name)]));
  for(const fight of fights){
   if(!fight.kill||Number(fight.zoneID)!==raid.zone)continue;
   const player=fight.players.find(p=>p.key===playerKey);
   if(!player)continue;
   const metric=scoreMetric??(parseRole(player)==='healer'?'hps':'dps');
   const key=bossKey(fight.name);
   if(!bosses.has(key))bosses.set(key,emptyBoss(fight.name));
   const boss=bosses.get(key);
   boss.kills++;
   const parse=parseValue(player.parses?.Today?.[metric]),rate=player[metric];
   if(validPercentile(parse))boss.parses[metric].push(parse);
   const rank=rankingValue(player.rankings?.Today?.[metric]);
   if(validPercentile(rank))boss.ranks[metric].push(rank);
   if(Number.isFinite(rate)&&rate>=0&&(boss[metric]===null||rate>boss[metric]))boss[metric]=rate;
   if(Number.isFinite(fight.durationMs)&&fight.durationMs>0&&(boss.fastest===null||fight.durationMs<boss.fastest))boss.fastest=fight.durationMs;
  }
  const rows=[...bosses.values()].map(({parses,ranks,...boss})=>({
   ...boss,...scoreStats([...parses.dps,...parses.hps],[...ranks.dps,...ranks.hps]),
   metrics:{dps:scoreStats(parses.dps,ranks.dps),hps:scoreStats(parses.hps,ranks.hps)}
  }));
  const averages=averageParseStats(rows);
  return {rows,bestAverage:averages.best,medianAverage:averages.median,kills:rows.reduce((sum,row)=>sum+row.kills,0),bossesKilled:rows.filter(row=>row.kills>0).length};
 }
 function currentRaidSummary(fights,currentRaids,playerKey){
  const scores=currentRaids.map(raid=>({raid,rows:raidScoreStats(fights,raid,playerKey).rows}));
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
 const parseTiers=[
  {min:0,color:'grey',label:'Серый · Очень низкий'},
  {min:25,color:'green',label:'Зелёный · Низкий'},
  {min:50,color:'blue',label:'Синий · Хороший'},
  {min:75,color:'purple',label:'Фиолетовый · Очень хороший'},
  {min:95,color:'orange',label:'Оранжевый · Отличный'},
  {min:99,color:'pink',label:'Розовый · Выдающийся'},
  {min:100,color:'gold',label:'Золотой · Максимальный'}
 ];
 const parseColor=value=>parseTiers.findLast(tier=>value>=tier.min)?.color??parseTiers[0].color;
 function coloredParseScore(value,percentile,suffix=''){
  if(!Number.isFinite(value))return '—';
  return `<span class="guild-score-percent" data-parse-color="${parseColor(percentile)}">${value.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:2})}${suffix}</span>`;
 }
 function scorePercent(value){return coloredParseScore(Number.isFinite(value)&&value<100?Math.min(value,99.99):value,value,'%');}
 function bestScorePercent(value,parseFallback){
  return parseFallback?`<span title="Показан Parse %, пока рейтинг недоступен.">${scorePercent(value)}</span>`:scorePercent(value);
 }
 function rankFallbackNote(){return '<p class="description">Лучший результат использует Parse %, пока рейтинг недоступен.</p>';}
 function renderRaidScoreTable(raid,stats,metric){
  return `<section class="guild-score-raid">
   <h4 id="guildScoreRaidTitle-${raid.zone}">${esc(raid.name)}</h4>
   <div class="battle-table-scroll" role="region" aria-labelledby="guildScoreRaidTitle-${raid.zone}" tabindex="0">
   <table class="battle-table guild-score-table">
    <colgroup><col class="guild-score-boss-column"><col span="3"><col class="guild-score-kills-column"><col class="guild-score-time-column"></colgroup>
    <thead><tr><th scope="col">Босс</th><th scope="col">Лучший %</th><th scope="col">Медиана %</th><th scope="col">${metric==='hps'?'Макс. HPS':'Макс. DPS'}</th><th scope="col">Убийства</th><th scope="col">Лучшее время</th></tr></thead>
    <tbody>${stats.rows.map(row=>`<tr><th scope="row">${esc(row.name)}</th><td>${bestScorePercent(row.best,row.parseFallback)}</td><td>${scorePercent(row.median)}</td><td>${number(row[metric])}</td><td>${number(row.kills)}</td><td>${row.fastest===null?'—':time(row.fastest)}</td></tr>`).join('')}</tbody>
   </table>
  </div>
  </section>`;
 }
 function renderPersonalRaidScores(fights,playerKey,metric){
  const raidScores=raids.map(raid=>({raid,stats:raidScoreStats(fights,raid,playerKey,{scoreMetric:metric})}));
  const rows=raidScores.flatMap(({stats})=>stats.rows);
  const {best,median}=averageParseStats(rows);
  const kills=rows.reduce((total,row)=>total+row.kills,0);
  const bossesKilled=rows.filter(row=>row.kills>0).length;
  return `<dl class="guild-score-summary">
   <div><dt>Среднее лучших %</dt><dd>${scorePercent(best)}</dd></div>
   <div><dt>Среднее медиан %</dt><dd>${scorePercent(median)}</dd></div>
   <div><dt>Записанные убийства</dt><dd>${number(kills)}</dd></div>
   <div><dt>Боссов убито</dt><dd>${number(bossesKilled)} / ${number(rows.length)}</dd></div>
  </dl>
  <p class="description">Среднее по всем рейдам. Учитываются только боссы с зарегистрированными результатами выбранного показателя.</p>
  ${rows.some(row=>row.parseFallback)?rankFallbackNote():''}
  ${raidScores.map(({raid,stats})=>renderRaidScoreTable(raid,stats,metric)).join('')}`;
 }
 function profileRaidScores(fights,playerKey,preferredMetric,profileRole){
  const options=['dps','hps'];
  const metric=options.includes(preferredMetric)?preferredMetric:defaultRaidScoreMetric(fights,playerKey,profileRole);
  return `<section class="guild-raid-scores">
   <div class="guild-score-heading"><h3>Личные результаты Warcraft Logs</h3>
    <div class="guild-score-selectors">
     <label>Показатель<select id="guildScoreMetric">
      ${options.map(option=>`<option value="${option}"${option===metric?' selected':''}>${option.toUpperCase()}</option>`).join('')}
     </select></label>
    </div>
   </div>
   <div id="guildScoreResults" aria-live="polite">${renderPersonalRaidScores(fights,playerKey,metric)}</div>
  </section>`;
 }
 function improvementFights(fights,key,now=Date.now()){
  const {end}=GuildLockouts.period('current',now);
  const rows=fights.filter(f=>Number.isFinite(f.date)&&f.date<end)
   .map(f=>({f,p:f.players.find(player=>player.key===key),lockout:GuildLockouts.id(f.date)}))
   .filter(row=>row.p).sort((a,b)=>b.f.date-a.f.date);
  const lockouts=new Set();
  return rows.filter(({lockout})=>{
   if(!lockouts.has(lockout)&&lockouts.size===2)return false;
   lockouts.add(lockout);
   return true;
  });
 }
 function improvementDeaths(f,p){
  if(f.kill!==true&&(f.kill!==false||!Number.isFinite(f.durationMs)))return [];
  const cutoff=f.kill?Infinity:f.durationMs-15000;
  return (f.deaths??[]).filter(death=>death.actorID===p.actorID&&Number.isFinite(death.timeMs)&&death.timeMs>=0&&death.timeMs<cutoff);
 }
 function armoryEnchantAdvice({missing,upgrade,choices}){
  if((!missing&&!upgrade)||!choices.length)return '';
  function tooltip(choice){
   const key='enchant-'+choice.name;
   globalThis.ItemTooltips?.register({[key]:{kind:'enchant',name:choice.name,description:choice.description}});
   return '<span class="guild-armory-enchant-tooltip" tabindex="0" data-tooltip-item="'+esc(key)+'">'+esc(choice.name)+'</span>';
  }
  const [preferred,...alternatives]=choices;
  const advice='<small class="guild-armory-enchant'+(upgrade?' guild-armory-enchant-upgrade':'')+'"><span>'+
   (missing?'Рекомендуемые чары':'Более сильные чары')+'</span> · '+tooltip(preferred)+'</small>';
  return advice+(alternatives.length?'<small class="guild-armory-enchant"><span>Другие варианты чар</span> · '+
   alternatives.map(tooltip).join(' · ')+'</small>':'');
 }
 function armorySpecialization(data,fallbackSpec){
  const tree=(data?.talents?.main?.trees??[]).reduce((best,tree)=>!best||tree.points>best.points?tree:best,null)?.name;
  // Blizzard uses the Feral talent tree for both the tank and damage builds.
  return tree==='Feral'&&fallbackSpec==='Guardian'?'Guardian':tree??fallbackSpec;
 }
 const fightEnchantSlots={
  head:'HEAD',neck:'NECK',shoulders:'SHOULDER',back:'BACK',chest:'CHEST',wrists:'WRIST',
  hands:'HANDS',legs:'LEGS',feet:'FEET',weapon:'MAIN_HAND',offhand:'OFF_HAND',relic:'RANGED'
 };
 const fightGearSlots={...fightEnchantSlots,shirt:'SHIRT',waist:'WAIST',tabard:'TABARD',
  rings:['FINGER_1','FINGER_2'],trinkets:['TRINKET_1','TRINKET_2']};
 function fightGearSnapshot(f,p,armory){
  const items=[];
  for(const [group,slots] of Object.entries(fightGearSlots)){
   for(const [index,item] of (p.equipment?.[group]??[]).entries()){
    const paired=Array.isArray(slots);
    const position=paired&&Number.isInteger(item.inventorySlot)?item.inventorySlot-(group==='rings'?10:12):index;
    const slot=paired?slots[position]:slots;
    if(!slot||!Number.isSafeInteger(item.itemID)||item.itemID<=0)continue;
    const metadata=armory.find(entry=>entry.itemID===item.itemID);
    const icon=item.iconURL??'';
    const subtype=item.tooltip?.subtype??metadata?.tooltip?.subtype??(
     /\/inv_staff_/i.test(icon)?'Staff':/\/inv_shield_/i.test(icon)?'Shield':
     /\/inv_weapon_crossbow_/i.test(icon)?'Crossbow':/\/inv_weapon_bow_/i.test(icon)?'Bow':
     /\/inv_weapon_rifle_/i.test(icon)?'Gun':'');
    const inventoryType=item.inventoryType??metadata?.inventoryType;
    const tooltip={...metadata?.tooltip,...item.tooltip,subtype};
    const permanent=(item.enchants??[]).filter(enchant=>enchant.kind==='permanent');
    const hasPermanentEnchant=permanent.length>0||item.hasPermanentEnchant===true;
    const enchantments=permanent.map(enchant=>enchant.name||'Чары #'+enchant.id);
    const unknownWeaponType=slot==='MAIN_HAND'&&!inventoryType&&!/\b(?:staff|staves|polearm|dagger|2h|two.hand(?:ed)?|one.hand(?:ed)?)\b/i.test(subtype);
    items.push({...item,slot,inventoryType,tooltip,hasPermanentEnchant,enchantments,unknownWeaponType,
     snapshotKey:f.key??f.reportCode+':'+f.id});
   }
  }
  return items;
 }
 const reviewedFightSlots=new Set(Object.values(fightEnchantSlots));
 function reviewableFightGear(items){
  return items.filter(item=>reviewedFightSlots.has(item.slot)&&
   (item.slot!=='RANGED'||/\b(?:bows?|crossbows?|guns?)\b/i.test(item.tooltip?.subtype??'')));
 }
 function renderFightArmory(f,p){
  const data=armoryGear.get(p.key);
  const items=fightGearSnapshot(f,p,armoryItems(data));
  const heading='<div class="guild-armory-heading"><h3>Экипировка из этого боя</h3></div>';
  const previous=history().filter(fight=>fight.date<f.date).at(-1)?.players.find(player=>player.key===p.key);
  const card=(slot,item)=>{
   if(!item)return armoryItem(slot,item);
   const changed=previous?.gearAvailable&&!previous.equipment?.[armorySlots[slot]]?.some(old=>old.itemID===item.itemID);
   const displayEnchants=(item.enchants??[]).length&&globalThis.EnchantDisplay?EnchantDisplay.lines(item):
    (item.enchants??[]).map(enchant=>enchant.kind==='temporary'?'Временные чары: '+(enchant.name??'#'+enchant.id):enchant.name??'#'+enchant.id);
   return armoryItem(slot,{...item,changed,displayEnchants},fightEnchantReview(item,p.className,p.specName));
  };
  const unavailable='<p class="description">Экипировка не получена.</p>';
  return '<div data-fight-armory><section class="guild-armory guild-fight-armory">'+heading+
   (items.length?armoryLayout(items,card,armoryModel(p,data,true)):unavailable)+'</section></div>';
 }
 function fightEnchantReview(item,className,specialization){
  const review=globalThis.GuildPveEnchants?.review(item,className,specialization);
  return review&&item.unknownWeaponType?{...review,upgrade:false,choices:[]}:review;
 }
 function enchantIssueCards(items,className,specialization){
  const issues=items.map(item=>({item,review:fightEnchantReview(item,className,specialization)}))
   .filter(({review})=>review?.missing||review?.upgrade);
  if(!issues.length)return '<p class="description">Недостающих чар или подтверждённых улучшений не найдено.</p>';
  return '<ul class="guild-armory-items guild-improve-enchant-items">'+issues.map(({item,review})=>
   armoryItem(item.slot,item,review)).join('')+'</ul>';
 }
 function mainRoleFirst(groups,mainRole){
  return [...groups].sort(([left],[right])=>Number(right===mainRole)-Number(left===mainRole));
 }
 const russianFightPlural=new Intl.PluralRules('ru');
 function improvementRoleBlock(kind,role,fightCount,content){
  const label={tank:'Танк',healer:'Лекарь',damage:'DPS'}[role];
  const russianNoun={one:'бой',few:'боя',many:'боёв',other:'боёв'}[russianFightPlural.select(fightCount)];
  const englishNoun=fightCount===1?'fight':'fights';
  return `<div class="guild-improve-role" data-${kind}-role="${role}">
   <h4 class="guild-improve-role-heading"><span class="guild-role-icon" data-role="${role}" aria-hidden="true"></span><span>${label}</span>
    <small class="guild-improve-role-count" data-i18n-skip>(${number(fightCount)} <span lang="ru">${russianNoun}</span><span lang="en">${englishNoun}</span>)</small>
   </h4>${content}</div>`;
 }
 function renderImprovementEnchants(player,fallbackSpec,data=armoryGear.get(player?.key),rows=[],
  mainRole=fallbackSpec&&parseRole({className:player?.className,specName:fallbackSpec})){
  const heading='<h3>Чары и улучшения</h3>';
  const armory=armoryItems(data);
  const roles=new Map();
  for(const {f,p} of rows){
   if(!p.specName)continue;
   const role=parseRole(p);
   if(!roles.has(role))roles.set(role,{fightCount:0,snapshot:null});
   const group=roles.get(role);
   group.fightCount++;
   if(group.snapshot)continue;
   const items=reviewableFightGear(fightGearSnapshot(f,p,armory));
   if(items.length)group.snapshot={f,p,items};
  }
  const unavailable='<p class="description">В боях этой роли нет данных об экипировке.</p>';
  const hasSnapshots=[...roles.values()].some(group=>group.snapshot);
  const roleBlocks=mainRoleFirst(roles,mainRole).map(([role,{fightCount,snapshot}])=>{
    let body=unavailable;
    if(snapshot){
     const {f,p,items}=snapshot;
     const link=improvementFightLink(f,p);
     body='<p class="description"><span>Экипировка из боя</span> · '+improvementFightLabel(f)+
      ' · '+esc(specName(p.specName))+(link?' · '+link:'')+'</p>'+
      enchantIssueCards(items,p.className,p.specName);
    }
    return roles.size>1?improvementRoleBlock('enchant',role,fightCount,body):body;
  }).join('');
  if(hasSnapshots)return heading+roleBlocks;
  if(!armory.length)return heading+roleBlocks+'<p class="description">'+(armoryLoading?'Загружается снаряжение Blizzard…':'Снаряжение Blizzard пока недоступно.')+'</p>';
  const specialization=armorySpecialization(data,fallbackSpec);
  const context=[player?.className,specialization&&specName(specialization)].filter(Boolean).join(' · ');
  return heading+roleBlocks+(rows.length?'<p class="description">В боях нет данных об экипировке. Показан арсенал Blizzard.</p>':'')+
   '<p class="description">Текущая экипировка из арсенала Blizzard.'+(context?' '+esc(context):'')+'</p>'+
   enchantIssueCards(armory,player?.className,specialization);
 }
 function parseIconLink(href,icon,label,external=false){
  return `<a href="${esc(href)}" class="guild-improve-parse-link" title="${label}" aria-label="${label}"${external?' target="_blank" rel="noopener"':''}><span aria-hidden="true">${icon}</span></a>`;
 }
 function improvementFightLink(f,p,icon=false){
  const href=globalThis.GuildMechanicView?.playerURL(f,p,GuildLockouts.id(f.date));
  if(!href)return '';
  return icon?parseIconLink(href,'◷','Открыть в истории рейдов'):'<a href="'+esc(href)+'">Открыть в истории рейдов</a>';
 }
 function improvementFightLabel(f){
  const outcome=f.kill===true?'<span class="guild-improve-outcome kill">Килл</span>':
   f.kill===false?'<span class="guild-improve-outcome wipe">Вайп</span>':'';
  return esc(f.name)+' · '+esc(fightHeadingDate(f.date))+(outcome?' · '+outcome:'');
 }
 function improvementDetails(f,p,body){
  return '<details class="guild-improve-entry"><summary>'+improvementFightLabel(f)+'</summary><div>'+body+improvementFightLink(f,p)+'</div></details>';
 }

 const improvementBuffs=new WeakMap(),improvementBuffLoads=new WeakMap();
 function showFights(entries){
  return entries.length?'<details class="guild-improve-fights"><summary>Показать бои <span>('+number(entries.length)+')</span></summary>'+entries.join('')+'</details>':'';
 }
 function renderImprovementConsumables(rows,mainRole){
  const byRole=new Map();
  let consumableChecks=0;
  const cards=entries=>globalThis.ConsumeView?.suggestionCards(entries)??'';
  function summaryEntry(map,entry){
   const id=entry.item.itemID;
   if(!map.has(id))map.set(id,{...entry,usedFights:new Set(),missingFights:new Set(),upgradeFrom:new Set()});
   return map.get(id);
  }
  function record(map,entry,fightKey){
   const summary=summaryEntry(map,entry);
   summary.alternatives=summary.alternatives.filter(item=>entry.alternatives.some(option=>option.itemID===item.itemID));
   (entry.used?summary.usedFights:summary.missingFights).add(fightKey);
  }
  const summaryCards=map=>cards([...map.values()].map(entry=>({...entry,used:entry.usedFights.size,
   missing:[...entry.missingFights].filter(fight=>!entry.usedFights.has(fight)).length}))
   .filter(entry=>entry.missing>0||entry.upgradeFrom.size)
   .sort((a,b)=>b.missing-a.missing||a.item.name.localeCompare(b.item.name)));
  const cardGroup=(label,html)=>html?'<h4>'+label+'</h4>'+html:'';
  for(const {f,p} of rows){
   if(!p.specName)continue;
   const role=parseRole(p);
   if(!byRole.has(role))byRole.set(role,{fightCount:0,prep:new Map(),combat:new Map(),optional:new Map(),fights:[]});
   const group=byRole.get(role);
   group.fightCount++;
   const player={...p,rank:1,role};
   const classBuffsAtPull=improvementBuffs.get(f)?.get(p.actorID);
   if(classBuffsAtPull&&!Array.isArray(p.consumables?.classBuffsAtPull))player.consumables={...p.consumables,classBuffsAtPull};
   const review=globalThis.ConsumeView?.consumableReview(player,{zoneID:f.zoneID});
   if(review){
    consumableChecks++;
    const {prep,combat,optional,fights}=group;
    for(const entry of review.optional)optional.set(entry.item.itemID,entry);
    const fightKey=f.key??f.reportCode+':'+f.id;
    const before=review.checks.prep.filter(entry=>!entry.used),during=review.checks.combat.filter(entry=>!entry.used);
    for(const check of review.checks.prep)record(prep,check,fightKey);
    for(const check of review.checks.combat)record(combat,check,fightKey);
    for(const {item,name} of review.better){
     const map=['potion','regen'].includes(item.category)?combat:prep;
     const check=map.get(item.itemID)??summaryEntry(map,{item,alternatives:[]});
     check.upgradeFrom.add(name);
    }
    const used=cardGroup('Использованные расходники',ConsumeView.recordedConsumables(player,20,{zoneID:f.zoneID}));
    const missing=cardGroup('Перед боем',cards(before))+cardGroup('Во время боя',cards(during));
    const notRecorded=missing||'<p class="description">Нет рекомендаций по проверенным расходникам.</p>';
    const body=used+cardGroup('Рекомендуемые расходники, которых нет в логе',notRecorded)+ConsumeView.optionalConsumables(review.optional);
    fights.push(improvementDetails(f,p,body+(review.incomplete?'<p class="description">Часть данных о расходниках недоступна.</p>':'')));
   }
  }
  const empty='<p class="description">Нет рекомендаций по проверенным расходникам.</p>';
  const grouped=mainRoleFirst(byRole,mainRole).map(([role,{fightCount,prep,combat,optional,fights}])=>{
   const content=cardGroup('Перед боем',summaryCards(prep))+cardGroup('Во время боя',summaryCards(combat))+
    (globalThis.ConsumeView?.optionalConsumables([...optional.values()])??'')+showFights(fights);
   return byRole.size>1?improvementRoleBlock('consumable',role,fightCount,content||empty):(content||empty);
  }).join('');
  return '<section class="guild-improve-card"><h3>Расходники</h3><p class="description"><span>Оценка по сохранённым данным о расходниках.</span> '+
   consumableChecks+' / '+rows.length+' · <span>Подсчёт по боям с подтверждёнными данными. Подходящие альтернативы учитываются.</span></p>'+
   (grouped||empty)+'</section>';
 }
 function loadImprovementBuffs(rows,mainRole){
  const target=host.querySelector('[data-improve-consumables]');
  if(!target||!globalThis.BattleTimeline||!globalThis.ConsumeView)return;
  const pending=rows.filter(({f,p})=>p.consumables?.status==='available'&&!Array.isArray(p.consumables.classBuffsAtPull)&&
   f.timeline?.file&&!improvementBuffs.has(f));
  if(!pending.length)return;
  let next=0;
  async function loadNext(){
   while(target.isConnected&&next<pending.length){
    const {f}=pending[next++];
    if(!improvementBuffLoads.has(f)){
     const load=BattleTimeline.load(f,{cache:false}).then(packet=>{
      const buffs=new Map();
      for(const p of f.players){
       const names=ConsumeView.pullClassBuffs(p,packet);
       if(names)buffs.set(p.actorID,names);
      }
      improvementBuffs.set(f,buffs);
     }).catch(()=>{improvementBuffs.set(f,new Map());});
     improvementBuffLoads.set(f,load);
    }
    await improvementBuffLoads.get(f);
   }
  }
  Promise.all(pending.slice(0,3).map(()=>loadNext())).then(()=>{
   if(!target.isConnected)return;
   const open=[...target.querySelectorAll('details')].map(details=>details.open);
   target.innerHTML=renderImprovementConsumables(rows,mainRole);
   target.querySelectorAll('details').forEach((details,index)=>{details.open=!!open[index];});
  });
 }
 function renderImprovement(fights,key,now=Date.now(),profileRole){
  const rows=improvementFights(fights,key,now);
  const section=(title,note,body,empty)=>'<section class="guild-improve-card"><h3>'+title+'</h3>'+
   (note?'<p class="description">'+note+'</p>':'')+(body||'<p class="description">'+empty+'</p>')+'</section>';
  const profile=state.index?.players.find(player=>player.key===key)??rows[0]?.p;
  const mainRole=profileRole??(profile&&characterSpecSummary(profile,fights).role);
  const deathRows=[];
  const parseCards=[];
  const purpleThreshold=parseTiers.find(tier=>tier.color==='purple').min;
  let parseChecks=0,partialDeaths=0,deathCount=0,wipeCount=0;
  let showParses=profileRole==='damage'||profileRole==='healer';
  for(const {f,p} of rows){
   const player={...p,rank:1,role:parseRole(p)};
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
   if(parse>=purpleThreshold)continue;
   const top=globalThis.AppRouter?.encode({parts:['top','players'],params:{raid:f.zoneID,boss:f.name,class:p.className?.toLowerCase(),spec:specKey(p.specName??'').toLowerCase()}});
   const links=(top&&f.zoneID&&p.specName?parseIconLink(top,'▥','Сравнить лучшие логи'):'')+
    parseIconLink(url(f)+'&type='+(metric==='hps'?'healing':'damage-done'),'↗','Открыть лог ↗',true)+improvementFightLink(f,p,true);
   const image=bossPortrait(f.encounterID);
   const portrait=image?'<img src="'+esc(image)+'" width="40" height="40" alt="" loading="lazy" referrerpolicy="no-referrer">':'';
   const roleLabel=player.role==='healer'?'Лекарь':'Боец';
   parseCards.push({parse,html:'<article class="guild-improve-entry guild-improve-parse"><div class="guild-improve-parse-heading">'+portrait+
    '<div><h4>'+esc(f.name)+'</h4><p>'+esc(fightHeadingDate(f.date))+' · '+esc(p.className)+' · '+esc(specName(p.specName??''))+'</p></div></div>'+
    '<div class="guild-improve-parse-footer"><p class="guild-improve-parse-metric"><span class="guild-role-icon" data-role="'+player.role+
    '" role="img" aria-label="'+roleLabel+'" title="'+roleLabel+'"></span>'+scorePercent(parse)+'</p><div class="guild-improve-parse-links">'+links+'</div></div></article>'});
  }
  const lockouts=[...new Set(rows.map(row=>row.lockout))];
  const scope='<p class="description"><span>Два последних рейдовых КД, в которых участвовал этот игрок.</span>'+
   (lockouts.length?' '+lockouts.map(lockout=>esc(GuildLockouts.range(lockout,now))).join(' · '):'')+'</p>';
  return '<div class="guild-improve">'+scope+
   (rows.length?'':'<p class="description">Нет загруженных боёв за этот период.</p>')+
   (state.failures.size?'<p class="description">Часть отчётов не загрузилась. <button id="guildHistoryRetry">Повторить</button></p>':'')+
   '<section class="guild-improve-card" data-guild-improve-enchants>'+renderImprovementEnchants(profile,rows[0]?.p.specName,armoryGear.get(key),rows,mainRole)+'</section>'+
   '<div data-improve-consumables>'+renderImprovementConsumables(rows,mainRole)+'</div>'+
   section('Смерти на убийствах и перед вайпами','На убийствах учитываются все смерти игрока. На вайпах последние 15 секунд боя исключаются. Разбор показывает последние 8 секунд перед каждой смертью.',
    '<dl class="guild-improve-death-totals">'+
    '<div><dt>Смертей для разбора</dt><dd class="guild-death-count">'+number(deathCount)+'</dd></div>'+
    '<div><dt>Всего вайпов</dt><dd>'+number(wipeCount)+'</dd></div></dl>'+(partialDeaths?'<p class="description">Бои с неполными данными о смертях: '+partialDeaths+'</p>':'')+
    (showFights(deathRows)||'<p class="description">Подходящих смертей в логах не найдено.</p>'),'')+
   (globalThis.GuildMechanicView?.playerSummary(rows.map(row=>row.f),key,now,{overview:false})??
    section('Разбор механик','','','Данные о механиках недоступны.'))+
   (showParses?section('Парсы',
    (parseCards.length?'Сравните логи игроков того же класса и специализации, чтобы улучшить результат. ':'')+'Результатов Warcraft Logs: '+parseChecks,
    '<ul class="guild-improve-parse-legend" aria-label="Цвета рейтинга Warcraft Logs">'+parseTiers.map((tier,index)=>{
     const next=parseTiers[index+1];
     const range=next?tier.min+'–<'+next.min+'%':tier.min+'%';
     return '<li><span class="guild-score-percent" data-parse-color="'+tier.color+'" aria-hidden="true">●</span><span>'+tier.label+'</span> <small>'+esc(range)+'</small></li>';
    }).join('')+'</ul>'+
    (parseCards.length?'<div class="guild-improve-parse-grid">'+parseCards.sort((a,b)=>a.parse-b.parse).map(card=>card.html).join('')+'</div>':
     '<p class="description">Нет результатов ниже 75-го процентиля.</p>'),''):'')+'</div>';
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
  const bossCounts=new Map(),attemptNumbers=new Map();
  // Count all attempts, including the wipes hidden by Kills only.
  for(const fight of [...context.bossFights].sort((a,b)=>a.date-b.date)){
   const boss=JSON.stringify([GuildLockouts.id(fight.date),fight.zoneID,fight.name]);
   const attempt=(bossCounts.get(boss)??0)+1;
   bossCounts.set(boss,attempt);
   attemptNumbers.set(fight.key,attempt);
  }
  const attempts=[...fights].reverse().map((f,index)=>{
   const start=new Date(f.date).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});
   const latest=index===0&&fights.length>1?'(Последний) ':'';
   const result=f.kill?'Килл':'Вайп'+(globalThis.GuildBattle?.remainingHealth(f,{compact:true})??'');
   return `<option value="${esc(f.key)}" data-result="${f.kill?'kill':'wipe'}" ${f===selected?'selected':''}>${latest}${historyDate(f.date)}, ${start} • ${esc(f.name)} #${attemptNumbers.get(f.key)} • ${result} • ${time(f.durationMs)}</option>`;
  }).join('');
  return `<section class="guild-history-filters" aria-label="Фильтры">
   ${historyWeekControl()}
   ${filterControls(context)}
   <div class="guild-history-fight">
    <div><h3>Отдельный бой</h3><label><input id="guildKillsOnly" type="checkbox" ${state.result==='kill'?'checked':''}> Только убийства</label></div>
    <select id="guildFight" aria-label="Выбор попытки" ${attempts?'':'disabled'}>${attempts||'<option>Нет подходящих боёв</option>'}</select>
   </div>
  </section>
  ${state.failures.size?'<p class="plan-warning">Часть отчётов не загрузилась. <button id="guildHistoryRetry">Повторить</button></p>':''}
  ${selected?detail(selected,p):'<div class="empty-state">Нет загруженных боёв с такими фильтрами.</div>'}`;
 }
 function renderGuildPlayerFallback(){
  if(!state.index.players.length)return '<div class="empty-state">Игроки появятся после обработки первых гильдейских отчётов.</div>';
  const title=state.selected?'Игрок не найден':'Выбери игрока';
  return `<section class="empty-state guild-player-placeholder"><h2>${title}</h2><p>Выбери игрока в списке, чтобы открыть его профиль.</p></section>`;
 }
 function render(){if(typeof AppRouter!=='undefined')AppRouter.refresh();if(!host)return;
  renderedPeriod=GuildLockouts.period(state.lockout)?.id??'all';
  if(!state.index){host.innerHTML=`<div class="empty-state"><h2>${pageTitle()}</h2><p>${state.error?'Не удалось загрузить историю гильдии.':'Загружается история гильдии…'}</p>${state.error?'<button id="guildRetry">Повторить</button>':''}</div>`;host.querySelector('#guildRetry')?.addEventListener('click',load);return;}
  if(state.mode==='fights'){renderBattles();return;}
  if(state.mode==='rankings'){renderRankings();return;}
  const rosterScrollTop=host.querySelector('#guildPlayers')?.scrollTop??0;
  const profile=state.index.players.find(p=>p.key===state.selected);
  const fullHistory=profile?history():[];
  if(state.autoWeek&&profile)state.lockout=defaultPlayerWeek(fullHistory);
  renderedPeriod=GuildLockouts.period(state.lockout)?.id??'all';
  const all=GuildLockouts.filter(fullHistory,state.lockout),context=filterContext(all),fights=state.result==='kill'?context.bossFights.filter(f=>f.kill):context.bossFights,selected=fights.find(f=>f.key===state.fight)??fights.at(-1),p=selected?.players.find(p=>p.key===state.selected);
  const profileSummary=profile&&characterSpecSummary(profile,fullHistory);
  const mainRole=profileSummary?.role;

  const focusedTab=typeof document!=='undefined'&&document.activeElement?.dataset.guildProfileTab;
  const previousFight=host.querySelector('.guild-fight'),panels=new Map([...(previousFight?.querySelectorAll('details')??[])].map(d=>[d.querySelector('summary')?.textContent,d.open]));
  const focusedSearch=typeof document!=='undefined'&&document.activeElement?.id==='guildSearch'?document.activeElement:null,selection=focusedSearch?[focusedSearch.selectionStart,focusedSearch.selectionEnd]:null;
  if(selected&&(state.index.players.find(p=>p.key===state.selected)?.reports??[]).every(code=>state.reports.has(code)&&!state.staleReports.has(code)))state.fight=selected.key;
  const sections={
   character:()=>`${profileRaidScores(fullHistory,state.selected,scoreMetricByPlayer.get(state.selected),mainRole)}
    <section class="guild-armory">${renderArmory(profile,profileSummary?.main)}</section>
    <section class="guild-profile-talents">${renderProfileTalents(profile)}</section>`,
   history:()=>renderPlayerHistory(context,fights,selected,p),
   improve:()=>renderImprovement(fullHistory,state.selected,Date.now(),mainRole)
  };
  host.innerHTML=heading()+`<div class="guild-layout"><aside class="guild-roster"><label for="guildSearch">Поиск игрока</label><input id="guildSearch" type="search" placeholder="Имя или класс" value="${esc(state.search)}"><div class="guild-roster-filter-buttons"><button type="button" id="guildRosterFilters" aria-haspopup="dialog">Фильтры</button>${state.rosterClass||state.role?'<button type="button" id="guildClearRosterFilters" aria-label="Сбросить фильтры" title="Сбросить фильтры"><span aria-hidden="true">×</span></button>':''}</div><div id="guildPlayers"></div></aside><div class="guild-profile">${profile?`<div class="guild-profile-heading"><div class="guild-identity"><div class="guild-profile-avatar">${playerImage(profile,profileSummary,96)}</div><div><h2>${esc(profile.name)}</h2>${renderProfileDetails(profile,profileSummary)}<div class="guild-profile-professions">${profileProfessions(profile)}</div>${state.pending.size?'<p class="description">Загружается история…</p>':''}</div></div>${profileBestAverages(fullHistory,raids,state.selected,mainRole)}</div>${renderProfileTabs(sections[state.profileTab]())}`:renderGuildPlayerFallback()}</div></div>`;
  bindPlayerImages(host);
  bindProfileTabs(focusedTab);
  bindArmoryModel();
  loadFightPerformance(selected,p);
  if(profile&&state.profileTab==='improve'){
   bindImprovementRecaps(fullHistory,state.selected);
   loadImprovementBuffs(improvementFights(fullHistory,state.selected),mainRole);
  }
  const metricSelect=host.querySelector('#guildScoreMetric');
  if(metricSelect)metricSelect.onchange=()=>{
   scoreMetricByPlayer.set(state.selected,metricSelect.value);
   host.querySelector('#guildScoreResults').innerHTML=renderPersonalRaidScores(fullHistory,state.selected,metricSelect.value);
  };
  if(previousFight?.dataset.guildFightKey===selected?.key)host.querySelectorAll('.guild-fight details').forEach(d=>{const key=d.querySelector('summary')?.textContent;if(panels.has(key))d.open=panels.get(key);});
  if(state.routePanels)host.querySelectorAll('.guild-fight [data-guild-panel]').forEach(d=>d.open=state.routePanels.includes(d.dataset.guildPanel));
  bindLockout('guildLockout');renderPlayers();host.querySelector('#guildPlayers').scrollTop=rosterScrollTop;const search=host.querySelector('#guildSearch');search.oninput=()=>{state.search=search.value;renderPlayers();};host.querySelector('#guildRosterFilters').onclick=openRosterFilters;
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
  if(state.profileTab==='history'&&consumablesFocus&&consumablesFocus.fight===selected?.key&&!consumablesFocus.scrolled){
   const section=host.querySelector('.guild-fight .player-consumables');
   const focus=consumablesFocus;
   if(section)requestAnimationFrame(()=>{
    if(consumablesFocus!==focus||focus.scrolled||!section.isConnected)return;
    focus.scrolled=true;
    section.scrollIntoView({block:'start'});
   });
  }
  const retry=host.querySelector('#guildHistoryRetry');if(retry)retry.onclick=()=>{state.failures.clear();loadReports();};
 }
 async function loadReports(){if(state.mode==='fights')ensureBattleReport();const codes=state.mode==='fights'?[state.battleReport].filter(Boolean):state.mode==='rankings'?rankingReports().map(r=>r.code):state.index?.players.find(p=>p.key===state.selected)?.reports??[];const reportCodes=state.mode==='players'?[...new Set([...codes,...legacyRosterReports()])]:codes;const todo=reportCodes.filter(code=>(!state.reports.has(code)||state.staleReports.has(code))&&!state.pending.has(code)&&!state.failures.has(code));for(const code of todo.slice(0,Math.max(0,3-state.pending.size))){state.pending.add(code);fetch(`./data/guild/${code}.json`,{cache:'no-cache'}).then(async r=>{if(!r.ok)throw Error('HTTP '+r.status);const data=await r.json();if(globalThis.RaidScope)RaidScope.filterReport(data);if(data.code!==code||!Array.isArray(data.fights))throw Error('Invalid guild report');state.reports.set(code,data);state.staleReports.delete(code);}).catch(()=>state.failures.add(code)).finally(()=>{state.pending.delete(code);loadReports();});}render();}
 function select(key){state.selected=key;state.raid='';state.boss='';state.spec='';state.difficulty='';state.fight=null;state.failures.clear();loadReports();}
 async function checkForUpdates(){
  if(polling||state.loading||!state.index||!host||host.hidden)return;polling=true;
  if(renderedPeriod!==(GuildLockouts.period(state.lockout)?.id??'all')){state.battleReport=null;state.battleFight=null;state.fight=null;render();loadReports();}
  try{const response=await fetch('./data/guild/index.json',{cache:'no-cache'});if(!response.ok)return;const data=await response.json();if(globalThis.RaidScope)RaidScope.filterIndex(data);if(data.schemaVersion!==1||data.guild?.id!==841433||!Array.isArray(data.players))return;
   const before=state.index;if(JSON.stringify(data.reports)===JSON.stringify(before.reports))return;
   const previous=new Map(before.reports.map(r=>[r.code,r]));state.index=data;state.failures.clear();
   for(const report of data.reports)if(JSON.stringify(previous.get(report.code))!==JSON.stringify(report))state.staleReports.add(report.code);
   for(const code of state.reports.keys())if(!data.reports.some(r=>r.code===code))state.reports.delete(code);
   loadReports();
  }catch{}finally{
   armoryLoading=false;polling=false;}
 }
 async function load(){if(state.loading){render();return;}state.loading=true;state.error=null;render();try{const r=await fetch('./data/guild/index.json',{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);const data=await r.json();if(globalThis.RaidScope)RaidScope.filterIndex(data);if(data.schemaVersion!==1||data.guild?.id!==841433||!Array.isArray(data.players))throw Error('Invalid guild index');state.index=data;loadReports();}catch(e){state.error=e.message;render();}finally{state.loading=false;}}
 function captureRoute(){
  if(state.mode==='rankings')return {parts:['guild','rankings'],params:{...rankings,includeOtherRoles:rankings.includeOtherRoles?'1':undefined,raid:rankings.raid.join(','),boss:rankings.boss.join(','),classes:rankings.classes.join(',')||undefined,specs:rankings.specs.join(',')||undefined}};
  if(state.mode==='fights'){const code=state.battleReport??'',fight=state.battleFight?.split(':').at(-1);return {parts:['guild','fights',...(code?[code]:[]),...(fight?[fight]:[])],params:{lockout:state.lockout,raid:state.battleRaid,boss:state.battleBoss,mechanic:state.battleMechanic||undefined,panels:state.battlePanels.join(','),result:state.battleResult||'all',sort:state.battleSort,direction:state.battleDirection,targets:state.battleTargets===null?undefined:state.battleTargets.length?state.battleTargets.join(','):'none',targetSort:state.targetSort,targetDirection:state.targetDirection,...(state.battleFight&&typeof BattleTimeline!=='undefined'?BattleTimeline.capture(state.battleFight):{}),...(state.battleFight&&typeof PlayerActions!=='undefined'?PlayerActions.capture(state.battleFight):{}),...(state.battleFight&&typeof CombatDetails!=='undefined'?CombatDetails.capture(state.battleFight):{})}};}
  let identity=[];try{identity=JSON.parse(state.selected??'[]');}catch{}
  const nodes=host?[...host.querySelectorAll('.guild-fight [data-guild-panel]')]:[];const panels=nodes.length?nodes.filter(d=>d.open).map(d=>d.dataset.guildPanel):state.routePanels;if(nodes.length)state.routePanels=panels;
  return {parts:['guild','players',...(identity[0]?[identity[0]]:[])],params:{lockout:state.autoWeek?'auto':state.lockout,realm:identity[1],raid:state.raid,boss:state.boss,spec:state.spec,result:state.result||'all',fight:state.fight,focus:state.profileTab==='history'&&consumablesFocus?.fight===state.fight?'consumables':undefined,search:state.search,role:state.role||undefined,profileTab:state.profileTab,rosterClass:state.rosterClass||undefined,rosterSpec:state.rosterSpec||undefined,offSpec:state.includeOffSpec?'1':undefined,panels:panels?.join(',')}};
 }
 function applyRoute(route){
  showAllBattleAttempts=undefined;
  const parts=route?.parts??[],p=route?.params??{},text=v=>typeof v==='string'?v.slice(0,250):'',result=['kill','wipe'].includes(p.result)?p.result:'';
  state.autoWeek=parts[1]!=='fights'&&parts[1]!=='review'&&(p.lockout==='auto'||(!p.lockout&&!p.fight));
  state.lockout=GuildLockouts.normalize(p.lockout??((parts[1]==='fights'||parts[1]==='review')&&parts[2]||p.fight||p.case?'all':'current'));
  state.failures.clear();state.search=text(p.search);state.role=['tank','healer','damage'].includes(p.role)?p.role:'';state.rosterClass=state.role?'':text(p.rosterClass);state.rosterSpec=state.rosterClass?specKey(text(p.rosterSpec)):'';state.includeOffSpec=!!(state.role||state.rosterSpec)&&p.offSpec==='1';
  if(parts[1]==='rankings'){
   state.mode='rankings';
   const selection=(value,entries)=>{
    const ids=new Set(text(value).split(','));
    return entries.map(entry=>String(entry.id)).filter(id=>ids.has(id));
   };
   const raid=selection(p.raid,globalThis.RaidScope?.raids??[]);
   const boss=selection(p.boss,rankingEncounters(raid));
   const classes=selection(p.classes,rankingClasses.map(id=>({id})));
   const specs=selection(p.specs,rankingSpecs(classes));
   const sort=rankingSort(p.sort,visibleRankingEncounters(raid,boss));
   Object.assign(rankings,{raid,boss,classes,specs,metric:p.metric==='hps'?'hps':'dps',includeOtherRoles:p.includeOtherRoles==='1',summary:p.summary==='median'?'median':'best',sort,direction:p.sort===sort&&p.direction==='asc'?'asc':'desc'});
  }else if(parts[1]==='fights'||parts[1]==='review'){
   const reportCode=/^[a-zA-Z0-9]{1,32}$/.test(parts[2])?parts[2]:null;
   let fightId=reportCode&&/^\d+$/.test(parts[3])?parts[3]:null;
   if(reportCode&&!fightId&&p.case){
    try{const episode=JSON.parse(p.case);if(Array.isArray(episode)&&episode[0]===reportCode&&Number.isSafeInteger(episode[1])&&episode[1]>0)fightId=String(episode[1]);}catch{}
   }
   Object.assign(state,{mode:'fights',battlePanels:p.panels===undefined||(!fightId&&!p.panels)?['results']:text(p.panels).split(',').filter(v=>['results','consumables','damage','healing','utility','timeline','actions','mechanics','targets'].includes(v)),battleMechanic:text(p.mechanic),battleRaid:text(p.raid),battleReport:reportCode,battleFight:fightId?reportCode+':'+fightId:null,battleBoss:text(p.boss),battleResult:result,battleSort:['name','dps','hps','parse','deaths','itemLevel','flask','dispels'].includes(p.sort)?p.sort:'dps',battleDirection:p.direction==='asc'?'asc':'desc',battleTargets:p.targets===undefined?null:p.targets==='none'?[]:text(p.targets).split(',').map(Number).filter(n=>Number.isSafeInteger(n)&&n>0),targetSort:p.targetSort==='name'?'name':'damage',targetDirection:p.targetDirection==='asc'?'asc':'desc'});
  }else Object.assign(state,{mode:'players',profileTab:Object.hasOwn(profileTabs,p.profileTab)?p.profileTab:/^[a-zA-Z0-9]+:\d+$/.test(p.fight)?'history':'character',selected:parts[2]?JSON.stringify([text(parts[2]).toLocaleLowerCase(),text(p.realm||'pvp').toLocaleLowerCase()]):null,raid:text(p.raid),boss:text(p.boss),spec:text(p.spec),difficulty:'',result:result==='kill'?'kill':'',fight:/^[a-zA-Z0-9]+:\d+$/.test(p.fight)?p.fight:null,routePanels:p.panels===undefined?null:p.panels.split(',').filter(v=>['gear','talents','review'].includes(v))});
  consumablesFocus=state.mode==='players'&&state.fight&&p.focus==='consumables'?{fight:state.fight,scrolled:false}:null;
  if(parts[1]==='fights'&&state.battleFight&&typeof BattleTimeline!=='undefined')BattleTimeline.restore(state.battleFight,p);
  if(parts[1]==='fights'&&state.battleFight&&typeof PlayerActions!=='undefined')PlayerActions.restore(state.battleFight,p);
  if(parts[1]==='fights'&&state.battleFight&&typeof CombatDetails!=='undefined')CombatDetails.restore(state.battleFight,p);
  if(state.index){render();loadReports();}
 }
 return {specName,pageTitle,captureRoute,applyRoute,mount(element){host=element;if(typeof window!=='undefined')loadRosterArmory();if(!pollTimer)pollTimer=setInterval(checkForUpdates,300000);if(state.index){render();checkForUpdates();}else load();},canonicalFights,fightPerformance,renderImprovement,renderImprovementEnchants,renderArmory,raidScoreStats,profileRaidScores,characterSpecSummary,renderProfileDetails,currentRaidSummary,profileBestAverages,scorePercent,chart,resultsChart,deathChart,overview,qualityClass,filterControls,filterContext,defaultPlayerWeek,historyWeekControl,periodHistory,matchesPlayer,rosterPlayers,selectAttempt,openCurrent:()=>selectLockout('current'),state};
})();
