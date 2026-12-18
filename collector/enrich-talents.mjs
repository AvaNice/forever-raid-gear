import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {numericCSV,makeTalentCatalog,resolveTalents} from './talents.mjs';
const root=new URL('../',import.meta.url),file=new URL('data/live.json',root),dataset=JSON.parse(await readFile(file,'utf8'));
const build='1.60.1.71427';
async function load(url,key,json=true){
 const path=new URL('.cache/talents-'+key+'.json',root);
 try{const c=JSON.parse(await readFile(path,'utf8'));if(Date.now()-c.savedAt<6*3600*1000)return c.data;}catch{}
 const r=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(`Talent source HTTP ${r.status}`);
 const data=json?await r.json():numericCSV(await r.text());await mkdir(new URL('.cache/',root),{recursive:true});await writeFile(path,JSON.stringify({savedAt:Date.now(),data}));return data;
}
const [entries,links]=await Promise.all([
 load(`https://wago.tools/db2/TraitNodeEntry/csv?build=${build}`,'entries-'+build,false),
 load(`https://wago.tools/db2/TraitNodeXTraitNodeEntry/csv?build=${build}`,'links-'+build,false)
]);
let spells={};for(const name of ['tooltips_extra','tooltips']){try{const data=JSON.parse(await readFile(new URL(`.cache/wowsims-${name}.json`,root),'utf8'));Object.assign(spells,data.data.spells);}catch{}}
dataset.talentCatalogs??={};
for(const name of [...new Set(dataset.snapshots.map(s=>s.className))]){
 let trees;try{trees=await load(`https://raw.githubusercontent.com/wowsims/forever/master/ui/sim/talents/trees/${name.toLowerCase()}.json`,name.toLowerCase());}catch{console.warn(`Talent catalog unavailable for ${name}; keeping previous builds.`);continue;}
 const catalog=makeTalentCatalog(trees,entries,links,spells);
 dataset.talentCatalogs[name]=catalog.map(tree=>({name:tree.name,nodes:tree.nodes.map(({entries,...node})=>node)}));
 let resolved=0,total=0;
 for(const snapshot of dataset.snapshots.filter(s=>s.className===name))for(const player of snapshot.players){const view=resolveTalents(player.build,catalog);player.buildView={...view,trees:view.trees.map(({name,points,nodes})=>({name,points,ranks:Object.fromEntries(nodes.filter(n=>n.rank).map(n=>[n.definitionID,n.rank]))}))};if(view.status==='complete')resolved++;total++;}
 console.log(`Talent builds ${name}: ${resolved}/${total} completely matched to client tables.`);
}
dataset.talentMetadata={clientBuild:build,source:'wowsims Forever + wago.tools',updatedAt:new Date().toISOString()};
await writeFile(file,JSON.stringify(dataset,null,2)+'\n');
