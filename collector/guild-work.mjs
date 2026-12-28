import {writeFile} from 'node:fs/promises';
import {needsTimeline} from './guild-timeline.mjs';
import {needsMechanics} from './guild-mechanics.mjs';
import {needsTargetDamage} from './guild-targets.mjs';
import {needsParses} from './guild-parses.mjs';
import {needsFightPerformance} from './guild-analysis.mjs';
import {readJSON} from './dataset.mjs';
import {loadGuild} from './guild-store.mjs';
export const guildPollMs=5*60*1000;
export function guildWork(guild,state,now=Date.now()){
 const progress=state.guild,work={discovery:!progress?.listedAt||now-progress.listedAt>=guildPollMs||progress.page>1,metadata:0,fights:0,parses:0,performance:0,targets:0,mechanics:0,timelines:0,consumables:0};
 for(const r of guild.reports??[]){
  if((r.retryAt??0)>now||r.inaccessible)continue;
  if(!r.fightCatalog||r.catalogVersion!==2)work.metadata++;
  for(const f of r.fightCatalog??[])if(!(r.fights??[]).some(s=>s.id===f.id&&s.endTime===f.endTime&&s.kill===f.kill))work.fights++;
  for(const f of r.fights??[]){if(needsParses(f,now))work.parses++;if(needsFightPerformance(f,now))work.performance++;if(needsTargetDamage(f,now))work.targets++;if(needsMechanics(f,now))work.mechanics++;if(needsTimeline(f,now))work.timelines++;work.consumables+=f.players.filter(p=>Number.isInteger(p.actorID)&&p.consumables?.status!=='available'&&(p.consumableRetryAt??0)<=now).length;}
 }
 return {...work,ready:!!(work.discovery||work.metadata||work.fights||work.parses||work.performance||work.targets||work.mechanics||work.timelines||work.consumables)};
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/collector/guild-work.mjs')){
 const work=guildWork(await loadGuild(),await readJSON('.queue/state.json',{jobs:{}})),imports=guildWork(await loadGuild('imports'),{guild:{listedAt:Date.now(),page:1}});work.ready||=imports.ready;
 if(process.env.GITHUB_OUTPUT)await writeFile(process.env.GITHUB_OUTPUT,`priority=${work.ready}\n`,{flag:'a'});
 console.log('GUILD PRIORITY',JSON.stringify(work));
}
