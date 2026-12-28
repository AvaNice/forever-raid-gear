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
 function withFightConsumables(p,packet){
  if(!packet?.events||!Number.isInteger(p.actorID))return p;
  const saved=p.consumables;
  const effects=new Map((saved?.effects??[]).map(effect=>[Number(effect.spellID),effect]));
  const candidates=new Map();
  for(const item of globalThis.RaidConsumables?.items??[])for(const spellID of item.spellIDs){
   if(!candidates.has(spellID))candidates.set(spellID,[]);
   candidates.get(spellID).push(item);
  }
  const abilities=new Map((packet.abilities??[]).map(ability=>[ability.gameID,ability]));
  const counts=new Map(),atPull=new Set(),buffs=new Set();
  const known=id=>effects.has(id)||candidates.has(id);
  for(const aura of packet.initialAuras??[]){
   if(aura.actorID===p.actorID&&known(aura.abilityID))atPull.add(aura.abilityID);
  }
  for(const [time,type,source,target,spellID] of packet.events){
   if(time<0||!known(spellID))continue;
   if(type==='cast'&&source===p.actorID)counts.set(spellID,(counts.get(spellID)??0)+1);
   if(target===p.actorID&&['applybuff','refreshbuff','removebuff'].includes(type))buffs.add(spellID);
  }
  let changed=false;
  for(const spellID of new Set([...counts.keys(),...atPull,...buffs])){
   const effect=effects.get(spellID);
   const casts=Math.max(counts.get(spellID)??0,effect?.casts??0);
   const activeAtStart=!!effect?.activeAtStart||atPull.has(spellID);
   const observedBuff=!!effect?.observedBuff||activeAtStart||buffs.has(spellID);
   if(effect&&casts===(effect.casts??0)&&activeAtStart===!!effect.activeAtStart&&observedBuff===!!effect.observedBuff)continue;
   const items=candidates.get(spellID)??[],item=items[0],ability=abilities.get(spellID);
   const base=effect??{spellID,category:item.category,itemID:items.length===1?item.itemID:null,
    name:items.length===1?item.name:ability?.name??item.name,
    iconURL:item.icon?'https://wow.zamimg.com/images/wow/icons/large/'+item.icon+'.jpg':null};
   effects.set(spellID,{...base,casts,activeAtStart,observedBuff});
   changed=true;
  }
  const castsAvailable=saved?.castsAvailable===true||packet.status==='available';
  changed||=saved?.status==='available'&&castsAvailable!==!!saved.castsAvailable;
  return changed?{...p,consumables:{...saved,status:'available',buffsAvailable:saved?.buffsAvailable??(saved?.status==='available'),castsAvailable,effects:[...effects.values()]}}:p;
 }
 function playerConsumableLink(item,content,attrs=''){
  const tooltips=globalThis.ItemTooltips;
  if(!tooltips)return itemLink(item,content,attrs);
  const catalog=globalThis.RaidConsumables;
  const entry=catalog?.items.find(record=>record.itemID===Number(item.itemID));
  const spellIDs=catalog?.tooltipSpellsByItem?.[item.itemID]??entry?.spellIDs??[];
  const description=[...spellIDs,item.spellID].map(id=>catalog?.tooltipBySpell?.[id]).find(Boolean);
  const key='consumable-'+(item.itemID?'item-'+item.itemID:item.spellID?'spell-'+item.spellID:item.name);
  tooltips.register({[key]:{kind:'consumable',name:item.name,description,requiredLevel:entry?.requiredLevel}});
  const focusable=globalThis.ItemLinks?.url(item)?'':' tabindex="0"';
  return itemLink(item,content,attrs+' data-tooltip-item="'+esc(key)+'"'+focusable);
 }
 function consumableIcon(item){
  const url=item.iconURL??(item.icon?'https://wow.zamimg.com/images/wow/icons/large/'+item.icon+'.jpg':'');
  const image=/^https:\/\/wow\.zamimg\.com\/images\/wow\/icons\/large\/[a-zA-Z0-9_]+\.jpg$/.test(url)?
   '<img src="'+esc(url)+'" alt="" decoding="async" loading="lazy">':'✦';
  return '<span class="item-icon" aria-hidden="true">'+image+'</span>';
 }
 function consumableUpgrades(p,effects){
  const catalog=globalThis.RaidConsumables;
  const upgrades=new Map();
  if(!catalog)return upgrades;
  const items=new Map(catalog.items.map(item=>[item.itemID,item]));
  const logged=effects.map(effect=>items.get(effect.itemID)).filter(Boolean);
  const spec=catalog.specs[p.className]?.[String(p.specName??'').replace(/\s/g,'')];
  for(const choice of Object.values(catalog.choices)){
   const preferred=items.get(choice.preferred);
   if(!preferred||(p.level>0&&preferred.requiredLevel>p.level))continue;
   for(const id of [...(choice.lower??[]),...(choice.equalLower??[]).flat()]){
    const item=items.get(id);
    if(!item||id===preferred.itemID)continue;
    const overlaps=preferred.groups.some(group=>!item.groups.includes(group)&&
     logged.some(other=>other.itemID!==id&&other.groups.includes(group)));
    const sharedGain=Object.entries(item.effects??{}).some(([stat,value])=>typeof value==='number'&&
     Number.isFinite(preferred.effects?.[stat])&&preferred.effects[stat]>value);
    if(!overlaps||sharedGain)upgrades.set(id,preferred);
   }
  }
  for(const key of spec?.extras??[]){
   const choice=catalog.choices[key];
   const preferred=items.get(choice?.preferred);
   if(!preferred||(p.level>0&&preferred.requiredLevel>p.level)||logged.some(item=>item.itemID===preferred.itemID))continue;
   for(const id of choice.preferredOver??[])upgrades.set(id,preferred);
  }
  return upgrades;
 }
 function strongerOption(effect,upgrades){
  if(effect.itemID)return upgrades.get(effect.itemID);
  const candidates=effect.candidates??[],common=upgrades.get(candidates[0]?.id);
  return common&&candidates.every(candidate=>upgrades.get(candidate.id)===common)?common:null;
 }
 function consumableReview(p,{zoneID,packet}={}){
  const catalog=globalThis.RaidConsumables;
  const spec=catalog?.specs[p.className]?.[String(p.specName??'').replace(/\s/g,'')];
  if(!spec||p.consumables?.status!=='available')return null;
  const tank=p.role==='tank'&&spec.tankProfile;
  const profile=catalog.profiles[tank?spec.tankProfile:spec.profile];
  const roleLabel={tank:'Танк',healer:'Лекарь',damage:'Боец'}[tank?'tank':spec.role];
  const specLabel=p.specName.replace(/([a-z])([A-Z])/g,'$1 $2');
  const naturalRaid=catalog.rules.naturalFlaskRaidIds.includes(Number(zoneID));
  const items=new Map(catalog.items.map(item=>[item.itemID,item]));
  const spells=new Map();
  for(const item of items.values())for(const id of item.spellIDs){
   if(!spells.has(id))spells.set(id,[]);
   spells.get(id).push(item);
  }
  const effects=[...(p.consumables.effects??[]),...weaponCoatingsFromGear(p)];
  const covered=new Set(),used=new Set();
  for(const effect of effects){
   if(!effect.observedBuff&&!effect.activeAtStart&&!(effect.casts>0))continue;
   const matches=effect.itemID?[items.get(effect.itemID)]:spells.get(Number(effect.spellID))??[];
   for(const group of matches[0]?.groups??[]){
    if(matches.every(item=>item?.groups.includes(group)))covered.add(group);
   }
   if(effect.category==='flask')covered.add('flask');
   if(effect.category==='food'&&effect.name?.toLowerCase()==='well fed')covered.add('wellFed');
   if(effect.category==='weapon')covered.add('weaponCoating');
   if(effect.casts>0){
    if(effect.category==='potion')used.add('potion');
    for(const category of ['potion','regen'])if(matches.length&&matches.every(item=>item?.category===category))used.add(category);
   }
  }
  const pullAuras=new Set((packet?.initialAuras??[]).filter(aura=>aura.actorID===p.actorID).map(aura=>aura.abilityID));
  const abilityNames=new Set((packet?.abilities??[]).filter(ability=>pullAuras.has(ability.gameID)).map(ability=>ability.name?.replace(/ \(Rank \d+\)$/i,'')));
  const raidStats=new Set(Object.entries(catalog.rules.statOverrides).filter(([,names])=>names.some(name=>abilityNames.has(name))).map(([group])=>group));
  const choices=key=>{
   const choice=catalog.choices[key];
   return [...new Set([...(naturalRaid?choice.inNaturalRaids??[]:[]),choice.preferred,...(choice.equal??[]),...(choice.lower??[]),...(choice.situational??[])])]
    .map(id=>items.get(id)).filter(item=>item&&!(p.level>0&&item.requiredLevel>p.level)&&(naturalRaid||!item.effects?.naturalRaid));
  };
  const extras=[...new Set([...(spec.extras??[]),...profile.extras,'alcohol','healthstone'])];
  const prepKeys=extras.filter(key=>choices(key)[0]?.groups.some(group=>['wellFed','alcohol','blastedLands','chili','weaponCoating'].includes(group)));
  const prep=[],combat=[];
  if(p.consumables.buffsAvailable!==false){
   for(const key of [tank?profile.flask:spec.flask??profile.flask,...(spec.elixirs??[]),...profile.elixirs,...prepKeys]){
    const relevant=items.get(catalog.choices[key].preferred).groups;
    const item=choices(key).find(item=>item.groups.every(group=>!covered.has(group))&&item.groups.some(group=>relevant.includes(group)&&!raidStats.has(group)));
    if(!item)continue;
    prep.push(item);
    item.groups.forEach(group=>covered.add(group));
   }
  }
  if(p.consumables.castsAvailable===true){
   for(const category of ['potion','regen']){
    if(used.has(category))continue;
    const item=extras.filter(key=>catalog.rules.combatChoices[category].includes(key)).flatMap(choices)[0];
    if(item)combat.push(item);
   }
  }
  const upgrades=consumableUpgrades(p,effects);
  const better=effects.flatMap(effect=>{
   if(!effect.observedBuff&&!effect.activeAtStart&&!(effect.casts>0))return [];
   const item=strongerOption(effect,upgrades);
   return item?[{name:effect.name,item}]:[];
  });
  return {prep,combat,better,roleLabel,specLabel,incomplete:p.consumables.castsAvailable!==true||p.consumables.buffsAvailable===false};
 }
 function suggestionCards(entries){
  if(!entries.length)return '';
  return '<ul class="player-consume-missing">'+entries.map(({item,fights,replaces})=>
   '<li>'+playerConsumableLink(item,consumableIcon(item)+'<span>'+esc(item.name)+'</span>','class="player-consume-suggestion"')+
    (replaces?'<small class="player-consume-replacement">'+esc(replaces)+'</small>':'')+
    (fights===undefined?'':'<small class="player-consume-fight-count"><span>Бои:</span> '+fights+'</small>')+'</li>').join('')+'</ul>';
 }
 function missingConsumables(p,context){
  const review=consumableReview(p,context);
  if(!review)return '';
  const {prep,combat,roleLabel,specLabel,incomplete}=review;
  const line=(title,items)=>items.length?'<p><strong>'+title+'</strong></p>'+suggestionCards(items.map(item=>({item}))):'';
  const lines=line('Перед боем',prep)+line('Во время боя',combat);
  if(!lines&&!incomplete)return '';
  return '<div class="player-consume-hint"><h4>Рекомендуемые расходники, которых нет в логе</h4>'+
   '<p class="player-consume-context"><span>Рекомендации для</span> <span>'+roleLabel+'</span> · <span>'+esc(p.className)+'</span> · <span>'+esc(specLabel)+'</span></p>'+lines+
   (incomplete?'<p>Часть данных о расходниках недоступна.</p>':'')+'</div>';
 }
 function weaponCoatingsFromGear(p){
  const coatings=(globalThis.RaidConsumables?.items??[]).filter(item=>item.temporaryEnchantID);
  const found=[];
  for(const [slot,hand] of [['weapon','Правая рука'],['offhand','Левая рука']]){
   for(const gear of p.equipment?.[slot]??[])for(const enchant of gear.enchants??[]){
    if(enchant.kind!=='temporary')continue;
    const item=enchant.id?coatings.find(item=>item.temporaryEnchantID===Number(enchant.id)):
     coatings.find(item=>item.name.toLowerCase()===enchant.name?.trim().toLowerCase());
    if(!item||found.some(row=>row.itemID===item.itemID&&row.hand===hand))continue;
    found.push({...item,hand,activeAtStart:true,observedBuff:true,
     iconURL:item.icon?'https://wow.zamimg.com/images/wow/icons/large/'+item.icon+'.jpg':null});
   }
  }
  return found;
 }
 function recordedConsumables(p,limit=20,{showUpgrades=true}={}){
  const available=p.consumables?.status==='available';
  const effects=available?p.consumables.effects??[]:[];
  const coatings=weaponCoatingsFromGear(p);
  const upgrades=showUpgrades?consumableUpgrades(p,[...effects,...coatings]):null;
  function group(title,rows,{during=false,columns=false}={}){
   if(!rows.length)return '';
   const content=rows.map(e=>{
    const stronger=upgrades&&strongerOption(e,upgrades);
    const upgrade=stronger?'<small class="player-consume-upgrade"><span>Более сильная замена</span> · '+playerConsumableLink(stronger,esc(stronger.name))+'</small>':'';
    const meta=e.hand?'<small>'+esc(e.hand)+'</small>':!e.itemID?'<small>Точный предмет не определён</small>':'';
    const count=during?'<span class="player-consume-count">×'+(Number(e.casts)||1)+'</span>':'';
    return '<div class="player-consume-row">'+playerConsumableLink(e,consumableIcon(e),'aria-label="'+esc(e.name)+' · Wowhead"')+
     '<span class="player-consume-name">'+playerConsumableLink(e,esc(e.name))+meta+upgrade+'</span>'+count+'</div>';
   }).join('');
   return '<div class="player-consume-group"><h4>'+title+'</h4>'+
    (columns?'<div class="player-consume-columns">'+content+'</div>':content)+'</div>';
  }
  const atPull=group('На старте боя',effects.filter(e=>e.observedBuff&&e.activeAtStart&&!coatings.some(coating=>coating.itemID===e.itemID)));
  const during=group('Применения в бою',effects.filter(e=>e.casts>0),{during:true});
  const columns=atPull||during?`<div class="player-consume-columns">${atPull}${during}</div>`:'';
  const body=columns+group('Эффекты в бою',effects.filter(e=>e.observedBuff&&!e.activeAtStart&&!e.casts))+group('Покрытия оружия из экипировки боя',coatings,{columns:true});
  const note=!available?`<p class="description">${p.rank>limit?'Расходники собираются для топ‑'+limit+'.':'Расходники ещё не загружены.'}</p>`:!body?'<p class="description">Распознанные расходники в логе не найдены.</p>':'';
  return body+note;
 }
 function player(p,limit=20,context={}){
  return `<section class="player-consumables"><h3>Расходники игрока</h3>${recordedConsumables(p,limit)}${missingConsumables(p,context)}</section>`;
 }
 return {render,aggregate,player,withFightConsumables,consumableReview,suggestionCards,recordedConsumables};
})();
