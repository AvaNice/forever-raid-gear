const test=require('node:test'),assert=require('node:assert/strict');
require('./mentor-fury-rules.js');
require('./mentor-arms-rules.js');
require('./mentor-balance-rules.js');require('./mentor-mm-timing.js');require('./mentor-mm-rules.js');
const specs=require('./mentor-spec-rules.js'),analysis=require('./mentor-spec-analysis.js'),core=require('./mentor-retri-core.js');
const names={1:{en:'Melee'},10:{en:'Slice and Dice'},11:{en:'Sinister Strike'},12:{en:'Backstab'},13:{en:'Flash Heal'},14:{en:'Fingers of Frost'},15:{en:'Missile Barrage'},16:{en:'Arcane Blast'},17:{en:'Arcane Missiles'},18:{en:'Auto Shot'},19:{en:'Arcane Shot'},20:{en:'Multi-Shot'}};
const fight={id:1,reportCode:'TestReport',durationMs:40000,endTime:40000,name:'Boss',masterData:{actors:[{id:2,type:'NPC',subType:'Boss',name:'Boss'},{id:3,type:'NPC',subType:'Boss',name:'Boss'},{id:4,type:'Player',name:'Other'}]}};
const player={actorID:1,className:'Rogue',specName:'Combat'};
const packet=events=>({status:'available',events});
const gapEvents=()=>[[1000,'removebuff',1,1,10],[2000,'cast',1,2,11],[4000,'damage',1,2,1,10],[6500,'cast',1,2,11],[9000,'applybuff',1,1,10]];
const incidents=(events,p=player)=>{const profile=specs.get(p.className,p.specName);return analysis.analyze(packet(events),fight,p,names,{...profile,rules:profile.rules.map(r=>({...r,sustained:false,minMs:r.type==='aura-gap'?6000:r.minMs}))}).rules.flatMap(r=>r.incidents);};

test('All 20 DPS specs have separate Forever profiles, explicit limits and no tank/healer profile',()=>{
 assert.equal(specs.profiles.length,20);assert.equal(new Set(specs.profiles.map(p=>p.className+':'+p.specName)).size,20);
 for(const p of specs.profiles){assert.match(p.source,/method\.gg\/wow-forever\/class-guides\//);assert.equal(p.patch,'1.60.1');assert.ok(p.exceptions);assert.ok(p.rules.length||p.legacy);assert.equal(new Set(p.rules.map(r=>r.id)).size,p.rules.length);}
 assert.equal(specs.get('Paladin','Holy'),null);assert.equal(specs.get('Warrior','Protection'),null);
 assert.notDeepEqual(specs.get('Hunter','Survival').rules,specs.get('Hunter','Marksmanship').rules);
 assert.notDeepEqual(specs.get('Druid','Balance').rules,specs.get('Druid','Feral').rules);
});
for(const profile of specs.profiles.filter(p=>!p.specialized))for(const rule of profile.rules)test(profile.className+'/'+profile.specName+' independently handles '+rule.id,()=>{
 const p={actorID:1,className:profile.className,specName:profile.specName},n={100:{en:rule.effect},101:{en:profile.attacks[0]}};let events;
 if(rule.type==='aura-gap'){const end=(rule.minMs??10000)+6000;events=[[1000,rule.self?'removebuff':'removedebuff',1,rule.self?1:2,100],...Array.from({length:Math.floor((end-2000)/2000)},(_,i)=>[2000+i*2000,'cast',1,2,101]),[end,rule.self?'applybuff':'applydebuff',1,rule.self?1:2,100]];}
 else if(rule.type==='early-refresh')events=[[1000,'applydebuff',1,2,100],[4000,'cast',1,2,100],[4001,'refreshdebuff',1,2,100]];
 else if(rule.type==='shot-gap')events=[[1000,'damage',1,2,100,50],[3000,'cast',1,2,101],[6000,'cast',1,2,101],[9000,'cast',1,2,101],[12000,'damage',1,2,100,50]];
 else events=[[1000,'applybuff',1,1,100],[2000,'cast',1,2,101],[4500,'cast',1,2,101],[7000,'cast',1,2,101],[9000,rule.type==='proc-overwrite'?'refreshbuff':'removebuff',1,1,100]];
 const f={...fight,durationMs:120000,endTime:120000};const output=analysis.analyze(packet(events),f,p,n);assert.equal(output.rules.find(r=>r.id===rule.id).incidents.length,1);
 assert.equal(analysis.analyze({...packet(events),status:'partial'},f,p,n).rules.length,0);
});
test('Aura gap requires both explicit boundaries and continuing personal offense',()=>{
 assert.equal(incidents(gapEvents()).length,1);
 assert.equal(incidents(gapEvents().slice(1)).length,0);
 assert.equal(incidents(gapEvents().slice(0,-1)).length,0);
 assert.equal(incidents(gapEvents().filter(e=>e[1]!=='cast')).length,0);
 assert.equal(incidents(gapEvents().map(e=>e[1]==='cast'?[e[0],...e.slice(1,2),4,...e.slice(3)]:e)).length,0);
});
test('No gaps across death, utility, AoE, target switches or NPC instances',()=>{
 for(const extra of [[5000,'death',2,1],[5000,'cast',1,1,13],[5000,'heal',1,4,13],[5000,'cast',1,3,11],[5000,'damage',1,3,11,100],[5000,'applydebuff',2,1,999]])assert.equal(incidents([...gapEvents(),extra]).length,0,JSON.stringify(extra));
 const events=gapEvents().map(e=>{e=[...e];if(e[3]===2)e[11]=2;return e;});events[2][11]=3;assert.equal(incidents(events).length,0);
});
test('Partial packets and mismatched fight identities never produce incidents',()=>{
 for(const change of [{status:'partial'},{fightID:99},{reportCode:'Wrong'},{endTime:12}]){const result=analysis.analyze({...packet(gapEvents()),...change},fight,player,names);assert.equal(result.complete,false);assert.equal(result.rules.length,0);}
});
test('A few attacks late in a movement window do not establish continuous offense',()=>{
 const events=gapEvents();events.at(-1)[0]=17000;events[1][0]=10000;events[2][0]=12000;events[3][0]=14500;assert.equal(incidents(events).length,0);
});
test('Proc expiry excludes a spent or dispelled proc and incomplete states',()=>{
 const p={actorID:1,className:'Mage',specName:'Arcane'},events=[[1000,'applybuff',1,1,15],[2000,'cast',1,2,16],[4500,'cast',1,2,16],[7000,'cast',1,2,16],[9000,'removebuff',1,1,15]];
 assert.equal(incidents(events,p).length,1);
 assert.equal(incidents([...events,[8000,'cast',1,2,17]],p).length,0);
 assert.equal(incidents([...events,[9000,'dispel',2,1,999,null,15]],p).length,0);
 assert.equal(incidents(events.slice(1),p).length,0);
});
test('Hunter shot gaps require continued instant shots, exclude hard casts and other hunter shots',()=>{
 const p={actorID:1,className:'Hunter',specName:'Marksmanship'},events=[[1000,'damage',1,2,18,50],[3000,'cast',1,2,19],[6000,'cast',1,2,20],[9000,'cast',1,2,19],[12000,'damage',1,2,18,50]];
 assert.equal(incidents(events,p).length,1);
 assert.equal(incidents([...events,[5000,'begincast',1,2,999]],p).length,0);
 assert.equal(incidents(events.map(e=>e[4]===18?[...e.slice(0,2),4,...e.slice(3)]:e),p).length,0);
});
test('Systematic means at least three episodes in two different recorded fights',()=>{
 const row=(id,n)=>({fight:{id},metrics:{specAudit:{rules:[{id:'a',label:'A',opportunities:5,incidents:Array.from({length:n},()=>({start:0,end:1}))}]}}});
 assert.equal(analysis.groups([row(1,3)])[0].recurring,false);
 assert.equal(analysis.groups([row(1,1),row(2,1)])[0].recurring,false);
 assert.equal(analysis.groups([row(1,2),row(2,1)])[0].recurring,true);
});
test('Top talent comparison deduplicates identities, excludes other specs and does not infer a missing build',()=>{
 const me={name:'Me',className:'Rogue',specName:'Combat',buildView:{status:'complete',trees:[{ranks:{1:5,2:1}}]}},catalog=[{nodes:[{name:'One',definitionID:1,maxPoints:5},{name:'Two',definitionID:2,maxPoints:1}]}];
 const rogue={...me,name:'Other',buildView:{status:'complete',trees:[{ranks:{1:5}}]}},top={players:Array(20).fill(rogue)};
 assert.equal(analysis.talents(me,top,catalog).total,1);
 assert.equal(analysis.talents(me,top,catalog).list[1].rare,false);
 assert.equal(analysis.talents(me,{players:[{...rogue,specName:'Subtlety'}]},catalog).total,0);
 assert.equal(analysis.talents({...me,buildView:undefined},top,catalog).complete,false);
});
test('Guild cohort follows same specialization across both statics and falls back by lockout',()=>{
 const me={name:'Me',key:'me',className:'Warrior',specName:'Fury'},other={name:'Other',key:'other',className:'Warrior',specName:'Fury'},f={encounterID:1,difficulty:3,kill:true,durationMs:100000,date:Date.UTC(2026,11,25),players:[me]};
 const candidates=analysis.candidates([{...f,date:f.date-core.WEEK,players:[other]},{...f,players:[{...other,specName:'Arms'}]}],f,me);
 assert.equal(candidates.players.length,1);assert.equal(candidates.players[0].player.specName,'Fury');assert.equal(candidates.period,core.week(f.date)-core.WEEK);
});
test('Retri-only seal analysis is never invoked for another specialization',()=>{
 const old=globalThis.SealRules;let called=false;globalThis.SealRules={analyze(){called=true;return {};}};
 try{core.measure(packet([]),fight,player,names);assert.equal(called,false);}finally{globalThis.SealRules=old;}
});
