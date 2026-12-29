const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/talents-ui.js','utf8'),context);
test('Talent view shows real rank and tree points and escapes names',()=>{const html=context.TalentView.render({buildView:{status:'complete',totalPoints:2,trees:[{name:'Protection',points:2,nodes:[{definitionID:1,name:'<img bad>',rank:2,maxPoints:5,row:0,col:1}]}],unresolved:[]}});assert.match(html,/2\/5/);assert.match(html,/Защита/);assert.ok(!html.includes('<img bad>'));assert.match(html,/&lt;img bad&gt;/);});
test('Absent data produces no fictional zero-point build',()=>assert.match(context.TalentView.render({}),/не получены/));
vm.runInContext(fs.readFileSync(__dirname+'/consumables-ui.js','utf8'),context);
test('Consumable popularity counts players once and separates active buffs from casts',()=>{const p={rank:1,name:'A',consumables:{status:'available',castsAvailable:true,effects:[{spellID:1,name:'Flask',category:'flask',activeAtStart:true,observedBuff:true,casts:0},{spellID:2,name:'Potion',category:'potion',observedBuff:true,casts:2}]}};assert.equal(context.ConsumeView.aggregate([p],false).length,1);assert.equal(context.ConsumeView.aggregate([p],true)[0].castsTotal,2);});

test('Compact build uses shared real talent catalog without losing ranks',()=>{context.TalentView.configure({Mage:[{name:'Fire',nodes:[{definitionID:5,name:'Real talent',maxPoints:5,row:0,col:0}]}]});const html=context.TalentView.render({className:'Mage',buildView:{status:'complete',totalPoints:3,trees:[{name:'Fire',points:3,ranks:{5:3}}]}});assert.match(html,/3\/5/);assert.match(html,/Real talent/);assert.match(html,/Огонь/);});

test('Selected player consumables distinguish pull effects from casts and escape names',()=>{const p={rank:1,consumables:{status:'available',effects:[{name:'<Flask>',observedBuff:true,activeAtStart:true,casts:0,itemID:1},{name:'Potion',casts:2,itemID:2}]}};const html=context.ConsumeView.player(p);assert.match(html,/<div class="player-consume-group"><h4>На старте боя<\/h4><div class="player-consume-columns">[\s\S]*?<\/div><\/div><\/div><div class="player-consume-group"><h4>Применения в бою<\/h4><div class="player-consume-columns">/);assert.match(html,/×2/);assert.match(html,/&lt;Flask&gt;/);assert.ok(!html.includes('<Flask>'));assert.ok(!context.ConsumeView.render([p]).includes('Данные доступны'));assert.match(context.ConsumeView.player({rank:21}),/топ‑20/);});

test('Raid consumables cover every roster spec and every alternative points to a catalog item',()=>{
 const {items,choices,profiles,specs}=require('./raid-consumables.js');
 const ids=new Set(items.map(item=>item.itemID));
 assert.equal(Object.keys(specs).length,9);
 assert.equal(Object.values(specs).reduce((total,entries)=>total+Object.keys(entries).length,0),28);
 assert.equal(ids.size,items.length);
 for(const options of Object.values(choices)){
  for(const id of [options.preferred,...(options.equal??[]),...(options.lower??[]),...(options.equalLower??[]).flat(),...(options.inNaturalRaids??[]),...(options.situational??[])])assert.ok(ids.has(id),String(id));
 }
 for(const entries of Object.values(specs))for(const spec of Object.values(entries)){
  const profile=profiles[spec.profile];
  for(const name of [spec.flask??profile.flask,...profile.elixirs,...profile.extras,...(spec.elixirs??[]),...(spec.extras??[])])assert.ok(choices[name],name);
 }
});


test('The selected fight restores missing consumable casts without double-counting or showing another player’s items',()=>{
 vm.runInContext(fs.readFileSync(__dirname+'/raid-consumables.js','utf8'),context);
 const player={actorID:8,rank:1,consumables:{status:'available',castsAvailable:true,effects:[
  {spellID:17531,itemID:13444,name:'Major Mana Potion',category:'potion',casts:2}
 ]}};
 const packet={status:'available',events:[
  [10,'cast',8,8,1231578],[20,'begincast',8,8,1231578],[30,'cast',7,8,1231578],
  [40,'heal',8,8,1231578],[50,'cast',8,8,17531],[60,'cast',8,8,17531],[70,'cast',8,8,42],
  [80,'cast',7,7,27869]
 ]};
 const updated=context.ConsumeView.withFightConsumables(player,packet);
 const html=context.ConsumeView.player(updated);
 assert.deepEqual(Array.from(updated.consumables.effects,e=>[e.itemID,e.casts]),[[13444,2],[241650,1]]);
 assert.match(html,/Major Discolored Healing Potion/);
 assert.doesNotMatch(html,/Dark Rune/);
 assert.equal(player.consumables.effects.length,1);
 assert.equal(context.ConsumeView.withFightConsumables(updated,packet),updated);
 assert.match(context.ConsumeView.player(context.ConsumeView.withFightConsumables({actorID:8,rank:1},packet)),/Major Discolored Healing Potion/);
});


test('The consumable hint uses compatible choices and respects recorded buffs and casts',()=>{
 const p={className:'Druid',specName:'Restoration',actorID:8,rank:1,consumables:{status:'available',castsAvailable:true,effects:[
  {spellID:1249927,name:'Well Fed',category:'food',observedBuff:true,activeAtStart:true},
  {spellID:1250941,itemID:250338,name:'Elixir of Sages',category:'elixir',observedBuff:true,activeAtStart:true},
  {spellID:17531,itemID:13444,name:'Major Mana Potion',category:'potion',casts:1}
 ]}};
 const packet={status:'available',initialAuras:[
  {actorID:8,abilityID:1250948},{actorID:8,abilityID:23028},{actorID:7,abilityID:1250926}
 ],abilities:[{gameID:23028,name:'Arcane Brilliance (Rank 1)'}],events:[[100,'applybuff',8,7,1250926]]};
 const updated=context.ConsumeView.withFightConsumables(p,packet);
 const html=context.ConsumeView.player(updated,20,{zoneID:3002,packet});
 assert.match(html,/Greater Mageblood Elixir/);
 const hint=html.split('class="player-consume-hint"')[1];
 assert.match(hint,/class="player-consume-missing".*inv_potion_150\.jpg.*Greater Cleric&#39;s Elixir/);
 assert.match(hint,/Flask of Distilled Wisdom/);
 assert.match(hint,/class="player-consume-context".*Лекарь.*Druid.*Restoration/);
 assert.match(hint,/Dark Rune/);
 assert.doesNotMatch(hint,/Greater Mageblood Elixir|Sage&#39;s Tea|Elixir of the Whale|Elixir of Greater Intellect|Elixir of Cunning|Major Mana Potion/);
 const partial=context.ConsumeView.player({...p,consumables:{...p.consumables,castsAvailable:false}},20);
 assert.doesNotMatch(partial.split('class="player-consume-hint"')[1],/Dark Rune/);
});



test('Restoration Druids prefer Kreeg’s for Spirit and either logged drink covers the alcohol slot',()=>{
 const makePlayer=(className,specName,effects=[])=>({className,specName,consumables:{status:'available',castsAvailable:true,effects}});
 const review=player=>context.ConsumeView.consumableReview(player);
 const kreeg={name:"Kreeg's Stout Beatdown",itemID:18284,spellID:22790,category:'other',observedBuff:true,activeAtStart:true};
 const rum={name:'Rumsey Rum Black Label',itemID:21151,spellID:25804,category:'food',observedBuff:true,activeAtStart:true};
 const resto=effects=>review(makePlayer('Druid','Restoration',effects));
 const baseline=resto();
 assert.deepEqual(Array.from(baseline.alternatives.get(250337),item=>item.itemID),[250338,13452,250351]);
 assert.match(context.ConsumeView.player(makePlayer('Druid','Restoration')),/Elixir of the Owl.*Здесь рекомендуется только ради \+2%/s);
 assert.doesNotMatch(context.ConsumeView.player(makePlayer('Warrior','Fury')),/Здесь рекомендуется только ради/);
 assert.equal(context.RaidConsumables.items.find(item=>item.itemID===250351).effects.critPercent,2);
 assert.equal(context.RaidConsumables.items.find(item=>item.itemID===9206).effects.critPercent,undefined);
 assert.equal(baseline.alternatives.has(250333),false);
 const lowerCleric={itemID:250332,name:"Cleric's Elixir",category:'elixir',observedBuff:true};
 assert.equal(resto([lowerCleric]).checks.prep.find(entry=>entry.item.itemID===250333).used,false);
 const exactCleric={itemID:250333,name:"Greater Cleric's Elixir",category:'elixir',observedBuff:true};
 const partial=makePlayer('Druid','Restoration',[exactCleric]);
 partial.consumables.buffsAvailable=false;
 assert.deepEqual(Array.from(review(partial).checks.prep,entry=>[entry.item.itemID,entry.used]),[[250333,true]]);
 assert.ok(resto().prep.some(item=>item.itemID===18284));
 assert.ok(!resto().prep.some(item=>item.itemID===21151));
 assert.ok(!resto([kreeg]).prep.some(item=>item.groups.includes('alcohol')));
 assert.ok(!resto([rum]).prep.some(item=>item.groups.includes('alcohol')));
 assert.deepEqual(Array.from(resto([rum]).better,entry=>[entry.name,entry.item.itemID]),[[rum.name,18284]]);
 assert.equal(resto([kreeg,rum]).better.length,0);
 assert.match(context.ConsumeView.player(makePlayer('Druid','Restoration',[kreeg])),/Kreeg&#39;s Stout Beatdown/);
 assert.ok(review(makePlayer('Druid','Balance')).prep.some(item=>item.itemID===21151));
 assert.equal(review(makePlayer('Druid','Balance',[rum])).better.length,0);
 const paladin=makePlayer('Paladin','Protection',[rum]);
 const weapon={enchants:[{kind:'temporary',id:2627,name:'Wizard Oil'}]};
 paladin.equipment={weapon:[weapon]};
 assert.equal(review(paladin).better.length,0);
 assert.ok(!review(paladin).prep.some(item=>item.itemID===9264));
 paladin.consumables.effects=[kreeg];
 assert.deepEqual(Array.from(review(paladin).better,entry=>entry.item.itemID),[21151]);
 weapon.enchants=[{kind:'temporary',id:25,name:'Shadow Oil'}];
 assert.ok(review(paladin).prep.some(item=>item.itemID===9264));
});

test('WoWTBC PvE guides cover every spec and drive fight recommendations for relevant roles and cooldowns',()=>{
 if(!context.RaidConsumables)vm.runInContext(fs.readFileSync(__dirname+'/raid-consumables.js','utf8'),context);
 const catalog=context.RaidConsumables;
 const ids=new Set(catalog.items.map(item=>item.itemID));
 for(const [className,specs] of Object.entries(catalog.specs)){
  for(const spec of Object.keys(specs)){
   const guide=catalog.guideLoadouts[className][spec];
   assert.ok(guide.source,className+' '+spec);
   for(const id of [...guide.prep.flat(),...guide.potion,...guide.regen])assert.ok(ids.has(id),String(id));
  }
 }
 const player=(className,specName,effects=[])=>({className,specName,consumables:{status:'available',castsAvailable:true,effects}});
 const review=(p,zoneID=3002)=>context.ConsumeView.consumableReview(p,{zoneID});
 const mage=player('Mage','Fire');
 const mageItems=review(mage);
 assert.ok(mageItems.prep.some(item=>item.itemID===6373));
 assert.ok(!mageItems.prep.some(item=>item.requiresStaff));
 assert.ok(review({...mage,equipment:{weapon:[{subtype:'Staff'}]}}).prep.some(item=>item.itemID===277500));
 assert.equal(mageItems.combat[1].itemID,8008);

 const tank=player('Warrior','Protection');
 assert.equal(review(tank).combat[0].itemID,13455);
 assert.ok(review(tank).alternatives.get(13455).some(item=>item.itemID===13442));
 assert.ok(!review(player('Warrior','Protection',[{itemID:13442,category:'potion',casts:1}])).combat.length);
 const blunt=review({...tank,equipment:{weapon:[{subtype:'One-Handed Mace'}]}});
 assert.ok(blunt.prep.some(item=>item.itemID===12643));
 assert.ok(!blunt.prep.some(item=>item.itemID===18262||item.itemID===12404));

 const rogue=review(player('Rogue','Combat'));
 assert.equal(rogue.prep[0].itemID,274275);
 assert.equal(review(player('Rogue','Combat'),3001).prep[0].itemID,13510);
 assert.ok(rogue.prep.some(item=>item.itemID===8928)&&rogue.prep.some(item=>item.itemID===18262));
 assert.equal(rogue.combat[0].itemID,250943);

 const caster=review(player('Mage','Fire',[{name:'Spotted Yellowtail',itemID:6887,observedBuff:true}]));
 assert.ok(caster.prep.some(item=>item.itemID===13933));
 assert.deepEqual(Array.from(caster.better,item=>item.item.itemID),[13935]);
});

test('Blasted Lands substitutes need confirmed missing player buffs and explain the recommendation',()=>{
 if(!context.RaidConsumables)vm.runInContext(fs.readFileSync(__dirname+'/raid-consumables.js','utf8'),context);
 const player={actorID:8,className:'Druid',specName:'Restoration',consumables:{status:'available',castsAvailable:true,effects:[]}};
 const packet={abilities:[{gameID:23028,name:'Arcane Brilliance (Rank 1)'},{gameID:10,name:'Another buff'}],
  initialAuras:[{actorID:7,abilityID:23028},{actorID:8,abilityID:10}]};
 assert.ok(!context.ConsumeView.consumableReview(player).prep.some(item=>item.itemID===8423));
 assert.ok(context.ConsumeView.consumableReview(player,{packet}).prep.some(item=>item.itemID===8423));
 assert.match(context.ConsumeView.player(player,20,{packet}),/Cerebral Cortex Compound.*Усиление на старте боя не зафиксировано.*Arcane Intellect/);
 packet.initialAuras.push({actorID:8,abilityID:23028});
 assert.ok(!context.ConsumeView.consumableReview(player,{packet}).prep.some(item=>item.itemID===8423));
 player.consumables.classBuffsAtPull=['Arcane Intellect'];
 assert.ok(!context.ConsumeView.consumableReview(player).prep.some(item=>item.itemID===8423));
 player.consumables.classBuffsAtPull=['Power Word: Fortitude'];
 Object.assign(player,{className:'Warrior',specName:'Protection'});
 assert.ok(!context.ConsumeView.consumableReview(player).prep.some(item=>item.itemID===8411));
});

test('Temporary weapon oils in fight gear are shown without inventing a cast or recommending the same coating',()=>{
 const player={className:'Druid',specName:'Restoration',rank:1,
  equipment:{weapon:[{enchants:[{kind:'temporary',id:2625}]}],offhand:[{enchants:[{kind:'permanent',id:2627,name:'Wizard Oil'}]}]},
  consumables:{status:'available',castsAvailable:true,effects:[]}};
 const html=context.ConsumeView.player(player);
 const gear=html.split('class="player-consume-hint"')[0];
 assert.match(gear,/Покрытия оружия из экипировки боя<\/h4><div class="player-consume-columns">.*Lesser Mana Oil.*Правая рука/);
 assert.doesNotMatch(gear,/Wizard Oil|Применения в бою|×1/);
 assert.doesNotMatch(html.split('class="player-consume-hint"')[1],/Lesser Mana Oil/);
 assert.match(context.ConsumeView.player({...player,consumables:undefined}),/Lesser Mana Oil/);
 const lower={...player,equipment:{weapon:[{enchants:[{kind:'temporary',id:2624}]}]}};
 assert.match(context.ConsumeView.player(lower),/Minor Mana Oil.*class="player-consume-upgrade".*Lesser Mana Oil/);
 assert.doesNotMatch(gear,/class="player-consume-upgrade"/);
});

test('Profile builds render all three trees, including the tree with no chosen talents',()=>{
 const trees=['Elemental','Enhancement','Restoration'].map((name,i)=>({
  name,points:i,nodes:[{definitionID:i+1,name:'Talent '+i,maxPoints:5,rank:i,row:0,col:0}]
 }));
 const html=context.TalentView.renderAll({buildView:{status:'complete',trees}});
 assert.equal((html.match(/class="talent-grid"/g)??[]).length,3);
 assert.match(html,/0\/5/);
 assert.match(html,/1\/5/);
 assert.match(html,/2\/5/);
 assert.doesNotMatch(html,/data-build-tree/);
 assert.equal(context.TalentView.renderAll({buildView:{status:'unavailable',trees}}),'');
});

test('Blizzard points fill the three class trees without sourcing a combat build',()=>{
 const trees=['Discipline','Holy','Shadow'].map((name,index)=>({
  name,nodes:[{definitionID:100+index,name:'Talent '+index,maxPoints:5,row:0,col:0}]
 }));
 context.TalentView.configure({Priest:trees});
 const html=context.TalentView.renderBlizzard('Priest',{trees:[{name:'Shadow',points:3,talents:[{id:102,rank:3,name:'Talent 2'}]}]});
 assert.equal((html.match(/class="talent-grid"/g)??[]).length,3);
 assert.match(html,/data-tooltip-item="blizzard-talent-102" data-tooltip-rank="3"/);
 assert.match(html,/0\/5/);
});
