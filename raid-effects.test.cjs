const test=require('node:test'),assert=require('node:assert/strict');const effects=require('./raid-effects.js');
const players=[{actorID:1,name:'Tank',className:'Warrior',specName:'Protection'},{actorID:2,name:'Rogue',className:'Rogue',specName:'Combat'},{actorID:3,name:'Druid',className:'Druid',specName:'Restoration'},{actorID:4,name:'Warlock',className:'Warlock',specName:'Affliction'},{actorID:5,name:'Hunter',className:'Hunter',specName:'Marksmanship'},{actorID:6,name:'Tank2',className:'Paladin',specName:'Protection'}];
const fight={id:1,reportCode:'TestReport',durationMs:60000,endTime:60000,name:'Boss',players},actors=[...players.map(p=>({id:p.actorID,name:p.name,type:'Player',subType:p.className})),{id:20,name:'Boss',type:'NPC',subType:'Boss'},{id:21,name:'Add',type:'NPC'}],pack=events=>({status:'available',actors,events:[[0,'damage',20,1,1,100],...events]}),row=(a,id)=>a.rows.find(r=>r.id===id);

const wfFight={...fight,players:[...players,{actorID:7,name:'Shaman',className:'Shaman',specName:'Enhancement'},{actorID:8,name:'Shaman2',className:'Shaman',specName:'Restoration'}]};
const wfPack=events=>({...pack(events),actors:[...actors,{id:7,name:'Shaman',type:'Player',subType:'Shaman'},{id:8,name:'Shaman2',type:'Player',subType:'Shaman'},{id:30,name:'zzOLDWindfury Totem III',type:'Pet',subType:'Pet'}]});
test('Windfury procs confirm use but cannot invent uptime, including avoided extra attacks',()=>{
 const p=wfPack([[1000,'damage',1,20,10610,100],[50000,'damage',2,20,10610,0,null,null,null,7]]),r=row(effects.model(p,wfFight),'windfury');
 assert.equal(r.status,'present');assert.equal(r.procCount,2);assert.equal(r.uptime,null);
 const html=effects.html(effects.model(p,wfFight),wfFight);assert.match(html,/процент определить нельзя/);assert.doesNotMatch(html,/Windfury[^<]*100%/);assert.match(html,/Аптайм неизвестен/);assert.match(html,/Записанные установки в бою: 0/);assert.match(html,/первое 0:01 · последнее 0:50/);assert.match(html,/до пула/);
 const personal=wfPack([[1000,'applybuff',7,7,16362],[2000,'damage',7,20,439440,100]]);assert.equal(row(effects.model(personal,wfFight),'windfury').status,'unknown');
 assert.equal(row(effects.model(wfPack([]),fight),'windfury').status,'unavailable');
});
test('Windfury lifetime stops at replacement and recall; relocation does not remove it',()=>{
 const p=wfPack([[5000,'cast',7,-1,10614],[5001,'summon',7,30,10614,null,null,null,null,null,null,1],[10000,'cast',7,-1,437009],[20000,'cast',7,-1,8177],[30000,'summon',7,30,10614,null,null,null,null,null,null,2],[45000,'cast',7,-1,1323420]]);
 const r=row(effects.model(p,wfFight),'windfury');assert.equal(r.uptime.activeMs,29999);assert.equal(r.uptime.exact,false);assert.equal(r.observations.filter(o=>o.evidence==='summon').length,2);
 assert.equal(r.sources[0].name,'Shaman');
 const html=effects.html(effects.model(p,wfFight),wfFight);assert.match(html,/Записанные установки в бою: 2/);assert.match(html,/Shaman · 0:05, 0:30/);assert.match(html,/до 5 минут/);
});
test('Windfury unions multiple shamans, closes the matching pet instance, and expires after five minutes',()=>{
 const p=wfPack([[0,'summon',7,30,10614,null,null,null,null,null,null,1],[10000,'summon',8,30,10614,null,null,null,null,null,null,2],[20000,'death',20,30,null,null,null,null,null,null,null,1],[30000,'death',20,30,null,null,null,null,null,null,null,2]]);
 assert.equal(row(effects.model(p,wfFight),'windfury').uptime.activeMs,30000);
 const long={...wfFight,durationMs:400000,endTime:400000};assert.equal(row(effects.model(wfPack([[0,'cast',7,-1,10614]]),long),'windfury').uptime.activeMs,300000);
 const partial={...wfPack([[0,'summon',7,30,10614],[20000,'damage',1,20,10610,100]]),status:'partial'};const r=row(effects.model(partial,wfFight),'windfury');assert.equal(r.uptime.activeMs,20000);assert.equal(r.uptime.exact,false);
});
test('Windfury recorded recipient auras include prepull, share rank changes and do not count a proc buff as uptime',()=>{
 const p={...wfPack([[30000,'removebuff',30,1,10612],[15000,'refreshbuff',30,1,10609],[10000,'applybuff',7,7,10610]]),initialAuras:[{actorID:1,sourceID:7,abilityID:10612}]};
 const r=row(effects.model(p,wfFight),'windfury');assert.equal(r.uptime.activeMs,30000);assert.equal(r.uptime.exact,true);assert.equal(r.targets[0].name,'Tank');
 assert.equal(row(effects.model({...p,fightID:999},wfFight),'windfury').uptime,null);
 globalThis.I18n={language:'en'};assert.match(effects.html(effects.model(p,wfFight),wfFight),/Windfury Totem/);delete globalThis.I18n;
});
test('Real Sonya Windfury replacements leave a measured lower bound without filling prepull or Grounding gaps',()=>{
 const fixture=require('./fixtures/raid-effects-windfury.json'),r=row(effects.model(fixture.packet,fixture.fight),'windfury');
 assert.equal(r.status,'present');assert.equal(r.uptime.activeMs,255578);assert.equal(r.uptime.exact,false);assert.equal(r.procCount,117);
 const html=effects.html(effects.model(fixture.packet,fixture.fight),fixture.fight);assert.match(html,/≥ 84,4%/);assert.match(html,/не означает|Не означает/);
});
test('Player support groups confirmed buffs and resurrections by direction and counterpart',()=>{
 const packet={...pack([
  [1000,'cast',3,1,29166],[1002,'applybuff',3,1,29166],[1002,'applybuff',3,1,29166],
  [2000,'refreshbuff',3,1,456195],[2000,'removebuff',3,1,29166],[2200,'applybuff',3,2,29166],
  [2500,'applybuff',6,1,29166],[2700,'applybuff',6,1,10901],[2800,'applybuff',6,1,974],
  [3000,'applybuff',1,1,10060],[3000,'refreshbuff',1,1,10060],[4000,'applybuff',5,1,10060],[4100,'applybuff',20,1,10060],
  [5000,'cast',5,1,1022],[60001,'applybuff',6,1,1022],
  [6000,'cast',3,1,20748],[6001,'resurrect',3,1,20748],[6001,'resurrect',3,1,20748],
  [7000,'cast',3,1,20748],[7001,'applybuff',3,1,20748],[8000,'resurrect',1,1,20608],
  [9000,'applybuff',1,2,10060],[9000,'refreshbuff',1,2,10060],[9000,'applybuff',1,3,10060],
  [9100,'applybuff',1,20,10060],[10000,'resurrect',1,5,20748]
 ]),status:'partial',initialAuras:[{actorID:1,sourceID:3,abilityID:29166}]};
 const {received,given}=effects.playerSupport(packet,1,fight.durationMs);
 assert.deepEqual(received.map(({name,count})=>[name,count]),[['Innervate',3],['Power Infusion',2],['Rebirth',1]]);
 assert.deepEqual(received[1].counterparts,[{actorID:1,count:1},{actorID:5,count:1}]);
 assert.deepEqual(received[2].counterparts,[{actorID:3,count:1}]);
 assert.deepEqual(received[0].counterparts,[{actorID:3,count:2},{actorID:6,count:1}]);
 assert.deepEqual(given.map(({name,count})=>[name,count]),[['Power Infusion',3],['Rebirth',1]]);
 assert.deepEqual(given[0].counterparts,[{actorID:1,count:1},{actorID:2,count:1},{actorID:3,count:1}]);
 assert.deepEqual(given[1].counterparts,[{actorID:5,count:1}]);
 assert.deepEqual(effects.playerSupport(null,1,fight.durationMs),{received:[],given:[]});
});
test('Effects use fight composition: absent class is not a missing mandatory debuff',()=>{
 const f={...fight,players:[players[4]]},a=effects.model(pack([]),f);assert.equal(row(a,'armor').status,'unavailable');assert.equal(row(a,'elements').status,'unavailable');assert.equal(row(a,'serpent').status,'missing');
 assert.equal(row(effects.model(null,f),'serpent').status,'unknown');assert.equal(row(effects.model({...pack([]),actors:actors.filter(a=>a.id!==1)},{...fight,players:[{actorID:1}]}),'elements').status,'unknown');
});
test('Sunder/Expose and Shout/Roar are alternatives; Faerie Fire and Recklessness remain separate',()=>{
 const a=effects.model(pack([[1000,'applydebuff',2,20,11198],[1000,'applydebuff',3,20,9898],[1000,'applydebuff',3,20,9907]]),fight);assert.equal(row(a,'armor').status,'present');assert.equal(row(a,'demoralizing').status,'present');assert.equal(row(a,'faerie').status,'present');assert.equal(row(a,'recklessness').status,'missing');
});
test('Only actual aura evidence on a boss counts: cast, miss, add debuff, wrong class and NPC lookalikes do not',()=>{
 const packet=pack([[1000,'cast',1,20,11581],[1000,'miss',1,20,11581],[1000,'applydebuff',1,21,11581],[1000,'applydebuff',5,20,11581],[1000,'applydebuff',20,20,13532]]);packet.abilities=[{gameID:13532,name:'Thunder Clap'}];assert.equal(row(effects.model(packet,fight),'thunder').status,'missing');
 const a=effects.model(pack([[1000,'removedebuff',1,20,11581]]),fight);assert.equal(row(a,'thunder').status,'present');
});
test('Partial, missing and stale packets cannot prove absence; observed presence can be shown in a partial packet',()=>{
 for(const change of [{status:'partial'},{fightID:2},{reportCode:'Wrong'},{endTime:12}])assert.equal(row(effects.model({...pack([]),...change},fight),'armor').status,'unknown');
 assert.equal(row(effects.model({...pack([[1000,'applydebuff',1,20,11597]]),status:'partial'},fight),'armor').status,'present');
 assert.equal(row(effects.model({...pack([[1000,'applydebuff',1,20,11597]]),fightID:2},fight),'armor').status,'unknown');
});
test('One Warlock cannot be required to maintain Elements and Recklessness simultaneously',()=>{
 const a=effects.model(pack([[1000,'applydebuff',4,20,1311680]]),fight);assert.equal(row(a,'recklessness').status,'conditional');assert.equal(row(a,'elements').status,'present');
 const f={...fight,players:[...players,{actorID:7,name:'Warlock2',className:'Warlock'}]};assert.equal(row(effects.model(pack([[1000,'applydebuff',4,20,1311680]]),f),'recklessness').status,'missing');
});
test('Thorns are checked per tank, accept prepull auras and reflected damage, and reject item/NPC Thorns',()=>{
 const packet={...pack([]),initialAuras:[{actorID:1,abilityID:9910,sourceID:99}]};let r=row(effects.model(packet,fight),'thorns');assert.equal(r.status,'partial');assert.equal(r.seen,1);assert.equal(r.targets.length,2);
 packet.events.push([1000,'damage',6,20,9910,18]);r=row(effects.model(packet,fight),'thorns');assert.equal(r.status,'present');assert.equal(r.seen,2);
 const wrong=pack([[1000,'applybuff',3,5,9910],[1000,'damage',6,20,21335,100]]);wrong.abilities=[{gameID:21335,name:'Thorns'}];assert.equal(row(effects.model(wrong,fight),'thorns').status,'missing');
 assert.equal(row(effects.model(pack([]),{...fight,players:players.filter(p=>!effects.tank(p))}),'thorns').status,'unknown');
});
test('Sunder maximum stacks are observed, not assumed; multiple bosses get explicit partial coverage',()=>{
 const packet=pack([[1000,'applydebuffstack',1,20,11597,null,null,3],[2000,'applydebuffstack',1,20,11597,null,null,5],[3000,'damage',22,1,1,100]]);packet.actors.push({id:22,name:'Boss2',type:'NPC',subType:'Boss'});
 const r=row(effects.model(packet,fight),'armor');assert.equal(r.maxStacks,5);assert.equal(r.status,'partial');assert.equal(r.targets.length,2);assert.equal(r.seen,1);
 assert.equal(row(effects.model(pack([[1000,'applydebuff',2,20,11198]]),fight),'armor').maxStacks,0);
});
test('Serpent periodic damage is evidence, while a failed shot is not; canonical Feral Faerie Fire is supported',()=>{
 const p=pack([[1000,'damage',5,20,13555,100,null,null,1],[1000,'applydebuff',3,20,888]]);p.abilities=[{gameID:888,name:'Faerie Fire (Feral) (Rank 4)'}];const a=effects.model(p,fight);assert.equal(row(a,'serpent').status,'present');assert.equal(row(a,'faerie').status,'present');
 assert.equal(row(effects.model(pack([[1000,'miss',5,20,13555]]),fight),'serpent').status,'missing');
});
test('Effect UI has real icons, accessible statuses, escaped data and measured uptime',()=>{
 const f={...fight,players:players.map(p=>({...p,name:'<x>'}))},html=effects.html(effects.model(pack([]),f),f);assert.match(html,/images\/wow\/icons\/large/);assert.match(html,/Не замечен/);assert.match(html,/&lt;x&gt;/);assert.doesNotMatch(html,/<x>|100%/);assert.match(html,/Аптайм — доля полной длительности боя/);assert.match(html,/Аптайм: 0%/);
 globalThis.I18n={language:'en'};assert.match(effects.html(effects.model(pack([]),fight),fight),/Raid effects|Not observed/);delete globalThis.I18n;
});

test('Uptime measures disjoint aura intervals and refreshes without double counting; input can be unsorted',()=>{
 const p=pack([[45000,'removedebuff',1,20,11581],[5000,'applydebuff',1,20,11581],[20000,'refreshdebuff',1,20,11581],[25000,'removedebuff',1,20,11581],[35000,'applydebuff',1,20,11581]]);
 const u=row(effects.model(p,fight),'thunder').targets[0].uptime;assert.equal(u.activeMs,30000);assert.equal(u.percent,50);assert.equal(u.exact,true);assert.deepEqual(u.intervals,[[5000,25000],[35000,45000]]);
});

test('Alternative debuffs and overlapping Hunter sources are unioned, not summed',()=>{
 let p=pack([[0,'applydebuff',1,20,11597],[10000,'applydebuffstack',1,20,11597,null,null,5],[15000,'removedebuffstack',1,20,11597,null,null,4],[20000,'applydebuff',2,20,11198],[30000,'removedebuff',1,20,11597],[50000,'removedebuff',2,20,11198]]);
 assert.equal(row(effects.model(p,fight),'armor').uptime.activeMs,50000);
 const f={...fight,players:[...players,{actorID:7,name:'Hunter2',className:'Hunter'}]};p=pack([[0,'applydebuff',5,20,13555],[10000,'applydebuff',7,20,13555],[20000,'removedebuff',5,20,13555],[30000,'refreshdebuff',7,20,13555],[40000,'removedebuff',7,20,13555]]);
 const u=row(effects.model(p,f),'serpent').uptime;assert.equal(u.activeMs,40000);assert.equal(u.exact,true);assert.ok(u.percent<=100);
});

test('Thorns uptime is independent per tank; prepull snapshots, refreshes, removals and deaths are handled',()=>{
 const p={...pack([[15000,'refreshbuff',3,1,9910],[30000,'removebuff',3,1,9910],[10000,'applybuff',3,6,9910],[40000,'death',20,6],[45000,'resurrect',3,6],[50000,'applybuff',3,6,9910]]),initialAuras:[{actorID:1,abilityID:9910,sourceID:3}]};
 const r=row(effects.model(p,fight),'thorns');assert.equal(r.targets[0].uptime.activeMs,30000);assert.equal(r.targets[0].uptime.percent,50);assert.equal(r.targets[1].uptime.activeMs,40000);assert.equal(r.targets[1].uptime.exact,true);assert.deepEqual(r.targets[1].uptime.intervals,[[10000,40000],[50000,60000]]);
 const html=effects.html(effects.model(p,fight),fight);assert.match(html,/class="raid-effect-tank"><span>Tank<\/span><strong>50%/);assert.match(html,/Tank2<\/span><strong>66,7%/);assert.match(html,/0:30 \/ 1:00/);
});

test('Unknown prepull caster is reconciled with later Thorns events; rank changes are one aura',()=>{
 const p={...pack([[15000,'refreshbuff',3,1,9756],[30000,'removebuff',3,1,9910]]),initialAuras:[{actorID:1,abilityID:9910}]};
 const u=row(effects.model(p,fight),'thorns').targets[0].uptime;assert.equal(u.activeMs,30000);assert.equal(u.exact,true);
});

test('Shared effects survive a provider change without creating an immortal second aura',()=>{
 const f={...fight,players:[...players,{actorID:7,name:'Warrior2',className:'Warrior'}]},p=pack([[0,'applydebuff',1,20,11597],[10000,'refreshdebuff',7,20,11597],[30000,'removedebuff',1,20,11597],[0,'applybuff',3,1,9910],[10000,'refreshbuff',99,1,9910],[30000,'removebuff',99,1,9910]]);
 p.actors=[...p.actors,{id:99,name:'Druid2',type:'Player',subType:'Druid'}];const a=effects.model(p,f);assert.equal(row(a,'armor').uptime.percent,50);assert.equal(row(a,'thorns').targets[0].uptime.percent,50);
});

test('Missing aura starts and damage-only evidence never fabricate exact uptime',()=>{
 for(const type of ['refreshdebuff','applydebuffstack','removedebuffstack']){
  const p=pack([[10000,type,1,20,11597,null,null,3],[30000,'removedebuff',1,20,11597]]),u=row(effects.model(p,fight),'armor').uptime;
  assert.equal(u.activeMs,20000);assert.equal(u.exact,false);assert.match(effects.html(effects.model(p,fight),fight),/≥ 33,3%/);
 }
 for(const p of [pack([[30000,'removedebuff',1,20,11581]]),pack([[10000,'damage',5,20,13555,100,null,null,1]])]){
  const r=row(effects.model(p,fight),p.events[1][1]==='damage'?'serpent':'thunder');assert.equal(r.status,'present');assert.equal(r.uptime.exact,false);assert.equal(r.uptime.activeMs,0);
 }
 const p=pack([[1000,'damage',1,20,9910,10]]);assert.equal(row(effects.model(p,fight),'thorns').targets[0].uptime.exact,false);
});

test('Partial packets show only a known lower bound, never extending open effects to fight end',()=>{
 const p={...pack([[10000,'applydebuff',1,20,11581],[30000,'damage',20,1,1,50]]),status:'partial'},u=row(effects.model(p,fight),'thunder').uptime;
 assert.equal(u.activeMs,20000);assert.equal(u.exact,false);assert.equal(u.durationMs,60000);assert.match(effects.html(effects.model(p,fight),fight),/≥ 33,3%/);
 for(const change of [{durationMs:70000},{endTime:12},{fightID:2}])assert.equal(row(effects.model({...p,...change},fight),'thunder').uptime,null);
 assert.equal(row(effects.model(null,fight),'thorns').targets[0].uptime,null);
});

test('Aura starts at pull and full packets with no removal can reach fight end; zero stacks end coverage',()=>{
 let p=pack([[0,'applydebuff',1,20,11597],[10000,'applydebuffstack',1,20,11597,null,null,5],[30000,'removedebuffstack',1,20,11597,null,null,0]]);
 assert.equal(row(effects.model(p,fight),'armor').uptime.percent,50);
 p={...pack([]),initialAuras:[{actorID:20,abilityID:11597,sourceID:1}]};assert.equal(row(effects.model(p,fight),'armor').uptime.percent,100);
 assert.equal(row(effects.model(pack([[0,'applydebuff',1,20,11581]]),fight),'thunder').uptime.percent,100);
 assert.equal(row(effects.model(pack([]),{...fight,durationMs:0}),'thunder').uptime,null);
});

test('Repeated NPC instances are tracked independently; boss death closes only its own instance',()=>{
 const p=pack([[0,'applydebuff',1,20,11581,null,null,null,null,null,null,1],[10000,'applydebuff',1,20,11581,null,null,null,null,null,null,2],[20000,'death',1,20,null,null,null,null,null,null,null,1],[40000,'removedebuff',1,20,11581,null,null,null,null,null,null,2]]);
 const u=row(effects.model(p,fight),'thunder').uptime;assert.equal(u.activeMs,40000);assert.equal(u.exact,true);
});

test('Multiple boss targets retain separate uptime and a labelled average, including uncovered targets',()=>{
 const p=pack([[0,'applydebuff',1,20,11581],[60000,'removedebuff',1,20,11581],[10000,'damage',22,1,1,50]]);p.actors=[...p.actors,{id:22,name:'Boss2',type:'NPC',subType:'Boss'}];
 const a=effects.model(p,fight),r=row(a,'thunder');assert.equal(r.targets[0].uptime.percent,100);assert.equal(r.targets[1].uptime.percent,0);assert.equal(r.uptime.percent,50);assert.match(effects.html(a,fight),/среднее по целям/);
 globalThis.I18n={language:'en'};assert.match(effects.html(a,fight),/average across targets/);delete globalThis.I18n;
});

test('Real I SHO aura durations agree with manually summed intervals',()=>{
 const f=require('./fixtures/raid-effects.json'),a=effects.model(f.packet,f.fight);
 for(const [id,ms] of [['armor',93206],['demoralizing',51517],['thunder',60008],['elements',100229],['faerie',84619],['serpent',99361]]){const u=row(a,id).uptime;assert.equal(u.activeMs,ms);assert.equal(u.exact,true);assert.ok(u.percent<=100);}
 assert.equal(row(a,'thorns').targets[0].uptime.percent,0);assert.equal(row(a,'thorns').targets[1].uptime.percent,0);
});

test('Real Old Gloomlurker wipe retains distinct Thorns uptime for Anduin and Avan',()=>{
 const f=require('./fixtures/raid-effects-thorns.json'),r=row(effects.model(f.packet,f.fight),'thorns');
 assert.deepEqual(r.targets.map(t=>[t.name,t.uptime.activeMs,t.uptime.exact]),[['Anduin Lothare',125579,true],['Avan Ice',122479,true]]);
 const html=effects.html(effects.model(f.packet,f.fight),f.fight);assert.match(html,/Anduin Lothare<\/span><strong>70,2%/);assert.match(html,/Avan Ice<\/span><strong>68,5%/);
});
test('I SHO regression: real Ancient of Decay effects, five Sunder stacks, and single-Warlock choice',()=>{
 const f=require('./fixtures/raid-effects.json'),a=effects.model(f.packet,f.fight);for(const id of ['armor','demoralizing','thunder','elements','faerie','serpent'])assert.equal(row(a,id).status,'present');assert.equal(row(a,'armor').maxStacks,5);assert.equal(row(a,'thorns').status,'missing');assert.equal(row(a,'thorns').targets.length,2);assert.equal(row(a,'recklessness').status,'conditional');
});
