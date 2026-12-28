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
  {id:'serpent',ru:'Укус змеи',en:'Serpent Sting',spellID:13555,icon:'ability_hunter_quickshot',optional:true,variants:[variant(['serpent sting'],['Hunter'],[1978,13549,13550,13551,13552,13553,13554,13555,25295])]}
 ];
 const canonical=s=>String(s??'').replace(/\s*\(Rank \d+\)$/i,'').replace(/\s*\(Feral\)$/i,'').trim().toLowerCase();
 const tank=p=>p.role==='tank'||p.role==='Tank'||['Warrior:Protection','Paladin:Protection','Druid:Guardian'].includes(p.className+':'+p.specName);
 function model(packet,f,names={}){
  const identity=packet&&(!packet.reportCode||!f.reportCode||packet.reportCode===f.reportCode)&&(packet.fightID===undefined||packet.fightID===f.id)&&(packet.endTime===undefined||f.endTime===undefined||packet.endTime===f.endTime),valid=identity&&Array.isArray(packet.events)&&['available','partial'].includes(packet.status),complete=!!(valid&&packet.status==='available');
  const actors=new Map([...(f.masterData?.actors??[]),...(packet?.actors??[])].map(a=>[a.id,a])),roster=new Map((f.players??[]).map(p=>[p.actorID,p])),labels=new Map([...(f.masterData?.abilities??[]),...(packet?.abilities??[])].map(a=>[a.gameID,a.name]));
  const name=id=>canonical(names[id]?.en??labels.get(id)),cls=p=>p.className??actors.get(p.actorID)?.subType,who=id=>roster.get(id)?.name??actors.get(id)?.name??'#'+id,boss=id=>actors.get(id)?.type==='NPC'&&(actors.get(id)?.subType==='Boss'||actors.get(id)?.name===f.name);
  const events=valid?packet.events.filter(e=>Number.isFinite(e[0])&&e[0]>=0&&e[0]<=f.durationMs):[],bossIDs=new Set(events.flatMap(e=>[e[2],e[3]].filter(boss))),tanks=(f.players??[]).filter(tank),unknownClasses=(f.players??[]).some(p=>!['Warrior','Rogue','Druid','Hunter','Warlock','Paladin','Priest','Mage','Shaman'].includes(cls(p)))||!roster.size;
  const rows=definitions.map(d=>{
   const classes=new Set(d.variants.flatMap(v=>v.classes)),providers=(f.players??[]).filter(p=>classes.has(cls(p))),targets=d.tanks?tanks.map(p=>p.actorID):[...bossIDs],observations=[];
   const match=id=>d.variants.find(v=>v.ids.includes(id)||!d.tanks&&v.names.includes(name(id))),add=(abilityID,sourceID,targetID,time,type,stacks,evidence)=>observations.push({abilityID,sourceID,targetID,time,type,stacks:stacks??null,evidence});
   if(valid&&d.tanks)for(const a of packet.initialAuras??[])if(targets.includes(a.actorID)&&match(a.abilityID))add(a.abilityID,a.sourceID,a.actorID,0,'initial',a.stacks,'aura');
   for(const e of events){const v=match(e[4]);if(!v)continue;
    const source=roster.get(e[2]),external=actors.get(e[2]),provider=source?v.classes.includes(cls(source)):external?.type==='Player'&&v.classes.includes(external.subType);
    if(d.tanks){
     if(targets.includes(e[3])&&provider&&['applybuff','refreshbuff','removebuff'].includes(e[1]))add(e[4],e[2],e[3],e[0],e[1],e[7],'aura');
     // Reflected Thorns damage is sourced from the tank, not its Druid caster.
     if(targets.includes(e[2])&&boss(e[3])&&e[1]==='damage'&&e[5]>0)add(e[4],null,e[2],e[0],e[1],null,'reflection');
    }else if(provider&&boss(e[3])&&(['applydebuff','refreshdebuff','removedebuff','applydebuffstack','removedebuffstack'].includes(e[1])||d.id==='serpent'&&e[1]==='damage'&&e[8]===1&&e[5]>0))add(e[4],e[2],e[3],e[0],e[1],e[7],'aura');
   }
   const seen=new Set(observations.map(o=>o.targetID));let status=seen.size?(seen.size<targets.length?'partial':'present'):!providers.length&&!unknownClasses?'unavailable':!complete||!targets.length||!providers.length&&unknownClasses?'unknown':'missing';
   const maxStacks=d.id==='armor'?Math.max(0,...observations.filter(o=>canonical(names[o.abilityID]?.en??labels.get(o.abilityID))==='sunder armor'||d.variants[0].ids.includes(o.abilityID)).map(o=>Number.isInteger(o.stacks)&&o.stacks>0?o.stacks:1)):null;
   return {...d,status,complete,providers:providers.map(p=>({actorID:p.actorID,name:p.name,className:cls(p)})),targets:targets.map(id=>({actorID:id,name:who(id),observed:seen.has(id)})),seen:seen.size,observations,sources:[...new Set(observations.map(o=>o.sourceID).filter(Number.isFinite))].map(id=>({actorID:id,name:who(id)})),maxStacks};
  });
  const warlocks=(f.players??[]).filter(p=>cls(p)==='Warlock');if(complete&&!unknownClasses&&warlocks.length===1){const curses=rows.filter(r=>['elements','recklessness'].includes(r.id));for(const r of curses){r.limitedCurses=true;if(r.status==='missing'&&curses.some(c=>c!==r&&c.seen))r.status='conditional';}}
  return {complete,valid:!!valid,rows};
 }
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),tr=(ru,en)=>globalThis.I18n?.language==='en'?en:ru,stamp=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
 function html(data,f){
  const status={present:tr('Есть','Observed'),partial:tr('Частично','Partial'),missing:tr('Не замечен','Not observed'),unavailable:tr('Нет класса','No provider'),unknown:tr('Нет данных','Unknown'),conditional:tr('Выбор проклятия','Curse choice')},symbols={present:'✓',partial:'✓',missing:'—',unavailable:tr('Н/П','N/A'),unknown:'?',conditional:'↔'};
  return '<h3>'+tr('Рейдовые эффекты','Raid effects')+'</h3><div class="raid-effect-row">'+data.rows.map(r=>{
   const label=tr(r.ru,r.en),coverage=r.targets.length>1?r.seen+'/'+r.targets.length:'',hint=label+' · '+status[r.status]+(coverage?' · '+coverage:'');
   const note=r.limitedCurses?tr('В составе один варлок: на одной цели он может поддерживать одно проклятие. Выбор зависит от назначения.','One Warlock can maintain one curse per target. The choice depends on assignments.'):r.id==='demoralizing'?tr('Рёв друида требует формы медведя. Подходящий класс не означает назначенного ответственного.','Druid Roar requires Bear Form. A compatible class does not identify an assigned provider.'):r.optional?tr('Показано наличие эффекта, а не обязательное требование к ротации ханта.','This shows observed use, not a mandatory Hunter rotation requirement.'):'',link=/^[a-zA-Z0-9]+$/.test(f.reportCode??'')?'https://forever.warcraftlogs.com/reports/'+f.reportCode+'#fight='+Number(f.id)+'&type='+(r.tanks?'buffs':'debuffs')+'&ability='+Number(r.observations[0]?.abilityID??r.spellID):null;
   return `<details class="raid-effect ${r.status}"><summary title="${esc(hint)}" aria-label="${esc(hint)}"><span class="raid-effect-icon"><img src="https://wow.zamimg.com/images/wow/icons/large/${r.icon}.jpg" width="36" height="36" alt="${esc(label)}"><b>${symbols[r.status]}</b></span><span>${esc(label)}</span><small>${esc(status[r.status])}${coverage?' · '+coverage:''}</small></summary><div class="raid-effect-info"><strong>${esc(label)}</strong><p>${esc(tr('Наличие хотя бы в части боя; это не аптайм.','Observed during at least part of the fight; this is not uptime.'))}</p><p>${esc(tr('Могут обеспечить: ','Potential providers: '))}${r.providers.map(p=>esc(p.name)).join(', ')||esc(tr('в составе не найдены','none found in roster'))}</p>${r.sources.length?'<p>'+esc(tr('Записанные источники: ','Observed sources: '))+r.sources.map(p=>esc(p.name)).join(', ')+'</p>':''}${r.status==='unknown'?'<p>'+esc(tr('События неполные либо цели/танки не определены. Отсутствие эффекта не установлено.','Events are incomplete or targets/tanks are unidentified. Absence is not established.'))+'</p>':''}${r.targets.map(t=>'<p>'+esc(t.name)+' · '+esc(t.observed?status.present:data.complete?status.missing:status.unknown)+'</p>').join('')}${r.maxStacks?'<p>'+esc(tr('Раскол брони: максимум записанных стаков — ','Sunder Armor: maximum observed stacks — '))+r.maxStacks+'</p>':''}${note?'<p>'+esc(note)+'</p>':''}${r.observations.length?'<p>'+esc(tr('Первое свидетельство: ','First evidence: '))+stamp(Math.min(...r.observations.map(o=>o.time)))+'</p>':''}${link?'<a href="'+esc(link)+'" target="_blank" rel="noopener">'+tr('Эффект в логе ↗','Effect in log ↗')+'</a>':''}<p><a href="https://www.wowhead.com/forever/${globalThis.I18n?.language==='ru'?'ru/':''}spell=${r.spellID}" target="_blank" rel="noopener">Wowhead ↗</a></p></div></details>`;
  }).join('')+'</div>';
 }
 const mounted=new Set();globalThis.document?.addEventListener('languagechange',()=>{for(const entry of mounted){if(entry.root.isConnected===false)mounted.delete(entry);else entry.render();}});
 function mount(root,f,report){if(!root)return;for(const entry of mounted)if(entry.root===root||entry.root.isConnected===false)mounted.delete(entry);root.setAttribute('data-i18n-skip','');let packet=null,failed=false;
  const render=()=>{if(root.isConnected===false)return;root.innerHTML=html(model(packet,{...f,masterData:report?.masterData??f.masterData}),f)+(failed?'<p class="description">'+tr('События эффектов не удалось загрузить.','Could not load effect events.')+'</p>':'');};mounted.add({root,render});render();
  if(f.timeline?.file&&globalThis.BattleTimeline)BattleTimeline.load(f).then(p=>{packet=p;render();}).catch(()=>{failed=true;render();});
 }
 return {definitions,model,html,mount,tank};
})();
if(typeof module!=='undefined')module.exports=globalThis.RaidEffects;
