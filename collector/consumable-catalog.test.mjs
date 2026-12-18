import test from 'node:test';
import assert from 'node:assert/strict';
import {durationSeconds,makeConsumableCatalog} from './consumable-catalog.mjs';
test('Planning durations require explicit effect text, not a cooldown or a guessed formula',()=>{
 assert.equal(durationSeconds('Increases spell power for 2 hrs.'),7200);assert.equal(durationSeconds('Lasts for 1 hour.'),3600);assert.equal(durationSeconds('Increases strength for 30 min.'),1800);assert.equal(durationSeconds('1 min cooldown'),null);assert.equal(durationSeconds('for 30 min and for 5 sec'),null);
});
test('Flask exclusivity and death persistence come from the client catalog',()=>{
 const catalog=makeConsumableCatalog([{id:1,name:'Flask',type:2,itemEffects:[{buffId:9}]}],{9:{d:['Increases power for 2 hrs. This effect persists through death.']}});
 assert.equal(catalog[1].groupKey,'flask');assert.equal(catalog[1].buffs[9].durationSeconds,7200);assert.equal(catalog[1].buffs[9].survivesDeath,true);
});
test('A food-classified rum keeps its own verified group instead of replacing a meal',()=>{
 const catalog=makeConsumableCatalog([{id:1,name:'Rum',type:3,groupKey:'Rum'},{id:2,name:'Meal',type:3}],{});assert.equal(catalog[1].groupKey,'Rum');assert.equal(catalog[2].groupKey,'food');
});
