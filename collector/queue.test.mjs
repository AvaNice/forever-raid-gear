import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeTargets,dueTargets,collectTarget,targetKey,migrateMetrics,metricFor} from './queue.mjs';
import {QuotaGate,QuotaPause,stageBudget,quotaReserves} from './api.mjs';
const config=JSON.parse(await readFile(new URL('config.json',import.meta.url)));
const target={zoneID:3002,encounterID:3337,classIndex:0,specIndex:0,className:'Paladin',specName:'Protection'};
const row=i=>({name:'Player'+i,server:{id:1},amount:1000-i,report:{code:'abc',fightID:i+1}});
const detail=async()=>({equipment:{head:[{itemID:42}]},gearAvailable:true});
test('All 28 specializations are queued for every encounter without collisions',()=>{
 const targets=makeTargets([{id:3002,encounters:Array.from({length:13},(_,id)=>({id:id+1}))},{id:3003,encounters:Array.from({length:9},(_,id)=>({id:id+101}))},{id:3001,encounters:[{id:201}]}],config);
 assert.equal(targets.length,644);assert.equal(new Set(targets.map(targetKey)).size,644);assert.equal(targets.filter(t=>t.className==='Druid').length,92);
 assert.equal(targets.filter(t=>t.metric==='hps').length,115);
});
test('Only healing specs use HPS, including Discipline',()=>{
 for(const [c,s]of [['Paladin','Holy'],['Priest','Discipline'],['Priest','Holy'],['Shaman','Restoration'],['Druid','Restoration']])assert.equal(metricFor(c,s),'hps');
 assert.equal(metricFor('Paladin','Protection'),'dps');assert.equal(metricFor('Priest','Shadow'),'dps');assert.equal(metricFor('Druid','Guardian'),'dps');
});
test('Old healer DPS snapshots and interrupted rankings are invalidated rather than relabeled',()=>{
 const healer={...target,specName:'Holy',specIndex:1,metric:'hps'},key=targetKey(healer),old={...healer,metric:'dps',limit:50,players:[{}]};
 const state={jobs:{[key]:{completedAt:new Date().toISOString(),pending:{rows:[row(0)],players:[],page:2}}}};
 const snapshots=migrateMetrics([healer],state,[old]);assert.equal(snapshots.length,0);assert.equal(state.jobs[key].metric,'hps');assert.ok(state.jobs[key].priority);assert.ok(!state.jobs[key].pending);assert.ok(!state.jobs[key].completedAt);
});
test('HPS score comes from the healing ranking even when gear is reused from a DPS snapshot',async()=>{
 const old={name:'Player0',report:{code:'abc',fightID:1},gearAvailable:true,equipment:{head:[]},dps:99,score:99};
 const result=await collectTarget({...target,specName:'Holy',specIndex:1,metric:'hps'}, {}, {...config,limit:1},{previous:[old],rankings:async()=>({rankings:[{...row(0),amount:4567}],hasMorePages:false}),details:async()=>{throw Error('Use cached gear');},checkpoint:async()=>{}});
 assert.equal(result.metric,'hps');assert.equal(result.players[0].hps,4567);assert.equal(result.players[0].score,4567);assert.ok(!('dps'in result.players[0]));
});
test('A quota pause resumes after the exact last player without refetching the ranking',async()=>{
 let job={},calls=0;const options={rankings:async()=>({rankings:[row(0),row(0),row(1),row(2)],hasMorePages:false}),details:async()=>{if(++calls===2)throw new QuotaPause('pause');return detail();},checkpoint:async()=>{}};
 await assert.rejects(collectTarget(target,job,{...config,limit:3},options),QuotaPause);assert.equal(job.pending.players.length,1);
 job=JSON.parse(JSON.stringify(job));let resumed=0;
 const snapshot=await collectTarget(target,job,{...config,limit:3},{...options,rankings:async()=>{throw Error('Ranking must be cached');},details:async()=>{resumed++;return detail();}});
 assert.equal(resumed,2);assert.deepEqual(snapshot.players.map(p=>p.rank),[1,2,3]);assert.equal(new Set(snapshot.players.map(p=>p.name)).size,3);assert.ok(!job.pending);assert.equal(snapshot.limit,3);
});
test('Immutable player data is reused only for the same report and fight',async()=>{
 const old={name:'Player0',report:{code:'abc',fightID:1},gearAvailable:true,equipment:{head:[]},build:{talents:[{talentID:1,points:5}]},consumables:{status:'available'}};
 const snapshot=await collectTarget(target,{}, {...config,limit:1},{rankings:async()=>({rankings:[row(0)],hasMorePages:false}),previous:[old],details:async()=>{throw Error('Must use cached fight');},checkpoint:async()=>{}});
 assert.deepEqual(snapshot.players[0].build,old.build);assert.equal(snapshot.players[0].consumables.status,'available');
});
test('Empty rankings are cached and missing cohorts precede stale ones',()=>{
 const missing={...target,specIndex:1},now=Date.now(),key=targetKey(target),state={jobs:{[key]:{completedAt:new Date(now-25*3600000).toISOString()}}};
 assert.equal(dueTargets([target,missing],state,[{...target,limit:50,players:[{}]}],config,now)[0],missing);
 state.jobs[key].completedAt=new Date(now).toISOString();assert.equal(dueTargets([target],state,[{...target,limit:50,players:[]}],config,now).length,0);
 assert.equal(dueTargets([target],state,[{...target,limit:15,players:[{}]}],config,now).length,1);
});
test('Application and database budgets stop independently and include the current request',()=>{
 const gate=new QuotaGate(config);gate.stage(20);gate.update({limitPerHour:1000,pointsSpentThisHour:100,databaseLimitPerHour:250,databasePointsSpentThisHour:236,currentRequest:{total:5.01,database:5}},6);
 assert.equal(gate.quota.pointsSpentThisHour,105.01);assert.equal(gate.quota.databasePointsSpentThisHour,241);assert.throws(()=>gate.check(6,5),QuotaPause);assert.doesNotThrow(()=>gate.check(2,0));
 gate.stage(1);assert.throws(()=>gate.check(2),QuotaPause);
 gate.stage(1000);gate.quota.pointsSpentThisHour=925;assert.throws(()=>gate.check(1),QuotaPause);
});
test('Budgets adapt to free, Gold and Platinum quotas while preserving reserves and chemistry capacity',()=>{
 for(const [limit,db]of [[1000,250],[3000,1050],[9000,3200]]){
  const quota={limitPerHour:limit,pointsSpentThisHour:1,databaseLimitPerHour:db,databasePointsSpentThisHour:0};
  const reserve=quotaReserves(config,quota),ranking=stageBudget('rankings',config,quota);
  assert.ok(ranking>(limit===1000?420:limit*.55));
  const chemistry=stageBudget('consumables',config,{...quota,pointsSpentThisHour:1+ranking});
  assert.ok(chemistry>limit*.3);assert.ok(ranking+chemistry+1+reserve.application<=limit);
 }
 assert.equal(stageBudget('rankings',config,{limitPerHour:1000,pointsSpentThisHour:930}),0);
});
