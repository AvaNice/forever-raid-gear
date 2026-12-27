'use strict';
globalThis.TalentView=(()=>{
 let catalogs={};
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const branches={Arms:'Оружие',Fury:'Неистовство',Discipline:'Послушание',Shadow:'Тьма',Elemental:'Стихии',Enhancement:'Совершенствование',Restoration:'Исцеление',Arcane:'Тайная магия',Fire:'Огонь',Frost:'Лёд',Affliction:'Колдовство',Demonology:'Демонология',Destruction:'Разрушение',Balance:'Баланс',Feral:'Сила зверя',Holy:'Свет',Protection:'Защита',Retribution:'Воздаяние','Beast Mastery':'Повелитель зверей',Marksmanship:'Стрельба',Survival:'Выживание',Assassination:'Ликвидация',Combat:'Бой',Subtlety:'Скрытность'};
 function expandBuild(player){
  let view=player.buildView;
  if(view?.trees?.some(t=>!t.nodes)){const catalog=catalogs[player.className];if(!catalog)return null;view={...view,trees:view.trees.map(tree=>({...tree,nodes:(catalog.find(t=>t.name===tree.name)?.nodes??[]).map(node=>({...node,rank:tree.ranks?.[node.definitionID]??0}))}))};}
  return view;
 }
 const treeName=tree=>branches[tree.name]??tree.name;
 function registerBuild(view,prefix='talent-'){
  const records={};
  for(const tree of view.trees)for(const node of tree.nodes)records[prefix+node.definitionID]={kind:'talent',name:node.name,spellID:node.spellID,maxPoints:node.maxPoints,tree:treeName(tree),description:node.description};
  if(typeof ItemTooltips!=='undefined')ItemTooltips.register(records);
 }
 function renderTree(tree,prefix='talent-'){
  const valid=tree.nodes.filter(n=>Number.isInteger(n.row)&&n.row>=0&&n.row<20&&Number.isInteger(n.col)&&n.col>=0&&n.col<4);
  const rows=Math.max(1,...valid.map(n=>n.row+1)),height=rows*68-24;
  const links=valid.filter(n=>n.requires&&Number.isInteger(n.requires.rowIdx)&&Number.isInteger(n.requires.colIdx)).map(n=>{const from=n.requires;const x1=from.colIdx*68+22,y1=from.rowIdx*68+22,x2=n.col*68+22,y2=n.row*68+22;return `<path d="M${x1} ${y1} V${(y1+y2)/2} H${x2} V${y2}" class="${n.rank?'learned':''}"/>`;}).join('');
  const cells=valid.map(n=>`<div class="talent-node ${n.rank?'learned':''} ${n.rank===n.maxPoints?'maxed':''}" style="grid-column:${n.col+1};grid-row:${n.row+1}" tabindex="0" role="img" aria-label="${esc(n.name)}: ${n.rank} из ${n.maxPoints}" data-tooltip-item="${prefix}${n.definitionID}" data-tooltip-rank="${n.rank}"><span class="item-icon talent-icon">✦${n.iconURL&&/^https:\/\/(?:wow\.zamimg\.com\/images\/wow\/icons\/large\/[a-z0-9_]+\.jpg|render\.worldofwarcraft\.com\/forever-eu\/icons\/\d+\/[\w-]+\.(?:jpg|png))$/.test(n.iconURL)?`<img src="${esc(n.iconURL)}" alt="" decoding="async" referrerpolicy="no-referrer">`:''}</span><span class="talent-rank">${n.rank}/${n.maxPoints}</span></div>`).join('');
  return `<div class="talent-tree"><div class="talent-grid" style="min-height:${height}px"><svg class="talent-links" viewBox="0 0 248 ${height}" aria-hidden="true">${links}</svg>${cells}</div></div>`;
 }
 const warning=view=>view.unresolved?.length?`<p class="build-warning">Не удалось сопоставить ${view.unresolved.length} талантов. Показана подтверждённая часть билда.</p>`:'';
 function render(player,selected){
  const view=expandBuild(player);
  if(view===null)return '<div class="empty-state">Дерево талантов ещё не загружено.</div>';
  if(!view||view.status==='unavailable'||!view.trees?.length)return '<div class="empty-state">Таланты для этого боя не получены.</div>';
  registerBuild(view);
  const index=Number.isInteger(selected)&&view.trees[selected]?selected:view.trees.reduce((best,t,i)=>t.points>view.trees[best].points?i:best,0);
  return `<div class="build-summary"><span>Билд из выбранного боя</span><strong>${view.totalPoints} очк.</strong></div><div class="talent-branches">${view.trees.map((t,i)=>`<button data-build-tree="${i}" class="${i===index?'active':''}" aria-pressed="${i===index}"><span>${esc(treeName(t))}</span><strong>${t.points}</strong></button>`).join('')}</div>${warning(view)}${renderTree(view.trees[index])}`;
 }
 function renderAll(player){
  const view=expandBuild(player);
  if(!view||view.status==='unavailable'||view.trees?.length!==3)return '';
  registerBuild(view);
  return warning(view)+`<div class="guild-profile-talent-trees">${view.trees.map(tree=>`
   <section class="guild-profile-talent-tree"><h4>${esc(treeName(tree))} <span>${tree.points}</span></h4>${renderTree(tree)}</section>`).join('')}</div>`;
 }
 const matchKey=name=>String(name??'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const treeKey=name=>({shadowmagic:'shadow',feralcombat:'feral'})[matchKey(name)]??matchKey(name);
 function renderBlizzard(className,build){
  const catalog=catalogs[className];
  if(!catalog?.length||!build?.trees?.length)return '';
  const remaining=new Map(build.trees.map(tree=>[treeKey(tree.name),tree]));
  const trees=catalog.map(tree=>{
   const equipped=remaining.get(treeKey(tree.name));
   remaining.delete(treeKey(tree.name));
   const unmatched=new Set(equipped?.talents??[]);
   const nodes=tree.nodes.map(node=>{
    const learned=[...unmatched].find(t=>t.id===node.definitionID)
     ??[...unmatched].find(t=>t.spellID===node.spellID&&matchKey(t.name)===matchKey(node.name))
     ??[...unmatched].find(t=>matchKey(t.name)===matchKey(node.name));
    if(learned)unmatched.delete(learned);
    return {...node,rank:learned?.rank??0,description:learned?.description,iconURL:learned?.iconURL||node.iconURL};
   });
   return {name:tree.name,points:equipped?.points??0,nodes,unmatched:[...unmatched]};
  });
  const prefix='blizzard-talent-';
  registerBuild({trees},prefix);
  const unresolved=[...trees.flatMap(tree=>tree.unmatched),...[...remaining.values()].flatMap(tree=>tree.talents)];
  return `<div class="guild-profile-talent-trees">${trees.map(tree=>`
   <section class="guild-profile-talent-tree"><h4>${esc(treeName(tree))} <span>${tree.points}</span></h4>${renderTree(tree,prefix)}</section>`).join('')}</div>
   ${unresolved.length?`<p class="build-warning">Таланты Blizzard без позиции в дереве: ${unresolved.map(t=>esc(t.name)+' ('+t.rank+')').join(', ')}</p>`:''}`;
 }
 return {render,renderAll,renderBlizzard,configure(value){catalogs=value??{};}};
})();
