import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {normalizeMetadata} from './item-metadata.mjs';
import {normalizeWowsims} from './wowsims.mjs';
import {loadGuild} from './guild-store.mjs';
const root=new URL('../',import.meta.url),file=new URL('data/live.json',root),cacheFile=new URL('.cache/items.json',root);
const dataset=JSON.parse(await readFile(file,'utf8'));
const guild=await loadGuild(),imports=await loadGuild('imports'),allSnapshots=[...dataset.snapshots,...[...guild.reports,...imports.reports].flatMap(r=>(r.fights??[]).map(f=>({players:f.players})))];
let cache={};try{cache=JSON.parse(await readFile(cacheFile,'utf8'));}catch{}
const ids=[...new Set(allSnapshots.flatMap(s=>s.players.flatMap(p=>Object.values(p.equipment).flat().map(i=>Number(i.itemID)))))].filter(id=>Number.isSafeInteger(id)&&id>0);
const items={},failures=[];let fetched=0;
async function loadWowsims(name){
  const path=new URL('.cache/wowsims-'+name,root);
  try{const saved=JSON.parse(await readFile(path,'utf8'));if(Date.now()-saved.savedAt<6*3600*1000)return saved.data;}catch{}
  const response=await fetch('https://raw.githubusercontent.com/wowsims/forever/master/assets/database/'+name,{signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error('wowsims database unavailable');
  const data=await response.json();await mkdir(new URL('.cache/',root),{recursive:true});await writeFile(path,JSON.stringify({savedAt:Date.now(),data}));return data;
}
let clientItems=new Map(),clientTips={},clientSpells={};
try{
  const results=await Promise.all([loadWowsims('db.json'),loadWowsims('tooltips.json'),loadWowsims('tooltips_extra.json')]);
  clientItems=new Map(results[0].items.map(item=>[item.id,item]));clientTips={...results[2].items,...results[1].items};clientSpells={...results[2].spells,...results[1].spells};
}catch{console.warn('wowsims source unavailable; using cached/public fallback metadata.');}
const levels=new Map(allSnapshots.flatMap(s=>s.players.flatMap(p=>Object.values(p.equipment).flat().map(i=>[Number(i.itemID),i.itemLevel]))));
let fromClient=0,attempted=0;
for(const id of ids){
  const client=normalizeWowsims(clientItems.get(id),clientTips[id],clientSpells,levels.get(id));
  if(client){if(!client.iconURL&&cache[id]?.iconURL)client.iconURL=cache[id].iconURL;items[id]=client;fromClient++;continue;}
  if(cache[id]?.fetchedAt&&Date.now()-Date.parse(cache[id].fetchedAt)<6*3600*1000){items[id]=cache[id];continue;}
  if(attempted>=40){if(cache[id])items[id]={...cache[id],stale:true};else if(dataset.items?.[id])items[id]=dataset.items[id];failures.push(id);continue;}
  attempted++;
  try{
    let response;
    for(let attempt=0;attempt<2;attempt++){
      // Public endpoint, no Warcraft Logs headers or secrets attached.
      response=await fetch(`https://thewowdb.com/api/v1/forever/item/${id}`,{signal:AbortSignal.timeout(20000)});
      if(response.status!==429)break;
      const delay=Math.min(60,Math.max(1,Number(response.headers.get('retry-after'))||3));
      await new Promise(resolve=>setTimeout(resolve,delay*1000));
    }
    if(!response.ok)throw Error(`HTTP ${response.status}`);
    items[id]=normalizeMetadata(await response.json(),id);cache[id]=items[id];fetched++;
  }catch(error){
    failures.push(id);
    // Keep an older verified record with its original date and flag it for the UI.
    if(cache[id])items[id]={...cache[id],stale:true};
    console.warn(`Metadata unavailable for item ${id}; keeping the WCL item reference.`);
  }
  // The documented public limit refills at 2 requests/second.
  await new Promise(resolve=>setTimeout(resolve,550));
}
dataset.items=items;dataset.itemMetadata={source:'wowsims Forever + TheWoWDB',sourceURL:'https://github.com/wowsims/forever',updatedAt:new Date().toISOString(),fromClient,requested:ids.length,available:Object.keys(items).length,missing:failures};
await mkdir(new URL('.cache/',root),{recursive:true});await writeFile(cacheFile,JSON.stringify(cache));
const temp=new URL('data/live.json.tmp',root);await writeFile(temp,JSON.stringify(dataset,null,2)+'\n');await rename(temp,file);
console.log(`Item metadata: ${Object.keys(items).length}/${ids.length} available, ${fromClient} from client data, ${fetched} fallback fetched, ${failures.length} failed.`);
