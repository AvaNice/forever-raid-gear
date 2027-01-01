import {readFile,writeFile} from 'node:fs/promises';

const revision='e9a5db42ee9843be35f5ce76a89b5a14b87a5e87';
const base='https://raw.githubusercontent.com/wowsims/forever/'+revision+'/assets/database/';
const catalogs=await Promise.all(['tooltips_extra.json','tooltips.json'].map(async file=>{
 const response=await fetch(base+file,{signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error(file+' HTTP '+response.status);
 const data=await response.json();
 if(!data.spells||!Object.keys(data.spells).length)throw Error('Missing spell data in '+file);
 return data.spells;
}));
const rows=Object.entries(Object.assign({},...catalogs)).map(([id,spell])=>({
 id:Number(id),rank:Number(/^Rank (\d+)$/.exec(spell.r??'')?.[1])||0,
 family:spell.n&&spell.i&&spell.i!=='temp'?JSON.stringify([spell.n,spell.i]):null
})).filter(row=>Number.isSafeInteger(row.id)&&row.id>0);
// Rank 11 books for these two spells are in the client data but have no confirmed live Forever source.
// https://talentsforever.com/druid/abilities/healing-touch
// https://talentsforever.com/druid/abilities/rejuvenation
const liveRankCaps=new Map([
 [JSON.stringify(['Healing Touch','spell_nature_healingtouch']),10],
 [JSON.stringify(['Rejuvenation','spell_nature_rejuvenation']),10]
]);
const maximum=new Map();
for(const {family,rank} of rows){
 if(family&&rank)maximum.set(family,Math.max(Math.min(rank,liveRankCaps.get(family)??rank),maximum.get(family)??0));
}
const ranked=Object.fromEntries(rows.filter(row=>row.rank).map(({id,rank,family})=>[id,[rank,maximum.has(family)?Math.max(rank,maximum.get(family)):null]]));
const unranked=rows.filter(row=>!row.rank).map(({id})=>id);
const path=new URL('../locales/spells.json',import.meta.url);
const localized=JSON.parse(await readFile(path,'utf8'));
localized.rankCatalog={source:'https://github.com/wowsims/forever/tree/'+revision+'/assets/database',ranked,unranked};
await writeFile(path,JSON.stringify(localized)+'\n');
console.log('Wrote '+Object.keys(ranked).length+' ranked spell IDs and '+unranked.length+' unranked IDs.');
