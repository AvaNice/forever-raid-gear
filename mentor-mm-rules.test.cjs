const test=require('node:test'),assert=require('node:assert/strict');
const mm=require('./mentor-mm-rules.js');require('./mentor-spec-rules.js');const shared=require('./mentor-spec-analysis.js');
const names={75:{en:'Auto Shot'},20904:{en:'Aimed Shot'},20903:{en:'Aimed Shot'},14287:{en:'Arcane Shot'},14286:{en:'Arcane Shot'},2643:{en:'Multi-Shot'},1310786:{en:'Sniper Shot'},14325:{en:"Hunter's Mark"},20906:{en:'Trueshot Aura'}};
const p={actorID:1,className:'Hunter',specName:'Marksmanship',buildView:{status:'complete',unresolved:[],trees:[{ranks:{134462:1}}]}},fight={id:1,reportCode:'TestReport',durationMs:120000,endTime:120000,name:'Boss',masterData:{actors:[{id:2,type:'NPC',subType:'Boss',name:'Boss'},{id:3,type:'NPC',name:'Add'}]}};
const packet=events=>({status:'available',events}),rule=(a,id)=>a.rules.find(r=>r.id===id);
const autos=()=>Array.from({length:40},(_,i)=>[2000+i*2000,'damage',1,2,75,100]);
const casts=id=>Array.from({length:9},(_,i)=>[4000+i*8000,'cast',1,2,id]);
test('MM jointly checks Aimed/Multi: either alternative prevents the omission; resource readiness is not inferred',()=>{
 const arcane=[...autos(),...casts(14287)];assert.equal(rule(mm.analyze(packet(arcane),fight,p,names),'mm-no-aimed-or-multi').incidents.length,1);
 for(const id of [20904,2643])assert.equal(rule(mm.analyze(packet([...arcane,[15000,'cast',1,2,id]]),fight,p,names),'mm-no-aimed-or-multi').incidents.length,0);
 assert.equal(rule(mm.analyze(packet([...autos(),...casts(20904)]),fight,p,names),'mm-no-arcane').incidents.length,1);
});
test('MM counts attempted casts, prepull projectile hits and misses as use, not a whole-fight omission',()=>{
 for(const type of ['begincast','damage','miss'])assert.equal(rule(mm.analyze(packet([...autos(),...casts(20904),[1,type,1,2,14287]]),fight,p,names),'mm-no-arcane').incidents.length,0);
});
test('MM Sniper omission requires the actual talent and full build; death, short fights and adds exclude omissions',()=>{
 const e=[...autos(),...casts(20904)];assert.equal(rule(mm.analyze(packet(e),fight,p,names),'mm-no-sniper').incidents.length,1);
 for(const buildView of [undefined,{status:'partial'},{status:'complete',trees:[{ranks:{}}]}])assert.equal(rule(mm.analyze(packet(e),fight,{...p,buildView},names),'mm-no-sniper').incidents.length,0);
 for(const extra of [[10000,'death',2,1],[10000,'damage',1,3,75,100]])assert.equal(rule(mm.analyze(packet([...e,extra]),fight,p,names),'mm-no-sniper').incidents.length,0);
 assert.equal(rule(mm.analyze(packet(e),{...fight,durationMs:80000},p,names),'mm-no-sniper').incidents.length,0);
});
test('MM lower rank needs a prior higher rank and actual boss shot; pulling, other sources and no hit do not count',()=>{
 const e=[[1000,'cast',1,2,14287],[15000,'cast',1,2,14286],[15600,'damage',1,2,14286,100]];
 assert.equal(rule(mm.analyze(packet(e),fight,p,names),'mm-lower-rank').incidents.length,1);
 for(const a of [e.slice(1),e.slice(0,-1),e.map(x=>[x[0],x[1],9,...x.slice(3)]),e.map(x=>[x[0]/10,...x.slice(1)])])assert.equal(rule(mm.analyze(packet(a),fight,p,names),'mm-lower-rank').incidents.length,0);
});
test('MM dispatcher preserves shared aura/mark and shot checks, without borrowing BM or Survival rules',()=>{
 const e=[[1000,'removebuff',9,1,20906],[1000,'removedebuff',9,2,14325],...autos()];
 const a=shared.analyze(packet(e),fight,p,names);assert.equal(a.version,mm.VERSION);assert.equal(new Set(a.rules.map(r=>r.id)).size,a.rules.length);
 assert.equal(rule(a,'gap-trueshot-aura').incidents[0].groupEffect,true);assert.equal(rule(a,'gap-hunter-s-mark').incidents[0].groupEffect,true);
 for(const extra of [[8000,'applybuff',9,1,20906],[8000,'death',2,1]])assert.equal(rule(shared.analyze(packet([...e,extra]),fight,p,names),'gap-trueshot-aura').incidents.length,0);
 assert.equal(mm.analyze(packet(e),fight,{...p,specName:'BeastMastery'},names).complete,false);
 for(const change of [{status:'partial'},{fightID:2},{reportCode:'Other'},{endTime:12}])assert.equal(mm.analyze({...packet(e),...change},fight,p,names).complete,false);
});
test('I SHO regression: Camaejl aura absence repeats; Luna mark absence is a group effect, not assigned blame',()=>{
 const f=require('./fixtures/mm-basic.json');const records=f.fights.map(x=>({fight:x.fight,metrics:{specAudit:shared.analyze(x.packet,x.fight,x.player,f.names)},player:x.player}));
 const groups=shared.groups(records.filter(x=>x.player.name==='Camaejl Ua'));assert.equal(groups.find(x=>x.id==='gap-trueshot-aura').recurring,true);assert.equal(groups.find(x=>x.id==='gap-trueshot-aura').occurrences,3);
 const luna=records.find(x=>x.player.name==='Luna Nightwhisper'),mark=rule(luna.metrics.specAudit,'gap-hunter-s-mark').incidents[0];assert.equal(mark.removedAt,125890);assert.equal(mark.activeMs,16211);assert.equal(mark.groupEffect,true);
 assert.equal(records.flatMap(x=>x.metrics.specAudit.rules.filter(r=>r.id.startsWith('mm-')).flatMap(r=>r.incidents)).length,0);
});
