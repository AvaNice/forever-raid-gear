import {detailPlayers} from './guild-analysis.mjs';
import {normalizeGear} from './normalize.mjs';
import {reportBatchQuery} from './report-batch.mjs';
import {QuotaPause} from './api.mjs';

export const fightEnchantVersion=1;

export function applyFightEnchants(fight,details){
 const actors=new Map(detailPlayers(details).map(player=>[Number(player.id),player]));
 if(!actors.size)return false;
 for(const player of fight.players){
  const actor=actors.get(Number(player.actorID));
  const equipment=normalizeGear(actor?.combatantInfo?.gear??actor?.gear);
  if(!equipment)continue;
  for(const [slot,items] of Object.entries(player.equipment??{})){
   const current=equipment[slot]??[];
   for(const item of items){
    const exact=Number.isInteger(item.inventorySlot)
     ?current.find(candidate=>candidate.inventorySlot===item.inventorySlot&&candidate.itemID===item.itemID)
     :null;
    const sameItem=current.filter(candidate=>candidate.itemID===item.itemID);
    const matching=Number.isInteger(item.inventorySlot)?exact:sameItem.length===1&&items.filter(candidate=>candidate.itemID===item.itemID).length===1?sameItem[0]:null;
    if(matching?.enchants!==undefined)item.enchants=matching.enchants;
    if(matching?.hasPermanentEnchant!==undefined)item.hasPermanentEnchant=matching.hasPermanentEnchant;
   }
  }
 }
 fight.gearEnchantVersion=fightEnchantVersion;
 return true;
}

export async function backfillFightEnchants(reports,api,checkpoint){
 const now=Date.now();
 const batch=reports.filter(report=>!report.inaccessible&&/^[a-zA-Z0-9]+$/.test(report.code))
  .flatMap(report=>(report.fights??[]).filter(fight=>
   fight.gearEnchantVersion!==fightEnchantVersion&&(fight.enchantsRetryAt??0)<=now&&fight.players.some(p=>p.gearAvailable)
  ).map(fight=>({code:report.code,fightID:fight.id,fight})))
  .sort((a,b)=>b.fight.date-a.fight.date).slice(0,4);
 if(!batch.length)return;
 try{
  const request=reportBatchQuery(batch);
  const data=await api.query(request.query,request.variables,batch.length*2);
  batch.forEach(({fight},i)=>{
   if(!applyFightEnchants(fight,data.reportData?.['r'+i]?.playerDetails))fight.enchantsRetryAt=now+3600000;
   else delete fight.enchantsRetryAt;
  });
 }catch(error){
  if(error instanceof QuotaPause)throw error;
  for(const {fight} of batch)fight.enchantsRetryAt=now+3600000;
  console.warn('Historical fight enchants deferred: '+error.message);
 }
 await checkpoint();
}