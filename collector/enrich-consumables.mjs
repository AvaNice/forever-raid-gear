import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {consumableIndex,extractConsumables} from './consumables.mjs';
const root=new URL('../',import.meta.url),file=new URL('data/live.json',root),dataset=JSON.parse(await readFile(file,'utf8'));
const db=JSON.parse(await readFile(new URL('.cache/wowsims-db.json',root),'utf8')).data;
const index=consumableIndex(db.consumables),cacheFile=new URL('.cache/combat-consumables.json',root);let cache={};try{cache=JSON.parse(await readFile(cacheFile,'utf8'));}catch{}
const id=process.env.WCL_CLIENT_ID,secret=process.env.WCL_CLIENT_SECRET;
if(!id||!secret)throw Error('Missing WCL repository secrets');
const auth=await fetch('https://www.warcraftlogs.com/oauth/token',{method:'POST',headers:{Authorization:`Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});if(!auth.ok)throw Error(`OAuth HTTP ${auth.status}`);const {access_token:token}=await auth.json();console.log(`::add-mask::${token}`);
let quota=null;
async function query(query,variables={}){
 if(quota&&quota.limitPerHour-quota.pointsSpentThisHour<25)throw Error('Hourly quota reserve reached');
 const r=await fetch('https://www.warcraftlogs.com/api/v2/client',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(`API HTTP ${r.status}`);const body=await r.json();if(body.errors?.length)throw Error('Consumable query rejected');if(body.data?.rateLimitData)quota=body.data.rateLimitData;return body.data;
}
await query('{rateLimitData{limitPerHour pointsSpentThisHour pointsResetIn}}');
let fetched=0,available=0;
for(const snapshot of dataset.snapshots)for(const player of snapshot.players){
 const key=`${player.report.code}:${player.report.fightID}:${player.name}`;
 if(cache[key]&&Date.now()-cache[key].savedAt<3*24*3600000){player.consumables=cache[key].data;if(player.consumables.status==='available')available++;continue;}
 if(!Number.isInteger(player.actorID)){player.consumables={status:'unavailable',effects:[]};continue;}
 try{
  const data=await query('query($code:String!,$fight:Int!,$source:Int!){reportData{report(code:$code){fights(fightIDs:[$fight]){id startTime endTime} buffs:table(fightIDs:[$fight],dataType:Buffs,sourceID:$source) casts:table(fightIDs:[$fight],dataType:Casts,sourceID:$source)}} rateLimitData{limitPerHour pointsSpentThisHour pointsResetIn}}',{code:player.report.code,fight:player.report.fightID,source:player.actorID});
  const report=data.reportData?.report;player.consumables=extractConsumables(report?.buffs,report?.casts,report?.fights?.[0],index);cache[key]={savedAt:Date.now(),data:player.consumables};fetched++;if(player.consumables.status==='available')available++;
 }catch(error){player.consumables={status:'unavailable',effects:[]};console.warn(`Consumable data deferred: ${error.message}`);}
}
dataset.consumableMetadata={updatedAt:new Date().toISOString(),available,fetched,source:'Warcraft Logs buff and cast tables'};
await mkdir(new URL('.cache/',root),{recursive:true});await writeFile(cacheFile,JSON.stringify(cache));await writeFile(file,JSON.stringify(dataset,null,2)+'\n');console.log(`Consumables: ${available} players available, ${fetched} fetched.`);
