const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/talents-ui.js','utf8'),context);
test('Talent view shows real rank and tree points and escapes names',()=>{const html=context.TalentView.render({buildView:{status:'complete',totalPoints:2,trees:[{name:'Protection',points:2,nodes:[{definitionID:1,name:'<img bad>',rank:2,maxPoints:5,row:0,col:1}]}],unresolved:[]}});assert.match(html,/2\/5/);assert.match(html,/Защита/);assert.ok(!html.includes('<img bad>'));assert.match(html,/&lt;img bad&gt;/);});
test('Absent data produces no fictional zero-point build',()=>assert.match(context.TalentView.render({}),/не получены/));
vm.runInContext(fs.readFileSync(__dirname+'/consumables-ui.js','utf8'),context);
test('Consumable popularity counts players once and separates active buffs from casts',()=>{const p={rank:1,name:'A',consumables:{status:'available',castsAvailable:true,effects:[{spellID:1,name:'Flask',category:'flask',activeAtStart:true,observedBuff:true,casts:0},{spellID:2,name:'Potion',category:'potion',observedBuff:true,casts:2}]}};assert.equal(context.ConsumeView.aggregate([p],false).length,1);assert.equal(context.ConsumeView.aggregate([p],true)[0].castsTotal,2);});

test('Compact build uses shared real talent catalog without losing ranks',()=>{context.TalentView.configure({Mage:[{name:'Fire',nodes:[{definitionID:5,name:'Real talent',maxPoints:5,row:0,col:0}]}]});const html=context.TalentView.render({className:'Mage',buildView:{status:'complete',totalPoints:3,trees:[{name:'Fire',points:3,ranks:{5:3}}]}});assert.match(html,/3\/5/);assert.match(html,/Real talent/);assert.match(html,/Огонь/);});

test('Selected player consumables distinguish pull effects from casts and escape names',()=>{const p={rank:1,consumables:{status:'available',effects:[{name:'<Flask>',observedBuff:true,activeAtStart:true,casts:0,itemID:1},{name:'Potion',casts:2,itemID:2}]}};const html=context.ConsumeView.player(p);assert.match(html,/На старте боя/);assert.match(html,/Применения в бою/);assert.match(html,/×2/);assert.match(html,/&lt;Flask&gt;/);assert.ok(!html.includes('<Flask>'));assert.ok(!context.ConsumeView.render([p]).includes('Данные доступны'));assert.match(context.ConsumeView.player({rank:21}),/топ‑20/);});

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
