const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/battle-timeline.js','utf8');
const ctx=vm.createContext({});vm.runInContext(source,ctx);const T=ctx.BattleTimeline;
const f={reportCode:'abc',id:1,startTime:1000,endTime:61000,durationMs:60000,name:'Boss',players:[{actorID:1,key:'one',name:'<Player>',className:'Mage'},{actorID:2,name:'Other',className:'Priest'}]};
const report={masterData:{actors:[{id:3,name:'Boss',type:'NPC',subType:'Boss'},{id:99,name:'Boss',type:'NPC',subType:'Unknown'},{id:1,name:'<Player>',type:'Player'},{id:2,name:'Other',type:'Player'}],abilities:[{gameID:10,name:'<Spell>'},{gameID:20,name:'Buff'}]}};
const packet=events=>({version:1,reportCode:'abc',fightID:1,endTime:61000,events,status:'available',actors:report.masterData.actors,abilities:report.masterData.abilities});
test('Cast bars require matching start and completion; interrupted and unpaired casts remain distinct',()=>{
 const p=packet([[1000,'begincast',3,1,10],[3000,'cast',3,1,10],[4000,'cast',1,3,11],[5000,'begincast',3,1,12],[6000,'interrupt',1,3,99,null,12],[7000,'begincast',1,3,13]]),before=JSON.stringify(p),m=T.model(p,f);
 const bar=m.entries.find(e=>e.abilityID===10);assert.equal(bar.start,1000);assert.equal(bar.end,3000);assert.equal(m.entries.find(e=>e.abilityID===11).start,m.entries.find(e=>e.abilityID===11).end);assert.equal(m.entries.find(e=>e.abilityID===12).interrupted,true);assert.equal(m.entries.find(e=>e.abilityID===12).end,6000);assert.equal(m.entries.find(e=>e.abilityID===13).unfinished,true);assert.equal(JSON.stringify(p),before);
});
test('Aura intervals use observed applications and removals, initial buffs and partial coverage without invented casts',()=>{
 const p=packet([[1000,'applydebuff',3,1,20],[4000,'removedebuff',3,1,20],[5000,'removebuff',1,1,21],[6000,'applybuff',1,1,22]]);p.status='partial';p.initialAuras=[{actorID:1,abilityID:23}];p.events.push([7000,'removebuff',1,1,23]);const m=T.model(p,f);
 const aura=m.entries.find(e=>e.abilityID===20);assert.equal(aura.actorID,1);assert.equal(aura.end-aura.start,3000);assert.equal(aura.debuff,true);const removal=m.entries.find(e=>e.abilityID===21);assert.equal(removal.start,5000);assert.equal(removal.end,5000);const open=m.entries.find(e=>e.abilityID===22);assert.equal(open.end,7000);assert.equal(open.openEnd,true);const initial=m.entries.find(e=>e.abilityID===23);assert.equal(initial.start,0);assert.equal(initial.initial,true);
});
test('Track filters preserve simultaneous hits and separate actual consumables, ticks and death targets',()=>{
 const fight={...f,players:[{...f.players[0],consumables:{effects:[{spellID:55,observedBuff:true,activeAtStart:true}]}}]},m=T.model(packet([[100,'cast',1,1,55],[200,'damage',3,1,10,5],[200,'damage',3,1,10,5],[300,'damage',3,1,10,5,null,null,1],[400,'death',3,1,0]]),fight),s={bosses:[3],players:[1],kinds:new Set(['cast','consumable','damage','effect','utility']),ticks:false};
 assert.equal(m.entries.find(e=>e.event.type==='cast').kind,'consumable');assert.equal(m.entries.find(e=>e.event.type==='death').actorID,1);assert.equal(T.tracks(m.entries,s).find(t=>t.id==='3:10').entries.length,2);s.ticks=true;assert.equal(T.tracks(m.entries,s).find(t=>t.id==='3:10').entries.length,3);
});
test('Zoom, reverse brushes and bounds stay on the shared combat clock',()=>{
 assert.deepEqual(Array.from(T.brush([10000,50000],.75,.25)),[20000,40000]);assert.deepEqual(Array.from(T.brush([0,60000],-1,2)),[0,60000]);assert.deepEqual(Array.from(T.zoom([0,60000],60000,.5)),[15000,45000]);assert.deepEqual(Array.from(T.zoom([50000,60000],60000,20)),[0,60000]);assert.equal(T.windowRange(60000,59999,60000)[1]-T.windowRange(60000,59999,60000)[0],100);
});
test('Per-fight routes retain actor selections, hidden abilities and exact zoom without cross-fight leakage',()=>{
 T.restore('abc:1',{tlPlayers:'2',tlBosses:'3',tlHidden:'3:10',tlFrom:'1000',tlTo:'4000'});
 assert.equal(T.capture('abc:1').tlPlayers,'2');assert.equal(T.capture('abc:1').tlFrom,'1000');
 // Mount initializes restored controls even before event files have been collected.
 const root={isConnected:true,innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[]};T.mount(root,f,report);const route=T.capture('abc:1');assert.equal(route.tlPlayers,'2');assert.equal(route.tlHidden,'3:10');assert.equal(route.tlFrom,1000);assert.match(root.innerHTML,/очереди сбора/);assert.match(root.innerHTML,/Весь бой/);assert.match(root.innerHTML,/&lt;Player&gt;/);assert.equal(T.capture('abc:other').tlPlayers,undefined);
});
test('Loaded packets render real ability tracks; player selection and zoom update controls locally',async()=>{
 const data=packet([[1000,'begincast',3,1,10],[3000,'cast',3,1,10],[4000,'cast',1,3,20]]),context=vm.createContext({fetch:async()=>({ok:true,json:async()=>data})});vm.runInContext(source,context);const details={innerHTML:''},root={isConnected:true,innerHTML:'',querySelector:s=>s==='[data-tl-detail]'?details:null,querySelectorAll:()=>[]},fight={...f,timeline:{file:'timelines/abc-1.json',updatedAt:'test'}};
 context.BattleTimeline.mount(root,fight,report);await new Promise(resolve=>setImmediate(resolve));assert.match(root.innerHTML,/tl-chart/);assert.match(root.innerHTML,/&lt;Spell&gt;/);assert.equal(context.BattleTimeline.capture('abc:1').tlBosses,'3');root.onchange({target:{dataset:{tlPlayer:'1'},checked:true}});assert.equal(context.BattleTimeline.capture('abc:1').tlPlayers,'1');root.onclick({target:{closest:()=>({dataset:{tlAction:'plus'}})}});assert.equal(context.BattleTimeline.capture('abc:1').tlFrom,15000);root.onclick({target:{closest:()=>({dataset:{tlAction:'full'}})}});assert.equal(context.BattleTimeline.capture('abc:1').tlFrom,0);
});


test('Pointer drag applies one shared time window instead of selecting an event',()=>{
 const plot={getBoundingClientRect:()=>({left:100,width:1000})},root={isConnected:true,innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],setPointerCapture(){},hasPointerCapture:()=>false};const fight={...f,id:9};T.mount(root,fight,report);root.onpointerdown({button:0,pointerId:1,clientX:200,target:{closest:selector=>selector==='.tl-plot'?plot:null}});root.onpointerup({pointerId:1,clientX:600});const route=T.capture('abc:9');assert.equal(route.tlFrom,6000);assert.equal(route.tlTo,30000);assert.equal(route.tlEvent,undefined);
});


test('Enemy tracks default to enemy actions rather than debuffs applied by raid members',()=>{
 const m=T.model(packet([[100,'applydebuff',1,3,20],[500,'removedebuff',1,3,20],[1000,'cast',3,1,10]]),f),s={bosses:[3],players:[],kinds:new Set(['cast','effect']),ticks:false};assert.equal(T.tracks(m.entries,s).length,1);s.bossEffects=true;assert.equal(T.tracks(m.entries,s).length,2);
});

test('Hide all includes filtered abilities; individual tracks can be restored before showing all',async()=>{
 const data=packet([[100,'cast',3,1,10],[200,'cast',1,3,20],[300,'resourcechange',1,1,30,5]]),context=vm.createContext({fetch:async()=>({ok:true,json:async()=>data})});vm.runInContext(source,context);const timeline=context.BattleTimeline,root={isConnected:true,innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[]};timeline.restore('abc:1',{tlPlayers:'1',tlKinds:'cast'});timeline.mount(root,{...f,timeline:{file:'timelines/abc-1.json'}},report);await new Promise(resolve=>setImmediate(resolve));
 root.onclick({target:{closest:()=>({dataset:{tlAction:'hide-all'}})}});assert.deepEqual(timeline.capture('abc:1').tlHidden.split(',').sort(),['1:20','1:30','3:10']);assert.doesNotMatch(root.innerHTML,/data-tl-hide=/);
 root.onchange({target:{dataset:{tlAbility:'1:20'},checked:true}});assert.match(root.innerHTML,/data-tl-hide="1:20"/);assert.doesNotMatch(root.innerHTML,/data-tl-hide="3:10"/);
 root.onclick({target:{closest:()=>({dataset:{tlAction:'show-all'}})}});assert.equal(timeline.capture('abc:1').tlHidden,undefined);assert.equal(timeline.capture('abc:1').tlKinds,'cast');
});

test('Comparison panes share zoom but retain independent player and ability filters even for the same fight',async()=>{
 const context=vm.createContext({fetch:async()=>({ok:true,json:async()=>packet([[100,'cast',3,1,10],[200,'cast',1,3,20]])})});vm.runInContext(source,context);const timeline=context.BattleTimeline,root=()=>({isConnected:true,innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[]}),a=root(),b=root(),fight={...f,timeline:{file:'timelines/abc-1.json'}};timeline.mount(a,{...fight,timelineStateKey:'pane:a'},report,{rangeGroup:'comparison',rangeSlot:'a'});timeline.mount(b,{...fight,timelineStateKey:'pane:b'},report,{rangeGroup:'comparison',rangeSlot:'b'});await new Promise(resolve=>setImmediate(resolve));a.onchange({target:{dataset:{tlPlayer:'1'},checked:true}});b.onchange({target:{dataset:{tlPlayer:'2'},checked:true}});a.onclick({target:{closest:()=>({dataset:{tlHide:'3:10'}})}});a.onclick({target:{closest:()=>({dataset:{tlAction:'plus'}})}});assert.equal(timeline.capture('pane:a').tlFrom,15000);assert.equal(timeline.capture('pane:b').tlFrom,15000);assert.equal(timeline.capture('pane:a').tlPlayers,'1');assert.equal(timeline.capture('pane:b').tlPlayers,'2');assert.equal(timeline.capture('pane:a').tlHidden,'3:10');assert.equal(timeline.capture('pane:b').tlHidden,undefined);
});
