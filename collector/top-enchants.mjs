import {detailsGear,detailsPlayer} from './normalize.mjs';
import {prefetchReports} from './report-batch.mjs';
import {QuotaPause} from './api.mjs';
export const topEnchantVersion=1;
export function mergeGearEnchants(equipment,detailed){
 if(!equipment||!detailed)return equipment;
 for(const [slot,items] of Object.entries(equipment))for(const item of items){
  const peers=detailed[slot]??[];
  const exact=Number.isInteger(item.inventorySlot)?peers.find(x=>x.inventorySlot===item.inventorySlot&&x.itemID===item.itemID):null;
  const same=peers.filter(x=>x.itemID===item.itemID);
  const match=Number.isInteger(item.inventorySlot)?exact:same.length===1&&items.filter(x=>x.itemID===item.itemID).length===1?same[0]:null;
  if(match?.enchants!==undefined)item.enchants=match.enchants;
 }
 return equipment;
}
export function applyTopEnchants(player,details){
 const row={...player,report:{...player.report,...(Number.isInteger(player.actorID)?{actorID:player.actorID}:{})}};
 if(!detailsPlayer(details,row))return false;
 const detailed=detailsGear(details,row);if(!detailed)return false;
 mergeGearEnchants(player.equipment,detailed);player.gearEnchantVersion=topEnchantVersion;return true;
}
export async function backfillTopEnchants(snapshots,reports,api,checkpoint,now=Date.now()){
 const pending=snapshots.flatMap(s=>(s.players??[]).filter(p=>p.report&&p.gearEnchantVersion!==topEnchantVersion&&(p.enchantsRetryAt??0)<=now));
 const missing=[];let changed=0;
 for(const player of pending){const key=player.report.code+':'+player.report.fightID,data=reports[key]?.data;if(data){if(applyTopEnchants(player,data))changed++;else player.enchantsRetryAt=now+3600000;}else missing.push(player);}
 const refs=new Map();for(const p of missing){const key=p.report.code+':'+p.report.fightID;if(!refs.has(key)&&refs.size<4)refs.set(key,p);}
 try{
  if(refs.size)await prefetchReports([...refs.values()],reports,api);
  for(const p of missing){const key=p.report.code+':'+p.report.fightID;if(!refs.has(key))continue;const data=reports[key]?.data;if(data&&applyTopEnchants(p,data))changed++;else if(data)p.enchantsRetryAt=now+3600000;}
 }catch(error){if(error instanceof QuotaPause){console.log('Top enchant backfill waits for its quota.');}else console.warn('Top enchant backfill deferred: '+error.message);}
 if(changed)console.log('Top enchant records enriched: '+changed);
 await checkpoint();
}
