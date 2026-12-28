const test=require('node:test'),assert=require('node:assert/strict');
require('./mentor-fury-rules.js');const arms=require('./mentor-arms-rules.js');require('./mentor-spec-rules.js');const shared=require('./mentor-spec-analysis.js');
const names={21553:{en:'Mortal Strike'},21552:{en:'Mortal Strike'},1310200:{en:'Slam'},11574:{en:'Rend'},11551:{en:'Battle Shout'},20662:{en:'Execute'},355:{en:'Taunt'},71:{en:'Defensive Stance'}};
const p={actorID:1,className:'Warrior',specName:'Arms',buildView:{status:'complete',unresolved:[],trees:[{ranks:{135472:1}}]}},fight={id:1,reportCode:'TestReport',durationMs:120000,endTime:120000,name:'Boss',masterData:{actors:[{id:2,type:'NPC',subType:'Boss',name:'Boss'},{id:3,type:'NPC',subType:'NPC',name:'Add'}]}};
const packet=events=>({status:'available',events}),rule=(a,id)=>a.rules.find(r=>r.id===id);
const attacks=()=>[...Array.from({length:35},(_,i)=>[2000+i*2000,'damage',1,2,1,100]),...Array.from({length:8},(_,i)=>[3000+i*8000,'cast',1,2,21553])];
test('Arms checks whole-fight omissions, not guessed cooldown readiness',()=>{
 const a=arms.analyze(packet(attacks()),fight,p,names);assert.equal(rule(a,'arms-missing-slam').incidents.length,1);
 assert.equal(rule(arms.analyze(packet([...attacks(),[70000,'cast',1,2,1310200]]),fight,p,names),'arms-missing-slam').incidents.length,0);
 const noMS=attacks().map(e=>e[4]===21553?[...e.slice(0,4),1310200]:e);assert.equal(rule(arms.analyze(packet(noMS),fight,p,names),'arms-missing-mortal-strike').incidents.length,1);
});
test('Arms omission excludes missing builds, tank duties, deaths, AoE and Execute',()=>{
 assert.equal(rule(arms.analyze(packet(attacks()),fight,{...p,buildView:undefined},names),'arms-missing-slam').incidents.length,0);
 for(const e of [[10000,'cast',1,2,355],[10000,'death',2,1],[10000,'cast',1,2,20662],[10000,'damage',1,3,1,20]])assert.equal(rule(arms.analyze(packet([...attacks(),e]),fight,p,names),'arms-missing-slam').incidents.length,0);
});
test('Arms lower-rank requires an earlier higher rank and a completed personal boss attack',()=>{
 const events=[[1000,'cast',1,2,21553],[9000,'cast',1,2,21552],[9000,'damage',1,2,21552,300]];
 assert.equal(rule(arms.analyze(packet(events),fight,p,names),'arms-lower-rank').incidents.length,1);
 assert.equal(rule(arms.analyze(packet(events.slice(1)),fight,p,names),'arms-lower-rank').incidents.length,0);
 assert.equal(rule(arms.analyze(packet(events.slice(0,-1)),fight,p,names),'arms-lower-rank').incidents.length,0);
});
test('Arms dispatcher has separate rules and shares only observed shout processing',()=>{
 const a=shared.analyze(packet([[1000,'removebuff',4,1,11551],...attacks()]),fight,p,names);
 assert.equal(a.version,arms.VERSION);assert.equal(new Set(a.rules.map(r=>r.id)).size,a.rules.length);assert.equal(rule(a,'gap-battle-shout').incidents.length,1);assert.equal(a.rules.some(r=>r.id.startsWith('fury-')),false);
 for(const change of [{status:'partial'},{fightID:2},{reportCode:'Other'},{endTime:12}])assert.equal(arms.analyze({...packet(attacks()),...change},fight,p,names).complete,false);
});
test('Public I SHO regression: Arms Skula attacks Onyxia without shout after an explicit removal',()=>{
 const fixture=require('./fixtures/arms-battle-shout.json'),a=shared.analyze(fixture.packet,fixture.fight,fixture.player,fixture.names),r=rule(a,'gap-battle-shout');assert.equal(r.incidents.length,1);assert.equal(r.incidents[0].removedAt,279939);assert.equal(r.incidents[0].activeMs,24010);
});
