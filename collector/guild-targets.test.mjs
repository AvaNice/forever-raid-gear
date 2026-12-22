import test from 'node:test';
import assert from 'node:assert/strict';
import {applyTargetCatalog,applyTargetDamage,finishTargetDamage,needsTargetDamage} from './guild-targets.mjs';
test('Target collection resumes without inventing missing damage or duplicating targets',()=>{
 const f={players:[{actorID:1},{actorID:2}]},table=entries=>({data:{entries}});
 applyTargetCatalog(f,table([{id:9,name:'Fire Totem',total:100},{id:10,name:'Frost Totem',total:50},{id:9,name:'Fire Totem',total:100}]));
 assert.equal(f.targetDamage.targets.length,2);assert.equal(needsTargetDamage(f),true);
 applyTargetDamage(f,9,table([{id:1,total:70},{id:2,total:30}]));assert.equal(finishTargetDamage(f),false);
 assert.throws(()=>applyTargetDamage(f,10,table([{id:1,total:null}])),/Invalid/);assert.equal(f.targetDamage.targets[1].players,undefined);
 applyTargetDamage(f,10,table([]));assert.equal(finishTargetDamage(f),true);assert.equal(needsTargetDamage(f),false);
 assert.equal(needsTargetDamage({targetDamageRetryAt:Date.now()+60000}),false);
 assert.throws(()=>applyTargetCatalog({},{}),/Missing/);
});
