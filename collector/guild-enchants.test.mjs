import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeGear} from './normalize.mjs';
import {applyFightEnchants,fightEnchantVersion} from './guild-enchants.mjs';

test('Fight gear keeps permanent and temporary enchants with explicit unenchanted and unknown slots distinguished',()=>{
 const gear=normalizeGear([
  {slot:15,id:83,permanentEnchant:2504,permanentEnchantName:'+30 Spell Power',temporaryEnchant:44,temporaryEnchantName:'Oil'},
  {slot:0,id:2,permanentEnchant:0},
  {slot:1,id:3},
  {slot:16,id:4,temporaryEnchant:44}
 ]);
 assert.deepEqual(gear.weapon[0].enchants,[
  {kind:'permanent',id:2504,name:'+30 Spell Power'},{kind:'temporary',id:44,name:'Oil'}
 ]);
 assert.deepEqual(gear.head[0].enchants,[]);
 assert.equal(gear.head[0].hasPermanentEnchant,false);
 assert.equal(gear.weapon[0].hasPermanentEnchant,true);
 assert.equal(gear.offhand[0].hasPermanentEnchant,undefined);
 assert.equal(gear.neck[0].enchants,undefined);
});

test('Historical refresh matches the same actor and gear and skips ambiguous duplicate legacy items',()=>{
 const fight={players:[{actorID:7,equipment:{weapon:[{itemID:83}],rings:[{itemID:12},{itemID:12}],neck:[{itemID:13}]}}]};
 const details={data:{playerDetails:{dps:[{id:7,combatantInfo:{gear:[
  {slot:15,id:83,permanentEnchant:2504,permanentEnchantName:'+30 Spell Power'},
  {slot:10,id:12,permanentEnchant:11},{slot:11,id:12,permanentEnchant:12},
  {slot:1,id:14,permanentEnchant:15}
 ]}}]}}};
 assert.equal(applyFightEnchants(fight,details),true);
 assert.equal(fight.gearEnchantVersion,fightEnchantVersion);
 const equipment=fight.players[0].equipment;
 assert.equal(equipment.weapon[0].enchants[0].id,2504);
 assert.equal(equipment.weapon[0].hasPermanentEnchant,true);
 assert.equal(equipment.rings[0].enchants,undefined);
 assert.equal(equipment.neck[0].enchants,undefined);
});
