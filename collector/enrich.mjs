import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {normalizeMetadata} from './item-metadata.mjs';
const root=new URL('../',import.meta.url),file=new URL('data/live.json',root),cacheFile=new URL('.cache/items.json',root);
const dataset=JSON.parse(await readFile(file,'utf8'));
let cache={};try{cache=JSON.parse(await readFile(cacheFile,'utf8'));}catch{}
const ids=[...new Set(dataset.snapshots.flatMap(s=>s.players.flatMap(p=>Object.values(p.equipment).flat().map(i=>Number(i.itemID)))))].filter(id=>Number.isSafeInteger(id)&&id>0);
const items={},failures=[];let fetched=0;
for(const id of ids){
  if(cache[id]?.fetchedAt&&Date.now()-Date.parse(cache[id].fetchedAt)<6*3600*1000){items[id]=cache[id];continue;}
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
dataset.items=items;dataset.itemMetadata={source:'TheWoWDB',sourceURL:'https://thewowdb.com/developers/',updatedAt:new Date().toISOString(),requested:ids.length,available:Object.keys(items).length,missing:failures};
await mkdir(new URL('.cache/',root),{recursive:true});await writeFile(cacheFile,JSON.stringify(cache));
const temp=new URL('data/live.json.tmp',root);await writeFile(temp,JSON.stringify(dataset,null,2)+'\n');await rename(temp,file);
console.log(`Item metadata: ${Object.keys(items).length}/${ids.length} available, ${fetched} fetched, ${failures.length} failed.`);
