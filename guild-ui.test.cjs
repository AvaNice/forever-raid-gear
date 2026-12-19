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
 assert.match(View.chart([fight(10000)],'dps',true),/не получены/);
 const bad=fight(10000);bad.name='<img src=x>';assert.ok(!View.chart([bad],'dps').includes('<img src=x>'));
});
