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
    const icon=consumableIcon(row);
    const percent=denominator?Math.round(row.players.length/denominator*100):0;
    return `<details class="consume-row"><summary>${itemLink(row,icon,`aria-label="${esc(row.name)} · Wowhead"`)}<span class="consume-name">${itemLink(row,`<strong>${esc(row.name)}</strong>`)}<small>${groups[row.category]??'Расходник'}${!row.itemID?' · точный предмет не определён':''}${!during&&row.atStart?' · с начала боя у '+row.atStart:''}</small><span class="consume-meter" aria-hidden="true"><i style="width:${Math.min(percent,100)}%"></i></span></span><span class="item-count">${percent}%<small>${row.players.length} из ${denominator}</small></span></summary><div class="consume-owners">${row.players.map(index=>`<button data-consumer="${index}">#${players[index].rank} ${esc(players[index].rawName??players[index].name)}</button>`).join('')}</div></details>`;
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
  const description=entry?.description??[...spellIDs,item.spellID].map(id=>catalog?.tooltipBySpell?.[id]).find(Boolean);
  const key='consumable-'+(item.itemID?'item-'+item.itemID:item.spellID?'spell-'+item.spellID:item.name);
  tooltips.register({[key]:{kind:'consumable',name:item.name,description,requiredLevel:entry?.requiredLevel}});
  const focusable=globalThis.ItemLinks?.url(item)?'':' tabindex="0"';
  return itemLink(item,content,attrs+' data-tooltip-item="'+esc(key)+'"'+focusable);
 }
 const iconBase='https://wow.zamimg.com/images/wow/icons/large/';
 const placeholderIcon=/^(temp|inv_misc_questionmark)$/i;
 const validIcon=icon=>typeof icon==='string'&&/^[a-zA-Z0-9_]+$/.test(icon)&&!placeholderIcon.test(icon);
 function consumableIconURL(item){
  const catalog=globalThis.RaidConsumables?.items??[];
  const known=item.icon??catalog.find(record=>record.itemID===Number(item.itemID))?.icon;
  if(validIcon(known))return iconBase+known+'.jpg';
  const reported=/^https:\/\/wow\.zamimg\.com\/images\/wow\/icons\/large\/([a-zA-Z0-9_]+)\.jpg$/.exec(item.iconURL);
  if(reported&&validIcon(reported[1]))return item.iconURL;
  const matchingIcons=new Set(catalog.filter(record=>record.spellIDs.includes(Number(item.spellID))).map(record=>record.icon));
  const [icon]=matchingIcons;
  return matchingIcons.size===1&&validIcon(icon)?iconBase+icon+'.jpg':'';
 }
 function consumableIcon(item){
  const url=consumableIconURL(item);
  const image=url?
   '<img src="'+esc(url)+'" alt="" decoding="async" loading="lazy">':'✦';
  return '<span class="item-icon" aria-hidden="true">'+image+'</span>';
 }
 function lowerRanks(choices,ids){
  const preferred=new Set(ids);
  return new Set(choices.filter(choice=>preferred.has(choice.preferred))
   .flatMap(choice=>[...(choice.lower??[]),...(choice.equalLower??[]).flat()]));
 }
 function consumablePlan(p,zoneID){
  const catalog=globalThis.RaidConsumables;
  const specName=String(p.specName??'').replace(/\s/g,'');
  const spec=catalog?.specs[p.className]?.[specName];
  if(!spec)return null;
  const tank=p.role==='tank'&&spec.tankProfile;
  const profile=catalog.profiles[tank?spec.tankProfile:spec.profile];
  const guide=catalog.guideLoadouts?.[p.className]?.[tank?'Guardian':specName];
  const items=new Map(catalog.items.map(item=>[item.itemID,item]));
  const naturalRaid=catalog.rules.naturalFlaskRaidIds.includes(Number(zoneID));
  const mainWeapon=p.equipment?.weapon?.[0];
  const subtype=weapon=>weapon?.tooltip?.subtype??weapon?.subtype??'';
  const staff=/\b(staff|staves)\b/i.test(subtype(mainWeapon)||mainWeapon?.name||'');
  const weaponTypes=[mainWeapon,p.equipment?.offhand?.[0]].map(subtype).filter(Boolean);
  const onlyBlunt=weaponTypes.length>0&&weaponTypes.every(type=>/\b(?:maces?|staff|staves|fist weapons?)\b/i.test(type));
  const ranks=Object.values(catalog.choices);
  function usable(ids){
   const compatible=[...new Set(ids)].map(id=>items.get(id)).filter(item=>item&&
    !(p.level>0&&item.requiredLevel>p.level)&&(naturalRaid||!item.effects?.naturalRaid)&&(!item.requiresStaff||staff));
   // Rank against the full group, including a preferred item that the player cannot use yet.
   const weaker=lowerRanks(ranks,ids);
   return compatible.filter(item=>!weaker.has(item.itemID));
  }
  const choiceIDs=key=>{
   const item=catalog.choices[key];
   return [...(naturalRaid?item.inNaturalRaids??[]:[]),item.preferred,...(item.equal??[]),...(item.situational??[])];
  };
  const flask=tank?profile.flask:spec.flask??profile.flask;
  const role=tank?'tank':spec.role;
  const drinks=role==='tank'?'tankAlcohol':spec.extras?.includes('restorationDruidAlcohol')?'restorationDruidAlcohol':'alcohol';
  const alcohol=usable(choiceIDs(drinks));
  let prep,combat;
  if(guide){
   prep=guide.prep.map(group=>usable(onlyBlunt&&group.some(id=>id===18262||id===12404)?
    [...group.filter(id=>id!==18262&&id!==12404),12643]:group)).filter(group=>group.length);
   if(!prep.some(group=>group[0].category==='flask'))prep.unshift(usable(choiceIDs(flask)));
   prep.push(alcohol);
   combat={potion:usable(guide.potion),regen:usable(guide.regen)};
  }else{
   const extras=[...new Set([...(spec.extras??[]),...profile.extras])];
   const prepExtras=extras.filter(key=>items.get(catalog.choices[key].preferred)?.groups.some(group=>
    ['wellFed','blastedLands','chili','weaponCoating'].includes(group)));
   prep=[flask,...(spec.elixirs??[]),...profile.elixirs,...prepExtras].map(key=>usable(choiceIDs(key)));
   prep.push(alcohol);
   combat=Object.fromEntries(['potion','regen'].map(category=>[
    category,usable(extras.filter(key=>catalog.rules.combatChoices[category].includes(key)).flatMap(choiceIDs))
   ]));
  }
  // The Paladin guide pairs Shadow Power with the damage proc from Shadow Oil.
  if(p.className==='Paladin'){
   const shadowOil=items.get(3824);
   const hasShadowOil=[...(p.consumables?.effects??[]),...weaponCoatingsFromGear(p)].some(effect=>
    (effect.observedBuff||effect.activeAtStart||effect.casts>0)&&
    (effect.itemID===shadowOil.itemID||shadowOil.spellIDs.includes(Number(effect.spellID))));
   if(!hasShadowOil)prep=prep.map(group=>group.filter(item=>item.itemID!==9264));
  }
  return {items,role,drinks,prep:prep.filter(group=>group.length),combat};
 }
 function consumableUpgrades(p,effects,zoneID,plan=consumablePlan(p,zoneID)){
  const upgrades=new Map();
  if(!plan)return upgrades;
  const catalog=globalThis.RaidConsumables,{items}=plan;
  const recommended=new Set([...plan.prep.flat(),...Object.values(plan.combat).flat()].map(item=>item.itemID));
  const logged=effects.filter(effect=>effect.observedBuff||effect.activeAtStart||effect.casts>0).map(effect=>items.get(effect.itemID)).filter(Boolean);
  for(const choice of Object.values(catalog.choices)){
   const preferred=items.get(choice.preferred);
   if(!preferred||!recommended.has(preferred.itemID)||logged.some(item=>item.itemID===preferred.itemID))continue;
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
  const drinkChoice=catalog.choices[plan.drinks];
  const preferredDrink=items.get(drinkChoice.preferred);
  if(recommended.has(preferredDrink.itemID)&&!logged.some(item=>item.itemID===preferredDrink.itemID))
   for(const id of drinkChoice.preferredOver??[])upgrades.set(id,preferredDrink);
  return upgrades;
 }
 function strongerOption(effect,upgrades){
  if(effect.itemID)return upgrades.get(effect.itemID);
  const candidates=effect.candidates??[],common=upgrades.get(candidates[0]?.id);
  return common&&candidates.every(candidate=>upgrades.get(candidate.id)===common)?common:null;
 }
 function pullClassBuffs(p,packet){
  if(Array.isArray(p.consumables?.classBuffsAtPull))return p.consumables.classBuffsAtPull;
  const ids=new Set((packet?.initialAuras??[]).filter(aura=>aura.actorID===p.actorID).map(aura=>aura.abilityID));
  const names=(packet?.abilities??[]).filter(ability=>ids.has(ability.gameID)&&ability.name)
   .map(ability=>ability.name.replace(/ \(Rank \d+\)$/i,''));
  if(!names.length)return undefined;
  const rules=globalThis.RaidConsumables?.rules;
  const relevant=new Set(Object.values(rules?.statOverrides??{}).flat());
  return [...new Set(names.filter(name=>relevant.has(name)))];
 }
 function consumableReview(p,{zoneID,packet}={}){
  const catalog=globalThis.RaidConsumables;
  if(p.consumables?.status!=='available')return null;
  const plan=consumablePlan(p,zoneID);
  if(!plan)return null;
  const {items}=plan;
  const roleLabel={tank:'Танк',healer:'Лекарь',damage:'Боец'}[plan.role];
  const specLabel=p.specName.replace(/([a-z])([A-Z])/g,'$1 $2');
  const spells=new Map();
  for(const item of items.values())for(const id of item.spellIDs){
   if(!spells.has(id))spells.set(id,[]);
   spells.get(id).push(item);
  }
  const effects=[...(p.consumables.effects??[]),...weaponCoatingsFromGear(p)];
  const observed=[];
  for(const effect of effects){
   if(!effect.observedBuff&&!effect.activeAtStart&&!(effect.casts>0))continue;
   const matches=(effect.itemID?[items.get(effect.itemID)]:spells.get(Number(effect.spellID))??[]).filter(Boolean);
   const groups=new Set((matches[0]?.groups??[]).filter(group=>matches.every(item=>item.groups.includes(group))));
   if(effect.category==='flask')groups.add('flask');
   if(effect.category==='food'&&effect.name?.toLowerCase()==='well fed')groups.add('wellFed');
   if(effect.category==='weapon'&&!matches.length)groups.add('weaponCoating');
   if(effect.category==='potion'||effect.category==='regen')groups.add(effect.category);
   observed.push({matches,groups,cast:effect.casts>0});
  }
  const classBuffs=pullClassBuffs(p,packet);
  const abilityNames=new Set(classBuffs);
  const raidStats=new Set(Object.entries(catalog.rules.statOverrides).filter(([,names])=>names.some(name=>abilityNames.has(name))).map(([group])=>group));
  const prep=[],combat=[],optional=[],alternatives=new Map(),checks={prep:[],combat:[]};
  const ranks=Object.values(catalog.choices);
  const assigned=new Set();
  const matchesOptions=(fact,ids)=>fact.matches.length>0&&fact.matches.every(item=>ids.has(item.itemID));
  function check(options,kind,category){
   if(!options.length)return;
   const critOnly=options.every(item=>item.groups.includes('elixirCrit'))&&
    options.some(item=>item.groups.includes('intellect')||item.groups.includes('spirit'));
   const ids=new Set(options.map(item=>item.itemID));
   const lesser=lowerRanks(ranks,ids);
   const facts=observed.filter(fact=>(kind==='prep'||fact.cast)&&!matchesOptions(fact,lesser));
   if(facts.some(fact=>matchesOptions(fact,ids))){
    const [item,...other]=options;
    checks[kind].push({item,alternatives:other,used:true,critOnly});
    return;
   }
   const canCheckMissing=kind==='prep'?p.consumables.buffsAvailable!==false:p.consumables.castsAvailable===true;
   if(!canCheckMissing)return;
   const covered=new Set(facts.flatMap(fact=>[...fact.groups]));
   const ready=kind==='prep'?options.filter(item=>item.groups.every(group=>!covered.has(group)&&!assigned.has(group))&&
    item.groups.some(group=>!raidStats.has(group))):covered.has(category)?[]:options;
   const [item,...other]=ready;
   if(!item)return;
   checks[kind].push({item,alternatives:other,used:false,critOnly});
   if(kind==='prep'){
    prep.push(item);
    item.groups.forEach(group=>assigned.add(group));
   }else combat.push(item);
  }
  const isBlastedLands=item=>item.groups.includes('blastedLands');
  const showOptional=p.consumables.buffsAvailable!==false&&!observed.some(fact=>fact.groups.has('blastedLands'));
  for(const options of plan.prep){
   check(options.filter(item=>!isBlastedLands(item)),'prep');
   if(showOptional){
    const [item,...alternatives]=options.filter(isBlastedLands);
    if(item)optional.push({item,alternatives});
   }
  }
  for(const entry of checks.prep){
   if(entry.used)continue;
   const otherGroups=new Set(prep.filter(other=>other!==entry.item).flatMap(other=>other.groups));
   entry.alternatives=entry.alternatives.filter(choice=>choice.groups.every(group=>!otherGroups.has(group)));
  }
  for(const [category,options] of Object.entries(plan.combat))check(options,'combat',category);
  for(const entry of [...checks.prep,...checks.combat]){
   if(!entry.used&&entry.alternatives.length)alternatives.set(entry.item.itemID,entry.alternatives);
  }
  const upgrades=consumableUpgrades(p,effects,zoneID,plan);
  const better=effects.flatMap(effect=>{
   if(!effect.observedBuff&&!effect.activeAtStart&&!(effect.casts>0))return [];
   const item=strongerOption(effect,upgrades);
   return item?[{name:effect.name,item,prep:effect.activeAtStart||!(effect.casts>0),combat:effect.casts>0}]:[];
  });
  return {prep,combat,optional,checks,alternatives,better,roleLabel,specLabel,incomplete:p.consumables.castsAvailable!==true||p.consumables.buffsAvailable===false};
 }
 function suggestionCards(entries){
  if(!entries.length)return '';
  const card=item=>playerConsumableLink(item,consumableIcon(item)+'<span>'+esc(item.name)+'</span>','class="player-consume-suggestion"');
  return '<ul class="player-consume-missing">'+entries.map(({item,used,missing,alternatives,critOnly,upgradeFrom})=>
   '<li>'+card(item)+(alternatives?.length?'<small class="player-consume-alternatives">'+alternatives.map(option=>
    '<span><span>или</span> '+card(option)+'</span>').join('')+'</small>':'')+
    (critOnly?'<small class="player-consume-buff-hint">Здесь рекомендуется только ради +2% к шансу критического удара.</small>':'')+
    (upgradeFrom?.size?'<small class="player-consume-buff-hint"><span>Более сильная замена для</span> '+esc([...upgradeFrom].sort().join(', '))+'</small>':'')+
    (missing===undefined?'':'<small class="player-consume-fight-count"><span><span>Использовано</span> '+used+'</span>'+
     '<span class="player-consume-missed"><span>Пропущено</span> '+missing+'</span></small>')+'</li>').join('')+'</ul>';
 }
 function missingConsumables(p,context,review){
  if(!review)return '';
  const {checks,roleLabel,specLabel,incomplete}=review;
  const line=(title,entries)=>{
   const missing=entries.filter(entry=>!entry.used);
   return missing.length?'<p><strong>'+title+'</strong></p>'+suggestionCards(missing):'';
  };
  const lines=line('Перед боем',checks.prep)+line('Во время боя',checks.combat);
  if(!lines&&!incomplete)return '';
  const cardClass=context?.raidHistory?' mechanic-pick-card has-problem':'';
  return '<div class="player-consume-hint'+cardClass+'"><h4>Рекомендуемые расходники, которых нет в логе</h4>'+
   '<p class="player-consume-context"><span>Рекомендации для</span> <span>'+roleLabel+'</span> · <span>'+esc(p.className)+'</span> · <span>'+esc(specLabel)+'</span></p>'+lines+
   (lines?'<p class="description">Отсутствие эффекта в логе не подтверждает, что расходник не был использован.</p>':'')+
   (incomplete?'<p>Часть данных о расходниках недоступна.</p>':'')+'</div>';
 }
 function weaponCoatingsFromGear(p){
  const coatings=(globalThis.RaidConsumables?.items??[]).filter(item=>item.category==='weapon');
  const found=[];
  for(const [slot,hand] of [['weapon','Правая рука'],['offhand','Левая рука']]){
   for(const gear of p.equipment?.[slot]??[])for(const enchant of gear.enchants??[]){
    if(enchant.kind!=='temporary')continue;
    const item=(enchant.id&&coatings.find(item=>item.temporaryEnchantID===Number(enchant.id)))||
     coatings.find(item=>item.name.toLowerCase()===enchant.name?.trim().toLowerCase());
    if(!item||found.some(row=>row.itemID===item.itemID&&row.hand===hand))continue;
    found.push({...item,hand,activeAtStart:true,observedBuff:true,
     iconURL:item.icon?'https://wow.zamimg.com/images/wow/icons/large/'+item.icon+'.jpg':null});
   }
  }
  return found;
 }
 function recordedConsumables(p,limit=20,{showUpgrades=true,zoneID}={}){
  const available=p.consumables?.status==='available';
  const effects=available?p.consumables.effects??[]:[];
  const coatings=weaponCoatingsFromGear(p);
  const upgrades=showUpgrades?consumableUpgrades(p,[...effects,...coatings],zoneID):null;
  function group(title,rows,{during=false}={}){
   if(!rows.length)return '';
   const content=rows.map(e=>{
    const stronger=upgrades&&strongerOption(e,upgrades);
    const upgrade=stronger?'<small class="player-consume-upgrade"><span>Более сильная замена</span> · '+playerConsumableLink(stronger,esc(stronger.name))+'</small>':'';
    const meta=e.hand?'<small>'+esc(e.hand)+'</small>':!e.itemID?'<small>Точный предмет не определён</small>':'';
    const count=during?'<span class="player-consume-count">×'+(Number(e.casts)||1)+'</span>':'';
    return '<div class="player-consume-row">'+playerConsumableLink(e,consumableIcon(e),'aria-label="'+esc(e.name)+' · Wowhead"')+
     '<span class="player-consume-name">'+playerConsumableLink(e,esc(e.name))+meta+upgrade+'</span>'+count+'</div>';
   }).join('');
   return '<div class="player-consume-group"><h4>'+title+'</h4><div class="player-consume-columns">'+content+'</div></div>';
  }
  const atPull=group('На старте боя',effects.filter(e=>e.observedBuff&&e.activeAtStart&&!coatings.some(coating=>coating.itemID===e.itemID)));
  const during=group('Применения в бою',effects.filter(e=>e.casts>0),{during:true});
  const body=atPull+during+group('Эффекты в бою',effects.filter(e=>e.observedBuff&&!e.activeAtStart&&!e.casts))+
   group('Покрытия оружия из экипировки боя',coatings);
  const note=!available?`<p class="description">${p.rank>limit?'Расходники собираются для топ‑'+limit+'.':'Расходники ещё не загружены.'}</p>`:!body?'<p class="description">Распознанные расходники в логе не найдены.</p>':'';
  return body+note;
 }
 function optionalConsumables(entries){
  return entries.length?'<div class="player-consume-group"><h4>Необязательные расходники Выжженных земель</h4>'+suggestionCards(entries)+'</div>':'';
 }
 function player(p,limit=20,context={}){
  const review=consumableReview(p,context);
  return `<section class="player-consumables"><h3>Расходники игрока</h3>${recordedConsumables(p,limit,context)}${missingConsumables(p,context,review)}${optionalConsumables(review?.optional??[])}</section>`;
 }
 return {render,aggregate,player,withFightConsumables,consumableReview,pullClassBuffs,suggestionCards,optionalConsumables,recordedConsumables,consumableIconURL};
})();
