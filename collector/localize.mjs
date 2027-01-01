import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {localizeEffect} from './localized-effects.mjs';
import {spellNames} from './spell-names.mjs';
const root=new URL('../',import.meta.url),build='1.60.1.71427';
export function csvRows(text){const rows=[];let row=[],value='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(value.replace(/\r$/,''));value='';if(c==='\n'){rows.push(row);row=[];}}else value+=c;}if(value||row.length){row.push(value);rows.push(row);}const headers=rows.shift();return rows.filter(r=>r.length===headers.length).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]])));}
async function main(){
 await mkdir(new URL('.cache/',root),{recursive:true});
 async function table(name,key,version=build){const path=new URL('.cache/ru-'+key+'.csv',root);try{return csvRows(await readFile(path,'utf8'));}catch{}const response=await fetch(`https://wago.tools/db2/${name}/csv?build=${version}&locale=ruRU`,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Localization source HTTP '+response.status);const text=await response.text();await writeFile(path,text);return csvRows(text);}
 const [foreverItems,foreverSpells,areas,baseItems,baseSpells]=await Promise.all([table('ItemSparse','items'),table('SpellName','spellnames'),table('AreaTable','areas'),table('ItemSparse','items-classic','1.15.9.69722'),table('SpellName','spellnames-classic','1.15.9.69722')]);
 const merge=(base,overrides)=>[...new Map([...base,...overrides].map(r=>[r.ID,r])).values()],items=merge(baseItems,foreverItems),spells=merge(baseSpells,foreverSpells);
 const db=JSON.parse(await readFile(new URL('.cache/wowsims-db.json',root),'utf8')).data,english=new Map([...db.items,...db.consumables].map(i=>[Number(i.id),i.name]));
 const spellTable=async(branch,version,locale)=>{const path=new URL('.cache/spell-'+branch+'-'+locale+'.csv',root);try{return csvRows(await readFile(path,'utf8'));}catch{}const response=await fetch(`https://wago.tools/db2/Spell/csv?build=${version}&locale=${locale}`,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Effect localization HTTP '+response.status);const text=await response.text();await writeFile(path,text);return csvRows(text);};
 const [enBase,enForever,ruBase,ruForever]=await Promise.all([spellTable('classic','1.15.9.69722','enUS'),spellTable('forever',build,'enUS'),spellTable('classic','1.15.9.69722','ruRU'),spellTable('forever',build,'ruRU')]);
 const englishSpells=new Map(merge(enBase,enForever).map(r=>[r.ID,r])),russianSpells=new Map(merge(ruBase,ruForever).map(r=>[r.ID,r])),texts={};
 const itemRows=new Map(items.map(item=>[item.ID,item]));
 const tooltipSets=[],names={};for(const item of items){const en=english.get(Number(item.ID)),ru=item.Display_lang;if(en&&ru&&/[А-Яа-яЁё]/.test(ru))names[en]=ru;}
 for(const name of ['tooltips','tooltips_extra']){
  const data=JSON.parse(await readFile(new URL('.cache/wowsims-'+name+'.json',root),'utf8')).data,tooltips=data.spells;
  tooltipSets.push(tooltips);
  for(const [id,tip]of Object.entries(data.items??{})){const ru=itemRows.get(id)?.Description_lang;if(typeof tip.f==='string'&&ru&&/[А-Яа-яЁё]/.test(ru)&&!ru.includes('$'))texts[tip.f.trim()]=ru;}
  for(const spell of spells){
   const en=tooltips[spell.ID]?.n,ru=spell.Name_lang;if(en&&ru&&/[А-Яа-яЁё]/.test(ru))names[en]??=ru;
   const tip=tooltips[spell.ID];for(const [field,property]of [['d','Description_lang'],['a','AuraDescription_lang']]){const parts=tip?.[field];if(!Array.isArray(parts)||!parts.every(p=>typeof p==='string'||typeof p==='number'))continue;const original=parts.join(''),translated=localizeEffect(englishSpells.get(spell.ID)?.[property],russianSpells.get(spell.ID)?.[property],original);if(translated)texts[original.trim()]=translated;}
  }
 }
 const zones=new Map(db.zones.map(z=>[Number(z.id),z.name]));for(const area of areas){const en=zones.get(Number(area.ID)),ru=area.AreaName_lang;if(en&&ru&&/[А-Яа-яЁё]/.test(ru))names[en]=ru;}names['Onyxia’s Lair']=names["Onyxia's Lair"];names['Barrow Deeps']=names['The Barrow Deeps'];names.Onyxia='Ониксия';
 const existingSpells=await readFile(new URL('locales/spells.json',root),'utf8').then(JSON.parse).catch(error=>{if(error.code!=='ENOENT')throw error;return {};});
 await mkdir(new URL('locales/',root),{recursive:true});await writeFile(new URL('locales/spells.json',root),JSON.stringify({build,source:'Blizzard SpellName via wago.tools; English tooltips from wowsims Forever',spells:spellNames(spells,tooltipSets),rankCatalog:existingSpells.rankCatalog})+'\n');await writeFile(new URL('locales/ru-game.json',root),JSON.stringify({build,source:'Blizzard client via wago.tools; English names and resolved effects from wowsims Forever',names,texts})+'\n');console.log(`Localized ${Object.keys(names).length} game names and ${Object.keys(texts).length} descriptions.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
