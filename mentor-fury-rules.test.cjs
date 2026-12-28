const test=require('node:test'),assert=require('node:assert/strict');
const fury=require('./mentor-fury-rules.js');
const names={11551:{en:'Battle Shout'},5242:{en:'Battle Shout (Rank 2)'},23894:{en:'Bloodthirst'},23893:{en:'Bloodthirst'},1680:{en:'Whirlwind'},2458:{en:'Berserker Stance'},71:{en:'Defensive Stance'},355:{en:'Taunt'},20662:{en:'Execute'},11567:{en:'Heroic Strike'},11566:{en:'Heroic Strike'}};
const p={actorID:1,className:'Warrior',specName:'Fury',buildView:{status:'complete',unresolved:[],trees:[{ranks:{135461:1}}]}};
const f={id:1,reportCode:'TestReport',durationMs:100000,endTime:100000,name:'Boss',masterData:{actors:[{id:2,type:'NPC',subType:'Boss',name:'Boss'},{id:3,type:'NPC',subType:'NPC',name:'Add'}]}};
const packet=events=>({status:'available',events,initialAuras:[{actorID:1,abilityID:2458}]});
const auto=t=>[t,'damage',1,2,1,100,null,null,null,1];
const swings=()=>Array.from({length:7},(_,i)=>auto(2000+i*2000));
const run=(events,player=p,extra={})=>fury.analyze({...packet(events),...extra},f,player,names);
const rule=(a,id)=>a.rules.find(r=>r.id===id);
const shout=events=>rule(run(events),'fury-shout-gap').incidents;

test('Fury observes absent shout after an explicit removal even without a later reapply',()=>{
 const a=shout([[1000,'removebuff',4,1,11551],...swings()]);assert.equal(a.length,1);assert.equal(a[0].removedAt,1000);assert.equal(a[0].restoredAt,null);assert.equal(a[0].activeMs,12000);assert.equal(a[0].attacks,7);
 assert.equal(shout(swings()).length,0);
 assert.equal(rule(run(swings(),p,{initialAuras:[{actorID:1,abilityID:11551}]}),'fury-shout-gap').incidents.length,0);
});
test('Shout from another warrior or another rank closes the absence; overlapping replacement does not create one',()=>{
 assert.equal(shout([[1000,'removebuff',4,1,11551],[1000,'applybuff',5,1,5242],...swings()]).length,0);
 const a=shout([[1000,'removebuff',4,1,11551],...swings(),[15000,'applybuff',5,1,5242]]);assert.equal(a[0].restoredAt,15000);
 const b=run([[1000,'removebuff',4,1,11551],...swings()],p,{initialAuras:[{actorID:1,abilityID:11551},{actorID:1,abilityID:5242}]});assert.equal(rule(b,'fury-shout-gap').incidents.length,0);
});
test('Unknown state after resurrection and death do not become shout errors',()=>{
 assert.equal(shout([[1000,'removebuff',4,1,11551],[1500,'death',2,1],[1600,'removebuff',4,1,11551],[1800,'resurrect',5,1],...swings()]).length,0);
});
test('Adds, different NPC instances and long movement gaps are not a sustained boss-attack window',()=>{
 assert.equal(shout([[1000,'removebuff',4,1,11551],...swings().map(e=>{e[3]=3;return e;})]).length,0);
 assert.equal(shout([[1000,'removebuff',4,1,11551],...swings().map((e,i)=>{e[11]=i%2;return e;})]).length,0);
 assert.equal(shout([[1000,'removebuff',4,1,11551],...Array.from({length:8},(_,i)=>auto(2000+i*7000))]).length,0);
});
test('One long absence is one episode, with separate attack windows rather than inflated counts',()=>{
 const a=shout([[1000,'removebuff',4,1,11551],...swings(),...swings().map(e=>{e[0]+=30000;return e;})]);assert.equal(a.length,1);assert.equal(a[0].windows.length,2);assert.equal(a[0].activeMs,24000);
});
const missingEvents=()=>[...Array.from({length:36},(_,i)=>auto(1000+i*2000)),...Array.from({length:8},(_,i)=>[2000+i*8000,'cast',1,null,1680])];
test('Complete omission of Bloodthirst is observed only in a long, active, non-tanking Fury fight',()=>{
 const a=run(missingEvents());assert.equal(rule(a,'fury-missing-bloodthirst').incidents.length,1);
 assert.equal(rule(run([...missingEvents(),[40000,'cast',1,2,23894]]),'fury-missing-bloodthirst').incidents.length,0);
 for(const extra of [[5000,'cast',1,2,355],[5000,'cast',1,1,71],[5000,'death',2,1],[10000,'cast',1,2,20662]])assert.equal(rule(run([...missingEvents(),extra]),'fury-missing-bloodthirst').incidents.length,0);
 assert.equal(rule(run(missingEvents(),{...p,buildView:undefined}),'fury-missing-bloodthirst').incidents.length,0);
 assert.equal(rule(run(missingEvents(),{...p,buildView:{...p.buildView,trees:[]}}),'fury-missing-bloodthirst').incidents.length,0);
});
test('Whole-fight omission of Whirlwind is independent of single cooldown delays',()=>{
 const events=missingEvents().map(e=>e[4]===1680?[...e.slice(0,4),23894]:e);
 assert.equal(rule(run(events),'fury-missing-whirlwind').incidents.length,1);
 assert.equal(rule(run([...events,[75000,'cast',1,null,1680]]),'fury-missing-whirlwind').incidents.length,0);
});
test('Rank check requires a prior higher rank in the same fight and a completed personal boss attack',()=>{
 const events=[[1000,'cast',1,2,23894],[1000,'damage',1,2,23894,200],[9000,'cast',1,2,23893],[9000,'damage',1,2,23893,150]];
 const a=rule(run(events),'fury-lower-rank');assert.equal(a.incidents.length,1);assert.equal(a.incidents[0].rank,3);assert.equal(a.incidents[0].knownRank,4);
 assert.equal(rule(run(events.slice(2)),'fury-lower-rank').incidents.length,0);
 assert.equal(rule(run(events.slice(0,-1)),'fury-lower-rank').incidents.length,0);
 assert.equal(rule(run(events.map(e=>{if(e[4]===23893)e[2]=9;return e;})),'fury-lower-rank').incidents.length,0);
});
test('Incomplete packets, different fights and non-Fury specializations cannot produce Fury findings',()=>{
 for(const extra of [{status:'partial'},{fightID:99},{reportCode:'Other'},{endTime:12}]){const a=run([[1000,'removebuff',4,1,11551],...swings()],p,extra);assert.equal(a.complete,false);assert.equal(a.rules.some(r=>r.incidents.length),false);}
 assert.equal(run(missingEvents(),{...p,specName:'Arms'}).complete,false);
});
test('Public I SHO regression: Hadory keeps attacking Khalith after shout removal',()=>{
 const fixture=require('./fixtures/fury-shout.json'),a=fury.analyze(fixture.packet,fixture.fight,fixture.player,fixture.names),r=rule(a,'fury-shout-gap');
 assert.equal(r.incidents.length,1);assert.equal(r.incidents[0].removedAt,119175);assert.ok(r.incidents[0].activeMs>=30000);assert.ok(r.incidents[0].attacks>=20);assert.equal(r.incidents[0].restoredAt,null);
});
test('Shared mentor dispatches the Fury profile to its own basic analyzer',()=>{
 require('./mentor-spec-rules.js');const shared=require('./mentor-spec-analysis.js'),fixture=require('./fixtures/fury-shout.json');
 const a=shared.analyze(fixture.packet,fixture.fight,fixture.player,fixture.names);assert.equal(a.version,fury.VERSION);assert.equal(rule(a,'fury-shout-gap').incidents.length,1);
 const b=shared.analyze(fixture.packet,fixture.fight,{...fixture.player,specName:'Arms'},fixture.names);assert.notEqual(b.version,fury.VERSION);assert.equal(b.rules.some(r=>r.id.startsWith('fury-')),false);
});
