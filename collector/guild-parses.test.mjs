import test from 'node:test';
import assert from 'node:assert/strict';
import {applyParses,needsParses,parseQuery} from './guild-parses.mjs';
test('Parse requests explicitly distinguish historical and current parses from best-score rankings',()=>{
 assert.equal((parseQuery.match(/compare:Parses/g)??[]).length,4);assert.equal((parseQuery.match(/timeframe:Historical/g)??[]).length,2);assert.equal((parseQuery.match(/timeframe:Today/g)??[]).length,2);
 const f={id:6,kill:true,players:[{name:'Name',server:'PvP',className:'Hunter',specName:'Marksmanship'}]},data=value=>({data:[{fightID:6,roles:{dps:{characters:[{name:'Name',server:{name:'PvP'},class:'Hunter',spec:'Marksmanship',rankPercent:value}]}}}]});
 assert.equal(applyParses(f,{historicalDps:data(82),historicalHps:data(null),todayDps:data(79),todayHps:data(0)},'2026-12-19T13:00:00Z'),3);
 assert.equal(f.players[0].parses.Historical.dps.value,82);assert.equal(f.players[0].parses.Today.dps.value,79);assert.equal(f.players[0].parses.Today.hps.value,0);assert.equal(f.players[0].parses.Historical.hps,undefined);
 assert.equal(needsParses(f,Date.parse('2026-12-19T14:00:00Z')),false);assert.equal(needsParses({...f,rankingsChecked:true,parseStatus:undefined}),true);
 assert.equal(needsParses({...f,kill:false}),false);
});
test('Absent or ambiguous Parse data never becomes an invented zero',()=>{
 const f={id:6,kill:true,players:[]},empty={data:[]};applyParses(f,{historicalDps:empty,historicalHps:empty,todayDps:empty,todayHps:empty});assert.equal(f.parseStatus.state,'pending');assert.ok(f.parsesRetryAt>Date.now());
 assert.throws(()=>applyParses(f,{}),/Missing Parse/);
});
