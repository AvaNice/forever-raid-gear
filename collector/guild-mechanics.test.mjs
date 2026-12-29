import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeMechanics,saveMechanicPage,mechanicFilter,needsMechanics,mechanicRequest,mechanicAnalysisVersion} from './guild-mechanics.mjs';
import {mechanicBosses,resolveMechanics,mechanicsVersion} from './mechanics-rules.mjs';
const report={masterData:{abilities:[{gameID:11,name:'Entangling Roots'},{gameID:12,name:"Heaven's Wrath"},{gameID:13,name:"Heaven’s Wrath"},{gameID:14,name:'Entangling Roots Extra'}]}};
const event=(type,t,targetID=1,id=11,extra={})=>({type,timestamp:1000+t,sourceID:99,targetID,abilityGameID:id,...extra});
test('First and subsequent API pages always specify both report-relative bounds; blank v1 results are invalidated',()=>{
 const f={id:1,startTime:526494,endTime:676253,mechanicReview:{version:1}},spec={kind:'Dispels',ids:null};
 const first=mechanicRequest({code:'DMLjhQmcxt3dFN7G'},f,spec,{}),next=mechanicRequest({code:'DMLjhQmcxt3dFN7G'},f,spec,{cursor:637927});
 assert.match(first.query,/startTime:\$start,endTime:\$end/);assert.equal(first.variables.start,526494);assert.equal(first.variables.end,676253);assert.equal(next.variables.start,637927);assert.equal(next.variables.end,676253);assert.equal(needsMechanics(f),true);
});
function fixture(name='Bandalar, Summit Guardian',streams={}){return {name,kill:true,startTime:1000,endTime:61000,durationMs:60000,players:[1,2,3,4].map(actorID=>({actorID})),deaths:[],resurrections:[],mechanicsEvidence:{version:mechanicsVersion,streams:Object.fromEntries(['debuffs','buffs','dispels','damage'].map(key=>[key,{complete:true,data:streams[key]??[]}]))}};}
test('Guide catalog covers all current 23 bosses and resolves exact names, not substrings',()=>{
 assert.equal(mechanicBosses.length,23);assert.equal(new Set(mechanicBosses.map(b=>b.name)).size,23);
 assert.ok(mechanicBosses.every(b=>b.source.startsWith('https://')&&b.checkedAt));
 const p=resolveMechanics(report,fixture());assert.deepEqual(p.auraIDs,[11,12,13]);assert.ok(!p.damageIDs.includes(14));
 assert.equal(analyzeMechanics(report,fixture('Unknown')).status,'unsupported');
 assert.equal(analyzeMechanics(report,fixture('Old Gloomlurker')).rules.length,0);
});
test('Dispel duration starts on application, ignores refresh/stack, records real dispeller and actual damage',()=>{
 const f=fixture(undefined,{debuffs:[event('applydebuff',1000),event('refreshdebuff',3000),event('applydebuffstack',4000),event('removedebuff',7000,1,11,{sourceID:2})],dispels:[event('dispel',7000,1,4987,{sourceID:2,extraAbilityGameID:11})],damage:[event('damage',4000,1,11,{amount:321}),event('damage',9000,1,11,{amount:999})]});
 const r=analyzeMechanics(report,f),e=r.episodes[0];assert.equal(e.timeMs,1000);assert.equal(e.delayMs,6000);assert.equal(e.dispellerID,2);assert.equal(e.endReason,'dispel');assert.equal(e.totalDamage,321);assert.equal(r.dispels.length,1);
});
test('Natural expiry, death and incomplete end are distinguished; unknown initial applications are not invented',()=>{
 let f=fixture(undefined,{debuffs:[event('removedebuff',2000),event('applydebuff',3000),event('removedebuff',9000),event('applydebuff',10000,2),event('removedebuff',16000,2),event('applydebuff',20000,3)]});f.deaths=[{actorID:2,timeMs:16000}];
 const r=analyzeMechanics(report,f);assert.deepEqual(r.dispels.map(e=>e.endReason),['removed','death','fight-end']);assert.equal(r.episodes.length,2);assert.ok(r.dispels.every(e=>!e.dispellerID));
});
test('A dispel or death closes the aura even when its removal event is absent',()=>{
 const f=fixture(undefined,{debuffs:[event('applydebuff',1000),event('applydebuff',12000)],dispels:[event('dispel',7000,1,4987,{sourceID:2,extraAbilityGameID:11})]});f.deaths=[{actorID:1,timeMs:20000}];
 const records=analyzeMechanics(report,f).dispels;assert.deepEqual(records.map(e=>e.endReason),['dispel','death']);assert.deepEqual(records.map(e=>e.delayMs),[6000,8000]);
});
test('Player-applied roots are ignored without discarding removals whose source is the dispeller',()=>{
 const f=fixture(undefined,{debuffs:[event('applydebuff',1000,1,11,{sourceID:2}),event('removedebuff',6000),event('applydebuff',10000),event('removedebuff',16000,1,11,{sourceID:2})]});assert.equal(analyzeMechanics(report,f).dispels.length,1);
});
test('Collateral damage excludes the marked player, links one carrier by time and groups actual victims',()=>{
 const f=fixture(undefined,{debuffs:[event('applydebuff',1000,1,12),event('removedebuff',7000,1,12)],damage:[event('damage',7000,2,13,{amount:200}),event('damage',7000,1,13,{amount:500}),event('damage',7000,3,13,{amount:300}),event('damage',20000,4,13,{amount:999})]});
 const e=analyzeMechanics(report,f).episodes[0];assert.equal(e.kind,'spill');assert.equal(e.carrierActorID,1);assert.equal(e.confidence,'time-linked');assert.equal(e.totalDamage,500);assert.deepEqual(e.victims.map(v=>v.actorID),[3,2]);
});
test('Simultaneous carriers remain ambiguous unless the damage source explicitly identifies one',()=>{
 const debuffs=[event('applydebuff',1000,1,12),event('applydebuff',1000,2,12),event('removedebuff',7000,1,12),event('removedebuff',7000,2,12)];
 let f=fixture(undefined,{debuffs,damage:[event('damage',7000,3,13,{amount:200})]});let e=analyzeMechanics(report,f).episodes[0];assert.equal(e.carrierActorID,null);assert.equal(e.confidence,'unattributed');assert.deepEqual(e.candidates,[1,2]);
 f.mechanicsEvidence.streams.damage.data[0].sourceID=2;e=analyzeMechanics(report,f).episodes[0];assert.equal(e.carrierActorID,2);assert.equal(e.confidence,'source');
});
test('Intended damage to the Soul Rip dispeller is excluded from collateral',()=>{
 const r={masterData:{abilities:[{gameID:20,name:'Soul Rip'}]}},f=fixture('Kathris the Haunted',{debuffs:[event('applydebuff',1000,1,20),event('removedebuff',7000,1,20)],dispels:[event('dispel',7000,1,4987,{sourceID:2,extraAbilityGameID:20})],damage:[event('damage',7000,2,20,{amount:1000}),event('damage',7000,3,20,{amount:200})]});
 const e=analyzeMechanics(r,f).episodes[0];assert.equal(e.totalDamage,200);assert.deepEqual(e.victims.map(v=>v.actorID),[3]);
});
test('Well of Sorrow tracks Power Overwhelming as a buff and allows a player source',()=>{
 const r={masterData:{abilities:[{gameID:30,name:'Power Overwhelming'}]}},f=fixture('Well of Sorrow',{buffs:[event('applybuff',1000,1,30,{sourceID:1}),event('removebuff',20000,1,30)],damage:[event('damage',7000,2,30,{sourceID:1,amount:200})]});
 assert.deepEqual(resolveMechanics(r,f).buffIDs,[30]);assert.equal(analyzeMechanics(r,f).episodes[0].carrierActorID,1);
});
test('Wipe endings and an already depleted raid are context, including resurrection recovery',()=>{
 let f=fixture(undefined,{debuffs:[event('applydebuff',1000),event('removedebuff',7000)]});f.deaths=[{actorID:4,timeMs:3000}];assert.equal(analyzeMechanics(report,f).episodes[0].context,'raid-loss');f.resurrections=[{actorID:4,timeMs:4000}];assert.equal(analyzeMechanics(report,f).episodes[0].context,null);
 f.kill=false;f.wipeCalledTime=6000;assert.equal(analyzeMechanics(report,f).episodes[0].context,'wipe-end');
});
test('Page checkpoints preserve legitimate identical hits and refuse non-advancing cursors or incomplete analysis',()=>{
 const f=fixture(),hit=event('damage',3000,2,13,{amount:50});f.mechanicsEvidence.streams.damage={data:[]};saveMechanicPage(f,'damage',{data:[hit,hit],nextPageTimestamp:10000},1000);assert.equal(f.mechanicsEvidence.streams.damage.data.length,2);assert.equal(analyzeMechanics(report,f),null);assert.throws(()=>saveMechanicPage(f,'damage',{data:[],nextPageTimestamp:10000},10000),/advance/);saveMechanicPage(f,'damage',{data:[],nextPageTimestamp:null},10000);assert.ok(analyzeMechanics(report,f));
 assert.equal(mechanicFilter([11,12]),'ability.id = 11 OR ability.id = 12');assert.equal(mechanicFilter(null),null);assert.equal(needsMechanics(f),true);f.mechanicReview={version:mechanicsVersion};assert.equal(needsMechanics(f),false);
});
test('Shared damage and tank mechanics do not become carry failures',()=>{
 const f=fixture('Amethrax',{damage:[event('damage',2000,1,40,{amount:9999})]}),r={masterData:{abilities:[{gameID:40,name:'Amethyst Cleave'}]}};assert.equal(analyzeMechanics(r,f).episodes.length,0);
});
test('Raid summaries can reference unique raw hits across overlapping rules without losing identical legitimate hits',()=>{
 const f=fixture(undefined,{debuffs:[event('applydebuff',1000),event('removedebuff',7000)],damage:[event('damage',4000,1,11,{amount:200}),event('damage',4000,1,11,{amount:200})]});
 const r=analyzeMechanics(report,f);assert.equal(r.analysisVersion,mechanicAnalysisVersion);assert.equal(r.damageEvents.length,2);assert.deepEqual(r.episodes[0].damageEventIDs,[0,1]);assert.equal(r.episodes[0].totalDamage,400);
});

test('Umbrinoth raid-wide Rain of Chaos is excluded from review while dispel and carry rules remain',()=>{
 const r={masterData:{abilities:[{gameID:50,name:'Rain of Chaos'},{gameID:51,name:'Mark of Doom'}]}},f=fixture('Umbrinoth',{damage:[event('damage',2000,1,50,{amount:500}),event('damage',2000,2,50,{amount:500})],debuffs:[event('applydebuff',1000,1,51),event('removedebuff',10000,1,51)]});
 const review=analyzeMechanics(r,f);assert.equal(review.rules.some(rule=>rule.name==='Rain of Chaos'),false);assert.equal(review.episodes.some(e=>e.mechanic==='Rain of Chaos'),false);assert.ok(review.episodes.some(e=>e.kind==='dispel'&&e.mechanic==='Mark of Doom'));assert.ok(review.rules.some(rule=>rule.name==='Mark of Chaos'));assert.equal(review.damageEvents.length,2);
});
test('Spacing checks require a multi-player chain from one source, not a single initial target or two unrelated casters',()=>{
 const r={masterData:{abilities:[{gameID:40,name:'Chain Lightning'}]}},f=fixture('Elder Tangleclaw',{damage:[event('damage',2000,1,40,{amount:100}),event('damage',2200,2,40,{amount:200}),event('damage',10000,1,40,{amount:100}),event('damage',15000,1,40,{amount:100}),event('damage',15000,2,40,{sourceID:100,amount:200})]});
 const a=analyzeMechanics(r,f);assert.equal(a.episodes.filter(e=>e.spacing).length,1);assert.equal(a.episodes.find(e=>e.spacing).spacing.mode,'chain');assert.equal(a.episodes.find(e=>e.spacing).carrierActorID,null);
});

test('Wild King tank-only chains are normal; any non-tank retains the whole problematic application',()=>{
 const r={masterData:{abilities:[{gameID:40,name:'Chain Lightning'}]}},f=fixture('The Wild King',{damage:[event('damage',2000,1,40,{amount:100}),event('damage',10000,1,40,{amount:100}),event('damage',10200,2,40,{amount:100}),event('damage',20000,1,40,{amount:100}),event('damage',20200,3,40,{amount:100}),event('damage',30000,3,40,{amount:100})]});
 f.players[0]={actorID:1,className:'Warrior',specName:'Protection'};f.players[1]={actorID:2,className:'Paladin',specName:'Protection'};f.players[2]={actorID:3,className:'Mage',specName:'Fire'};
 const a=analyzeMechanics(r,f);assert.deepEqual(a.episodes.map(e=>e.timeMs),[20000,30000]);assert.equal(a.damageEvents.length,6);assert.equal(a.episodes[0].victims.length,2);assert.equal(a.episodes[1].victims.length,1);assert.equal(a.analysisVersion,7);
});
