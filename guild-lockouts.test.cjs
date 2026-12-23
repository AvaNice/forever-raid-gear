const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/guild-lockouts.js','utf8'),ctx);const L=ctx.GuildLockouts,at=Date.parse,now=at('2026-12-22T23:00:00Z');
test('EU lockout switches exactly at Wednesday 04:00 UTC, with an exclusive upper boundary',()=>{
 const p=L.period('current',now);assert.equal(p.start,at('2026-12-16T04:00:00Z'));assert.equal(p.end,at('2026-12-23T04:00:00Z'));assert.equal(L.contains(p.start-1,'current',now),false);assert.equal(L.contains(p.start,'current',now),true);assert.equal(L.contains(p.end-1,'current',now),true);assert.equal(L.contains(p.end,'current',now),false);assert.equal(L.period('current',p.end).id,'2026-12-23');assert.equal(L.period('previous',p.end).id,'2026-12-16');
});
test('Named periods and explicit dates agree across year boundaries and keep the published UTC anchor in summer',()=>{
 assert.equal(L.period('previous',at('2027-01-02T00:00:00Z')).id,'2026-12-23');assert.equal(L.period('2026-12-16',now).start,L.period('current',now).start);assert.equal(new Date(L.period('current',at('2027-07-14T04:00:00Z')).start).getUTCHours(),4);assert.equal(L.period('all',now),null);
 for(const invalid of ['2026-12-17','2026-02-30','<script>','2026-13-01'])assert.equal(L.normalize(invalid),'current');
});
test('Fights use their start time; overlapping reports remain selectable but fights from the adjacent week are excluded',()=>{
 const boundary=at('2026-12-23T04:00:00Z'),report={startTime:boundary-3600000,endTime:boundary+3600000};assert.equal(L.reportMatches(report,'2026-12-16',now),true);assert.equal(L.reportMatches(report,'2026-12-23',now),true);assert.equal(L.reportMatches(report,'2026-12-09',now),false);
 const fights=[{date:boundary-1},{date:boundary}];assert.equal(L.filter(fights,'2026-12-16',now).length,1);assert.equal(L.filter(fights,'2026-12-23',now).length,1);assert.equal(L.filter(fights,'all',now).length,2);const choices=Array.from(L.choices([report],now));assert.ok(choices.includes('2026-12-16'));assert.ok(choices.includes('2026-12-23'));assert.ok(choices.includes('2026-12-09'));
});
