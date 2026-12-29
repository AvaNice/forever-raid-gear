import raidConsumables from '../raid-consumables.js';

const categories={1:'potion',2:'flask',3:'food',4:'other',5:'explosive',6:'weapon',7:'other',10:'other',11:'elixir',12:'other',13:'weapon'};
export function consumableIndex(consumables){
 const index=new Map();
 for(const item of consumables){const category=categories[item.type]??(item.name?.startsWith('Juju ')?'other':null);if(!category)continue;
  for(const effect of item.itemEffects??[]){if(!effect.buffId)continue;if(!index.has(effect.buffId))index.set(effect.buffId,[]);index.get(effect.buffId).push({id:item.id,name:item.name,category});}
 }
 // Include known item spells missing from the sim-oriented upstream index.
 const upstreamSpells=new Set(index.keys());
 for(const item of raidConsumables.items)for(const spellID of item.spellIDs){
  if(upstreamSpells.has(spellID))continue;
  if(!index.has(spellID))index.set(spellID,[]);
  const matches=index.get(spellID);
  if(!matches.some(candidate=>candidate.id===item.itemID))matches.push({id:item.itemID,name:item.name,category:item.category});
 }
 return index;
}
export function extractConsumables(buffTable,castTable,fight,index){
 const auras=buffTable?.data?.auras,casts=castTable?.data?.entries;
 if(!Array.isArray(auras)&&!Array.isArray(casts))return {status:'unavailable',effects:[],castsAvailable:false};
 const result=new Map();
 function record(ability){
  const spellID=Number(ability.guid??ability.id),candidates=index.get(spellID)??[];
  const food=ability.name==='Well Fed';if(!candidates.length&&!food)return null;
  const unique=[...new Map(candidates.map(c=>[c.id,c])).values()];
  const category=unique[0]?.category??'food';
  return {spellID,name:unique.length===1?unique[0].name:ability.name,category,itemID:unique.length===1?unique[0].id:null,candidates:unique,iconURL:typeof ability.abilityIcon==='string'&&/^[\w]+\.jpg$/.test(ability.abilityIcon)?`https://wow.zamimg.com/images/wow/icons/large/${ability.abilityIcon}`:null,activeAtStart:false,observedBuff:false,casts:0};
 }
 const activeAtStart=aura=>(aura.bands??[]).some(b=>Number.isFinite(fight?.startTime)&&b.startTime<=fight.startTime+1000&&b.endTime>fight.startTime);
 for(const aura of Array.isArray(auras)?auras:[]){const row=record(aura);if(!row)continue;row.observedBuff=true;row.activeAtStart=activeAtStart(aura);result.set(row.spellID,row);}
 const names=new Set(Object.values({...raidConsumables.rules.statOverrides,...raidConsumables.rules.fallbackBuffs}).flat());
 const relevant=(Array.isArray(auras)?auras:[]).map(aura=>({aura,name:aura.name?.replace(/ \(Rank \d+\)$/i,'')}))
  .filter(({name})=>names.has(name));
 const classBuffsAtPull=Array.isArray(auras)&&Number.isFinite(fight?.startTime)&&relevant.every(({aura})=>Array.isArray(aura.bands))
  ?[...new Set(relevant.filter(({aura})=>activeAtStart(aura)).map(({name})=>name))]:undefined;
 for(const cast of Array.isArray(casts)?casts:[]){const candidate=record(cast);if(!candidate)continue;const row=result.get(candidate.spellID)??candidate;const total=Number(cast.total);row.casts=Number.isFinite(total)&&total>0?total:1;result.set(row.spellID,row);}
 return {status:'available',buffsAvailable:Array.isArray(auras),castsAvailable:Array.isArray(casts),effects:[...result.values()],
  ...(classBuffsAtPull?{classBuffsAtPull}:{})};
}
