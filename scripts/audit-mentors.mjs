// Reproducible offline coverage audit. Does not use WCL credentials or network.
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
require('../mentor-fury-rules.js');require('../mentor-arms-rules.js');require('../mentor-balance-rules.js');require('../mentor-mm-timing.js');require('../mentor-mm-rules.js');require('../mentor-seal-rules.js');require('../mentor-rotation-rules.js');
const specs=require('../mentor-spec-rules.js'),analysis=require('../mentor-spec-analysis.js'),core=require('../mentor-retri-core.js'),scope=require('../raid-scope.js'),selection=require('../mentor-selection.js');
const args=process.argv.slice(2),flag=(name,fallback)=>{const i=args.indexOf(name);return i<0?fallback:args[i+1];};
const seed=JSON.parse(await readFile(flag('--seed','.cache/retri-lab/seed.json'),'utf8')),folder=resolve(flag('--packets','.cache/retri-lab/public/data/guild')),outFile=flag('--out','.cache/mentor-coverage.json'),names=JSON.parse(await readFile(new URL('../locales/spells.json',import.meta.url),'utf8')).spells;
const rows=new Map(specs.profiles.map(p=>[p.slug,{slug:p.slug,className:p.className,specName:p.specName,source:p.source,records:0,players:new Set(),rules:new Map()}]));let packets=0;
for(const fight of core.uniqueFights(seed.reports.map(r=>scope.filterReport(r)))){
 if(!/^timelines\/[a-zA-Z0-9]+-\d+\.json$/.test(fight.timeline?.file??''))continue;
 let packet;try{packet=JSON.parse(await readFile(join(folder,fight.timeline.file),'utf8'));}catch(e){if(e.code==='ENOENT')continue;throw e;}if(packet.status!=='available')continue;packets++;
 for(const p of fight.players){const profile=specs.get(p.className,p.specName);if(!profile)continue;const row=rows.get(profile.slug),audit=analysis.analyze(packet,fight,p,names);if(!audit.complete)continue;row.records++;row.players.add(p.name);let rules=audit.rules;
  if(core.ret(p)&&core.variant(p,seed.talentCatalog??[])==='unsealed-wrath'){const seals=globalThis.SealRules.analyze(packet,fight,p,names),rotation=globalThis.RotationRules.analyze(packet,fight,p,names);rules=[...rules,...seals.rules.map(r=>({...r,label:r.title})),...rotation.rules.map(r=>({...r,label:r.title}))];}
  for(const r of rules){const g=row.rules.get(r.id)??{id:r.id,title:r.label,opportunities:0,episodes:0,examples:[]};g.opportunities+=r.opportunities;g.episodes+=r.incidents.length;if(r.incidents.length)g.examples.push({player:p.name,report:fight.reportCode,fight:fight.id,boss:fight.name,date:fight.date,kill:fight.kill,incidents:r.incidents});row.rules.set(r.id,g);}
 }
}
const result={packets,profiles:[...rows.values()].map(r=>({...r,players:[...r.players],rules:[...r.rules.values()].map(g=>{const counts=new Map();for(const e of g.examples){const c=counts.get(e.player)??{episodes:0,fights:0};c.episodes+=e.incidents.length;c.fights++;counts.set(e.player,c);}return {...g,recurringPlayers:[...counts].filter(([,c])=>c.episodes>=3&&c.fights>=2).map(([name])=>name)};})})).sort((a,b)=>selection.classes[a.className].localeCompare(selection.classes[b.className],'ru')||selection.labels[a.specName].localeCompare(selection.labels[b.specName],'ru'))};
await writeFile(outFile,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({packets,profiles:result.profiles.map(r=>({spec:r.slug,records:r.records,players:r.players.length,findings:r.rules.filter(g=>g.episodes).map(g=>({id:g.id,episodes:g.episodes,fights:g.examples.length,recurring:g.recurringPlayers}))}))},null,2));
