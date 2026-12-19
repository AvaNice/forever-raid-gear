import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const root=new URL('../',import.meta.url),build='1.60.1.71427';
export function csvRows(text){const rows=[];let row=[],value='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(value.replace(/\r$/,''));value='';if(c==='\n'){rows.push(row);row=[];}}else value+=c;}if(value||row.length){row.push(value);rows.push(row);}const headers=rows.shift();return rows.filter(r=>r.length===headers.length).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]])));}
async function main(){
 await mkdir(new URL('.cache/',root),{recursive:true});
 async function table(name,key,version=build){const path=new URL('.cache/ru-'+key+'.csv',root);try{return csvRows(await readFile(path,'utf8'));}catch{}const response=await fetch(`https://wago.tools/db2/${name}/csv?build=${version}&locale=ruRU`,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Localization source HTTP '+response.status);const text=await response.text();await writeFile(path,text);return csvRows(text);}
 const [foreverItems,foreverSpells,areas,baseItems,baseSpells]=await Promise.all([table('ItemSparse','items'),table('SpellName','spellnames'),table('AreaTable','areas'),table('ItemSparse','items-classic','1.15.9.69722'),table('SpellName','spellnames-classic','1.15.9.69722')]);
 const merge=(base,overrides)=>[...new Map([...base,...overrides].map(r=>[r.ID,r])).values()],items=merge(baseItems,foreverItems),spells=merge(baseSpells,foreverSpells);
 const db=JSON.parse(await readFile(new URL('.cache/wowsims-db.json',root),'utf8')).data,english=new Map([...db.items,...db.consumables].map(i=>[Number(i.id),i.name]));
 const names={};for(const item of items){const en=english.get(Number(item.ID)),ru=item.Display_lang;if(en&&ru&&/[А-Яа-яЁё]/.test(ru))names[en]=ru;}
 for(const name of ['tooltips','tooltips_extra']){const tooltips=JSON.parse(await readFile(new URL('.cache/wowsims-'+name+'.json',root),'utf8')).data.spells;for(const spell of spells){const en=tooltips[spell.ID]?.n,ru=spell.Name_lang;if(en&&ru&&/[А-Яа-яЁё]/.test(ru))names[en]??=ru;}}
 const zones=new Map(db.zones.map(z=>[Number(z.id),z.name]));for(const area of areas){const en=zones.get(Number(area.ID)),ru=area.AreaName_lang;if(en&&ru&&/[А-Яа-яЁё]/.test(ru))names[en]=ru;}names['Onyxia’s Lair']=names["Onyxia's Lair"];names['Barrow Deeps']=names['The Barrow Deeps'];names.Onyxia='Ониксия';
 await mkdir(new URL('locales/',root),{recursive:true});await writeFile(new URL('locales/ru-game.json',root),JSON.stringify({build,source:'Blizzard client via wago.tools; English names from wowsims Forever',names})+'\n');console.log(`Localized ${Object.keys(names).length} game names.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
