const test=require('node:test'),assert=require('node:assert/strict');
const timing=require('./mentor-mm-timing.js');const mm=require('./mentor-mm-rules.js');require('./mentor-spec-rules.js');const shared=require('./mentor-spec-analysis.js');
const names={75:{en:'Auto Shot'},20904:{en:'Aimed Shot'},14287:{en:'Arcane Shot'},2643:{en:'Multi-Shot'},1310786:{en:'Sniper Shot'},13555:{en:'Serpent Sting'},5384:{en:'Feign Death'},99:{en:'Mechanic'}};
const p={actorID:1,className:'Hunter',specName:'Marksmanship'},fight={id:1,reportCode:'TestReport',durationMs:120000,endTime:120000,name:'Boss',players:Array.from({length:10},(_,i)=>({actorID:i+1})),masterData:{actors:[{id:20,type:'NPC',subType:'Boss',name:'Boss'},{id:21,type:'NPC',name:'Add'}]}};
const packet=events=>({status:'available',events}),rule=(a,id)=>a.rules.find(r=>r.id===id),analyze=e=>timing.analyze(packet(e),fight,p,names);
const autos=(start=27000,end=49000)=>Array.from({length:Math.floor((end-start)/2500)+1},(_,i)=>[start+i*2500,'damage',1,20,75,100]);
const delayed=()=>[[20000,'cast',1,20,20904],...autos(),[28000,'cast',1,20,14287],[36000,'cast',1,20,14287],[44000,'cast',1,20,14287],[50000,'begincast',1,-1,20904],[50900,'begincast',1,-1,75],[52000,'cast',1,20,20904]];
const idle=()=>[[20000,'cast',1,20,14287],...autos(24000,39000),[40000,'cast',1,20,14287]];
test('Opening timing evidence selects its exact rule rather than unrelated aura incidents',()=>{
 const audit={rules:[{id:'gap-trueshot-aura',incidents:[{start:1}]},{id:'mm-delay-aimed-multi',incidents:[{start:2}]},{id:'mm-delay-sniper',incidents:[]}]};
 assert.deepEqual(shared.evidenceRules(audit,'mm-delay-aimed-multi').map(r=>r.id),['mm-delay-aimed-multi']);assert.equal(shared.evidenceRules(audit).length,2);assert.equal(shared.evidenceRules(audit,'unknown').length,0);
});
test('MM delay measures next cast START, subtracts GCD and ignores interleaved automatic wind-ups',()=>{
 const a=rule(analyze(delayed()),'mm-delay-aimed-multi');assert.equal(a.incidents.length,1);const e=a.incidents[0];assert.equal(e.nextStart,50000);assert.equal(e.readyAt,26000);assert.equal(e.occupiedMs,4500);assert.equal(e.freeDelayMs,19500);assert.equal(e.confidence,'observed-timing');assert.equal(e.lostDPS,undefined);
});
test('MM Aimed and Multi share the same chain, regardless of which is used next',()=>{
 const e=delayed().filter(e=>e[0]!==36000&&e[0]!==44000);e.push([30000,'cast',1,20,2643],[40000,'cast',1,20,2643]);assert.equal(rule(analyze(e),'mm-delay-aimed-multi').incidents.length,0);
});
test('MM reserves cancelled hard casts and merges overlapping busy intervals instead of reporting them as free',()=>{
 const e=delayed();e.push([27000,'begincast',1,-1,1310786],[33000,'cast',1,20,1310786]);const r=rule(analyze(e),'mm-delay-aimed-multi').incidents[0];assert.equal(r.occupiedMs,10500);assert.equal(r.freeDelayMs,13500);
 const cancelled=delayed();cancelled.push([27000,'begincast',1,-1,1310786],[34000,'begincast',1,-1,1310786],[40000,'begincast',1,-1,1310786],[46000,'begincast',1,-1,1310786]);assert.equal(rule(analyze(cancelled),'mm-delay-aimed-multi').incidents.length,0);
});
test('MM excludes mechanics, support, target or NPC-instance changes, deaths, and long gaps without shots',()=>{
 for(const x of [[31000,'applydebuff',20,1,99],[31000,'cast',1,1,5384],[31000,'heal',1,2,99,100],[31000,'damage',1,21,75,100],[31000,'death',20,1],[31000,'begincast',1,-1,99]])assert.equal(rule(analyze([...delayed(),x]),'mm-delay-aimed-multi').incidents.length,0);
 assert.equal(rule(analyze([...delayed(),[10000,'applydebuff',20,1,99]]),'mm-delay-aimed-multi').incidents.length,0);
 const switched=delayed().map(e=>{if(e[0]===52000)return [...e,null,null,null,null,null,null,2];return e;});assert.equal(rule(analyze(switched),'mm-delay-aimed-multi').incidents.length,0);
 assert.equal(rule(analyze(delayed().filter(e=>e[1]!=='damage'||e[0]<33000||e[0]>44000)),'mm-delay-aimed-multi').incidents.length,0);
});
test('MM excludes collapse after a quarter of the raid is dead, including deaths before the window',()=>{
 for(const time of [15000,31000])assert.equal(rule(analyze([...delayed(),...[2,3,4].map(id=>[time,'death',20,id])]),'mm-delay-aimed-multi').incidents.length,0);
});
test('MM auto-only windows need no manual attempts and continuing landed auto shots; they do not duplicate delays',()=>{
 const a=analyze(idle());assert.equal(rule(a,'mm-auto-only').incidents.length,1);assert.equal(rule(a,'mm-auto-only').incidents[0].duration,18500);assert.equal(rule(a,'mm-delay-arcane').incidents.length,0);
 for(const e of [[30000,'begincast',1,-1,20904],[30000,'cast',1,20,13555],[30000,'cast',1,1,5384]])assert.equal(rule(analyze([...idle(),e]),'mm-auto-only').incidents.length,0);
 assert.equal(rule(analyze(idle().filter(e=>e[1]!=='damage')),'mm-auto-only').incidents.length,0);
});
test('MM delay families retain independent base cooldowns; actual mana and talent reductions are not guessed',()=>{
 const arcane=delayed().map(e=>e[4]===20904?[...e.slice(0,4),14287]:e[4]===14287?[...e.slice(0,4),13555]:e);assert.equal(rule(analyze(arcane),'mm-delay-arcane').incidents[0].nominalCooldownMs,6000);
 const sniper=delayed().map(e=>e[4]===20904?[...e.slice(0,4),1310786]:e);assert.equal(rule(analyze(sniper),'mm-delay-sniper').incidents[0].nominalCooldownMs,15000);
 for(const change of [{status:'partial'},{fightID:2},{reportCode:'Other'},{endTime:12}])assert.equal(timing.analyze({...packet(delayed()),...change},fight,p,names).complete,false);
 const a=mm.analyze(packet(delayed()),fight,p,names);assert.ok(rule(a,'mm-delay-aimed-multi'));assert.equal(new Set(a.rules.map(r=>r.id)).size,a.rules.length);
});
test('Public I SHO: Camaejl has recurring shared-shot delays and separate recurring auto-only pauses',()=>{
 const f=require('./fixtures/mm-timing.json'),records=f.fights.map(x=>({fight:x.fight,metrics:{specAudit:timing.analyze(x.packet,x.fight,x.player,f.names)}})),groups=shared.groups(records);
 assert.equal(groups.find(r=>r.id==='mm-delay-aimed-multi').recurring,true);assert.equal(groups.find(r=>r.id==='mm-auto-only').recurring,true);
 const e=rule(records.find(r=>r.fight.id===5).metrics.specAudit,'mm-delay-aimed-multi').incidents[0];assert.equal(e.previousAt,67983);assert.equal(e.nextStart,93300);assert.equal(e.freeDelayMs,13317);
 const pause=rule(records.find(r=>r.fight.reportCode==='1AL4gh28qWJnfbZX'&&r.fight.id===1).metrics.specAudit,'mm-auto-only').incidents[0];assert.equal(pause.duration,17253);assert.equal(pause.autoShots,6);
});
