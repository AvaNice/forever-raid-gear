import {pathToFileURL} from 'node:url';
import {readJSON,writeJSON} from './dataset.mjs';

const source='https://raw.githubusercontent.com/wowsims/forever/master/assets/database/';
function spellText(value){
 if(!Array.isArray(value))return '';
 const parts=value.map(part=>{
  if(typeof part==='string'||typeof part==='number')return String(part);
  if(part&&Object.hasOwn(part,'n'))return '…';
  return null;
 });
 if(parts.includes(null)||!parts.some(part=>part!=='…'&&part.trim()))return '';
 return parts.join('').replace(/… to …/g,'…').trim();
}

export function collectTalentDescriptions(catalogs,spells){
 const result={};
 for(const trees of Object.values(catalogs??{})){
  for(const tree of trees)for(const node of tree.nodes){
   const entry=spells[node.spellID];
   if(!entry)continue;
   const description=spellText(entry.d),ranks=Array.isArray(entry.x)?entry.x.map(spellText):[];
   if(description||ranks.some(Boolean))result[node.spellID]={description,ranks};
  }
 }
 return result;
}

async function main(){
 const preview=process.argv.includes('--local-preview');
 const live=preview
  ?await fetch('http://127.0.0.1:4173/data/live.json').then(response=>{
   if(!response.ok)throw Error('Live talent catalog HTTP '+response.status);
   return response.json();
  })
  :await readJSON('data/live.json',{});
 if(!live.talentCatalogs)return;
 const sources=await Promise.allSettled(['tooltips_extra','tooltips'].map(async name=>{
  const cached=await readJSON('.cache/wowsims-'+name+'.json',null);
  if(cached?.data?.spells)return cached.data.spells;
  const response=await fetch(source+name+'.json',{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Talent source HTTP '+response.status);
  return (await response.json()).spells;
 }));
 const spells=Object.assign({},...sources.filter(result=>result.status==='fulfilled').map(result=>result.value));
 const descriptions=collectTalentDescriptions(live.talentCatalogs,spells);
 if(!Object.keys(descriptions).length){console.warn('Talent descriptions unavailable. Keeping previous data.');return;}
 const path='data/guild/talenttips.json';
 const cached=await readJSON(path,{spells:{}});
 await writeJSON(path,{spells:{...cached.spells,...descriptions}});
 console.log(`Talent descriptions refreshed for ${Object.keys(descriptions).length} spells.`);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();