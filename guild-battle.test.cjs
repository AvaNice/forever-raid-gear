const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/guild-battle.js','utf8'),ctx);const Battle=ctx.GuildBattle;
const fight={id:2,reportCode:'abc',name:'Boss',durationMs:180000,kill:false,deathsComplete:true,players:[{actorID:1,name:'<Player>',specName:'Marksmanship',className:'Hunter',dps:1000,hps:0,itemLevel:60,parses:{Historical:{dps:{value:82}}},consumables:{status:'available',effects:[]}},{actorID:2,name:'Healer',specName:'Holy',className:'Priest',dps:10,hps:800,itemLevel:62},{actorID:3,name:'Missing',specName:'Protection',className:'Warrior',dps:null,hps:null,itemLevel:null}],deaths:[{actorID:1,timeMs:20000,status:'review'},{actorID:2,timeMs:160000,status:'wipe'}]};
test('Battle summaries retain missing chemistry and measurements rather than inventing zeros',()=>{
 const s=Battle.summary(fight);assert.equal(s.players,3);assert.equal(s.dps,1010);assert.equal(s.itemLevel,61);assert.equal(s.chemistry,1);assert.equal(s.early,1);
 assert.equal(Battle.summary({...fight,deathsComplete:false}).deaths,null);
 const html=Battle.render(fight,{code:'abc',title:'Report'});assert.match(html,/&lt;Player&gt;/);assert.ok(!html.includes('<Player>'));assert.match(html,/Нет данных/);assert.match(html,/82%/);
});
test('Battle sorting links original player indices and leaves unknown results last',()=>{
 assert.equal(Battle.sortedPlayers(fight,'hps')[0].index,1);assert.equal(Battle.sortedPlayers(fight,'dps','asc').at(-1).index,2);
});
test('Simultaneous group deaths collapse into one expandable episode',()=>{
 const groups=Battle.deathGroups({...fight,deaths:[{actorID:1,timeMs:10000,status:'group',abilityID:5},{actorID:2,timeMs:10020,status:'group',abilityID:5},{actorID:1,timeMs:40000,status:'review',abilityID:6}]});assert.equal(groups.length,2);assert.equal(groups[0].rows.length,2);
});
