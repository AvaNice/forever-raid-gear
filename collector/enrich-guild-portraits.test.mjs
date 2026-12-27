import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeArmoryGear,normalizeTalentBuilds,primaryProfessions} from './enrich-guild-portraits.mjs';

test('Blizzard equipment preserves equipped items, quality and enchant text across both sources',()=>{
 const icon='https://render.worldofwarcraft.com/forever-eu/icons/56/133772.jpg';
 const item={item:{id:13340},name:'Cape of the Black Baron',slot:{type:'BACK',name:'Back'},
  quality:{type:'RARE'},enchantments:[{display_string:'Enchanted: +5 Agility |A:test:20:20|a'}]};
 const publicGear={back:{...item,media:{content:{assets:[{key:'icon',value:icon}]}}}};
 const expected=[{itemID:13340,name:item.name,slot:'BACK',slotName:'Back',quality:'rare',
  iconURL:icon,itemLevel:null,enchantments:['Enchanted: +5 Agility'],hasPermanentEnchant:true,
  tooltip:{binding:null,subtype:null,armor:null,stats:[],effects:[],weapon:null,durability:null,requiredLevel:null,sellPrice:null}}];
 assert.deepEqual(normalizeArmoryGear({equipped_items:[item]},publicGear),expected);
 assert.deepEqual(normalizeArmoryGear(null,publicGear),expected);
 assert.deepEqual(normalizeArmoryGear({equipped_items:[null,{name:'Unknown'}]},{}),[]);
});

test('Blizzard talent groups keep API order and active status; Armory exposes only its active build',()=>{
 const publicProfile={specs:[{name:'Shadow',spentPoints:34,talents:[{id:12,rank:1,name:'Mind Flay',description:'Channels Shadow damage.'}]}]};
 const api={specialization_groups:[
  {is_active:false,specializations:[{specialization_name:'Holy',spent_points:31,talents:[{talent:{id:8,name:'Lightwell'},talent_rank:1,spell_tooltip:{spell:{id:724},description:'Creates a Lightwell.'}}]}]},
  {is_active:true,specializations:[{specialization_name:'Shadow',spent_points:34,talents:[]}]}
 ]};
 const builds=normalizeTalentBuilds(api,publicProfile);
 assert.equal(builds.main.active,false);
 assert.equal(builds.main.trees[0].talents[0].spellID,724);
 assert.equal(builds.off.active,true);
 assert.equal(builds.off.trees[0].name,'Shadow');
 const fallback=normalizeTalentBuilds(null,publicProfile);
 assert.equal(fallback.main.source,'armory');
 assert.equal(fallback.main.trees[0].talents[0].description,'Channels Shadow damage.');
 assert.equal(fallback.off,null);
});

test('Primary profession badges use Blizzard icons and skip secondary professions',()=>{
 const icon='https://render.worldofwarcraft.com/forever-eu/icons/56/136249.jpg';
 const profile={professions:{primaries:[{name:'Tailoring',icon:{url:icon},tiers:[{skillPoints:255,maxSkillPoints:300}]}],
  secondaries:[{name:'Cooking'}]}};
 assert.deepEqual(primaryProfessions(profile),[{name:'Tailoring',iconURL:icon,skill:255,maxSkill:300}]);
});
