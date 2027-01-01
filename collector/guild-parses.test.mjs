import test from 'node:test';
import assert from 'node:assert/strict';
import {applyParses,needsParses,parseQuery,dueParseFights} from './guild-parses.mjs';
const empty={data:[]};
function apply(fight,result,now){return applyParses(fight,{rankDps:empty,rankHps:empty,...result},now);}
test('Report collection stores parse and ranking comparisons separately',()=>{
 assert.equal((parseQuery.match(/compare:Parses/g)??[]).length,2);assert.equal((parseQuery.match(/timeframe:Today/g)??[]).length,4);assert.equal((parseQuery.match(/compare:Rankings/g)??[]).length,2);assert.equal((parseQuery.match(/timeframe:Historical/g)??[]).length,0);
 const f={id:6,kill:true,players:[{name:'Name',server:'PvP',className:'Hunter',specName:'Marksmanship'}]},data=value=>({data:[{fightID:6,roles:{dps:{characters:[{name:'Name',server:{name:'PvP'},class:'Hunter',spec:'Marksmanship',rankPercent:value}]}}}]});
 assert.equal(apply(f,{todayDps:data(82),todayHps:data(99),rankHps:data(100),historicalDps:data(79),historicalHps:data(0)},'2026-12-19T13:00:00Z'),2);
 assert.equal(f.players[0].parses.Today.dps.value,82);assert.equal(f.players[0].parses.Today.dps.compare,'Parses');assert.equal(f.players[0].parses.Today.dps.version,6);assert.equal(f.players[0].parses.Historical,undefined);assert.equal(f.players[0].parses.Today.hps.value,99);
 assert.equal(f.players[0].rankings.Today.hps.value,100);
 assert.equal(needsParses({...f,rankingStatus:undefined},Date.parse('2026-12-19T14:00:00Z')),true);
 assert.equal(needsParses(f,Date.parse('2026-12-19T14:00:00Z')),false);assert.equal(needsParses({...f,rankingsChecked:true,parseStatus:undefined}),true);
 assert.equal(needsParses({...f,kill:false}),false);
});
test('Absent or ambiguous Parse data never becomes an invented zero',()=>{
 const f={id:6,kill:true,players:[]},empty={data:[]};apply(f,{todayDps:empty,todayHps:empty});assert.equal(f.parseStatus.state,'pending');assert.ok(f.parsesRetryAt>Date.now());
 assert.throws(()=>applyParses(f,{}),/Missing Parse/);
});
test('A table Parse is collected even when historical Parse is absent',()=>{
 const f={id:6,date:Date.now(),kill:true,players:[{name:'Prot Odin',server:'PvP',className:'Paladin',specName:'Protection'}]},data=value=>({data:[{fightID:6,roles:{tanks:{characters:[{name:'Prot Odin',rankPercent:value}]}}}]});
 apply(f,{historicalDps:data('-'),historicalHps:data('-'),todayDps:data(98),todayHps:data('-')});
 assert.equal(f.parseStatus.state,'available');assert.equal(f.parseStatus.rankedCharacters,2);assert.equal(f.parseStatus.rankedValues,1);assert.equal(f.players[0].parses.Today.dps.value,98);
});

test('Old comparison records are refetched despite a previous no-data delay',()=>{
 assert.equal(needsParses({kill:true,parseStatus:{version:5,state:'available',fetchedAt:new Date().toISOString()},parsesRetryAt:Date.now()+21600000,parsesRetryVersion:5}),true);
 assert.equal(needsParses({kill:true,parseStatus:{version:2,state:'pending'},parsesRetryAt:Date.now()+21600000}),true);
 assert.equal(needsParses({kill:true,parseStatus:{version:4,state:'available',fetchedAt:new Date().toISOString()},parsesRetryAt:Date.now()+21600000,parsesRetryVersion:4}),true);
});
test('Fresh pending Parse retries after five minutes and backs off; legacy waits become due',()=>{
 const now=Date.parse('2026-12-20T00:00:00Z'),f={id:1,date:now-600000,kill:true,players:[{name:'Prot Odin',server:'PvP',className:'Paladin',specName:'Protection'}]},empty={data:[]};
 apply(f,{todayDps:empty,todayHps:empty},new Date(now).toISOString());assert.equal(f.parsesRetryAt,now+300000);assert.equal(needsParses(f,now+299999),false);assert.equal(needsParses(f,now+300000),true);
 apply(f,{todayDps:empty,todayHps:empty},new Date(now+300000).toISOString());assert.equal(f.parsesRetryAt,now+900000);
 const legacy={...f,parsesPendingAttempts:undefined,parsesRetryAt:now+21600000};assert.equal(needsParses(legacy,now+600000),true);
 legacy.parsesError='HTTP 503';assert.equal(needsParses(legacy,now+600000),false);
});
test('Partial responses retain values but retry missing players before daily refreshes',()=>{
 const now=Date.parse('2026-12-20T00:00:00Z'),players=['One','Two'].map(name=>({name,server:'PvP',className:'Paladin',specName:'Protection'})),f={id:1,date:now-600000,kill:true,players};
 const data={data:[{fightID:1,roles:{tanks:{characters:[{name:'One',rankPercent:99}]}}}]};apply(f,{todayDps:data,todayHps:{data:[]}},new Date(now).toISOString());assert.equal(f.parseStatus.state,'partial');assert.equal(f.parseStatus.missingPlayers,1);assert.equal(f.players[0].parses.Today.dps.value,99);assert.equal(f.players[1].parses,undefined);
 const available={...f,id:2,date:now,parseStatus:{version:4,state:'available',fetchedAt:new Date(now-25*3600000).toISOString()},parsesRetryAt:undefined};
 assert.deepEqual(dueParseFights([{code:'report',fights:[available,f]}],now+300000).map(job=>job.f.id),[1,2]);
});
