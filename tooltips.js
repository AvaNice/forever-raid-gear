'use strict';
globalThis.ItemTooltips=(()=>{
  let catalog={},box=null,anchor=null,timer=null,pointer=null;
  let talentDescriptions={},descriptionsRequested=false;
  const esc=value=>String(globalThis.I18n?.text(value)??value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const qualities=['poor','common','uncommon','rare','epic','legendary','artifact'];
  const quality=id=>qualities.includes(catalog[id]?.quality)?catalog[id].quality:'unknown';
  const labels={Strength:'силе',Agility:'ловкости',Stamina:'выносливости',Intellect:'интеллекту',Spirit:'духу','Spell Power':'силе заклинаний','Attack Power':'силе атаки','Healing Power':'силе исцеления','Spell Damage':'урону заклинаний','Hit Rating':'рейтингу меткости','Crit Rating':'рейтингу критического удара','Defense Rating':'рейтингу защиты','Block Value':'блокированию','Dodge Rating':'рейтингу уклонения','Parry Rating':'рейтингу парирования',Defense:'защите'};
  Object.assign(labels,{'Arcane Damage':'урону от тайной магии','Fire Damage':'урону от огня','Frost Damage':'урону от магии льда','Holy Damage':'урону от светлой магии','Nature Damage':'урону от сил природы','Shadow Damage':'урону от темной магии','Spell Piercing':'проникающей способности заклинаний','Ranged Attack Power':'силе атаки дальнего боя','Feral Attack Power':'силе атаки в облике зверя','Haste Rating':'рейтингу скорости','Armor Penetration':'пробиванию брони','Expertise Rating':'рейтингу мастерства','Block Rating':'рейтингу блока',Armor:'броне','Bonus Armor':'дополнительной броне',Health:'здоровью',Mana:'мане',MP5:'восстановлению маны каждые 5 сек.',HP5:'восстановлению здоровья каждые 5 сек.','Arcane Resistance':'сопротивлению тайной магии','Fire Resistance':'сопротивлению огню','Frost Resistance':'сопротивлению магии льда','Nature Resistance':'сопротивлению силам природы','Shadow Resistance':'сопротивлению темной магии','Physical Damage':'физическому урону'});
  const binding={'Binds when equipped':'Становится персональным при надевании','Binds when picked up':'Становится персональным при получении','Soulbound':'Персональный предмет'};
  const subtypes={Plate:'Латы',Mail:'Кольчуга',Leather:'Кожа',Cloth:'Ткань',Sword:'Меч',Bow:'Лук',Crossbow:'Арбалет',Gun:'Огнестрельное',Shield:'Щит',Axe:'Топор',Mace:'Дробящее',Staff:'Посох',Dagger:'Кинжал',Polearm:'Древковое',Wand:'Жезл'};
  function safeLink(value){try{const u=new URL(value);return u.protocol==='https:'&&((u.hostname==='thewowdb.com'&&u.pathname.startsWith('/wow-forever/item/'))||(u.hostname==='github.com'&&u.pathname==='/wowsims/forever'))?u.href:null;}catch{return null;}}
  function armoryHtml(item,q){
    const details=item.tooltip??{},base=catalog[item.itemID];
    const level=item.itemLevel??base?.itemLevel;
    const lines=[`<div class="tt-name q-${q}">${esc(item.name)}</div>`];
    if(level!=null)lines.push(`<div class="tt-gold">Уровень предмета ${esc(level)}</div>`);
    if(details.binding)lines.push(`<div>${esc(binding[details.binding]??details.binding)}</div>`);
    lines.push(`<div class="tt-split"><span>${esc(item.slot)}</span><span>${esc(subtypes[details.subtype]??details.subtype)}</span></div>`);
    if(details.weapon?.damage||details.weapon?.speed)lines.push(`<div class="tt-split"><span>${esc(details.weapon.damage)}</span><span>${esc(details.weapon.speed)}</span></div>`);
    if(details.weapon?.dps)lines.push(`<div>${esc(details.weapon.dps)}</div>`);
    if(details.armor!=null)lines.push(`<div>Броня: ${esc(details.armor)}</div>`);
    for(const stat of details.stats??[])lines.push(`<div>${esc(stat)}</div>`);
    for(const effect of details.effects??[])lines.push(`<div class="tt-effect">${esc(effect)}</div>`);
    for(const enchant of item.enchantments??[])lines.push(`<div class="tt-effect">${esc(enchant)}</div>`);
    if(item.missingEnchant)lines.push('<div class="tt-missing-enchant">Нет чар</div>');
    if(details.durability)lines.push(`<div>${esc(details.durability)}</div>`);
    if(details.requiredLevel)lines.push(`<div>${esc(details.requiredLevel)}</div>`);
    if(details.sellPrice){
      const values=[Math.floor(details.sellPrice/10000),Math.floor(details.sellPrice/100)%100,details.sellPrice%100];
      const price=values.map((value,i)=>value?`<span class="tt-coin tt-coin-${i}">${value}${['g','s','c'][i]}</span>`:'').filter(Boolean).join(' ');
      lines.push(`<div>Цена продажи: ${price}</div>`);
    }
    return lines.join('');
  }
  async function loadTalentDescriptions(){
    if(descriptionsRequested||typeof window==='undefined')return;
    descriptionsRequested=true;
    try{
      const response=await fetch('./data/guild/talenttips.json',{cache:'no-cache'});
      if(!response.ok)return;
      talentDescriptions=(await response.json()).spells??{};
      if(anchor?.isConnected&&catalog[anchor.dataset.tooltipItem]?.kind==='talent')show(anchor);
    }catch{}
  }
  function talentHtml(meta,rank){
    const entry=talentDescriptions[meta.spellID];
    const description=meta.description||entry?.ranks?.[Math.max(1,rank)-1]||entry?.description;
    const variableNote=description?.includes('…')?'<div class="tt-note">Некоторые значения зависят от персонажа.</div>':'';
    const level=rank===0&&entry?.ranks?.[0]?'<div class="tt-note">Эффект 1-го ранга</div>':'';
    return `<div class="tt-name">${esc(meta.name)}</div><div>${esc(meta.tree)}</div><div class="tt-gold">Вложено очков: ${esc(rank)} / ${esc(meta.maxPoints)}</div>${level}${description?`<p class="tt-talent-description">${esc(description)}</p>${variableNote}`:'<p class="tt-note">Описание таланта пока недоступно.</p>'}`;
  }
  function html(id,fallback={}){
    const meta=catalog[id],q=quality(id);
    const title=meta?.name??fallback.name??`Предмет #${id}`;
    if(meta?.kind==='talent')return talentHtml(meta,fallback.rank??0);
    if(meta?.kind==='armory')return armoryHtml(meta,q);
    if(meta?.kind==='spell'){
      const rank=meta.rank?`<div><span>Ранг заклинания</span> ${esc(meta.rank)}</div>`:'';
      const description=meta.description?`<p class="tt-consumable-description tt-effect">${esc(meta.description)}</p>`:
       '<p class="tt-note">Описание заклинания пока недоступно.</p>';
      return `<div class="tt-name">${esc(title)}</div>${rank}${description}`;
    }
    if(meta?.kind==='enchant')return `<div class="tt-name">${esc(title)}</div><p class="tt-consumable-description tt-effect">${esc(meta.description)}</p>`;
    if(meta?.kind==='consumable'){
      const level=meta.requiredLevel?'<div>Требуется уровень '+esc(meta.requiredLevel)+'</div>':'';
      const description=meta.description?'<p class="tt-consumable-description tt-effect">'+esc(meta.description)+'</p>':
       '<p class="tt-note">Описание расходника пока недоступно.</p>';
      return '<div class="tt-name">'+esc(title)+'</div>'+level+description;
    }
    const lines=[`<div class="tt-name q-${q}">${esc(title)}</div>`];
    const level=fallback.level||meta?.itemLevel;
    if(level)lines.push(`<div class="tt-gold">Уровень предмета ${esc(level)}${fallback.level?' · в логе':''}</div>`);
    const fightEnchants=(fallback.enchants??[]).map(enchant=>`<div class="tt-effect">${esc(enchant)}</div>`);
    if(!meta){
      lines.push(...fightEnchants);
      lines.push(`<p class="tt-note">Характеристики ещё не загружены из базы.</p>`);
      if(/^\d+$/.test(String(id)))lines.push(`<div class="tt-note">ID ${esc(id)}</div>`);
      return lines.join('');
    }
    if(meta.binding)lines.push(`<div>${esc(binding[meta.binding]??meta.binding)}</div>`);
    if(meta.unique)lines.push(`<div>${esc(meta.unique)}</div>`);
    lines.push(`<div class="tt-split"><span>${esc(fallback.slot??meta.slot)}</span><span>${esc(subtypes[meta.subtype]??meta.subtype??'')}</span></div>`);
    if(meta.weapon?.min!=null&&meta.weapon?.max!=null){
      lines.push(`<div class="tt-split"><span>Урон: ${esc(meta.weapon.min)}–${esc(meta.weapon.max)}</span><span>Скорость ${esc(meta.weapon.speed??'—')}</span></div>`);
      if(meta.weapon.dps!=null)lines.push(`<div>(${esc(meta.weapon.dps)} урона в секунду)</div>`);
    }
    if(meta.armor!=null)lines.push(`<div>Броня: ${esc(meta.armor)}</div>`);
    for(const stat of meta.stats??[]){
      if(stat.equip)lines.push(`<div class="tt-effect">${esc(stat.equip)}</div>`);
      else lines.push(`<div>${stat.value>=0?'+':''}${esc(stat.value)} ${labels[stat.name]?'к '+esc(labels[stat.name]):esc(stat.name)}</div>`);
    }
    lines.push(...fightEnchants);
    if(meta.requiredLevel!=null)lines.push(`<div>Требуется уровень ${esc(meta.requiredLevel)}</div>`);
    if(meta.classes?.length)lines.push(`<div>Классы: ${esc(meta.classes.join(', '))}</div>`);
    for(const effect of meta.effects??[])lines.push(`<div class="tt-effect">${esc(effect)}</div>`);
    if(meta.flavor)lines.push(`<div class="tt-flavor">${esc(meta.flavor)}</div>`);
    if(!meta.stats?.length&&!meta.effects?.length&&!meta.weapon&&meta.armor==null)lines.push('<div class="tt-note">Характеристики и эффекты не предоставлены источником.</div>');
    if(meta.itemLevel!=null&&fallback.level&&Number(fallback.level)!==meta.itemLevel)lines.push(`<div class="tt-note">Уровень в базе: ${esc(meta.itemLevel)}. Значения базы могут отличаться от лога.</div>`);
    if(meta.build?.includes('beta'))lines.push('<div class="tt-note">Данные базы помечены beta; возможны отличия от текущей игры.</div>');
    else lines.push('<div class="tt-note">База предметов может не содержать часть эффектов.</div>');
    if(meta.stale)lines.push('<div class="tt-note">Источник временно недоступен. Показана сохранённая версия.</div>');
    const link=safeLink(meta.sourceURL);
    const wowhead=typeof ItemLinks!=='undefined'?ItemLinks.url(meta.id??id):null;
    lines.push(`<div class="tt-source">${wowhead?`<a href="${wowhead}" target="_blank" rel="noopener noreferrer">Wowhead ↗</a>`:''}${link?`<a href="${esc(link)}" target="_blank" rel="noreferrer">Характеристики: ${esc(meta.source??'TheWoWDB')} ↗</a>`:'Характеристики: '+esc(meta.source??'TheWoWDB')}<span>ID ${esc(meta.id??id)}${meta.build?' · '+esc(meta.build):''}</span></div>`);
    return lines.join('');
  }
  function hide(){if(anchor)anchor.removeAttribute('aria-describedby');anchor=null;if(box)box.hidden=true;}
  function position(){
    if(!box||box.hidden||!anchor)return;
    const rect=anchor.getBoundingClientRect(),width=box.offsetWidth,height=box.offsetHeight;
    let x=pointer?.x??rect.right,y=pointer?.y??rect.top;
    x=x+18+width>innerWidth?x-width-14:x+18;
    y=Math.min(y+15,innerHeight-height-10);
    box.style.left=Math.max(8,Math.min(x,innerWidth-width-8))+'px';box.style.top=Math.max(8,y)+'px';
  }
  function show(element,event){
    clearTimeout(timer);if(anchor&&anchor!==element)anchor.removeAttribute('aria-describedby');
    anchor=element;pointer=event&&event.type.startsWith('pointer')?{x:event.clientX,y:event.clientY}:null;
    const kind=catalog[element.dataset.tooltipItem]?.kind;
    box.classList.toggle('wow-detail-tooltip',kind==='armory'||kind==='talent'||kind==='consumable'||kind==='enchant'||kind==='spell');
    if(kind==='talent')loadTalentDescriptions();
    let enchants=[];
    if(element.dataset.tooltipEnchants){
      try{const data=JSON.parse(element.dataset.tooltipEnchants);if(Array.isArray(data))enchants=data.filter(line=>typeof line==='string');}catch{}
    }
    box.innerHTML=html(element.dataset.tooltipItem,{enchants,name:element.dataset.tooltipName,level:Number(element.dataset.tooltipLevel)||null,slot:element.dataset.tooltipSlot,rank:Number(element.dataset.tooltipRank)||0});
    box.hidden=false;element.setAttribute('aria-describedby','item-tooltip');position();
  }
  function target(event){if(event.target.closest?.('.item-row .item-arrow'))return null;return event.target.closest?.('button[data-tooltip-item]')??event.target.closest?.('[data-tooltip-item]')??event.target.closest?.('button')?.querySelector('[data-tooltip-item]');}
  function install(){
    box=document.createElement('div');box.id='item-tooltip';box.role='tooltip';box.hidden=true;box.className='wow-tooltip';document.body.append(box);
    document.addEventListener('pointerover',event=>{const el=target(event);if(el&&(!anchor||anchor!==el))show(el,event);if(box.contains(event.target))clearTimeout(timer);});
    document.addEventListener('pointermove',event=>{if(anchor&&anchor.contains(event.target)){pointer={x:event.clientX,y:event.clientY};position();}});
    document.addEventListener('pointerout',event=>{if(anchor&&(anchor.contains(event.target)||box.contains(event.target))&&!anchor.contains(event.relatedTarget)&&!box.contains(event.relatedTarget))timer=setTimeout(hide,130);});
    document.addEventListener('focusin',event=>{const el=target(event);if(el)show(el,event);else if(!box.contains(event.target))hide();});
    document.addEventListener('focusout',event=>{if(anchor&&!anchor.contains(event.relatedTarget)&&!box.contains(event.relatedTarget))timer=setTimeout(hide,130);});
    document.addEventListener('languagechange',()=>{if(anchor)show(anchor);});
    document.addEventListener('keydown',event=>{if(event.key==='Escape')hide();});
    document.addEventListener('click',event=>{if(!box.contains(event.target))hide();});
    document.addEventListener('error',event=>{if(event.target.matches?.('.item-icon img')){
      const img=event.target,name=img.src.match(/\/([a-zA-Z0-9_]+)\.(?:jpg|png)$/)?.[1];
      if(name&&!img.src.startsWith('https://wow.zamimg.com/')&&!img.dataset.fallback){img.dataset.fallback='true';img.src='https://wow.zamimg.com/images/wow/icons/large/'+name+'.jpg';}
      else img.hidden=true;
    }},true);
    window.addEventListener('resize',hide);window.addEventListener('scroll',event=>{if(!box.contains(event.target))hide();},true);
  }
  if(typeof document!=='undefined')install();
  return {configure(items){const spells=Object.fromEntries(Object.entries(catalog).filter(([,meta])=>meta?.kind==='spell'));catalog={...items,...spells};hide();},register(records){Object.assign(catalog,records);if(anchor?.isConnected&&records[anchor.dataset.tooltipItem]?.kind==='spell')show(anchor);},html,quality,hide};
})();
