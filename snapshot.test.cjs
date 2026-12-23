const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function fixture(){
 const elements=new Map();const element=()=>({innerHTML:'',textContent:'',hidden:false,style:{},value:'',nextElementSibling:{textContent:''},classList:{toggle(){}},setAttribute(){},querySelectorAll(){return[]},scrollIntoView(){},append(){}});
 const waiting=[];const makePlayers=require('./test-fixtures.cjs').makePlayers;
 const context=vm.createContext({document:{querySelector:element,querySelectorAll:()=>[],createElement:element,getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);}},innerWidth:1400,location:{protocol:'file:'},fetch:url=>new Promise(resolve=>waiting.push({url,resolve})),console});
 vm.runInContext(fs.readFileSync(__dirname+'/app.js','utf8'),context);
 context.fixtureTemplate=makePlayers(vm.runInContext('slots.map(s=>s[0])',context),1)[0];
 vm.runInContext(`const fixturePlayer={...fixtureTemplate,name:'<test>',reportURL:'https://forever.warcraftlogs.com/reports/abc#fight=1'};liveDataset={generatedAt:'2026-12-18T00:00:00Z',snapshots:[0,1].map(specIndex=>({classIndex:0,specIndex,zoneID:3002,encounterID:3337,encounterName:bosses[0],className:'Paladin',metric:specIndex===1?'hps':'dps',count:1,dataFile:'snapshots/3002-3337-0-'+specIndex+'.json'}))};`,context);
 function answer(index,specIndex){waiting[index].resolve({ok:true,json:async()=>JSON.parse(vm.runInContext(`JSON.stringify({classIndex:0,specIndex:${specIndex},encounterID:3337,metric:${specIndex}===1?'hps':'dps',players:[{...fixturePlayer,score:1234,hps:1234}]})`,context))});}
 return {context,waiting,elements,answer};
}
test('Only the selected cohort is fetched and its names remain escaped',async()=>{
 const f=fixture(),pending=vm.runInContext('ensureSnapshot()',f.context);assert.equal(f.waiting.length,1);assert.match(f.waiting[0].url,/3002-3337-0-0\.json/);f.answer(0,0);await pending;
 assert.equal(vm.runInContext('roster.length',f.context),1);assert.ok(f.elements.get('inspector').innerHTML.includes('&lt;test&gt;'));
 await vm.runInContext('ensureSnapshot()',f.context);assert.equal(f.waiting.length,1);
});
test('A slow response for the previous specialization cannot replace the current one',async()=>{
 const f=fixture(),first=vm.runInContext('ensureSnapshot()',f.context);vm.runInContext('state.specIndex=1',f.context);const second=vm.runInContext('ensureSnapshot()',f.context);
 f.answer(1,1);await second;f.answer(0,0);await first;
 assert.equal(vm.runInContext('state.specIndex',f.context),1);assert.equal(vm.runInContext('realSnapshot().specIndex',f.context),1);assert.equal(vm.runInContext('roster.length',f.context),1);
 assert.equal(f.elements.get('rankingLabel').textContent,'Рейтинг по HPS');assert.ok(f.elements.get('inspector').innerHTML.includes('<span>HPS <b>'));
});
test('A legacy healer DPS snapshot is not displayed as an HPS ranking',()=>{
 const f=fixture();assert.equal(vm.runInContext("state.specIndex=1;liveDataset.snapshots[1].metric='dps';generate();roster.length",f.context),0);
});
test('Sample slider accepts individual ranks, filters by actual rank and makes no network requests',()=>{
 const f=fixture();assert.equal(vm.runInContext('state.sampleSize',f.context),20);
 vm.runInContext("$('sampleSize').oninput({target:{value:'50'}})",f.context);assert.equal(vm.runInContext('state.sampleSize',f.context),20);
 vm.runInContext("liveDataset.snapshots[0].players=Array.from({length:50},(_,i)=>({...fixturePlayer,name:'Player'+i,rank:i+1}));generate();render();$('sampleSize').oninput({target:{value:'17'}});",f.context);
 assert.equal(vm.runInContext('roster.length',f.context),17);assert.equal(vm.runInContext('gearSampleSize()',f.context),17);assert.equal(f.waiting.length,0);assert.equal(f.elements.get('sampleSizeValue').textContent,'Топ 17');
 vm.runInContext("liveDataset.snapshots[0].players=[{...fixturePlayer,rank:2},{...fixturePlayer,rank:18},{...fixturePlayer,rank:48}];generate();render();",f.context);assert.equal(vm.runInContext('roster.length',f.context),1);
 vm.runInContext("$('sampleSize').oninput({target:{value:'1'}})",f.context);assert.equal(vm.runInContext('roster.length',f.context),0);assert.ok(f.elements.get('inspector').innerHTML.includes('топ-1'));assert.ok(!f.elements.get('inspector').innerHTML.includes('Загружается выбранная выборка'));
});
test('Raid planner initially selects every boss, supports clearing, and changes no WCL data',()=>{
 const f=fixture();vm.runInContext(fs.readFileSync(__dirname+'/raid-plan.js','utf8'),f.context);
 vm.runInContext("liveDataset.catalog=[{id:3002,encounters:[{id:3337,name:'First'},{id:3338,name:'Second'}]}];liveDataset.snapshots[0].players=[fixturePlayer];setTab('raidPlan');",f.context);
 assert.equal(vm.runInContext('raidPlanState.bosses.get(3002).ids.size',f.context),2);assert.equal(f.waiting.length,0);
 vm.runInContext("$('planNone').onclick()",f.context);assert.equal(vm.runInContext('raidPlanState.bosses.get(3002).ids.size',f.context),0);assert.ok(f.elements.get('raidPlanView').innerHTML.includes('Отметь хотя бы одного'));
 vm.runInContext("$('planAll').onclick()",f.context);assert.equal(vm.runInContext('raidPlanState.bosses.get(3002).ids.size',f.context),2);
 vm.runInContext('setRaidAttempts(5,3337)',f.context);
 assert.equal(vm.runInContext('raidPlanState.plan.bosses[0].attempts',f.context),5);assert.equal(vm.runInContext('raidPlanState.plan.bosses[1].attempts',f.context),1);
 vm.runInContext("$('planNone').onclick();$('planAll').onclick()",f.context);assert.equal(vm.runInContext('raidPlanState.plan.bosses[0].attempts',f.context),5);
 vm.runInContext("$('planAttempts').onchange({target:{value:'2'}})",f.context);
 assert.equal(vm.runInContext('raidPlanState.plan.totalAttempts',f.context),4);assert.equal(vm.runInContext('raidPlanState.bosses.get(3002).attempts.size',f.context),0);
 assert.equal(f.waiting.length,0);
});

test('Popular item names are Wowhead links outside the roster selection button',()=>{
 const f=fixture();vm.runInContext(fs.readFileSync(__dirname+'/item-links.js','utf8'),f.context);vm.runInContext("liveDataset.snapshots[0].players=[{...fixturePlayer,equipment:{chest:[{id:226992,itemID:226992,slot:'chest',name:'Soulforge Chestguards'}]}}];state.slot='chest';generate();renderMain();",f.context);const html=f.elements.get('items').innerHTML;assert.match(html,/<div class=\"item-row/);assert.match(html,/<a href=\"https:\/\/www.wowhead.com\/forever\/item=226992\"[^>]*class=\"item-name[^>]*>Soulforge Chestguards<\/a>/);assert.ok(!html.includes('<button class=\"item-row'));
});


test('Returning from guild history fetches the real cohort and renders item icons',async()=>{
 const f=fixture();f.context.testIcon='https://wow.zamimg.com/images/wow/icons/large/inv_jewelry_necklace_01.jpg';
 vm.runInContext("liveDataset.items={123:{quality:'epic',iconURL:testIcon}};state.slot='neck';setTab('guild');state.player=10;setTab('gear');",f.context);
 assert.equal(f.waiting.length,1);assert.equal(vm.runInContext('roster.length',f.context),0);assert.ok(!f.elements.get('inspector').innerHTML.includes('Aurelion'));
 const pending=vm.runInContext('ensureSnapshot()',f.context);assert.equal(f.waiting.length,1);
 f.waiting[0].resolve({ok:true,json:async()=>JSON.parse(vm.runInContext("JSON.stringify({classIndex:0,specIndex:0,encounterID:3337,metric:'dps',players:[{...fixturePlayer,rank:1,equipment:{...fixturePlayer.equipment,neck:[{id:123,itemID:123,slot:'neck',name:'Real necklace'}]}}]})",f.context))});await pending;
 assert.equal(vm.runInContext('roster[0].equipment.neck[0].itemID',f.context),123);assert.ok(f.elements.get('items').innerHTML.includes(f.context.testIcon));assert.ok(f.elements.get('inspector').innerHTML.includes(f.context.testIcon));assert.ok(f.elements.get('inspector').innerHTML.includes('&lt;test&gt;'));
 for(let i=0;i<3;i++)vm.runInContext("setTab('guild');setTab('gear');",f.context);await vm.runInContext('ensureSnapshot()',f.context);assert.equal(f.waiting.length,1);assert.ok(f.elements.get('items').innerHTML.includes(f.context.testIcon));
});


test('Initial loading and failed metadata requests never fabricate players, and retry loads real data',async()=>{
 const f=fixture();vm.runInContext("location.protocol='https:';liveDataset=null;generate();",f.context);const pending=vm.runInContext('loadLiveData()',f.context);assert.equal(vm.runInContext('roster.length',f.context),0);assert.match(f.elements.get('items').innerHTML,/Загрузка данных/);assert.doesNotMatch(f.elements.get('inspector').innerHTML,/Aurelion|Dawnkeeper/);
 f.waiting[0].resolve({ok:false,status:503});await pending;assert.match(f.elements.get('items').innerHTML,/Повторить загрузку/);assert.equal(vm.runInContext('roster.length',f.context),0);
 const retry=vm.runInContext('loadLiveData()',f.context);assert.equal(f.waiting.length,2);f.waiting[1].resolve({ok:true,json:async()=>JSON.parse(vm.runInContext("JSON.stringify({schemaVersion:1,source:'warcraftlogs',generatedAt:'2026-12-23T00:00:00Z',catalog:[],snapshots:[{classIndex:0,specIndex:0,zoneID:3002,encounterID:3337,encounterName:bosses[0],count:1,players:[fixturePlayer]}]})",f.context))});await retry;assert.equal(vm.runInContext('roster.length',f.context),1);assert.ok(f.elements.get('inspector').innerHTML.includes('&lt;test&gt;'));
});
