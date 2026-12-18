import {writeFile} from 'node:fs/promises';
import {readJSON,loadDataset} from './dataset.mjs';
import {dueTargets} from './queue.mjs';
import {quotaReserves} from './api.mjs';
export function canContinue(state,config,hasWork,now=Date.now()){
 const work=typeof hasWork==='boolean'?{ranking:hasWork,consumables:false}:hasWork;
 if(!work||!work.ranking&&!work.consumables||(state.cooldownUntil??0)>now||!state.lastQuota)return false;
 const q=state.lastQuota,reserve=quotaReserves(config,q);
 return q.limitPerHour-q.pointsSpentThisHour>=reserve.application+8&&(work.consumables||work.ranking&&q.databaseLimitPerHour-q.databasePointsSpentThisHour>=reserve.database+6);
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/collector/next-run.mjs')){
 const state=await readJSON('.queue/state.json',{jobs:{}}),config=await readJSON('collector/config.json'),dataset=await loadDataset();
 const work={ranking:dueTargets(dataset.targets??[],state,dataset.snapshots,config).length>0,consumables:dataset.snapshots.some(s=>s.players.some(p=>p.rank<=config.consumableLimit&&p.consumables?.status!=='available'&&Number.isInteger(p.actorID)&&(p.consumableRetryAt??0)<=Date.now()))};
 const more=canContinue(state,config,work);
 if(process.env.GITHUB_OUTPUT)await writeFile(process.env.GITHUB_OUTPUT,`continue=${more}\n`,{flag:'a'});
 console.log(more?'Work and quota remain; continue immediately after deployment.':'No immediate continuation; schedule will check the next window.');
}
