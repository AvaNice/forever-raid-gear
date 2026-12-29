'use strict';
// Styled listbox with icons over native selects. The select stays the source of truth: it keeps its value and fires change.
(()=>{

 const wow=name=>'https://wow.zamimg.com/images/wow/icons/large/'+name+'.jpg';
 const rpg=path=>'https://assets.rpglogs.com/img/warcraft/'+path;
 const classKeys=['paladin','warrior','hunter','rogue','priest','shaman','mage','warlock','druid'];
 // Same order as `classes` in app.js.
 const specIcons=[
  ['spell_holy_devotionaura','spell_holy_holybolt','spell_holy_auraoflight'],
  ['ability_rogue_eviscerate','ability_warrior_innerrage','ability_warrior_defensivestance'],
  ['ability_hunter_beasttaming','ability_marksmanship','ability_hunter_swiftstrike'],
  ['ability_rogue_eviscerate','ability_backstab','ability_stealth'],
  ['spell_holy_wordfortitude','spell_holy_guardianspirit','spell_shadow_shadowwordpain'],
  ['spell_nature_lightning','spell_nature_lightningshield','spell_nature_magicimmunity'],
  ['spell_holy_magicalsentry','spell_fire_firebolt02','spell_frost_frostbolt02'],
  ['spell_shadow_deathcoil','spell_shadow_metamorphosis','spell_shadow_rainoffire'],
  ['spell_nature_starfall','ability_druid_catform','ability_racial_bearform','spell_nature_healingtouch']
 ];
 const specKeys=[
  ['Protection','Holy','Retribution'],['Arms','Fury','Protection'],
  ['BeastMastery','Marksmanship','Survival'],['Assassination','Combat','Subtlety'],
  ['Discipline','Holy','Shadow'],['Elemental','Enhancement','Restoration'],
  ['Arcane','Fire','Frost'],['Affliction','Demonology','Destruction'],
  ['Balance','Feral','Guardian','Restoration']
 ];
 const classSpecIcon=(className,specName)=>{
  const classIndex=classKeys.indexOf(className.toLowerCase());
  const specIndex=specKeys[classIndex]?.indexOf(specName.replace(/\s/g,''));
  const icon=specIcons[classIndex]?.[specIndex];
  return icon?wow(icon):'';
 };
 globalThis.GuildSpecIcon=classSpecIcon;
 if(typeof HTMLElement==='undefined'||!('popover' in HTMLElement.prototype))return;
 const catalog=()=>(typeof liveDataset!=='undefined'&&liveDataset?.catalog)||[];
 const zoneIcon=id=>{
  const zone=Number(id);
  if(zone===3001)return rpg('bosses/1084-icon.jpg');
  return zone>0?rpg('zones/zone-'+zone+'.png'):'';
 };
 function bossIcon(name){
  const found=catalog().flatMap(z=>z.encounters??[]).find(e=>e.name===name);
  // Returning encounters (Onyxia is 251084) keep their art under the original id.
  return found?rpg('bosses/'+(found.id>100000?found.id%10000:Number(found.id))+'-icon.jpg'):'';
 }
 function icon(select,option){
  const value=option.value;
  if(value==='')return '';
  switch(select.id){
   case 'classSelect':return wow('classicon_'+classKeys[value]);
   case 'specSelect':return wow(specIcons[state.classIndex][value]);
   case 'guildRosterClass':return classKeys.includes(value.toLowerCase())?wow('classicon_'+value.toLowerCase()):'';
   case 'guildRole':return ['tank','healer','damage'].includes(value)?'role:'+value:'';
   case 'guildRosterSpec':{
    const className=select.form?.querySelector('#guildRosterClass')?.value??'';
    return classSpecIcon(className,value)||wow('inv_misc_questionmark');
   }
   case 'raidSelect':return zoneIcon(raids[value]?.zone);
   case 'bossSelect':return bossIcon(bosses[value]);
   case 'guildRaid':case 'battleRaid':return zoneIcon(value);
   case 'guildBoss':case 'battleBoss':return bossIcon(value);
  }
  return select.dataset.reportBoss?bossIcon(value):'';
 }
 const image=src=>{
  if(src.startsWith('role:')){
   const badge=document.createElement('i');
   badge.className='guild-role-icon';
   badge.dataset.role=src.slice(5);
   badge.setAttribute('aria-hidden','true');
   return badge;
  }
  const el=document.createElement(src?'img':'i');
  if(src){el.src=src;el.alt='';el.referrerPolicy='no-referrer';el.onerror=()=>{el.style.visibility='hidden';};}
  return el;
 };

 const menu=document.createElement('div');
 menu.className='dd-menu';menu.popover='auto';menu.setAttribute('role','listbox');
 let owner=null;
 function close(focus){
  if(focus)owner?.previousElementSibling.focus();
  if(menu.matches(':popover-open'))menu.hidePopover();
 }
 function appendLabel(element,option){
  const text=option?.text??'',result=option?.dataset.result;
  const parts=text.split(' • ');
  if((result!=='kill'&&result!=='wipe')||parts.length!==4){element.append(text);return;}
  const status=document.createElement('b');
  status.className='fight-option-result';
  status.dataset.result=result;
  status.textContent=parts[2];
  element.append(parts[0]+' • '+parts[1]+' • ',status,' • '+parts[3]);
 }
 function open(select,button){
  owner=select;
  const hasIcons=[...select.options].some(o=>icon(select,o));
  let group=null;
  menu.replaceChildren(...[...select.options].flatMap(option=>{
   const item=document.createElement('button');
   item.type='button';item.setAttribute('role','option');
   item.setAttribute('aria-selected',String(option.selected));item.disabled=option.disabled;
   if(hasIcons)item.append(image(icon(select,option)));
   appendLabel(item,option);
   item.onclick=()=>{
    close(true);
    if(select.value===option.value)return;
    select.value=option.value;
    for(const type of ['input','change'])select.dispatchEvent(new Event(type,{bubbles:true}));
   };
   const parent=option.parentElement;
   if(parent.tagName!=='OPTGROUP'||parent===group)return [item];
   group=parent;
   const title=document.createElement('small');title.textContent=parent.label;
   return [title,item];
  }));
  const parent=select.closest('dialog')??document.body;
  if(menu.parentElement!==parent)parent.append(menu);
  menu.showPopover();
  const box=button.getBoundingClientRect(),below=innerHeight-box.bottom-12,above=box.top-12;
  const up=below<Math.min(menu.scrollHeight,280)&&above>below;
  const raidMetric=select.id==='guildOutputMetric';
  menu.style.minWidth=(raidMetric?Math.min(innerWidth-16,Math.max(box.width,188)):box.width)+'px';
  menu.style.maxHeight=Math.min(420,up?above:below)+'px';
  const left=raidMetric?box.right-menu.offsetWidth:box.left;
  menu.style.left=Math.max(8,Math.min(left,innerWidth-menu.offsetWidth-8))+'px';
  menu.style.top=(up?box.top-menu.offsetHeight-6:box.bottom+6)+'px';
  (menu.querySelector('[aria-selected=true]')??menu.querySelector('button'))?.focus();
 }
 menu.onkeydown=e=>{
  const items=[...menu.querySelectorAll('button:enabled')],i=items.indexOf(document.activeElement);
  const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key];
  if(next!==undefined){e.preventDefault();items[(next+items.length)%items.length]?.focus();}
  else if(e.key==='Tab'){e.preventDefault();close(true);}
  else if(e.key.length===1&&e.key!==' '){
   const rest=[...items.slice(i+1),...items.slice(0,i+1)];
   rest.find(b=>b.textContent.trim().toLocaleLowerCase().startsWith(e.key.toLocaleLowerCase()))?.focus();
  }
 };
 menu.addEventListener('toggle',e=>owner?.previousElementSibling.setAttribute('aria-expanded',String(e.newState==='open')));
 addEventListener('resize',()=>close());
 addEventListener('scroll',e=>{if(e.target!==menu)close();},true);

 function enhance(select){
  if(select.classList.contains('dd-native')||select.classList.contains('report-layout-control'))return;
  const button=document.createElement('button');
  button.type='button';button.className='dd';
  button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');
  const label=(select.labels?.[0]?.firstChild?.textContent??select.getAttribute('aria-label')??'').trim();
  function sync(){
   const option=select.options[select.selectedIndex];
   const src=option?icon(select,option):'',text=option?.text??'';
   const signature=src+'|'+text+'|'+select.disabled;
   if(button.dataset.signature===signature)return;
   button.dataset.signature=signature;
   const span=document.createElement('span');appendLabel(span,option);
   button.replaceChildren(...(src?[image(src),span]:[span]));
   button.disabled=select.disabled;
   button.setAttribute('aria-label',label?label+': '+text:text);
  }
  button.onclick=()=>open(select,button);
  button.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open(select,button);}};
  // The app assigns .value directly, which fires no event and no mutation.
  const native=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value');
  Object.defineProperty(select,'value',{get:()=>native.get.call(select),set:v=>{native.set.call(select,v);sync();}});
  select.classList.add('dd-native');select.tabIndex=-1;select.setAttribute('aria-hidden','true');
  select.focus=options=>button.focus(options);
  select.before(button);
  select.addEventListener('change',sync);
  new MutationObserver(sync).observe(select,{childList:true,subtree:true,characterData:true,attributes:true});
  select.ddSync=sync;sync();
 }
 const scan=()=>{for(const select of document.querySelectorAll('select'))select.ddSync?select.ddSync():enhance(select);};
 // Re-scan after renders: new selects appear and icons become known once the catalog loads.
 let queued=false;
 new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;scan();});}).observe(document.body,{childList:true,subtree:true});
 scan();
})();
