const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function fixture(){const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/battle-timeline.js','utf8'),ctx);vm.runInContext(fs.readFileSync(__dirname+'/combat-details.js','utf8'),ctx);return ctx.CombatDetails;}
const fight={reportCode:'WtxBJ8gw1K6GHVP9',id:1,durationMs:10000,players:[{actorID:1,name:'Tank'},{actorID:2,name:'Healer'}]};
test('Damage taken includes periodic and identical real hits, without counting pets or hostile outgoing damage as player damage taken',()=>{
 const rows=fixture().summarize({status:'available',events:[[100,'damage',9,1,100,30],[100,'damage',9,1,100,30],[200,'damage',9,1,200,40,null,null,1],[300,'damage',1,9,101,500],[400,'damage',9,3,101,900],[500,'miss',9,1,100,0]]},fight);
 assert.equal(rows[0].damageTaken,100);assert.equal(rows[0].dtps,10);assert.equal(rows[0].hits,3);assert.equal(rows[1].damageTaken,0);assert.equal(rows[0].damageDetails.get('9:100').count,2);assert.equal(rows[0].damageDetails.get('9:100').amount,60);
});
test('Incoming and outgoing healing are separate; successful dispels, steals and interrupts are not inflated by casts',()=>{
 const rows=fixture().summarize({status:'available',events:[[100,'heal',2,1,200,300],[200,'heal',2,3,200,500],[300,'heal',9,1,201,100],[400,'cast',2,1,300],[500,'dispel',2,1,300,null,901],[600,'interrupt',1,9,301,null,902],[700,'steal',2,9,302,null,903]]},fight);
 assert.equal(rows[0].receivedHealing,400);assert.equal(rows[1].healingDone,800);assert.equal(rows[1].hps,80);assert.equal(rows[1].dispels,1);assert.equal(rows[1].steals,1);assert.equal(rows[0].interrupts,1);assert.equal(rows[1].utilityDetails.size,2);
});
test('Unknown amounts remain unknown and partial event pages do not become full-fight rates',()=>{
 let rows=fixture().summarize({status:'available',events:[[100,'damage',9,1,100,null],[200,'heal',2,1,200,null]]},fight);assert.equal(rows[0].damageTaken,null);assert.equal(rows[0].receivedHealing,null);assert.equal(rows[0].dtps,null);assert.equal(rows[1].healingDone,null);
 rows=fixture().summarize({status:'partial',events:[[100,'damage',9,1,100,10],[200,'heal',2,1,200,30]]},fight);assert.equal(rows[0].damageTaken,10);assert.equal(rows[0].dtps,null);assert.equal(rows[1].hps,null);
});
test('Sort, search and direction remain independent across comparison panes and analysis sections',()=>{
 const view=fixture();view.restore('pane:a',{combatdamageSort:'dtps',combatdamageDirection:'asc',combatdamageSearch:'Tank',combatutilitySort:'interrupts'});view.restore('pane:b',{combatdamageSort:'hits',combatdamageSearch:'Healer'});assert.equal(view.capture('pane:a').combatdamageSort,'dtps');assert.equal(view.capture('pane:a').combatdamageSearch,'Tank');assert.equal(view.capture('pane:b').combatdamageSort,'hits');assert.equal(view.capture('pane:b').combatdamageSearch,'Healer');assert.equal(view.capture('pane:a').combatutilitySort,'interrupts');
});
test('Damage panel renders real event values and escapes actor and spell names',async()=>{
 const original=fixture(),baseContext=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/battle-timeline.js','utf8'),baseContext);
 const packet={status:'available',events:[[2000,'damage',9,1,100,50]],actors:[{id:9,name:'<Boss>'}],abilities:[{gameID:100,name:'<Ability>'}]};
 const context=vm.createContext({BattleTimeline:{decode:baseContext.BattleTimeline.decode,load:async()=>packet}});vm.runInContext(fs.readFileSync(__dirname+'/combat-details.js','utf8'),context);
 const root={isConnected:true,innerHTML:'',querySelector:()=>null};context.CombatDetails.mount(root,{...fight,players:[{actorID:1,name:'<Tank>'}]},{},{view:'damage'});await new Promise(resolve=>setImmediate(resolve));assert.match(root.innerHTML,/&lt;Tank&gt;/);assert.match(root.innerHTML,/&lt;Boss&gt;/);assert.match(root.innerHTML,/&lt;Ability&gt;/);assert.match(root.innerHTML,/<td>50<\/td><td>5<\/td>/);assert.doesNotMatch(root.innerHTML,/<Boss>/);
});
