const iconHosts = new Set(['thewowdb.com','render.worldofwarcraft.com','wow.zamimg.com']);
export function safeIconURL(value){
  try { const url=new URL(value);return url.protocol==='https:'&&iconHosts.has(url.hostname)&&!url.username&&!url.password?url.href:null; } catch { return null; }
}
const plain=value=>typeof value==='string'?value.slice(0,2000):null;
const number=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
export function normalizeMetadata(raw,id,now=new Date().toISOString()){
  if(raw?.version!=='forever'||Number(raw.id)!==id||!raw.name)throw Error('Item database version or ID mismatch');
  const sourceURL=raw.links?.html;
  if(typeof sourceURL!=='string'||!sourceURL.startsWith('https://thewowdb.com/wow-forever/item/'))throw Error('Unexpected item source');
  const stats=(Array.isArray(raw.stats)?raw.stats:[]).filter(s=>typeof s.name==='string'&&number(s.value)!==null).map(s=>({name:plain(s.name),value:s.value,equip:plain(s.equip)}));
  const effects=(Array.isArray(raw.effects)?raw.effects:[]).map(e=>plain(typeof e==='string'?e:e?.description??e?.text)).filter(Boolean);
  return {id,name:plain(raw.name),quality:['poor','common','uncommon','rare','epic','legendary','artifact'].includes(raw.quality)?raw.quality:'common',iconURL:safeIconURL(raw.icon_url),itemLevel:number(raw.item_level),requiredLevel:number(raw.required_level),slot:plain(raw.slot),subtype:plain(raw.item_subtype),binding:plain(raw.binding),armor:number(raw.armor),stats,effects,weapon:raw.weapon?{min:number(raw.weapon.damage_min),max:number(raw.weapon.damage_max),dps:number(raw.weapon.dps),speed:number(raw.weapon.speed)}:null,flavor:plain(raw.flavor),unique:plain(raw.unique),classes:Array.isArray(raw.classes)?raw.classes.filter(c=>typeof c==='string'):[],build:plain(raw.build),source:'TheWoWDB',sourceURL,fetchedAt:now};
}
