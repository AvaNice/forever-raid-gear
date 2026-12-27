import test from 'node:test';
import assert from 'node:assert/strict';
import {collectTalentDescriptions} from './enrich-talent-tooltips.mjs';

test('Talent descriptions retain rank-specific text and omit unresolved tooltip tokens',()=>{
 const catalogs={Priest:[{nodes:[{spellID:1},{spellID:2},{spellID:3}]}]};
 const spells={1:{d:['Maximum ',10,'%'],x:[['First rank'],['Second ',2]]},2:{d:[{unresolved:true}]},3:{d:['Deals ',{n:{v:'SP'}},' to ',{n:{v:'SP'}},' damage.']}};
 assert.deepEqual(collectTalentDescriptions(catalogs,spells),{
  1:{description:'Maximum 10%',ranks:['First rank','Second 2']},
  3:{description:'Deals … damage.',ranks:[]}
 });
});
