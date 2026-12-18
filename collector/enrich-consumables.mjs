import {consumableIndex,extractConsumables} from './consumables.mjs';
import {createAPI,QuotaPause,stageBudget} from './api.mjs';
import {readJSON,writeJSON} from './dataset.mjs';
import {playerKey} from './queue.mjs';
const config=await readJSON('collector/config.json'),dataset=await readJSON('data/live.json');
const db=await readJSON('.cache/wowsims-db.json'),index=consumableIndex(db.data.consumables),cache=await readJSON('.cache/combat-consumables.json',{});
const api=await createAPI(config);api.gate.stage(stageBudget('consumables',config,api.gate.quota));
console.log(`Consumable budget: ${api.gate.stageLimit} remaining application points.`);
let fetched=0,available=0,paused=null;
outer:for(const snapshot of dataset.snapshots){
 for(const player of snapshot.players.slice(config.consumableLimit))delete player.consumables;
 for(const player of snapshot.players.slice(0,config.consumableLimit)){
  if(player.consumables?.status==='available'){available++;continue;}
  const cached=cache[playerKey(player)];if(cached?.data?.status==='available'){player.consumables=cached.data;available++;continue;}
  if((player.consumableRetryAt??0)>Date.now())continue;
  if(!Number.isInteger(player.actorID)){player.consumables={status:'unavailable',effects:[]};continue;}
  try{
   const data=await api.query('query($code:String!,$fight:Int!,$source:Int!){reportData{report(code:$code){fights(fightIDs:[$fight]){id startTime endTime} buffs:table(fightIDs:[$fight],dataType:Buffs,sourceID:$source) casts:table(fightIDs:[$fight],dataType:Casts,sourceID:$source)}}}',{code:player.report.code,fight:player.report.fightID,source:player.actorID},3);
   const report=data.reportData?.report,result=extractConsumables(report?.buffs,report?.casts,report?.fights?.[0],index);
   player.consumables=result;fetched++;if(result.status==='available'){available++;cache[playerKey(player)]={savedAt:Date.now(),data:result};}else player.consumableRetryAt=Date.now()+6*3600000;
  }catch(error){if(error instanceof QuotaPause){paused=error.message;break outer;}player.consumableRetryAt=Date.now()+6*3600000;console.warn(`Consumable data deferred: ${error.message}`);}
 }
}
dataset.consumableMetadata={updatedAt:new Date().toISOString(),available,fetched,paused,limit:config.consumableLimit,applicationSpent:api.gate.spent,source:'Warcraft Logs buff and cast tables'};
await writeJSON('.cache/combat-consumables.json',Object.fromEntries(Object.entries(cache).sort((a,b)=>b[1].savedAt-a[1].savedAt).slice(0,2000)));
await writeJSON('data/live.json',dataset);console.log(`Consumables: ${available} players available, ${fetched} fetched; paused: ${paused??'no'}.`);
