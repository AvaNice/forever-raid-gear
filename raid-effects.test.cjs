const test=require('node:test'),assert=require('node:assert/strict');const effects=require('./raid-effects.js');
const players=[{actorID:1,name:'Tank',className:'Warrior',specName:'Protection'},{actorID:2,name:'Rogue',className:'Rogue',specName:'Combat'},{actorID:3,name:'Druid',className:'Druid',specName:'Restoration'},{actorID:4,name:'Warlock',className:'Warlock',specName:'Affliction'},{actorID:5,name:'Hunter',className:'Hunter',specName:'Marksmanship'},{actorID:6,name:'Tank2',className:'Paladin',specName:'Protection'}];
const fight={id:1,reportCode:'TestReport',durationMs:60000,endTime:60000,name:'Boss',players},actors=[...players.map(p=>({id:p.actorID,name:p.name,type:'Player',subType:p.className})),{id:20,name:'Boss',type:'NPC',subType:'Boss'},{id:21,name:'Add',type:'NPC'}],pack=events=>({status:'available',actors,events:[[0,'damage',20,1,1,100],...events]}),row=(a,id)=>a.rows.find(r=>r.id===id);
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
test('Effect UI has real icons, accessible statuses, escaped data and no fabricated uptime',()=>{
 const f={...fight,players:players.map(p=>({...p,name:'<x>'}))},html=effects.html(effects.model(pack([]),f),f);assert.match(html,/images\/wow\/icons\/large/);assert.match(html,/Не замечен/);assert.match(html,/&lt;x&gt;/);assert.doesNotMatch(html,/<x>|100%/);assert.match(html,/это не аптайм/);
 globalThis.I18n={language:'en'};assert.match(effects.html(effects.model(pack([]),fight),fight),/Raid effects|Not observed/);delete globalThis.I18n;
});
test('I SHO regression: real Ancient of Decay effects, five Sunder stacks, and single-Warlock choice',()=>{
 const f=require('./fixtures/raid-effects.json'),a=effects.model(f.packet,f.fight);for(const id of ['armor','demoralizing','thunder','elements','faerie','serpent'])assert.equal(row(a,id).status,'present');assert.equal(row(a,'armor').maxStacks,5);assert.equal(row(a,'thorns').status,'missing');assert.equal(row(a,'thorns').targets.length,2);assert.equal(row(a,'recklessness').status,'conditional');
});
