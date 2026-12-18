import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeGear,identity,reportRef,detailsGear} from './normalize.mjs';
test('Inventory slot mapping preserves all 19 slots including shirt, tabard and relic',()=>{
 const e=normalizeGear([{slot:0,id:1},{slot:1,id:2},{slot:3,id:3},{slot:10,id:4},{slot:11,id:5},{slot:14,id:6},{slot:15,id:7},{slot:16,id:8},{slot:17,id:9},{slot:18,id:10}]);
 assert.deepEqual(e.rings.map(i=>i.itemID),[4,5]);assert.equal(e.head[0].itemID,1);assert.equal(e.neck[0].itemID,2);assert.equal(e.back[0].itemID,6);assert.equal(e.weapon[0].itemID,7);assert.equal(e.offhand[0].itemID,8);assert.equal(e.shirt[0].itemID,3);assert.equal(e.relic[0].itemID,9);assert.equal(e.tabard[0].itemID,10);
});
test('Missing and malformed equipment are not fabricated',()=>{assert.equal(normalizeGear(undefined),null);assert.equal(normalizeGear([{id:4},{slot:0,id:0}]),null);});
test('Character deduplication uses stable identity, not parse identity',()=>{assert.equal(identity({id:42,name:'A',report:{code:'first'}}),identity({id:42,name:'B',report:{code:'second'}}));assert.notEqual(identity({name:'A',server:{id:1}}),identity({name:'A',server:{id:2}}));});
test('Equipment fallback never matches an ambiguous player',()=>{const p={name:'A',combatantInfo:{gear:[{slot:0,id:42}]}};assert.equal(detailsGear({data:{playerDetails:{tanks:[p,p]}}},{name:'A'}),null);assert.equal(detailsGear({data:{playerDetails:{tanks:[p]}}},{name:'A'}).head[0].itemID,42);});
test('A source link requires a report and positive fight ID',()=>{assert.equal(reportRef({report:{code:'abcd',fightID:0}}),null);assert.deepEqual(reportRef({report:{code:'abcd',fightID:12}}),{code:'abcd',fightID:12});});
