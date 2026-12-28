// Offline audit of previously downloaded public raid packets; no WCL/API access.
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),fury=require('../mentor-fury-rules.js'),core=require('../mentor-retri-core.js'),scope=require('../raid-scope.js');
const args=process.argv.slice(2),flag=(name,fallback)=>{const i=args.indexOf(name);return i<0?fallback:args[i+1];};
const seedFile=flag('--seed','.cache/retri-lab/seed.json'),folder=resolve(flag('--packets','.cache/retri-lab/public/data/guild')),outFile=flag('--out','.cache/fury-basic-audit.json');
const seed=JSON.parse(await readFile(seedFile,'utf8')),names=JSON.parse(await readFile(new URL('../locales/spells.json',import.meta.url),'utf8')).spells;
const groups=new Map(),reports=seed.reports.map(r=>scope.filterReport(r));let packets=0,records=0;
for(const fight of core.uniqueFights(reports)){
 if(!/^timelines\/[a-zA-Z0-9]+-\d+\.json$/.test(fight.timeline?.file??''))continue;
 let packet;try{packet=JSON.parse(await readFile(join(folder,fight.timeline.file),'utf8'));}catch(e){if(e.code==='ENOENT')continue;throw e;}
 const players=fight.players.filter(p=>p.className==='Warrior'&&p.specName==='Fury');if(!players.length)continue;packets++;
 for(const p of players){const audit=fury.analyze(packet,fight,p,names);if(!audit.complete)continue;records++;const key=core.identity(p),g=groups.get(key)??{name:p.name,realm:p.server,records:0,rules:{}};g.records++;
  for(const rule of audit.rules){const r=g.rules[rule.id]??{title:rule.label,opportunities:0,episodes:0,examples:[]};r.opportunities+=rule.opportunities;r.episodes+=rule.incidents.length;if(rule.incidents.length)r.examples.push({report:fight.reportCode,fight:fight.id,boss:fight.name,date:fight.date,kill:fight.kill,incidents:rule.incidents});g.rules[rule.id]=r;}
  groups.set(key,g);
 }
}
const summary={version:fury.VERSION,packets,records,players:[...groups.values()].map(g=>({...g,rules:Object.fromEntries(Object.entries(g.rules).map(([id,r])=>[id,{...r,fights:r.examples.length,recurring:r.episodes>=3&&r.examples.length>=2}]))}))};
await writeFile(outFile,JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({version:summary.version,packets,records,players:summary.players.map(p=>({name:p.name,records:p.records,findings:Object.fromEntries(Object.entries(p.rules).filter(([,r])=>r.episodes).map(([id,r])=>[id,{episodes:r.episodes,fights:r.fights,recurring:r.recurring,activeSeconds:Math.round(r.examples.flatMap(e=>e.incidents).reduce((n,e)=>n+(e.activeMs??0),0)/1000)}]))}))},null,2));
