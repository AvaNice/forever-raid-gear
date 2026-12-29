export const slotNames = ['head','neck','shoulders','shirt','chest','waist','legs','feet','wrists','hands','rings','rings','trinkets','trinkets','back','weapon','offhand','relic','tabard'];
export const groups = [...new Set(slotNames.filter(Boolean))];
function itemEnchants(item){
  const enchants=[];
  let observed=false;
  for(const [key,kind] of [['permanentEnchant','permanent'],['temporaryEnchant','temporary'],['onUseEnchant','on-use']]){
    const raw=item[key];
    const id=typeof raw==='number'||typeof raw==='string'&&/^\d+$/.test(raw)?Number(raw):null;
    const name=typeof item[key+'Name']==='string'?item[key+'Name'].trim():'';
    const known=Number.isSafeInteger(id)&&id>=0;
    if(known||name)observed=true;
    if(known&&id>0||name)enchants.push({kind,id:known&&id>0?id:null,name:name||null});
  }
  return observed?enchants:undefined;
}

export function normalizeGear(gear) {
  if (!Array.isArray(gear)) return null;
  const equipment = Object.fromEntries(groups.map(slot => [slot, []]));
  for (const raw of gear) {
    // WCL combatant gear uses zero-based inventory slots. Never infer slots from array position.
    const slot = slotNames[raw.slot];
    const id = Number(raw.id ?? raw.itemID);
    if (!slot || !Number.isInteger(id) || id <= 0) continue;
    const iconName=typeof raw.icon==='string'?raw.icon.match(/(?:^|\/)([a-zA-Z0-9_]+?)(?:\.(?:jpg|png))?$/)?.[1]:null;
    const iconURL=iconName?`https://wow.zamimg.com/images/wow/icons/large/${iconName.toLowerCase()}.jpg`:null;
    const qualities=['poor','common','uncommon','rare','epic','legendary','artifact'];
    const quality=Number.isInteger(raw.quality)?qualities[raw.quality]:qualities.includes(raw.quality)?raw.quality:null;
    const enchants=itemEnchants(raw);
    const permanentID=typeof raw.permanentEnchant==='number'||typeof raw.permanentEnchant==='string'&&/^\d+$/.test(raw.permanentEnchant)
      ?Number(raw.permanentEnchant):null;
    const hasPermanentEnchant=enchants?.some(enchant=>enchant.kind==='permanent')?true:permanentID===0?false:undefined;
    equipment[slot].push({id:String(id),itemID:id,slot,inventorySlot:Number(raw.slot),variant:0,name:raw.name || `Предмет #${id}`,source:'Warcraft Logs · экипировка из боя',itemLevel:raw.itemLevel ?? null,quality:quality??null,iconURL,...(enchants===undefined?{}:{enchants}),
      ...(hasPermanentEnchant===undefined?{}:{hasPermanentEnchant})});
  }
  return Object.values(equipment).some(items => items.length) ? equipment : null;
}
export function identity(row) {
  if (row.id != null) return `character:${row.id}`;
  if (!row.name) throw new Error('Ranking row has no character identity');
  const server=row.server || {};
  return JSON.stringify([row.name,server.id ?? server.name ?? '',server.region ?? row.region ?? '']);
}
export function reportRef(row) {
  const code=row.report?.code;
  const fightID=Number(row.report?.fightID);
  if (typeof code !== 'string' || !/^[a-zA-Z0-9]+$/.test(code) || !Number.isInteger(fightID) || fightID<=0) return null;
  return {code,fightID};
}
export function directGear(row) { return normalizeGear(row.combatantInfo?.gear ?? row.gear); }
export function detailsGear(details,row) {
  return directGear(detailsPlayer(details,row)??{});
}
export function detailsPlayer(details,row) {
  const root=details?.data?.playerDetails ?? details?.playerDetails ?? details?.data ?? details;
  const players=Array.isArray(root)?root:Object.values(root || {}).flatMap(value=>Array.isArray(value)?value:[]);
  // Match source actor ID if available; names must be unique within this single fight otherwise.
  const actorID=row.report?.actorID;
  const matches=players.filter(p=>actorID!=null ? Number(p.id)===Number(actorID) : p.name===row.name);
  if (matches.length!==1) return null;
  return matches[0];
}
