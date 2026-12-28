import {pathToFileURL} from 'node:url';
import {readJSON,writeJSON} from './dataset.mjs';

const cachePath='data/guild/portraits.json';
const armoryHost='https://worldofwarcraft.blizzard.com';
const avatarPattern=/^https:\/\/render\.worldofwarcraft\.com\/forever-eu\/character\/[\d/]+-avatar\.jpg$/;
const modelPattern=/^https:\/\/render\.worldofwarcraft\.com\/forever-eu\/character\/[\d/]+-main(?:-sd)?-raw\.png$/;
const iconPattern=/^https:\/\/render\.worldofwarcraft\.com\/forever-eu\/icons\/\d+\/[\w-]+\.(?:jpg|png)$/;
const timeout=()=>AbortSignal.timeout(12000);
const hour=3600000;

export function armoryTooltip(item){
 return {
  binding:item.binding?.name??null,
  subtype:item.item_subclass?.name??null,
  armor:Number.isFinite(item.armor?.value)?item.armor.value:null,
  stats:(item.stats??[]).map(stat=>stat.display?.display_string).filter(value=>typeof value==='string'),
  effects:(item.spells??[]).map(spell=>spell.description).filter(value=>typeof value==='string'),
  weapon:item.weapon?{
   damage:item.weapon.damage?.display_string??null,
   speed:item.weapon.attack_speed?.display_string??null,
   dps:item.weapon.dps?.display_string??null
  }:null,
  durability:item.durability?.display_string??null,
  requiredLevel:item.requirements?.level?.display_string??null,
  sellPrice:Number.isSafeInteger(item.sell_price?.value)&&item.sell_price.value>0?item.sell_price.value:null
 };
}

function itemIcon(item){
 const url=item.media?.content?.assets?.find(asset=>asset.key==='icon')?.value;
 return typeof url==='string'&&iconPattern.test(url)?url:'';
}

export function normalizeArmoryGear(equipment,publicGear){
 const publicItems=Object.values(publicGear??{}).filter(Boolean);
 const items=Array.isArray(equipment?.equipped_items)?equipment.equipped_items:publicItems;
 const icons=new Map(publicItems.map(item=>[item.id??item.item?.id,itemIcon(item)]));
 return items.flatMap(item=>{
  const itemID=item?.id??item?.item?.id;
  if(!Number.isSafeInteger(itemID)||itemID<1||typeof item.name!=='string'||typeof item.slot?.type!=='string')return [];
  const enchantments=(item.enchantments??[]).map(enchant=>enchant.display_string?.replace(/\|A:[^|]*\|a/g,'').trim()||enchant.source_item?.name||enchant.spell?.spell?.name).filter(Boolean);
  return [{
   itemID,name:item.name,slot:item.slot.type,slotName:item.slot.name??item.slot.type,
   ...(item.inventory_type?.type?{inventoryType:item.inventory_type.type}:{}),
   quality:item.quality?.type?.toLowerCase(),iconURL:itemIcon(item)||icons.get(itemID)||'',
   itemLevel:Number.isFinite(item.level?.value)?item.level.value:null,enchantments,
   hasPermanentEnchant:(item.enchantments??[]).some(enchant=>enchant.enchantment_slot?.type!=='TEMPORARY'),
   tooltip:armoryTooltip(item)
  }];
 });
}

const plainName=value=>typeof value==='string'?value:value?.en_GB??value?.en_US??null;

function normalizeTalentTrees(trees){
 if(!Array.isArray(trees))return [];
 return trees.flatMap(tree=>{
  const name=plainName(tree.specialization_name??tree.specialization?.name??tree.name);
  const points=tree.spent_points??tree.spentPoints;
  if(!name||!Number.isSafeInteger(points)||points<0)return [];
  const talents=(tree.talents??[]).flatMap(entry=>{
   const id=entry.talent?.id??entry.id,rank=entry.talent_rank??entry.rank;
   const name=plainName(entry.talent?.name??entry.name??entry.spell_tooltip?.spell?.name);
   if(!Number.isSafeInteger(id)||!Number.isSafeInteger(rank)||rank<1||!name)return [];
   const icon=entry.icon?.url;
   return [{id,rank,name,spellID:entry.spell_tooltip?.spell?.id??null,
    iconURL:iconPattern.test(icon??'')?icon:null,
    description:plainName(entry.spell_tooltip?.description??entry.description)}];
  });
  return [{name,points,talents}];
 });
}

export function normalizeTalentBuilds(specializations,profile){
 const groups=specializations?.specialization_groups;
 if(Array.isArray(groups)&&groups.length){
  const builds=groups.slice(0,2).map(group=>{
   const trees=normalizeTalentTrees(group.specializations);
   return trees.length?{source:'api',active:group.is_active===true,trees}:null;
  });
  if(builds.some(Boolean))return {main:builds[0]??null,off:builds[1]??null};
 }
 const trees=normalizeTalentTrees(profile?.specs);
 return trees.length?{main:{source:'armory',active:true,trees},off:null}:null;
}

export function primaryProfessions(profile){
 if(!Array.isArray(profile?.professions?.primaries))return null;
 return profile.professions.primaries.flatMap(profession=>{
  const name=plainName(profession.name),icon=profession.icon?.url;
  if(!name)return [];
  const tier=profession.tiers?.at(-1);
  return [{name,iconURL:iconPattern.test(icon??'')?icon:null,
   skill:Number.isSafeInteger(tier?.skillPoints)?tier.skillPoints:null,
   maxSkill:Number.isSafeInteger(tier?.maxSkillPoints)?tier.maxSkillPoints:null}];
 });
}

async function getAccessToken(){
 const id=process.env.BLIZZARD_CLIENT_ID,secret=process.env.BLIZZARD_CLIENT_SECRET;
 if(!id||!secret)return '';
 try{
  const auth=Buffer.from(id+':'+secret).toString('base64');
  const response=await fetch('https://oauth.battle.net/token',{
   method:'POST',headers:{Authorization:'Basic '+auth},body:new URLSearchParams({grant_type:'client_credentials'}),signal:timeout()
  });
  if(response.ok)return (await response.json()).access_token??'';
 }catch{}
 console.warn('Blizzard API token unavailable. Using public Armory data.');
 return '';
}

async function publicProfile(slug){
 try{
  const response=await fetch(armoryHost+'/en-gb/forever/eu/armory/character/'+slug,{signal:timeout()});
  if(!response.ok)return null;
  const html=await response.text();
  const state=html.match(/<script[^>]*\bid="character-profile-mount-initial-state"[^>]*>\s*var characterProfileInitialState\s*=\s*([\s\S]*?)\s*;?\s*<\/script>/);
  return state?JSON.parse(state[1].trim().replace(/;$/,'')).character:null;
 }catch{return null;}
}

async function apiCharacterData(slug,endpoint,token){
 if(!token)return null;
 try{
  const response=await fetch('https://eu.api.blizzard.com/profile/wow/character/'+slug+'/'+endpoint+'?namespace=profile-forever-eu&locale=en_GB',{
   headers:{Authorization:'Bearer '+token},signal:timeout()
  });
  if(response.ok)return await response.json();
 }catch{}
 return null;
}

async function refreshRoster(){
 const index=process.argv.includes('--local-preview')
  ? await fetch('http://127.0.0.1:4173/data/guild/index.json').then(response=>{
   if(!response.ok)throw Error('Guild index HTTP '+response.status);
   return response.json();
  })
  : await readJSON('data/guild/index.json',{players:[]});
 if(!index.players.length)return;

 const cache=await readJSON(cachePath,{players:{}});
 const result=new Map(),now=Date.now(),token=await getAccessToken();
 const players=index.players.values();
 await Promise.all(Array.from({length:4},async()=>{
  for(let next=players.next();!next.done;next=players.next()){
   const player=next.value,cached=cache.players[player.key];
   if(cached&&Object.hasOwn(cached,'gear')&&Object.hasOwn(cached,'modelURL')&&cached.tooltipVersion===1&&cached.profileVersion===1&&(!token||cached.talents?.main?.source==='api'||now-cached.checkedAt<hour)&&now-cached.checkedAt<(cached.gear?.length?6:1)*hour){
    result.set(player.key,cached);
    continue;
   }
   const slug=encodeURIComponent(player.name.trim().toLowerCase().replace(/\s+/g,'-'));
   const [profile,equipment,specializations]=await Promise.all([
    publicProfile(slug),apiCharacterData(slug,'equipment',token),apiCharacterData(slug,'specializations',token)
   ]);
   const talents=normalizeTalentBuilds(specializations,profile);
   const professions=primaryProfessions(profile);
   const gear=normalizeArmoryGear(equipment,profile?.gear);
   const url=profile?.avatar?.url;
   const model=[profile?.render?.foreground?.url,profile?.render?.foregroundSd?.url].find(value=>modelPattern.test(value??''));
   result.set(player.key,{
    url:avatarPattern.test(url??'')?url:cached?.url??null,
    modelURL:model??cached?.modelURL??null,
    tooltipVersion:gear.length?1:cached?.tooltipVersion??0,
    profileVersion:profile?1:cached?.profileVersion??0,
    talents:talents?.main?.source==='armory'&&cached?.talents?.main?.source==='api'?cached.talents:talents??cached?.talents??null,
    professions:professions??cached?.professions??null,
    gear:gear.length?gear:cached?.gear??null,
    gearUpdatedAt:gear.length?(profile?.lastUpdatedTimestamp?.epoch||now):cached?.gearUpdatedAt??null,
    checkedAt:now
   });
  }
 }));
 await writeJSON(cachePath,{players:Object.fromEntries(result)});
 console.log(`Blizzard gear available for ${[...result.values()].filter(entry=>entry.gear?.length).length} of ${result.size} guild characters.`);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await refreshRoster();