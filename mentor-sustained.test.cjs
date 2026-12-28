const test=require('node:test'),assert=require('node:assert/strict');
require('./mentor-fury-rules.js');require('./mentor-arms-rules.js');require('./mentor-spec-rules.js');const analyze=require('./mentor-spec-analysis.js').analyze;
const player={actorID:1,className:'Druid',specName:'Feral'},fight={id:1,durationMs:120000,endTime:120000,name:'Boss',masterData:{actors:[{id:2,type:'NPC',subType:'Boss',name:'Boss'},{id:3,type:'NPC',name:'Add'}]}},names={10:{en:'Rake'},11:{en:'Shred'},12:{en:'Healing Touch'}},pack=events=>({status:'available',events}),row=a=>a.rules.find(r=>r.id==='gap-rake'),hits=()=>Array.from({length:8},(_,i)=>[2000+i*2000,'cast',1,2,11]);
test('Sustained absence needs explicit removal but can continue until fight end',()=>{
 assert.equal(row(analyze(pack(hits()),fight,player,names)).incidents.length,0);
 const a=row(analyze(pack([[1000,'removedebuff',1,2,10],...hits()]),fight,player,names));assert.equal(a.incidents.length,1);assert.equal(a.incidents[0].restoredAt,null);assert.equal(a.incidents[0].activeMs,14000);
});
test('Sustained absence splits utility, target switches and movement instead of counting them as damage time',()=>{
 for(const extra of [[9000,'cast',1,1,12],[9000,'cast',1,3,11],[9000,'damage',1,3,1,20],[9000,'death',2,1]])assert.equal(row(analyze(pack([[1000,'removedebuff',1,2,10],...hits(),extra]),fight,player,names)).incidents.length,0);
});
test('Early refresh requires an explicit own matching cast and same NPC instance',()=>{
 const e=[[1000,'applydebuff',1,2,10],[4000,'cast',1,2,10],[4001,'refreshdebuff',1,2,10]],rule=a=>a.rules.find(r=>r.id==='early-rake');
 assert.equal(rule(analyze(pack(e),fight,player,names)).incidents.length,1);
 assert.equal(rule(analyze(pack(e.filter(x=>x[1]!=='cast')),fight,player,names)).incidents.length,0);
 assert.equal(rule(analyze(pack(e.map(x=>{x=[...x];if(x[1]==='cast')x[2]=9;return x;})),fight,player,names)).incidents.length,0);
 const instances=e.map(x=>{x=[...x];x[11]=x[1]==='cast'?2:1;return x;});assert.equal(rule(analyze(pack(instances),fight,player,names)).incidents.length,0);
});
test('Natural end and automatic extension do not become early manual refresh findings',()=>{
 const e=[[1000,'applydebuff',1,2,10],[3500,'removedebuff',1,2,10],[4000,'cast',1,2,10],[4001,'applydebuff',1,2,10]];
 assert.equal(analyze(pack(e),fight,player,names).rules.find(r=>r.id==='early-rake').incidents.length,0);
});
test('Public I SHO regression: Ya Skorost reapplies active Rake after 4.456 seconds',()=>{
 const f=require('./fixtures/feral-rake-refresh.json'),a=analyze(f.packet,f.fight,f.player,f.names),r=a.rules.find(r=>r.id==='early-rake');assert.equal(r.incidents.length,1);assert.equal(r.incidents[0].ageMs,4456);
});
