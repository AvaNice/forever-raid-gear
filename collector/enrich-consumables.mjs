import {consumableIndex,extractConsumables} from './consumables.mjs';
import {createAPI,QuotaPause,stageBudget,waitingForReset,rememberQuotaWindow,diagnostics} from './api.mjs';
import {readJSON,writeJSON} from './dataset.mjs';
import {playerKey} from './queue.mjs';
const config=await readJSON('collector/config.json'),dataset=await readJSON('data/live.json');
const state=await readJSON('.queue/state.json',{jobs:{}});
if(waitingForReset(state)){console.log(`Waiting for API reset at ${new Date(state.cooldownUntil).toISOString()}`);process.exit(0);}
const db=await readJSON('.cache/wowsims-db.json'),index=consumableIndex(db.data.consumables),cache=await readJSON('.cache/combat-consumables.json',{});
const api=await createAPI(config,{state,bucket:'top',save:()=>writeJSON('.queue/state.json',state)});api.gate.stage(stageBudget('consumables',config,api.gate.quota));
console.log(`Consumable budget: ${api.gate.stageLimit} remaining application points.`);
let fetched=0,available=0,paused=null,retryUntil=0;
const readyCount=s=>s.players.filter(p=>p.rank<=config.consumableLimit&&p.consumables?.status==='available').length;
const ordered=[...dataset.snapshots].sort((a,b)=>readyCount(a)-readyCount(b)||(Date.parse(a.consumablesVisitedAt)||0)-(Date.parse(b.consumablesVisitedAt)||0));
outer:for(const snapshot of ordered){
 for(const player of snapshot.players.filter(p=>p.rank>config.consumableLimit))delete player.consumables;
 let batchFetched=0;
 for(const player of snapshot.players.filter(p=>p.rank<=config.consumableLimit)){
  if(player.consumables?.status==='available'){available++;continue;}
  const cached=cache[playerKey(player)];if(cached?.data?.status==='available'){player.consumables=cached.data;available++;continue;}
  if((player.consumableRetryAt??0)>Date.now())continue;
  if(!Number.isInteger(player.actorID)){player.consumables={status:'unavailable',effects:[]};continue;}
  if(batchFetched>=(config.batchSize??10))break;
  batchFetched++;
  try{
   const data=await api.query('query($code:String!,$fight:Int!,$source:Int!){reportData{report(code:$code){fights(fightIDs:[$fight]){id startTime endTime} buffs:table(fightIDs:[$fight],dataType:Buffs,sourceID:$source) casts:table(fightIDs:[$fight],dataType:Casts,sourceID:$source)}}}',{code:player.report.code,fight:player.report.fightID,source:player.actorID},3);
   const report=data.reportData?.report,result=extractConsumables(report?.buffs,report?.casts,report?.fights?.[0],index);
   player.consumables=result;fetched++;if(result.status==='available'){available++;cache[playerKey(player)]={savedAt:Date.now(),data:result};}else player.consumableRetryAt=Date.now()+6*3600000;
  }catch(error){if(error instanceof QuotaPause){paused=error.message;retryUntil=error.retryAt??0;break outer;}player.consumableRetryAt=Date.now()+6*3600000;console.warn(`Consumable data deferred: ${error.message}`);}
 }
 snapshot.consumablesVisitedAt=new Date().toISOString();
}
const totalAvailable=dataset.snapshots.reduce((n,s)=>n+s.players.filter(p=>p.rank<=config.consumableLimit&&p.consumables?.status==='available').length,0);
dataset.consumableMetadata={updatedAt:new Date().toISOString(),available:totalAvailable,processedAvailable:available,fetched,paused,limit:config.consumableLimit,applicationSpent:api.gate.spent,source:'Warcraft Logs buff and cast tables'};
dataset.consumableMetadata.diagnostics=diagnostics(api,config,paused);console.log('CONSUMABLE DIAGNOSTICS',JSON.stringify(dataset.consumableMetadata.diagnostics));
rememberQuotaWindow(state,api.gate,config);if(retryUntil)state.cooldownUntil=Math.max(state.cooldownUntil??0,retryUntil);await writeJSON('.queue/state.json',state);
await writeJSON('.cache/combat-consumables.json',Object.fromEntries(Object.entries(cache).sort((a,b)=>b[1].savedAt-a[1].savedAt).slice(0,2000)));
await writeJSON('data/live.json',dataset);console.log(`Consumables: ${totalAvailable} players available, ${fetched} fetched; paused: ${paused??'no'}.`);
