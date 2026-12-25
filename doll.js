'use strict';
// Equipment as a character sheet: slots around a class portrait. With `other`, items the other player lacks are marked.
globalThis.Doll=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const alias={shoulder:'shoulders',wrist:'wrists',finger:'rings',trinket:'trinkets',relic:'ranged'};
 const left=[['head'],['neck'],['shoulders'],['back'],['chest'],['shirt'],['tabard'],['wrists']];
 const right=[['hands'],['waist'],['legs'],['feet'],['rings',0],['rings',1],['trinkets',0],['trinkets',1]];
 const bottom=[['weapon'],['offhand'],['ranged']];
 const cdn='https://wow.zamimg.com/images/wow/icons/large/';
 const safeIcon=url=>typeof url==='string'&&url.startsWith(cdn)&&/^[a-zA-Z0-9_]+\.jpg$/.test(url.slice(cdn.length));
 const qualities=new Set(['poor','common','uncommon','rare','epic','legendary','artifact']);

 function gear(player){
  const slots={};
  for(const [key,items]of Object.entries(player?.equipment??{}))(slots[alias[key]??key]??=[]).push(...items);
  return slots;
 }
 // Cells of one slot: rings and trinkets take two, anything beyond the usual places still gets shown.
 function cells(slots){
  const list=[...left,...right,...bottom].map(([key,n=0])=>({key,item:slots[key]?.[n]}));
  const known=new Set(list.map(c=>c.item));
  for(const [key,items]of Object.entries(slots))for(const item of items)if(!known.has(item))list.push({key,item});
  return list;
 }
 const ids=list=>new Set((list??[]).map(i=>Number(i.itemID)));
 function differences(player,other){
  const theirs=gear(other);
  return cells(gear(player)).filter(c=>c.item&&!ids(theirs[c.key]).has(Number(c.item.itemID))).length;
 }

 function render({player,other,labels={},catalog={},side='a',dps}){
  const mine=gear(player),theirs=other?gear(other):null;
  if(!Object.values(mine).some(l=>l.length))return '<p class="description">Нет данных об экипировке</p>';
  const label=key=>labels[key]??labels[Object.keys(alias).find(k=>alias[k]===key&&labels[k])]??key;
  const cell=({key,item},mirror)=>{
   const same=theirs?(item?ids(theirs[key]).has(Number(item.itemID)):!theirs[key]?.length):false;
   const attrs=`class="doll-slot${mirror?' mirror':''}" data-same="${same}" data-diff="${Boolean(theirs&&item&&!same)}"`;
   if(!item)return `<div ${attrs}><span class="delta-icon"></span><span class="doll-text"><b>—</b><small>${esc(label(key))}</small></span></div>`;
   const meta={...item,...catalog[item.itemID]};
   const icon=safeIcon(meta.iconURL)?`<span class="delta-icon"><img alt="" loading="lazy" referrerpolicy="no-referrer" src="${meta.iconURL}"></span>`:`<span class="delta-icon" data-delta-item="${Number(item.itemID)}"></span>`;
   const quality=qualities.has(meta.quality)?' q-'+meta.quality:'';
   const body=`${icon}<span class="doll-text"><b class="doll-name${quality}">${esc(meta.name??item.itemID)}</b><small><span>${esc(label(key))}</span>${Number.isFinite(meta.itemLevel)?' · '+meta.itemLevel:''}</small></span>`;
   return `<div ${attrs}>${typeof ItemLinks==='undefined'?body:ItemLinks.render(item,body,`data-tooltip-item="${Number(item.itemID)}"`)}</div>`;
  };
  const all=cells(mine),column=(from,count,mirror)=>all.slice(from,from+count).map(c=>cell(c,mirror)).join('');
  const number=n=>Number.isFinite(n)?n.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1}):'—';
  const stat=(name,value)=>`<div><small>${name}</small><strong>${value}</strong></div>`;
  const classKey=String(player.className??'').toLowerCase();
  return `<div class="doll" data-side="${side}"><div class="doll-columns"><div>${column(0,left.length)}</div>
   <div class="doll-center">${/^[a-z]+$/.test(classKey)?`<img alt="" referrerpolicy="no-referrer" src="${cdn}classicon_${classKey}.jpg">`:''}<b>${esc(player.name)}</b>
    ${stat('ilvl',number(player.itemLevel))}${stat('DPS',number(dps??player.dps))}${theirs?stat('Отличий',differences(player,other)):''}</div>
   <div>${column(left.length,right.length,true)}</div></div>
   <div class="doll-bottom">${column(left.length+right.length,all.length)}</div></div>`;
 }
 return {render,differences};
})();
