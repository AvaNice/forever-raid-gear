import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeTargets,dueTargets,collectTarget,targetKey,migrateMetrics,metricFor,coverageDepth,coverageSummary} from './queue.mjs';
import {QuotaGate,QuotaPause,stageBudget,quotaReserves,rememberQuotaWindow,waitingForReset} from './api.mjs';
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
test('A quota pause refreshes the ranking while reusing already downloaded immutable fights',async()=>{
 let job={},calls=0;const options={rankings:async()=>({rankings:[row(0),row(0),row(1),row(2)],hasMorePages:false}),details:async()=>{if(++calls===2)throw new QuotaPause('pause');return detail();},checkpoint:async()=>{}};
 await assert.rejects(collectTarget(target,job,{...config,limit:3},options),QuotaPause);assert.equal(job.pending.players.length,1);
 job=JSON.parse(JSON.stringify(job));let resumed=0;
 let refreshed=0;
 const snapshot=await collectTarget(target,job,{...config,limit:3},{...options,rankings:async()=>{refreshed++;return {rankings:[row(0),row(1),row(2)],hasMorePages:false};},details:async()=>{resumed++;return detail();}});
 assert.equal(refreshed,1);
 assert.equal(resumed,2);assert.deepEqual(snapshot.players.map(p=>p.rank),[1,2,3]);assert.equal(new Set(snapshot.players.map(p=>p.name)).size,3);assert.ok(!job.pending);assert.equal(snapshot.limit,3);
});
test('Immutable player data is reused only for the same report and fight',async()=>{
 const old={name:'Player0',report:{code:'abc',fightID:1},gearAvailable:true,equipment:{head:[]},build:{talents:[{talentID:1,points:5}]},consumables:{status:'available'}};
 const snapshot=await collectTarget(target,{}, {...config,limit:1},{rankings:async()=>({rankings:[row(0)],hasMorePages:false}),previous:[old],details:async()=>{throw Error('Must use cached fight');},checkpoint:async()=>{}});
 assert.deepEqual(snapshot.players[0].build,old.build);assert.equal(snapshot.players[0].consumables.status,'available');
});
test('Empty rankings are cached and missing cohorts precede stale ones',()=>{
 const missing={...target,specIndex:1},now=Date.now(),key=targetKey(target),state={jobs:{[key]:{completedAt:new Date(now-25*3600000).toISOString()}}};
 assert.equal(targetKey(dueTargets([target,missing],state,[{...target,limit:50,players:Array.from({length:50},(_,i)=>({rank:i+1}))}],config,now)[0]),targetKey(missing));
 state.jobs[key].completedAt=new Date(now).toISOString();assert.equal(dueTargets([target],state,[{...target,limit:50,players:[],rankingExhausted:true,availableCount:0,updatedAt:new Date(now).toISOString()}],config,now).length,0);
 assert.equal(dueTargets([target],state,[{...target,limit:15,players:[{rank:1}]}],config,now).length,1);
});
test('All cohorts reach the next ten-player threshold before deeper cohorts are selected',()=>{
 const second={...target,specIndex:1},snap={...target,players:Array.from({length:10},(_,i)=>({rank:i+1}))};
 let due=dueTargets([target,second],{jobs:{}},[snap],config);assert.equal(due.length,1);assert.equal(targetKey(due[0]),targetKey(second));assert.equal(due[0].requestedDepth,10);
 due=dueTargets([target,second],{jobs:{}},[snap,{...snap,...second}],config);assert.equal(due.length,2);assert.ok(due.every(t=>t.requestedDepth===20));
 const progress=coverageSummary([target,second],[snap,{...snap,...second}]);assert.equal(progress.coverage[10],2);assert.equal(progress.coverage[20],0);
});
test('Each visit fetches at most ten new players even when the requested depth is fifty',async()=>{
 let calls=0;const snapshot=await collectTarget({...target,requestedDepth:50},{},config,{rankings:async()=>({rankings:Array.from({length:50},(_,i)=>row(i)),hasMorePages:false}),details:async()=>{calls++;return detail();},checkpoint:async()=>{}});
 assert.equal(calls,10);assert.equal(snapshot.players.length,10);assert.equal(coverageDepth(snapshot),10);
});
test('Moving ranks, new fights and dropouts are reconciled without duplicates or stale equipment',async()=>{
 const options={rankings:async()=>({rankings:Array.from({length:20},(_,i)=>row(i)),hasMorePages:false}),details:detail,checkpoint:async()=>{}};
 const first=await collectTarget(target,{},config,options);
 const rows=[{...row(9),amount:2000},...Array.from({length:9},(_,i)=>row(i))];
 rows[1]={...rows[1],report:{code:'newfight',fightID:99}};
 let fetched=0;const next=await collectTarget({...target,requestedDepth:20},{},config,{...options,previous:first.players,rankings:async()=>({rankings:[...rows,row(99)],hasMorePages:false}),details:async()=>{fetched++;return detail();}});
 assert.equal(next.players[0].name,'Player9');assert.equal(next.players[0].rank,1);assert.equal(next.players[0].score,2000);assert.equal(fetched,2);assert.equal(next.players.find(p=>p.name==='Player0').report.code,'newfight');assert.equal(new Set(next.players.map(p=>p.characterKey)).size,next.players.length);assert.ok(next.players.some(p=>p.name==='Player99'));
});
test('An unavailable report leaves a real ranking gap instead of moving lower players upwards',async()=>{
 const snapshot=await collectTarget(target,{},config,{rankings:async()=>({rankings:[row(0),{...row(1),report:null},row(2)],hasMorePages:false}),details:detail,checkpoint:async()=>{}});
 assert.deepEqual(snapshot.players.map(p=>p.rank),[1,3]);assert.equal(snapshot.coverageDepth,1);
});
test('A removed report does not discard other players or exceed ten attempted downloads',async()=>{
 let calls=0;const snapshot=await collectTarget({...target,requestedDepth:50},{},config,{rankings:async()=>({rankings:Array.from({length:50},(_,i)=>row(i)),hasMorePages:false}),details:async(row)=>{calls++;if(row.name==='Player1')throw Error('Removed report');return detail();},checkpoint:async()=>{}});
 assert.equal(calls,10);assert.equal(snapshot.players.length,9);assert.deepEqual(snapshot.players.map(p=>p.rank),[1,3,4,5,6,7,8,9,10]);
});
test('Application and database budgets stop independently and include the current request',()=>{
 const gate=new QuotaGate(config);gate.stage(20);gate.update({limitPerHour:1000,pointsSpentThisHour:100,databaseLimitPerHour:250,databasePointsSpentThisHour:236,currentRequest:{total:5.01,database:5}},6);
 assert.equal(gate.quota.pointsSpentThisHour,105.01);assert.equal(gate.quota.databasePointsSpentThisHour,241);assert.throws(()=>gate.check(6,5),QuotaPause);assert.doesNotThrow(()=>gate.check(2,0));
 gate.stage(1);assert.throws(()=>gate.check(2),QuotaPause);
 gate.stage(1000);gate.quota.pointsSpentThisHour=970;assert.throws(()=>gate.check(1),QuotaPause);
});
test('Budgets adapt to free, Gold and Platinum quotas while preserving reserves and chemistry capacity',()=>{
 for(const [limit,db]of [[1000,250],[3000,1050],[9000,3200]]){
  const quota={limitPerHour:limit,pointsSpentThisHour:1,databaseLimitPerHour:db,databasePointsSpentThisHour:0};
  const reserve=quotaReserves(config,quota),ranking=stageBudget('rankings',config,quota);
  assert.ok(ranking>(limit===1000?420:limit*.55));
  const chemistry=stageBudget('consumables',config,{...quota,pointsSpentThisHour:1+ranking});
  assert.ok(chemistry>limit*.3);assert.ok(ranking+chemistry+1+reserve.application<=limit);
 }
 assert.equal(stageBudget('rankings',config,{limitPerHour:1000,pointsSpentThisHour:980}),0);
});

test('Exhausted quota persists the reset time and resumes after the window',()=>{const state={};rememberQuotaWindow(state,{quota:{limitPerHour:9000,pointsSpentThisHour:8968,databaseLimitPerHour:3200,pointsResetIn:120}},config,1000);assert.equal(state.cooldownUntil,122000);assert.equal(waitingForReset(state,2000),true);assert.equal(waitingForReset(state,123000),false);rememberQuotaWindow(state,{quota:{limitPerHour:9000,pointsSpentThisHour:1,databaseLimitPerHour:3200,pointsResetIn:3600}},config,124000);assert.ok(!state.cooldownUntil);});
