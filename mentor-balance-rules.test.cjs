const test=require('node:test'),assert=require('node:assert/strict');
const balance=require('./mentor-balance-rules.js');require('./mentor-spec-rules.js');const shared=require('./mentor-spec-analysis.js');
const names={9876:{en:'Starfire'},9912:{en:'Wrath'},9835:{en:'Moonfire'},24977:{en:'Insect Swarm'},408255:{en:'Eclipse'},408248:{en:'Eclipse'},16870:{en:'Clearcasting'},17116:{en:"Nature's Swiftness"},5185:{en:'Healing Touch'},16914:{en:'Hurricane'}};
const player={actorID:1,className:'Druid',specName:'Balance'},fight={id:1,reportCode:'TestReport',durationMs:120000,endTime:120000,name:'Boss',masterData:{actors:[{id:2,type:'NPC',subType:'Boss',name:'Boss'},{id:3,type:'NPC',name:'Add'}]}};
const packet=events=>({status:'available',events}),analyze=e=>balance.analyze(packet(e),fight,player,names),row=(a,id)=>a.rules.find(r=>r.id===id);
const noEclipse=()=>[[10000,'removebuff',1,1,408255],[12000,'begincast',1,-1,9876],[15000,'cast',1,2,9876]];
const dots=()=>[[1000,'removedebuff',1,2,9835],...Array.from({length:6},(_,i)=>[[2000+i*2500,'begincast',1,-1,9912],[3500+i*2500,'cast',1,2,9912]]).flat(),[18000,'cast',1,2,9835],[18000,'applydebuff',1,2,9835]];
test('Balance uses known absence at cast START, never the passive Eclipse talent or a guessed opening state',()=>{
 assert.equal(row(analyze(noEclipse()),'balance-starfire-no-eclipse').incidents.length,1);
 assert.equal(row(analyze(noEclipse().slice(1)),'balance-starfire-no-eclipse').incidents.length,0);
 assert.equal(row(analyze(noEclipse().map(e=>e[4]===408255?[...e.slice(0,4),408248]:e)),'balance-starfire-no-eclipse').incidents.length,0);
 assert.equal(row(analyze([[10000,'applybuff',1,1,408255],[12000,'begincast',1,-1,9876],[15000,'cast',1,2,9876],[15000,'removebuff',1,1,408255]]),'balance-starfire-no-eclipse').incidents.length,0);
});
test('Balance excludes cancelled casts, same-timestamp consumption, free/instant procs and buff transitions',()=>{
 for(const e of [noEclipse().slice(0,2),noEclipse().map(x=>x[1]==='removebuff'?[12000,...x.slice(1)]:x),[...noEclipse(),[12500,'applybuff',1,1,408255]],[...noEclipse(),[12500,'begincast',1,-1,9912]]])assert.equal(row(analyze(e),'balance-starfire-no-eclipse').incidents.length,0);
 for(const ability of [16870,17116]){assert.equal(row(analyze([...noEclipse(),[11000,'applybuff',1,1,ability]]),'balance-starfire-no-eclipse').incidents.length,0);assert.equal(row(analyze([...noEclipse(),[14000,'applybuff',1,1,ability]]),'balance-starfire-no-eclipse').incidents.length,0);}
 const p={...packet(noEclipse()),initialAuras:[{actorID:1,abilityID:16870}]};assert.equal(row(balance.analyze(p,fight,player,names),'balance-starfire-no-eclipse').incidents.length,0);
});
test('Balance accepts a normal chained cast and does not invent an error for mana-positive Wrath spam',()=>{
 const e=noEclipse();e.splice(1,0,[12000,'cast',1,2,9912]);assert.equal(row(analyze(e),'balance-starfire-no-eclipse').incidents.length,1);
 const spam=Array.from({length:30},(_,i)=>[2000+i*2000,'cast',1,2,9912]);assert.equal(analyze(spam).rules.flatMap(r=>r.incidents).length,0);
});
test('Balance DoT gaps require explicit OWN removal plus completed casts and allow maintaining the other DoT',()=>{
 const a=row(analyze([...dots(),[4000,'cast',1,2,24977]]),'balance-moonfire-gap');assert.equal(a.incidents.length,1);assert.equal(a.incidents[0].windows[0].events,6);
 for(const e of [dots().slice(1),dots().map(x=>x[1]==='removedebuff'?[x[0],x[1],9,...x.slice(3)]:x),dots().filter(x=>x[1]!=='begincast')])assert.equal(row(analyze(e),'balance-moonfire-gap').incidents.length,0);
 const swarm=dots().map(e=>e[4]===9835?[...e.slice(0,4),24977]:e);assert.equal(row(analyze(swarm),'balance-insect-swarm-gap').incidents.length,1);
});
test('Balance DoT gap separates support, AoE, target switches, attempts to reapply and deaths',()=>{
 for(const e of [[8500,'cast',1,1,5185],[8500,'cast',1,2,16914],[8500,'cast',1,3,9912],[8500,'damage',1,3,9912,100],[8500,'cast',1,2,9835],[8500,'death',2,1]])assert.equal(row(analyze([...dots(),e]),'balance-moonfire-gap').incidents.length,0);
 const restored=[...dots(),[8500,'applydebuff',1,2,9835]];assert.equal(row(analyze(restored),'balance-moonfire-gap').incidents.length,0);
 const instance=dots().map(e=>{if(e[1]==='cast'&&e[4]===9912)return [...e,null,null,null,null,null,null,2];return e;});assert.equal(row(analyze(instance),'balance-moonfire-gap').incidents.length,0);
});
test('Balance ends known absence at death, preserves later state as unknown, and excludes final short windows',()=>{
 const e=[...noEclipse(),[11000,'death',2,1],[11500,'resurrect',2,1]];assert.equal(row(analyze(e),'balance-starfire-no-eclipse').incidents.length,0);
 assert.equal(row(balance.analyze(packet(dots()),{...fight,durationMs:20000},player,names),'balance-moonfire-gap').incidents.length,0);
});
test('Balance rejects partial/mismatched packets and other specs; dispatcher invokes only its own module',()=>{
 for(const change of [{status:'partial'},{fightID:2},{reportCode:'Other'},{endTime:12}])assert.equal(balance.analyze({...packet(dots()),...change},fight,player,names).complete,false);
 assert.equal(balance.analyze(packet(dots()),fight,{...player,specName:'Feral'},names).complete,false);
 const a=shared.analyze(packet(noEclipse()),fight,player,names);assert.equal(a.version,balance.VERSION);assert.equal(a.rules.length,3);assert.equal(a.rules.some(r=>/arms|fury|melee/.test(r.id)),false);
});
test('Public I SHO: repeated unempowered Starfire and a separate rare Moonfire gap',()=>{
 const fixture=require('./fixtures/balance-eclipse.json');let episodes=0;
 const records=fixture.fights.map(f=>{const a=balance.analyze(f.packet,f.fight,f.player,fixture.names);episodes+=row(a,'balance-starfire-no-eclipse').incidents.length;return {metrics:{specAudit:a},fight:f.fight};});
 assert.equal(episodes,3);const groups=shared.groups(records);assert.equal(groups.find(g=>g.id==='balance-starfire-no-eclipse').recurring,true);assert.equal(groups.find(g=>g.id==='balance-moonfire-gap').recurring,false);
 assert.equal(row(records[0].metrics.specAudit,'balance-starfire-no-eclipse').incidents[0].start,155281);
 assert.equal(row(records[0].metrics.specAudit,'balance-moonfire-gap').incidents[0].activeMs,12544);
});
