const statNames=['Strength','Agility','Stamina','Intellect','Healing Power','Spell Damage','Arcane Damage','Fire Damage','Frost Damage','Holy Damage','Nature Damage','Shadow Damage','Spell Piercing','Spirit','Attack Power','Ranged Attack Power','Feral Attack Power','Hit Rating','Crit Rating','Haste Rating','Armor Penetration','Expertise Rating','Defense Rating','Block Rating','Block Value','Dodge Rating','Parry Rating','Armor','Bonus Armor','Health','Mana','MP5','Arcane Resistance','Fire Resistance','Frost Resistance','Nature Resistance','Shadow Resistance','Physical Damage','Armor','HP5'];
const qualities=['poor','common','uncommon','rare','epic','legendary','artifact'];
export function normalizeWowsims(item,tooltip,spells,level){
  if(!item||!Number.isInteger(item.id))return null;
  const options=Object.values(item.scalingOptions??{});
  const scaling=options.find(o=>o.ilvl===level)??item.scalingOptions?.['0']??options[0];
  if(!scaling)return null;
  const raw=scaling.stats??{},stats=[];
  for(const [key,value]of Object.entries(raw)){
    const index=Number(key);if(!Number.isFinite(value)||!value||index===27||index===28||index===38)continue;
    if(index===4&&raw[4]===raw[5]){stats.push({name:'Spell Power',value});continue;}
    if(index===5&&raw[4]===raw[5])continue;
    if(statNames[index])stats.push({name:statNames[index],value});
  }
  const effects=[];let partialEffects=false;
  for(const entry of tooltip?.e??[]){
    const [trigger,id]=entry,spell=spells[id];
    if(!Array.isArray(spell?.d)||!spell.d.every(part=>typeof part==='string'||typeof part==='number')){partialEffects=true;continue;}
    effects.push(`${trigger===0?'Use: ':trigger===1?'Equip: ':''}${spell.d.join('')}`);
  }
  if(item.itemEffects?.length&&!effects.length)partialEffects=true;
  const min=scaling.weaponDamageMin,max=scaling.weaponDamageMax,speed=item.weaponSpeed;
  const armor=[27,28,38].reduce((n,index)=>n+(raw[index]??0),0);
  const icon=typeof item.icon==='string'&&/^[a-zA-Z0-9_]+$/.test(item.icon)?item.icon.toLowerCase():null;
  return {id:item.id,name:item.name,quality:qualities[item.quality]??'common',iconURL:icon?`https://wow.zamimg.com/images/wow/icons/large/${icon}.jpg`:null,itemLevel:scaling.ilvl??null,requiredLevel:item.reqLvl??null,binding:tooltip?.b===1?'Binds when picked up':tooltip?.b===2?'Binds when equipped':null,stats,effects,partialEffects,flavor:typeof tooltip?.f==='string'?tooltip.f:null,armor:armor||null,weapon:Number.isFinite(min)&&Number.isFinite(max)&&speed?{min,max,speed,dps:Math.round((min+max)/2/speed*100)/100}:null,source:'wowsims Forever',sourceURL:'https://github.com/wowsims/forever',build:null,fetchedAt:new Date().toISOString()};
}
