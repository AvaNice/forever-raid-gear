import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeMechanics,needsMechanics,saveMechanicPage} from './guild-mechanics.mjs';
import {dispelReview} from './dispel-review.mjs';
const report={masterData:{abilities:[{gameID:1292396,name:'Fan of Knives'},{gameID:1289435,name:'Tortured Mind'},{gameID:1289434,name:'Cause Insanity'}]}};
const e=(type,t,targetID=1,id=1292396,extra={})=>({type,timestamp:1000+t,sourceID:99,targetID,abilityGameID:id,...extra});
const fight=(name='Sonya Darkhallow',events={})=>({name,id:1,startTime:1000,endTime:61000,durationMs:60000,kill:true,deathsComplete:true,deaths:[],resurrections:[],players:[{actorID:1,key:'a',className:'Mage'},{actorID:2,key:'b',className:'Druid'},{actorID:3,key:'c',className:'Priest'},{actorID:4,key:'d',className:'Paladin'},{actorID:5,key:'e',className:'Shaman'}],mechanicsEvidence:{version:3,streams:Object.fromEntries(['debuffs','buffs','damage','dispels'].map(key=>[key,{complete:true,data:events[key]??[]}]))}});
test('Fan of Knives counts distinct targets per application, includes each bleed once and skips normal one-target casts as failures',()=>{
 const f=fight(undefined,{debuffs:[e('applydebuff',1000),e('applydebuff',1000,2),e('applydebuff',10000,3)],damage:[e('damage',1000,1,1292396,{amount:100}),e('damage',1000,2,1292396,{amount:200}),e('damage',4000,1,1292396,{amount:50,tick:true}),e('damage',4000,2,1292396,{amount:60,tick:true}),e('damage',10000,3,1292396,{amount:300}),e('damage',13000,3,1292396,{amount:70,tick:true})]});
 const r=analyzeMechanics(report,f);assert.equal(r.targetChecks.length,2);assert.equal(r.episodes.length,1);const c=r.episodes[0];assert.equal(c.actualTargets,2);assert.equal(c.extraTargets,1);assert.equal(c.directDamage,300);assert.equal(c.bleedDamage,110);assert.equal(c.totalDamage,410);assert.equal(c.carrierActorID,undefined);assert.equal(r.targetChecks[1].actualTargets,1);
});
test('Ticks without initial damage/application do not invent casts; misses and absorbed applications are distinguished',()=>{
 const f=fight(undefined,{debuffs:[e('applydebuff',10000,2)],damage:[e('damage',2000,1,1292396,{amount:100,tick:true}),e('damage',6000,1,1292396,{amount:0,hitType:0}),e('damage',10000,2,1292396,{amount:0,hitType:14}),e('damage',13000,2,1292396,{amount:50,tick:true})]});const r=analyzeMechanics(report,f);assert.equal(r.targetChecks.length,2);assert.equal(r.targetChecks[0].actualTargets,0);assert.equal(r.targetChecks[1].actualTargets,1);assert.equal(r.targetChecks[1].bleedDamage,50);assert.equal(r.episodes.length,0);
});
test('Two early applications on the same target do not double-charge the old bleed window; different sources stay separate',()=>{
 const f=fight(undefined,{debuffs:[e('applydebuff',1000),e('refreshdebuff',10000),e('applydebuff',1000,2,1292396,{sourceID:100})],damage:[e('damage',1000,1,1292396,{amount:100}),e('damage',4000,1,1292396,{amount:50,tick:true}),e('damage',10000,1,1292396,{amount:100}),e('damage',13000,1,1292396,{amount:50,tick:true})]});const r=analyzeMechanics(report,f);assert.equal(r.targetChecks.length,3);assert.equal(r.targetChecks.reduce((n,c)=>n+c.totalDamage,0),300);assert.ok(r.targetChecks.every(c=>c.actualTargets===1));
});
test('Tortured Mind consequence confirms a missed decurse, while normal dispel and pre-deadline death remain distinct',()=>{
 const f=fight('Kathris the Haunted',{debuffs:[e('applydebuff',1000,1,1289435),e('removedebuff',13000,1,1289435),e('applydebuff',13000,1,1289434),e('applydebuff',20000,2,1289435),e('removedebuff',22000,2,1289435)],dispels:[e('dispel',22000,2,2782,{sourceID:2,extraAbilityGameID:1289435})]});const r=analyzeMechanics(report,f);assert.equal(r.dispels[0].dispelOutcome,'missed-confirmed');assert.equal(r.dispels[0].failureAbilityID,1289434);assert.equal(r.dispels[1].dispelOutcome,'dispelled');assert.deepEqual(r.dispels[0].eligibleDispellers.map(p=>p.className),['Mage','Druid']);
 f.deaths=[{actorID:1,timeMs:2000,abilityID:123}];f.mechanicsEvidence.streams.debuffs.data=[e('applydebuff',1000,1,1289435)];assert.equal(analyzeMechanics(report,f).dispels[0].dispelOutcome,'died-with-effect');
});
test('Eligible removers match effect type, death/resurrection timing and observed self-only dispels',()=>{
 const f=fight('Kathris the Haunted');f.deaths=[{actorID:1,timeMs:30000},{actorID:2,timeMs:1000}];const rule={dispelType:'curse',auraIDs:[1289435],required:true,deadlineMs:12000},w={actorID:1,abilityID:1289435,start:5000,end:17000,endReason:'removed'};
 let r=dispelReview(f,rule,w,[],[]);assert.equal(r.dispelOutcome,'expired-no-dispel');assert.deepEqual(r.eligibleDispellers.map(p=>p.status),['alive-during-window','dead-entire-window']);
 f.resurrections=[{actorID:2,timeMs:10000}];r=dispelReview(f,rule,w,[],[]);assert.equal(r.eligibleDispellers[1].status,'alive-during-window');
 const self=[e('dispel',6000,3,999,{sourceID:3,extraAbilityGameID:1289435})];assert.equal(dispelReview(f,rule,w,[],self).eligibleDispellers.length,2);assert.equal(dispelReview(f,rule,{...w,actorID:3},[],self).eligibleDispellers.length,3);
 const magic=dispelReview(f,{...rule,dispelType:'magic'},w,[],[]);assert.deepEqual(magic.eligibleDispellers.map(p=>p.className),['Priest','Paladin']);
});
test('Incomplete windows are not missed dispels; revision invalidation only queues Sonya and Kathris',()=>{
 const f=fight('Kathris the Haunted'),rule={auraIDs:[1289435],required:true,deadlineMs:12000,dispelType:'curse'};assert.equal(dispelReview(f,rule,{actorID:1,start:1000,end:61000,endReason:'fight-end'},[],[]).dispelOutcome,'incomplete');f.mechanicReview={version:2,analysisVersion:4};assert.equal(needsMechanics(f),true);assert.equal(needsMechanics({...f,name:'Sonya Darkhallow'}),true);assert.equal(needsMechanics({...f,name:'Bandalar, Summit Guardian'}),false);
 const g=fight();g.mechanicsEvidence.streams.damage={data:[]};saveMechanicPage(g,'damage',{data:[e('damage',2000,1,1292396,{amount:12,tick:true,hitType:1})],nextPageTimestamp:null},1000);assert.equal(g.mechanicsEvidence.streams.damage.data[0].tick,true);
});
