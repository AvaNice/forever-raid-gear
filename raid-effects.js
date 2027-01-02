'use strict';
globalThis.RaidEffects=(()=>{
 const variant=(names,classes,ids)=>({names,classes,ids});
 const definitions=[
  {id:'armor',ru:'Раскол / Ослабление брони',en:'Sunder / Expose Armor',spellID:11597,icon:'ability_warrior_sunder',variants:[variant(['sunder armor'],['Warrior'],[7386,7405,8380,11596,11597]),variant(['expose armor'],['Rogue'],[8647,8649,8650,11197,11198])]},
  {id:'demoralizing',ru:'Деморализующий крик / рёв',en:'Demoralizing Shout / Roar',spellID:11556,icon:'ability_warrior_warcry',variants:[variant(['demoralizing shout'],['Warrior'],[1160,6190,11554,11555,11556]),variant(['demoralizing roar'],['Druid'],[99,1735,9490,9747,9898])]},
  {id:'thunder',ru:'Удар грома',en:'Thunder Clap',spellID:11581,icon:'spell_nature_thunderclap',variants:[variant(['thunder clap'],['Warrior'],[6343,8198,8204,8205,11580,11581])]},
  {id:'thorns',ru:'Шипы на танках',en:'Thorns on tanks',spellID:9910,icon:'spell_nature_thorns',tanks:true,variants:[variant(['thorns'],['Druid'],[467,782,1075,8914,9756,9910])]},
  {id:'elements',ru:'Проклятие стихий',en:'Curse of the Elements',spellID:1311680,icon:'warlock_curse_shadow',variants:[variant(['curse of the elements','curse of elements'],['Warlock'],[440892,1311680])]},
  {id:'faerie',ru:'Волшебный огонь',en:'Faerie Fire',spellID:9907,icon:'spell_nature_faeriefire',variants:[variant(['faerie fire'],['Druid'],[770,778,9749,9907,16857,17390,17391,17392])]},
  {id:'recklessness',ru:'Проклятие безрассудства',en:'Curse of Recklessness',spellID:11717,icon:'spell_shadow_unholystrength',variants:[variant(['curse of recklessness'],['Warlock'],[704,7658,7659,11717])]},
  {id:'serpent',ru:'Укус змеи',en:'Serpent Sting',spellID:13555,icon:'ability_hunter_quickshot',optional:true,variants:[variant(['serpent sting'],['Hunter'],[1978,13549,13550,13551,13552,13553,13554,13555,25295])]},
  {id:'windfury',ru:'Тотем неистовства ветра',en:'Windfury Totem',spellID:10614,icon:'spell_nature_windfury',groundTotem:true,variants:[variant(['windfury totem'],['Shaman'],[8512,10613,10614])]}
 ];
 // Targeted support abilities. Keep rank and aura IDs grouped under the same spell.
 const playerSupportSpells=[
  {name:'Innervate',icon:'spell_nature_lightning',ids:[29166,456195]},
  {name:'Power Infusion',icon:'spell_holy_powerinfusion',ids:[10060]},
  {name:'Blessing of Protection',icon:'spell_holy_sealofprotection',ids:[1022,5599,10278,442948]},
  {name:'Blessing of Sacrifice',icon:'spell_holy_sealofsacrifice',ids:[6940,20729]},
  {name:'Hand of Sacrifice',icon:'spell_holy_sealofsacrifice',ids:[409935,462853]},
  {name:'Blessing of Freedom',icon:'spell_holy_sealofvalor',ids:[1044]},
  {name:'Fear Ward',icon:'spell_holy_excorcism',ids:[6346,459699]},
  {name:'Pain Suppression',icon:'spell_holy_painsupression',ids:[402004,402839]},
  {name:'Divine Intervention',icon:'spell_nature_timestop',ids:[19752,19753]},
  {name:'Intervene',icon:'ability_warrior_victoryrush',ids:[403437]},
  {name:'Rebirth',icon:'spell_nature_reincarnation',ids:[20484,20739,20742,20747,20748],resurrection:true}
 ];
 const supportBySpell=new Map(playerSupportSpells.flatMap(spell=>spell.ids.map(id=>[id,spell])));
 function playerSupport(packet,actorID,durationMs){
  if(!Number.isSafeInteger(actorID)||!['available','partial'].includes(packet?.status))return {received:[],given:[]};
  const received=new Map(),given=new Map();
  const nonPlayers=new Set((packet.actors??[]).filter(actor=>actor.type&&actor.type!=='Player').map(actor=>actor.id));
  for(const [time,type,source,target,id] of packet.events??[]){
   if((source!==actorID&&target!==actorID)||!Number.isFinite(time)||time<0||time>durationMs)continue;
   const other=target===actorID?source:target;
   if(!Number.isSafeInteger(other)||other<=0||nonPlayers.has(other))continue;
   const spell=supportBySpell.get(id);
   if(!spell)continue;
   if(spell.resurrection?type!=='resurrect'||source===target:type!=='applybuff'&&type!=='refreshbuff')continue;
   if(target===actorID)record(received,spell,other,time);
   if(source===actorID)record(given,spell,other,time);
  }
  function record(applications,spell,other,time){
   if(!applications.has(spell))applications.set(spell,new Map());
   const players=applications.get(spell);
   if(!players.has(other))players.set(other,new Set());
   players.get(other).add(time);
  }
  function summarize(applications){
   return [...applications].map(([{name,icon,ids},players])=>{
    const counterparts=[...players].map(([actorID,times])=>({actorID,count:times.size}));
    const count=counterparts.reduce((total,player)=>total+player.count,0);
    return {name,icon,spellID:ids[0],count,counterparts};
   }).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
  }
  return {received:summarize(received),given:summarize(given)};
 }
 const canonical=s=>String(s??'').replace(/\s*\(Rank \d+\)$/i,'').replace(/\s*\(Feral\)$/i,'').trim().toLowerCase();
 const tank=p=>p.role==='tank'||p.role==='Tank'||['Warrior:Protection','Paladin:Protection','Druid:Guardian'].includes(p.className+':'+p.specName);
 const merge=intervals=>{const out=[];for(const [a,b] of intervals.filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0])){const last=out.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else out.push([a,b]);}return out;};
 // Serpent Sting has independent caster auras; shared raid debuffs/Thorns do not.
 // Track variant/target instances, then union their time.
 // A refresh/removal without an opener or damage alone cannot reveal an earlier start.
 function uptime(observations,targetID,events,durationMs,complete,independentCasters){
  if(!(durationMs>0))return {activeMs:null,durationMs,percent:null,exact:false,intervals:[]};
  const end=complete?durationMs:Math.min(durationMs,events.reduce((n,e)=>Math.max(n,e[0]),0)),streams=new Map(),intervals=[];
  let uncertain=!complete;
  const list=observations.filter(o=>o.targetID===targetID),actions=[...list.filter(o=>o.evidence==='aura'),...events.filter(e=>e[1]==='death'&&e[3]===targetID).map(e=>({time:e[0],type:'death',instance:e[11]}))].sort((a,b)=>a.time-b.time);
  const close=(s,time)=>{if(s.start!==null){intervals.push([s.start,time]);s.start=null;}};
  for(const o of actions){
   if(o.type==='death'){for(const s of streams.values())if(o.instance==null||s.instance===o.instance)close(s,o.time);continue;}
   const base=o.variant+':'+(o.instance??0)+':',key=base+(independentCasters?(o.sourceID??'*'):'shared');let s=streams.get(key);
   if(!s&&o.sourceID!=null&&streams.has(base+'*')){s=streams.get(base+'*');streams.delete(base+'*');streams.set(key,s);}
   if(!s){s={start:null,seen:false,instance:o.instance??0};streams.set(key,s);}
   const removal=/^remove/.test(o.type),stack=/stack$/.test(o.type),unknownStacks=removal&&stack&&!Number.isInteger(o.stacks),gone=removal&&(!stack||o.stacks===0||unknownStacks);
   if(unknownStacks)uncertain=true;
   if(gone){if(s.start===null&&!s.seen&&o.time>0)uncertain=true;close(s,o.time);}
   else if(s.start===null){s.start=o.time;if(o.time>0&&(removal||o.type.startsWith('refresh')||stack&&o.stacks!==1))uncertain=true;}
   s.seen=true;
  }
  for(const s of streams.values())close(s,end);
  const union=merge(intervals);
  // Ticks/reflections confirm presence, never an invented duration between hits.
  if(list.some(o=>o.evidence!=='aura'&&!union.some(([a,b])=>o.time>=a&&o.time<=b)))uncertain=true;
  const activeMs=union.reduce((n,[a,b])=>n+b-a,0);
  return {activeMs,durationMs,percent:activeMs/durationMs*100,exact:!uncertain,intervals:union};
 }
 function model(packet,f,names={}){
  const identity=packet&&(!packet.reportCode||!f.reportCode||packet.reportCode===f.reportCode)&&(packet.fightID===undefined||packet.fightID===f.id)&&['startTime','endTime','durationMs'].every(k=>packet[k]===undefined||f[k]===undefined||packet[k]===f[k]),valid=identity&&Array.isArray(packet.events)&&['available','partial'].includes(packet.status),complete=!!(valid&&packet.status==='available');
  const actors=new Map([...(f.masterData?.actors??[]),...(packet?.actors??[])].map(a=>[a.id,a])),roster=new Map((f.players??[]).map(p=>[p.actorID,p])),labels=new Map([...(f.masterData?.abilities??[]),...(packet?.abilities??[])].map(a=>[a.gameID,a.name]));
  const name=id=>canonical(names[id]?.en??labels.get(id)),cls=p=>p.className??actors.get(p.actorID)?.subType,who=id=>roster.get(id)?.name??actors.get(id)?.name??'#'+id,boss=id=>actors.get(id)?.type==='NPC'&&(actors.get(id)?.subType==='Boss'||actors.get(id)?.name===f.name);
  const events=valid?packet.events.filter(e=>Number.isFinite(e[0])&&e[0]>=0&&e[0]<=f.durationMs):[],bossIDs=new Set(events.flatMap(e=>[e[2],e[3]].filter(boss))),tanks=(f.players??[]).filter(tank),unknownClasses=(f.players??[]).some(p=>!['Warrior','Rogue','Druid','Hunter','Warlock','Paladin','Priest','Mage','Shaman'].includes(cls(p)))||!roster.size;
  const rows=definitions.map(d=>{
   if(d.groundTotem)return windfury(d,{packet,f,valid,complete,actors,roster,events,cls,unknownClasses});
   const classes=new Set(d.variants.flatMap(v=>v.classes)),providers=(f.players??[]).filter(p=>classes.has(cls(p))),targets=d.tanks?tanks.map(p=>p.actorID):[...bossIDs],observations=[];
   const match=id=>d.variants.find(v=>v.ids.includes(id)||!d.tanks&&v.names.includes(name(id))),add=(abilityID,sourceID,targetID,time,type,stacks,evidence,instance)=>observations.push({abilityID,sourceID,targetID,time,type,stacks:stacks??null,evidence,instance,variant:d.variants.indexOf(match(abilityID))});
   if(valid)for(const a of packet.initialAuras??[])if(targets.includes(a.actorID)&&match(a.abilityID))add(a.abilityID,a.sourceID,a.actorID,0,'initial',a.stacks,'aura');
   for(const e of events){const v=match(e[4]);if(!v)continue;
    const source=roster.get(e[2]),external=actors.get(e[2]),provider=source?v.classes.includes(cls(source)):external?.type==='Player'&&v.classes.includes(external.subType);
    if(d.tanks){
     if(targets.includes(e[3])&&provider&&['applybuff','refreshbuff','removebuff','applybuffstack','removebuffstack'].includes(e[1]))add(e[4],e[2],e[3],e[0],e[1],e[7],'aura',e[11]);
     // Reflected Thorns damage is sourced from the tank, not its Druid caster.
     if(targets.includes(e[2])&&boss(e[3])&&e[1]==='damage'&&e[5]>0)add(e[4],null,e[2],e[0],e[1],null,'reflection',e[10]);
    }else if(provider&&boss(e[3])&&(['applydebuff','refreshdebuff','removedebuff','applydebuffstack','removedebuffstack'].includes(e[1])||d.id==='serpent'&&e[1]==='damage'&&e[8]===1&&e[5]>0))add(e[4],e[2],e[3],e[0],e[1],e[7],e[1]==='damage'?'tick':'aura',e[11]);
   }
   const seen=new Set(observations.map(o=>o.targetID));let status=seen.size?(seen.size<targets.length?'partial':'present'):!providers.length&&!unknownClasses?'unavailable':!complete||!targets.length||!providers.length&&unknownClasses?'unknown':'missing';
   const maxStacks=d.id==='armor'?Math.max(0,...observations.filter(o=>canonical(names[o.abilityID]?.en??labels.get(o.abilityID))==='sunder armor'||d.variants[0].ids.includes(o.abilityID)).map(o=>Number.isInteger(o.stacks)&&o.stacks>0?o.stacks:1)):null;
   const targetRows=targets.map(id=>({actorID:id,name:who(id),observed:seen.has(id),uptime:valid?uptime(observations,id,events,f.durationMs,complete,d.id==='serpent'):null})),measured=targetRows.map(t=>t.uptime);
   const total=measured.length&&measured.every(u=>u?.percent!=null)?{activeMs:measured.reduce((n,u)=>n+u.activeMs,0),durationMs:f.durationMs*measured.length,percent:measured.reduce((n,u)=>n+u.percent,0)/measured.length,exact:measured.every(u=>u.exact)}:null;
   return {...d,status,complete,uptime:total,providers:providers.map(p=>({actorID:p.actorID,name:p.name,className:cls(p)})),targets:targetRows,seen:seen.size,observations,sources:[...new Set(observations.map(o=>o.sourceID).filter(Number.isFinite))].map(id=>({actorID:id,name:who(id)})),maxStacks};
  });
  const warlocks=(f.players??[]).filter(p=>cls(p)==='Warlock');if(complete&&!unknownClasses&&warlocks.length===1){const curses=rows.filter(r=>['elements','recklessness'].includes(r.id));for(const r of curses){r.limitedCurses=true;if(r.status==='missing'&&curses.some(c=>c!==r&&c.seen))r.status='conditional';}}
  return {complete,valid:!!valid,rows};
 }
 // Windfury damage procs are not aura durations. Prefer recorded recipient auras;
 // otherwise measure summoned totems, stopping at air-slot replacement/recall,
 // the particular totem's death, its five-minute expiry or the packet boundary.
 function windfury(d,{packet,f,valid,complete,actors,roster,events,cls,unknownClasses}){
  const auraIDs=new Set([8515,10609,10612]),procIDs=new Set([8516,10608,10610]),summonIDs=new Set(d.variants[0].ids);
  const airIDs=new Set([6495,8177,8835,10627,10628,25359,15107,15111,15112,25908,3738]);
  const recallIDs=new Set([36936,39104,1323420]); // 437009 relocates totems; it does not recall them.
  const providers=(f.players??[]).filter(p=>cls(p)==='Shaman'),observations=[],intervals=[],streams=new Map(),sources=new Set();
  const shaman=id=>(roster.has(id)||actors.get(id)?.type==='Player')&&cls(roster.get(id)??{actorID:id})==='Shaman',player=id=>roster.has(id),observe=(abilityID,sourceID,targetID,time,type,evidence,instance)=>observations.push({abilityID,sourceID,targetID,time,type,evidence,instance,variant:0});
  if(valid)for(const a of packet.initialAuras??[])if(player(a.actorID)&&auraIDs.has(a.abilityID))observe(a.abilityID,a.sourceID,a.actorID,0,'initial','aura');
  for(const e of events){
   const source=actors.get(e[2]),buffSource=shaman(e[2])||source?.type==='Pet'&&/^(?:zzOLD)?Windfury Totem(?: III| II| I)?$/i.test(source.name??'');
   if(auraIDs.has(e[4])&&player(e[3])&&buffSource&&['applybuff','refreshbuff','removebuff'].includes(e[1]))observe(e[4],e[2],e[3],e[0],e[1],'aura');
   if(procIDs.has(e[4])&&player(e[2])&&['damage','miss'].includes(e[1]))observe(e[4],null,e[2],e[0],e[1],'proc');
  }
  const end=complete?f.durationMs:Math.min(f.durationMs,events.reduce((n,e)=>Math.max(n,e[0]),0));
  const close=(s,time)=>{if(s)intervals.push([s.start,Math.min(time,s.expires,end)]);};
  for(const e of [...events].sort((a,b)=>a[0]-b[0])){
   if(e[1]==='death')for(const [id,s] of streams)if(s.pet===e[3]&&(e[11]==null||s.instance===e[11])){close(s,e[0]);streams.delete(id);}
   if(!shaman(e[2])||!['cast','summon'].includes(e[1]))continue;
   const starts=summonIDs.has(e[4]);
   if(starts&&e[1]==='cast'&&events.some(x=>x[1]==='summon'&&x[2]===e[2]&&x[4]===e[4]&&x[0]>=e[0]&&x[0]<=e[0]+1000))continue;
   if(starts){close(streams.get(e[2]),e[0]);streams.set(e[2],{start:e[0],expires:e[0]+300000,pet:e[1]==='summon'?e[3]:null,instance:e[11]??0});sources.add(e[2]);observe(e[4],e[2],e[2],e[0],e[1],'summon');}
   else if(airIDs.has(e[4])||recallIDs.has(e[4])){close(streams.get(e[2]),e[0]);streams.delete(e[2]);}
  }
  for(const s of streams.values())close(s,end);
  const auras=observations.filter(o=>o.evidence==='aura'),auraTargets=[...new Set(auras.map(o=>o.targetID))];
  const targets=auraTargets.map(id=>({actorID:id,name:roster.get(id).name,observed:true,uptime:uptime(auras,id,events,f.durationMs,complete,false)}));
  const union=merge([...intervals,...targets.flatMap(t=>t.uptime.intervals)]),activeMs=union.reduce((n,[a,b])=>n+b-a,0),seen=observations.length>0;
  // A totem placed during combat does not establish whether one was up before it.
  // Likewise, procs cannot fill gaps or prove the effect was absent between them.
  const auraExact=auras.length>0&&!intervals.length&&targets.every(t=>t.uptime.exact)&&!observations.some(o=>o.evidence==='proc'&&!union.some(([a,b])=>o.time>=a&&o.time<=b));
  const measured=valid&&f.durationMs>0&&(union.length||auras.length)?{activeMs,durationMs:f.durationMs,percent:activeMs/f.durationMs*100,exact:complete&&(activeMs===f.durationMs||auraExact)}:null;
  const status=seen?'present':!providers.length&&!unknownClasses?'unavailable':'unknown';
  return {...d,status,complete,uptime:measured,providers:providers.map(p=>({actorID:p.actorID,name:p.name,className:cls(p)})),targets,seen:targets.length,observations,sources:[...sources].map(id=>({actorID:id,name:roster.get(id)?.name??actors.get(id)?.name})),maxStacks:null,procCount:observations.filter(o=>o.evidence==='proc').length};
 }
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),tr=(ru,en)=>globalThis.I18n?.language==='en'?en:ru,stamp=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
 const percentage=u=>u?.percent!=null&&(u.exact||u.activeMs>0)?(u.exact?'':'≥ ')+u.percent.toLocaleString(globalThis.I18n?.language==='en'?'en-US':'ru-RU',{maximumFractionDigits:1})+'%':'—';
 const timing=u=>u?.percent==null?tr('Нет данных','Unknown'):!u.exact&&!u.activeMs?tr('Длительность не установлена','Duration unknown'):(u.exact?'':tr('не менее ','at least '))+stamp(u.activeMs)+' / '+stamp(u.durationMs);
 function windfuryDetails(r){
  if(!r.groundTotem||!r.observations.length)return '';
  const placements=r.observations.filter(o=>o.evidence==='summon').sort((a,b)=>a.time-b.time),procs=r.observations.filter(o=>o.evidence==='proc').sort((a,b)=>a.time-b.time),bySource=new Map();
  for(const o of placements){if(!bySource.has(o.sourceID))bySource.set(o.sourceID,[]);bySource.get(o.sourceID).push(o.time);}
  const who=id=>r.providers.find(p=>p.actorID===id)?.name??r.sources.find(p=>p.actorID===id)?.name??'#'+id;
  return '<p><strong>'+esc(tr('Записанные установки в бою: ','Recorded placements in combat: '))+placements.length+'</strong></p>'+
   [...bySource].map(([id,times])=>'<p>'+esc(who(id))+' · '+times.map(stamp).join(', ')+'</p>').join('')+
   (!placements.length?'<p>'+esc(tr('Каст установки внутри боя не записан. Тотем мог быть поставлен до пула.','No placement cast was recorded during combat. The totem may have been placed before the pull.'))+'</p>':'')+
   '<p>'+esc(tr('Одна установка действует до 5 минут, если тотем не уничтожен, не отозван и не заменён другим воздушным тотемом.','One placement lasts up to 5 minutes unless the totem is destroyed, recalled or replaced by another air totem.'))+'</p>'+
   (procs.length?'<p>'+esc(tr('Срабатывания: ','Procs: '))+procs.length+' · '+esc(tr('первое ','first '))+stamp(procs[0].time)+' · '+esc(tr('последнее ','last '))+stamp(procs.at(-1).time)+'</p>':'');
 }
 function html(data,f){
  const status={present:tr('Есть','Observed'),partial:tr('Частично','Partial'),missing:tr('Не замечен','Not observed'),unavailable:tr('Нет класса','No provider'),unknown:tr('Нет данных','Unknown'),conditional:tr('Выбор проклятия','Curse choice')},symbols={present:'✓',partial:'✓',missing:'—',unavailable:tr('Н/П','N/A'),unknown:'?',conditional:'↔'};
  return '<h3>'+tr('Рейдовые эффекты','Raid effects')+'</h3><div class="raid-effect-row">'+data.rows.map(r=>{
   const label=tr(r.ru,r.en),coverage=!r.groundTotem&&r.targets.length>1?r.seen+'/'+r.targets.length:'',measured=!['unavailable','unknown'].includes(r.status)?percentage(r.uptime):'—',stateLabel=r.groundTotem&&r.status==='present'?(r.uptime?tr('По интервалам','From intervals'):tr('Аптайм неизвестен','Uptime unknown')):status[r.status],hint=label+' · '+stateLabel+(coverage?' · '+coverage:'')+' · '+tr('Аптайм: ','Uptime: ')+measured;
   const note=r.limitedCurses?tr('В составе один варлок: на одной цели он может поддерживать одно проклятие. Выбор зависит от назначения.','One Warlock can maintain one curse per target. The choice depends on assignments.'):r.id==='demoralizing'?tr('Рёв друида требует формы медведя. Подходящий класс не означает назначенного ответственного.','Druid Roar requires Bear Form. A compatible class does not identify an assigned provider.'):r.optional?tr('Показано наличие эффекта, а не обязательное требование к ротации ханта.','This shows observed use, not a mandatory Hunter rotation requirement.'):'',link=/^[a-zA-Z0-9]+$/.test(f.reportCode??'')?'https://forever.warcraftlogs.com/reports/'+f.reportCode+'#fight='+Number(f.id)+'&type='+(r.tanks||r.groundTotem?'buffs':'debuffs')+'&ability='+Number(r.groundTotem?10612:r.observations[0]?.abilityID??r.spellID):null;
   const tankSummary=r.tanks&&r.targets.length?`<span class="raid-effect-tanks">${r.targets.map(t=>
    `<span class="raid-effect-tank"><span>${esc(t.name)}</span><strong>${esc(percentage(t.uptime))}</strong></span>`).join('')}</span>`:'';
   return `<details class="raid-effect ${r.status}"><summary title="${esc(hint)}" aria-label="${esc(hint)}"><span class="raid-effect-icon"><img src="https://wow.zamimg.com/images/wow/icons/large/${r.icon}.jpg" width="36" height="36" alt="${esc(label)}"><b>${symbols[r.status]}</b></span><span class="raid-effect-name">${esc(label)}</span>${tankSummary||`<strong class="raid-effect-uptime">${esc(measured)}</strong>`}<small>${esc(stateLabel)}${coverage?' · '+coverage:''}</small></summary><div class="raid-effect-info"><strong>${esc(label)}</strong><p>${esc(tr('Аптайм — доля полной длительности боя. Пересечения источников считаются один раз.','Uptime is a share of the full fight duration. Overlapping sources count once.'))}${!r.tanks&&!r.groundTotem&&r.targets.length>1?' '+esc(tr('На иконке — среднее по целям.','The icon shows the average across targets.')):''}</p>${r.groundTotem?'<p>'+esc(tr('Записанное время жизни тотема или действия его бафа хотя бы на одном игроке. Не означает, что весь рейд был в радиусе. Срабатывания атак не продлевают аптайм.','Recorded totem lifetime or its buff on at least one player. This does not mean the whole raid was in range. Attack procs do not extend uptime.'))+'</p>':''}${windfuryDetails(r)}${r.groundTotem&&!r.uptime&&r.observations.length?'<p>'+esc(tr('Windfury замечен, но начало и конец действия не записаны: процент определить нельзя.','Windfury was observed, but its start and end were not recorded: uptime cannot be determined.'))+'</p>':''}${r.uptime&&!r.uptime.exact?'<p>'+esc(r.groundTotem?tr('≥ — подтверждённый минимум: предпулл-тотем или часть интервалов не записаны.','≥ is a confirmed minimum: a prepull totem or some intervals were not recorded.'):tr('≥ — подтверждённый минимум: начало эффекта не записано, есть только попадания или пакет событий неполон.','≥ is a confirmed minimum: the start is unrecorded, only hits are available, or events are incomplete.'))+'</p>':''}<p>${esc(tr('Могут обеспечить: ','Potential providers: '))}${r.providers.map(p=>esc(p.name)).join(', ')||esc(tr('в составе не найдены','none found in roster'))}</p>${r.sources.length?'<p>'+esc(tr('Записанные источники: ','Observed sources: '))+r.sources.map(p=>esc(p.name)).join(', ')+'</p>':''}${r.status==='unknown'?'<p>'+esc(r.groundTotem?tr('Нет записанных интервалов Windfury. Предпулл-тотем мог не попасть в события, поэтому отсутствие эффекта не установлено.','No Windfury intervals were recorded. A prepull totem may be missing from events, so absence is not established.'):tr('События неполные либо цели/танки не определены. Отсутствие эффекта не установлено.','Events are incomplete or targets/tanks are unidentified. Absence is not established.'))+'</p>':''}${r.targets.map(t=>'<div class="raid-effect-target"><strong>'+esc(t.name)+'</strong><span>'+esc(percentage(t.uptime))+' · '+esc(timing(t.uptime))+'</span></div>').join('')}${r.maxStacks?'<p>'+esc(tr('Раскол брони: максимум записанных стаков — ','Sunder Armor: maximum observed stacks — '))+r.maxStacks+'</p>':''}${note?'<p>'+esc(note)+'</p>':''}${!r.groundTotem&&r.observations.length?'<p>'+esc(tr('Первое свидетельство: ','First evidence: '))+stamp(Math.min(...r.observations.map(o=>o.time)))+'</p>':''}${link?'<a href="'+esc(link)+'" target="_blank" rel="noopener">'+tr('Эффект в логе ↗','Effect in log ↗')+'</a>':''}<p><a href="https://www.wowhead.com/forever/${globalThis.I18n?.language==='ru'?'ru/':''}spell=${r.spellID}" target="_blank" rel="noopener">Wowhead ↗</a></p></div></details>`;
  }).join('')+'</div>';
 }
 const mounted=new Set(),positionedRoots=new WeakSet();globalThis.document?.addEventListener('languagechange',()=>{for(const entry of mounted){if(entry.root.isConnected===false)mounted.delete(entry);else entry.render();}});
 function mount(root,f,report){if(!root)return;for(const entry of mounted)if(entry.root===root||entry.root.isConnected===false)mounted.delete(entry);root.setAttribute('data-i18n-skip','');let packet=null,failed=false;
  if(root.addEventListener&&!positionedRoots.has(root)){positionedRoots.add(root);root.addEventListener('toggle',event=>{
   const detail=event.target,info=detail.querySelector?.('.raid-effect-info');if(!detail.open||!info||getComputedStyle(info).position==='fixed')return;
   const bounds=root.getBoundingClientRect(),anchor=detail.getBoundingClientRect(),width=info.getBoundingClientRect().width;
   info.style.left=Math.max(bounds.left,Math.min(anchor.left,bounds.right-width))-anchor.left+'px';info.style.right='auto';
  },true);}
  const render=()=>{if(root.isConnected===false)return;root.innerHTML=html(model(packet,{...f,masterData:report?.masterData??f.masterData}),f)+(failed?'<p class="description">'+tr('События эффектов не удалось загрузить.','Could not load effect events.')+'</p>':'');};mounted.add({root,render});render();
  if(f.timeline?.file&&globalThis.BattleTimeline)BattleTimeline.load(f).then(p=>{packet=p;render();}).catch(()=>{failed=true;render();});
 }
 return {definitions,model,html,mount,tank,playerSupport};
})();
if(typeof module!=='undefined')module.exports=globalThis.RaidEffects;
