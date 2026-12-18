const categories={1:'potion',2:'flask',3:'food',4:'other',5:'explosive',6:'weapon',7:'other',10:'other',11:'elixir',12:'other',13:'weapon'};
export function durationSeconds(text){
 const values=[...text.matchAll(/\b(?:for|lasts(?:\s+for)?)\s+(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/gi)].map(m=>Number(m[1])*(/^h/i.test(m[2])?3600:/^m/i.test(m[2])?60:1));
 const unique=[...new Set(values)];return unique.length===1&&Number.isFinite(unique[0])&&unique[0]>0?unique[0]:null;
}
export function makeConsumableCatalog(consumables,spells){
 const catalog={};
 for(const item of consumables){
  const category=categories[item.type]??(item.name?.startsWith('Juju ')?'other':null);if(!category)continue;
  const buffs={};for(const effect of item.itemEffects??[]){
   const spell=spells[effect.buffId];if(!spell)continue;
   const parts=Array.isArray(spell.d)?spell.d:[],text=parts.filter(p=>typeof p==='string').join(' ');
   buffs[effect.buffId]={durationSeconds:durationSeconds(text),survivesDeath:/(?:does not|do not|will not) persist/i.test(text)?false:/persists? through death/i.test(text)?true:null,description:parts.every(p=>typeof p==='string'||typeof p==='number')?parts.join(''):null};
  }
  catalog[item.id]={id:item.id,name:item.name,category,groupKey:category==='flask'?'flask':item.groupKey??(category==='food'?'food':`item:${item.id}`),groupName:item.groupName??null,buffs,source:'wowsims Forever'};
 }
 return catalog;
}
