import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWowsims} from './wowsims.mjs';
test('Client stats combine equal healing/damage without doubling and include actual armor',()=>{
 const meta=normalizeWowsims({id:1,name:'Cloak',quality:3,icon:'inv_misc_cape_05',scalingOptions:{0:{ilvl:65,stats:{3:8,4:16,5:16,17:10,27:46}}}},{},{},65);
 assert.deepEqual(meta.stats,[{name:'Intellect',value:8},{name:'Spell Power',value:16},{name:'Hit Rating',value:10}]);assert.equal(meta.armor,46);assert.equal(meta.quality,'rare');
});
test('Effect text comes from the spell database; unresolved expressions are not guessed',()=>{
 const base={id:272434,name:'Libram',quality:3,scalingOptions:{0:{ilvl:65}}};
 const meta=normalizeWowsims(base,{e:[[1,10,0],[1,11,0]]},{10:{d:['Reduces cooldown by 10 sec.']},11:{d:['Deals ',{formula:'x'},' damage.']}},65);
 assert.deepEqual(meta.effects,['Equip: Reduces cooldown by 10 sec.']);assert.equal(meta.partialEffects,true);
});

test('Item flavor comes from the same client tooltip',()=>{
 const meta=normalizeWowsims({id:1,name:'Item',quality:3,scalingOptions:{0:{ilvl:60}}},{f:'Original flavor text.'},{},60);assert.equal(meta.flavor,'Original flavor text.');
});
