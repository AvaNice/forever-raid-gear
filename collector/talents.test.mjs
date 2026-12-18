import test from 'node:test';import assert from 'node:assert/strict';
import {makeTalentCatalog,resolveTalents,numericCSV} from './talents.mjs';
const entries=numericCSV('ID,TraitDefinitionID,MaxRanks\n130354,134835,5\n');
const links=numericCSV('ID,TraitNodeID,TraitNodeEntryID\n1,105630,130354\n');
const catalog=makeTalentCatalog([{name:'Protection',talents:[{definitionId:134835,fancyName:'Toughness',spellId:20143,maxPoints:5,location:{rowIdx:0,colIdx:1}}]}],entries,links,{20143:{i:'spell_holy_devotion'}});
test('Matches log entry through definition and verifies node and ranks',()=>{const v=resolveTalents({talentTree:[{id:130354,nodeID:105630,rank:2}]},catalog);assert.equal(v.status,'complete');assert.equal(v.trees[0].nodes[0].name,'Toughness');assert.equal(v.totalPoints,2);assert.equal(v.trees[0].nodes[0].rank,2);});
test('Unknown node, wrong node ID and impossible ranks are visible, never silently clamped',()=>{for(const talent of [{id:999,rank:2},{id:130354,nodeID:1,rank:2},{id:130354,nodeID:105630,rank:6}]){const v=resolveTalents({talentTree:[talent]},catalog);assert.equal(v.status,'partial');assert.equal(v.unresolved.length,1);assert.equal(v.totalPoints,0);}});
test('Ranking summary and absent build are handled separately',()=>{assert.equal(resolveTalents({talents:[{talentID:130354,points:3}]},catalog).totalPoints,3);assert.equal(resolveTalents({},catalog).status,'unavailable');});
