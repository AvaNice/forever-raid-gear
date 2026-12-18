'use strict';
globalThis.TalentView=(()=>{
 let catalogs={};
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const branches={Arms:'Оружие',Fury:'Неистовство',Discipline:'Послушание',Shadow:'Тьма',Elemental:'Стихии',Enhancement:'Совершенствование',Restoration:'Исцеление',Arcane:'Тайная магия',Fire:'Огонь',Frost:'Лёд',Affliction:'Колдовство',Demonology:'Демонология',Destruction:'Разрушение',Balance:'Баланс',Feral:'Сила зверя',Holy:'Свет',Protection:'Защита',Retribution:'Воздаяние','Beast Mastery':'Повелитель зверей',Marksmanship:'Стрельба',Survival:'Выживание',Assassination:'Ликвидация',Combat:'Бой',Subtlety:'Скрытность'};
 function render(player,selected){
  let view=player.buildView;
  if(view?.trees?.some(t=>!t.nodes)){const catalog=catalogs[player.className];if(!catalog)return '<div class="empty-state">Дерево талантов ещё не загружено.</div>';view={...view,trees:view.trees.map(tree=>({...tree,nodes:(catalog.find(t=>t.name===tree.name)?.nodes??[]).map(node=>({...node,rank:tree.ranks?.[node.definitionID]??0}))}))};}
  if(!view||view.status==='unavailable'||!view.trees?.length)return '<div class="empty-state">Таланты для этого боя не получены.</div>';
  const index=Number.isInteger(selected)&&view.trees[selected]?selected:view.trees.reduce((best,t,i)=>t.points>view.trees[best].points?i:best,0);
  const records={};
  for(const tree of view.trees)for(const node of tree.nodes)records[`talent-${node.definitionID}`]={kind:'talent',name:node.name,maxPoints:node.maxPoints,tree:branches[tree.name]??tree.name,source:'wowsims Forever',sourceURL:'https://github.com/wowsims/forever'};
  if(typeof ItemTooltips!=='undefined')ItemTooltips.register(records);
  const tree=view.trees[index],valid=tree.nodes.filter(n=>Number.isInteger(n.row)&&n.row>=0&&n.row<20&&Number.isInteger(n.col)&&n.col>=0&&n.col<4);
  const rows=Math.max(1,...valid.map(n=>n.row+1)),height=rows*68-24;
  const links=valid.filter(n=>n.requires&&Number.isInteger(n.requires.rowIdx)&&Number.isInteger(n.requires.colIdx)).map(n=>{const from=n.requires;const x1=from.colIdx*68+22,y1=from.rowIdx*68+22,x2=n.col*68+22,y2=n.row*68+22;return `<path d="M${x1} ${y1} V${(y1+y2)/2} H${x2} V${y2}" class="${n.rank?'learned':''}"/>`;}).join('');
  const cells=valid.map(n=>`<div class="talent-node ${n.rank?'learned':''} ${n.rank===n.maxPoints?'maxed':''}" style="grid-column:${n.col+1};grid-row:${n.row+1}" tabindex="0" role="img" aria-label="${esc(n.name)}: ${n.rank} из ${n.maxPoints}" data-tooltip-item="talent-${n.definitionID}" data-tooltip-rank="${n.rank}"><span class="item-icon talent-icon">✦${n.iconURL&&/^https:\/\/wow\.zamimg\.com\/images\/wow\/icons\/large\/[a-z0-9_]+\.jpg$/.test(n.iconURL)?`<img src="${esc(n.iconURL)}" alt="" decoding="async" referrerpolicy="no-referrer">`:''}</span><span class="talent-rank">${n.rank}/${n.maxPoints}</span></div>`).join('');
  return `<div class="build-summary"><span>Билд из выбранного боя</span><strong>${view.totalPoints} очк.</strong></div><div class="talent-branches">${view.trees.map((t,i)=>`<button data-build-tree="${i}" class="${i===index?'active':''}" aria-pressed="${i===index}"><span>${esc(branches[t.name]??t.name)}</span><strong>${t.points}</strong></button>`).join('')}</div>${view.unresolved?.length?`<p class="build-warning">Не удалось сопоставить ${view.unresolved.length} талантов. Показана подтверждённая часть билда.</p>`:''}<div class="talent-tree"><div class="talent-grid" style="min-height:${height}px"><svg class="talent-links" viewBox="0 0 248 ${height}" aria-hidden="true">${links}</svg>${cells}</div></div>`;
 }
 return {render,configure(value){catalogs=value??{};}};
})();
