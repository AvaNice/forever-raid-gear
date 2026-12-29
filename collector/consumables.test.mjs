import test from 'node:test';import assert from 'node:assert/strict';
import {consumableIndex,extractConsumables} from './consumables.mjs';
const index=consumableIndex([{id:1,name:'Flask',type:2,itemEffects:[{buffId:17628}]},{id:2,name:'Mana Potion',type:1,itemEffects:[{buffId:100}]}]);
test('A flask active at the pull is not claimed to have been drunk during the fight',()=>{const r=extractConsumables({data:{auras:[{name:'Supreme Power',guid:17628,bands:[{startTime:1000,endTime:9000}]}]}},{data:{entries:[]}},{startTime:1000},index);assert.equal(r.effects[0].activeAtStart,true);assert.equal(r.effects[0].casts,0);assert.equal(r.effects[0].name,'Flask');});
test('Potion casts are counted, class buffs ignored, unidentified food stays unidentified',()=>{const r=extractConsumables({data:{auras:[{name:'Battle Shout',guid:2},{name:'Well Fed',guid:1249520}]}},{data:{entries:[{name:'Restore Mana',guid:100,total:2}]}},{startTime:1000},index);assert.equal(r.effects.length,2);assert.equal(r.effects.find(e=>e.category==='potion').casts,2);assert.equal(r.effects.find(e=>e.category==='food').itemID,null);});
test('Pull class buffs are saved separately, and later buffs are excluded',()=>{
 const buffTable={data:{auras:[
  {name:'Arcane Brilliance (Rank 1)',guid:23028,bands:[{startTime:1000,endTime:9000}]},
  {name:'Prayer of Fortitude',guid:21562,bands:[{startTime:5000,endTime:9000}]}
 ]}};
 const result=extractConsumables(buffTable,null,{startTime:1000},index);
 assert.deepEqual(result.classBuffsAtPull,['Arcane Brilliance']);
 assert.deepEqual(result.effects,[]);
 assert.deepEqual(extractConsumables({data:{auras:[]}},null,{startTime:1000},index).classBuffsAtPull,[]);
});
test('Missing buff and cast tables are unavailable rather than an empty consumption list',()=>assert.equal(extractConsumables(null,null,{},index).status,'unavailable'));

test('Confirmed cast tables survive missing buff data and include known Forever item overrides',()=>{
 const result=extractConsumables(null,{data:{entries:[{guid:1231578,name:'Major Discolored Healing Potion',total:2}]}},{},consumableIndex([]));
 assert.equal(result.status,'available');
 assert.equal(result.castsAvailable,true);
 assert.deepEqual(result.effects.map(e=>[e.itemID,e.casts,e.activeAtStart]),[[241650,2,false]]);
});
