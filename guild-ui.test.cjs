const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/guild-ui.js','utf8'),context);const View=context.GuildView;
const fight=(date,code='abc')=>({key:code+':1',reportCode:code,id:1,name:'Boss',difficulty:3,date,durationMs:120000,kill:true,deaths:[],players:[{key:'one',name:'Player',className:'Hunter',specName:'Marksmanship',actorID:1,dps:1000},{key:'two',className:'Hunter',specName:'Marksmanship',dps:800}]});
test('Duplicate uploads merge while different attempts, rosters and results remain distinct',()=>{
 const a=fight(10000),duplicate=fight(11000,'def');duplicate.players[0].consumables={status:'available'};
 const result=View.canonicalFights([a,duplicate,fight(150000),{...fight(12000),kill:false},{...fight(10000),players:[{key:'other'}]}]);assert.equal(result.length,4);assert.ok(result.includes(duplicate));
});
test('Graphs require matching boss, spec and difficulty and do not invent percentiles',()=>{
 View.state.selected='one';assert.match(View.chart([fight(10000)],'dps'),/выбери одного босса/);
 Object.assign(View.state,{boss:'Boss',spec:'Marksmanship',difficulty:'3'});
 const html=View.chart([fight(10000)],'dps');assert.match(html,/Медиана других игроков/);assert.match(html,/800/);assert.match(html,/data-guild-point/);
 assert.match(View.chart([fight(10000)],'dps',true),/не получен/);
 const bad=fight(10000);bad.name='<img src=x>';assert.ok(!View.chart([bad],'dps').includes('<img src=x>'));
});
test('Performance, deaths and historical versus current Parse stay separate',()=>{
 const f=fight(10000);f.deathsComplete=true;f.deaths=[{actorID:1,timeMs:10000,status:'review'}];f.players[0].parses={Historical:{dps:{value:82}},Today:{dps:{value:79}}};f.players[0].dpsPercentile=99;
 Object.assign(View.state,{selected:'one',boss:'Boss',spec:'Marksmanship',difficulty:'3',parseTimeframe:'Historical'});
 assert.ok(!View.chart([f],'dps').includes('class="early"'));assert.match(View.deathChart([f]),/death-review/);assert.match(View.chart([f],'dps',true),/82%/);
 View.state.parseTimeframe='Today';assert.match(View.chart([f],'dps',true),/79%/);
 const partial=View.deathChart([{...f,deathsComplete:false}]);assert.match(partial,/death-incomplete/);assert.ok(!partial.includes('<rect'));
});
