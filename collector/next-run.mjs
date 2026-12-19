import {writeFile} from 'node:fs/promises';
import {readJSON,loadDataset} from './dataset.mjs';
import {dueTargets} from './queue.mjs';
import {quotaReserves} from './api.mjs';
import {guildWork} from './guild-work.mjs';
import {loadGuild} from './guild-store.mjs';
export function canContinue(state,config,hasWork,now=Date.now()){
 const work=typeof hasWork==='boolean'?{ranking:hasWork,consumables:false}:hasWork;
 if(!work||!work.ranking&&!work.consumables||(state.cooldownUntil??0)>now||!state.lastQuota)return false;
 const q=state.lastQuota,reserve=quotaReserves(config,q);
 return q.limitPerHour-q.pointsSpentThisHour>=reserve.application+8&&(work.consumables||work.ranking&&q.databaseLimitPerHour-q.databasePointsSpentThisHour>=reserve.database+(work.databaseCost??6));
}
export function wakeAt(state,config,work,now=Date.now()){
 if(!work?.ranking&&!work?.consumables)return 0;
 if(canContinue(state,config,work,now))return 0;
 const q=state.lastQuota;
 return Math.max(now+60000,state.cooldownUntil??0,(state.quotaCheckedAt??now)+Math.max(1,q?.pointsResetIn??3600)*1000+1000);
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/collector/next-run.mjs')){
 const state=await readJSON('.queue/state.json',{jobs:{}}),config=await readJSON('collector/config.json'),dataset=await loadDataset();
 const work={ranking:dueTargets(dataset.targets??[],state,dataset.snapshots,config).length>0,consumables:dataset.snapshots.some(s=>s.players.some(p=>p.rank<=config.consumableLimit&&p.consumables?.status!=='available'&&Number.isInteger(p.actorID)&&(p.consumableRetryAt??0)<=Date.now()))};
 const guild=guildWork(await loadGuild(),state);
 if(guild.ready){work.ranking=guild.parses>0;work.databaseCost=20;work.consumables=!!(guild.discovery||guild.metadata||guild.fights||guild.consumables);}
 const more=canContinue(state,config,work);
 const wake=wakeAt(state,config,work);
 if(process.env.GITHUB_OUTPUT)await writeFile(process.env.GITHUB_OUTPUT,`continue=${more}\nwake_at=${wake}\n`,{flag:'a'});
 console.log(more?'Work and quota remain; continue immediately after deployment.':wake?`Resume after quota reset at ${new Date(wake).toISOString()}.`:'No work due.');
}
