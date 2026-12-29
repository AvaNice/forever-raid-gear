const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({});for(const file of ['raid-consumables.js','item-links.js','consumables-ui.js','guild-battle.js','raid-plan.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),context);
test('Wowhead links use known Forever item IDs and link unknown consumables to actual spell IDs',()=>{
 assert.equal(context.ItemLinks.url({itemID:13444}),'https://www.wowhead.com/forever/item=13444');assert.equal(context.ItemLinks.url({itemID:null,id:123}),null);assert.equal(context.ItemLinks.url({spellID:123}),'https://www.wowhead.com/forever/spell=123');assert.equal(context.ItemLinks.url('javascript:alert(1)'),null);assert.equal(context.ItemLinks.url(-1),null);
 assert.match(context.ItemLinks.render(13444,'Potion'),/target="_blank" rel="noopener noreferrer"/);
});

test('Player consumable links expose descriptions across logs, weapon coatings and recommendations',()=>{
 const playerContext=vm.createContext({});
 for(const file of ['raid-consumables.js','item-links.js','tooltips.js','consumables-ui.js'])
  vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),playerContext);
 const player={className:'Druid',specName:'Restoration',rank:1,
  equipment:{weapon:[{enchants:[{kind:'temporary',id:2624}]}]},
  consumables:{status:'available',castsAvailable:true,effects:[
   {name:'Well Fed',itemID:null,spellID:1249927,category:'food',observedBuff:true,activeAtStart:true},
   {name:'Superior Mana Potion',itemID:13443,spellID:17530,category:'potion',casts:1},
   {name:'Elixir of the Mongoose',itemID:13452,spellID:17538,category:'elixir',observedBuff:true}
  ]}};
 const html=playerContext.ConsumeView.player(player);
 const expected={
  'spell-1249927':/increasing your Healing Power/,
  'item-13443':/Restores/,
  'item-13444':/1350 to 2250 mana/,
  'item-13452':/Agility by 25/,
  'item-20745':/healing done by up to 10/,
  'item-20747':/increases healing by up to 20/,
  'item-250333':/healing done by spells and effects by up to 40/
 };
 for(const [id,text] of Object.entries(expected)){
  const key='consumable-'+id;
  assert.ok(html.includes('data-tooltip-item="'+key+'"'),key);
  assert.match(playerContext.ItemTooltips.html(key),text);
 }
});

test('Consumable icons and names link to the same item while unidentified food links to its effect',()=>{
 const placeholder='https://wow.zamimg.com/images/wow/icons/large/temp.jpg';
 const p={name:'Name',rank:1,consumables:{status:'available',castsAvailable:true,effects:[{spellID:17531,itemID:13444,name:'Major Mana Potion',casts:1,category:'potion',iconURL:placeholder},{spellID:9512,itemID:7676,name:'Thistle Tea',casts:1,category:'regen',iconURL:placeholder},{spellID:2,itemID:null,name:'Well Fed',observedBuff:true,activeAtStart:true,category:'food'}]}};
 const player=context.ConsumeView.player(p),aggregate=context.ConsumeView.render([p]);assert.equal((player.match(/href="https:\/\/www.wowhead.com\/forever\/item=13444"/g)??[]).length,2);assert.equal((aggregate.match(/href="https:\/\/www.wowhead.com\/forever\/item=13444"/g)??[]).length,2);assert.ok(!player.includes('item=2"'));assert.match(player,/href="https:\/\/www.wowhead.com\/forever\/spell=2"/);
 const fight={reportCode:'abc',name:'Boss',durationMs:120000,kill:true,players:[p],deaths:[],deathsComplete:true};const battle=context.GuildBattle.fightConsumables(fight);assert.match(battle,/href="https:\/\/www.wowhead.com\/forever\/item=13444"/);
 for(const html of [player,aggregate,battle]){assert.match(html,/inv_potion_76\.jpg/);assert.match(html,/inv_drink_milk_05\.jpg/);assert.doesNotMatch(html,/temp\.jpg/);}
});
