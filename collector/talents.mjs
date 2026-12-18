export function numericCSV(text){
  const [header,...lines]=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);const fields=header.split(',');
  return lines.filter(Boolean).map(line=>Object.fromEntries(line.split(',').map((value,i)=>[fields[i],Number(value)])));
}
export function makeTalentCatalog(trees,entries,links,spells={}){
  const byDefinition=new Map();
  for(const entry of entries){if(!byDefinition.has(entry.TraitDefinitionID))byDefinition.set(entry.TraitDefinitionID,[]);byDefinition.get(entry.TraitDefinitionID).push(entry);}
  const byEntry=new Map();for(const link of links){if(!byEntry.has(link.TraitNodeEntryID))byEntry.set(link.TraitNodeEntryID,[]);byEntry.get(link.TraitNodeEntryID).push(link.TraitNodeID);}
  return trees.map(tree=>({name:tree.name,nodes:tree.talents.map(t=>{
    const icon=spells[t.spellId]?.i;
    return {definitionID:t.definitionId,name:t.fancyName,maxPoints:t.maxPoints,spellID:t.spellId,row:t.location.rowIdx,col:t.location.colIdx,requires:t.prereqLocation??null,iconURL:typeof icon==='string'&&/^[\w]+$/.test(icon)?`https://wow.zamimg.com/images/wow/icons/large/${icon.toLowerCase()}.jpg`:null,entries:(byDefinition.get(t.definitionId)??[]).map(e=>({id:e.ID,maxRanks:e.MaxRanks,nodeIDs:byEntry.get(e.ID)??[]}))};
  })}));
}
export function resolveTalents(build,catalog){
  const raw=build?.talentTree?.length?build.talentTree:(build?.talents??[]).map(t=>({id:t.talentID,rank:t.points}));
  if(!Array.isArray(raw)||!raw.length)return {status:'unavailable',trees:[],totalPoints:0,unresolved:[]};
  const index=new Map();catalog.forEach((tree,treeIndex)=>tree.nodes.forEach(node=>node.entries.forEach(e=>index.set(e.id,{node,e,treeIndex}))));
  const points=new Map(),unresolved=[];
  for(const selected of raw){
    const hit=index.get(selected.id);
    if(!hit||!Number.isInteger(selected.rank)||selected.rank<0||selected.rank>hit.node.maxPoints||selected.rank>hit.e.maxRanks||(selected.nodeID!=null&&!hit.e.nodeIDs.includes(selected.nodeID))||points.has(hit.node.definitionID)) {unresolved.push(selected);continue;}
    points.set(hit.node.definitionID,selected.rank);
  }
  const trees=catalog.map(tree=>({...tree,nodes:tree.nodes.map(({entries,...node})=>({...node,rank:points.get(node.definitionID)??0})),points:tree.nodes.reduce((sum,n)=>sum+(points.get(n.definitionID)??0),0)}));
  return {status:unresolved.length?'partial':'complete',trees,totalPoints:trees.reduce((sum,t)=>sum+t.points,0),unresolved};
}
