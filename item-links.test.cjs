const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({});for(const file of ['item-links.js','consumables-ui.js','guild-battle.js','raid-plan.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),context);
test('Wowhead links use known Forever item IDs and link unknown consumables to actual spell IDs',()=>{
 assert.equal(context.ItemLinks.url({itemID:13444}),'https://www.wowhead.com/forever/item=13444');assert.equal(context.ItemLinks.url({itemID:null,id:123}),null);assert.equal(context.ItemLinks.url({spellID:123}),'https://www.wowhead.com/forever/spell=123');assert.equal(context.ItemLinks.url('javascript:alert(1)'),null);assert.equal(context.ItemLinks.url(-1),null);
 assert.match(context.ItemLinks.render(13444,'Potion'),/target="_blank" rel="noopener noreferrer"/);
});
test('Consumable icons and names link to the same item while unidentified food links to its effect',()=>{
 const p={name:'Name',rank:1,consumables:{status:'available',castsAvailable:true,effects:[{spellID:1,itemID:13444,name:'Major Mana Potion',casts:1,category:'potion'},{spellID:2,itemID:null,name:'Well Fed',observedBuff:true,activeAtStart:true,category:'food'}]}};
 const player=context.ConsumeView.player(p),aggregate=context.ConsumeView.render([p]);assert.equal((player.match(/href="https:\/\/www.wowhead.com\/forever\/item=13444"/g)??[]).length,2);assert.equal((aggregate.match(/href="https:\/\/www.wowhead.com\/forever\/item=13444"/g)??[]).length,2);assert.ok(!player.includes('item=2"'));assert.match(player,/href="https:\/\/www.wowhead.com\/forever\/spell=2"/);
 const fight={reportCode:'abc',name:'Boss',durationMs:120000,kill:true,players:[p],deaths:[],deathsComplete:true};assert.match(context.GuildBattle.render(fight,{}),/href="https:\/\/www.wowhead.com\/forever\/item=13444"/);
});
