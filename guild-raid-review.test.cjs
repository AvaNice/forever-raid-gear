const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx=vm.createContext({GuildBattle:{mechanicLink:()=> 'https://forever.warcraftlogs.com/reports/abc#fight=1'}});vm.runInContext(fs.readFileSync(__dirname+'/guild-raid-review.js','utf8'),ctx);const View=ctx.GuildRaidReview;
const episode=(extra={})=>({kind:'damage',ruleID:'damage:Fire',mechanic:'Fire',timeMs:1000,context:null,damageEventIDs:[0],victims:[{actorID:2,damage:100}],...extra});
const fight=(extra={})=>({reportCode:'abc',id:1,startTime:1000,endTime:61000,name:'Boss',players:[{actorID:1,key:'a',name:'A'},{actorID:2,key:'b',name:'<B>'},{actorID:3,key:'c',name:'C'}],mechanicReview:{version:2,analysisVersion:3,status:'available',rules:[{name:'Fire'}],damageEvents:[{id:0,actorID:2,amount:100},{id:1,actorID:3,amount:200}],episodes:[episode()]},...extra});
test('Raid damage counts a hit once across overlapping rules but preserves distinct identical hits',()=>{
 const f=fight();f.mechanicReview.damageEvents.push({id:2,actorID:2,amount:100});f.mechanicReview.episodes=[episode({damageEventIDs:[0,2]}),episode({kind:'spill',confidence:'source',carrierActorID:1,ruleID:'carry:Fire',damageEventIDs:[0,2]})];
 const s=View.aggregate([f,f]);assert.equal(s.damage,200);assert.equal(s.fights,1);assert.equal(s.players.find(p=>p.key==='a').sourceDamage,200);assert.equal(s.players.find(p=>p.key==='b').damage,200);
});
test('Ambiguous carriers are review candidates, not attributed offenders; collateral victims are not blamed for a carry',()=>{
 const f=fight();f.mechanicReview.episodes=[episode({kind:'spill',confidence:'unattributed',candidates:[1,3],carrierActorID:null})];
 const s=View.aggregate([f]);assert.equal(s.ambiguousDamage,100);for(const p of s.players){assert.equal(p.affected,0);assert.equal(p.sourceDamage,0);}assert.equal(s.players.find(p=>p.key==='a').uncertain,1);assert.equal(s.players.find(p=>p.key==='b').uncertain,0);
});
test('Frequency uses analyzed participations, groups repeated ticks, and separates delayed effects from dispeller responsibility',()=>{
 const a=fight(),b=fight({id:2}),c=fight({id:3,mechanicReview:undefined});b.mechanicReview={...b.mechanicReview,episodes:[]};a.mechanicReview.episodes=[episode(),episode({timeMs:3000}),episode({kind:'dispel',carrierActorID:3,dispellerID:1,ruleID:'dispel:Root',damageEventIDs:[]})];
 const s=View.aggregate([a,b,c]),hit=s.players.find(p=>p.key==='b');assert.equal(hit.affected,1);assert.equal(hit.attempts,2);assert.equal(hit.frequency,50);assert.equal(hit.hits,1);assert.equal(hit.cases.length,1);assert.equal(hit.cases[0].count,2);assert.equal(s.pending,1);assert.equal(s.players.find(p=>p.key==='a').delays,0);assert.equal(s.players.find(p=>p.key==='c').delays,1);
});
test('Late wipe and raid-loss hits remain separate and do not enter player comparisons',()=>{
 const f=fight();f.mechanicReview.episodes=[episode({context:'raid-loss'}),episode({context:'wipe-end',damageEventIDs:[1],victims:[{actorID:3,damage:200}]})];
 const s=View.aggregate([f]);assert.equal(s.damage,0);assert.equal(s.contextDamage,300);assert.ok(s.players.every(p=>p.affected===0&&p.damage===0));
});
test('Boss breakdown uses stable player identities, keeps attempts separate, and omits unconfigured encounters from rates',()=>{
 const a=fight(),b=fight({id:2,name:'Other',players:[{actorID:2,key:'a',name:'A'}]}),c=fight({id:3});c.mechanicReview={...c.mechanicReview,rules:[],episodes:[]};
 const s=View.aggregate([a,b,c]),p=s.players.find(p=>p.key==='a');assert.equal(p.attempts,2);assert.equal(p.bosses.length,2);assert.equal(p.damage,100);assert.equal(s.unscored,1);assert.equal(s.bosses.length,2);
});
test('Summary escapes public names and mechanics, links cases to fights, and sorts without mutating data',()=>{
 const f=fight();f.mechanicReview.episodes[0].mechanic='<Fire>';const html=View.render([f]);assert.match(html,/&lt;B&gt;/);assert.match(html,/&lt;Fire&gt;/);assert.ok(!html.includes('<Fire>'));assert.match(html,/#\/guild\/fights\/abc\/1/);assert.match(html,/Лог с таймкодом/);assert.match(html,/100/);const s=View.aggregate([f]),copy=s.players.map(p=>p.name);assert.equal(View.sorted(s.players,'damage')[0].name,'<B>');assert.deepEqual(s.players.map(p=>p.name),copy);
});
test('Spacing involvement stays separate from fault attribution and never adds its damage twice',()=>{
 const f=fight();f.mechanicReview.analysisVersion=4;f.mechanicReview.episodes=[episode({kind:'spill',confidence:'time-linked',carrierActorID:1,candidates:[1],spacing:{mode:'splash',yards:10}})];
 const s=View.aggregate([f]);assert.equal(s.damage,100);assert.equal(s.spacingDamage,100);assert.equal(s.spacingEpisodes.length,1);assert.equal(s.players.find(p=>p.key==='a').spacing,1);assert.equal(s.players.find(p=>p.key==='b').spacing,1);assert.ok(s.players.every(p=>p.sourceDamage===0&&p.affected===0));const html=View.render([f],'spacing');assert.match(html,/data-raid-review-sort="spacing"/);assert.ok(!html.includes('class="spacing-count"'));assert.ok(!html.includes('class="raid-review-order"'));assert.match(html,/Радиус эффекта по гайду: 10/);assert.match(html,/не доказывают/);
});
test('Mechanic selection restricts fights, denominators, episodes and application checks without changing cached reports',()=>{
 const a=fight(),b=fight({id:2}),other=fight({id:3,name:'Other'});a.mechanicReview.rules=[{id:'damage:Fire',name:'Fire'},{id:'other',name:'Other'}];a.mechanicReview.episodes.push(episode({ruleID:'other',damageEventIDs:[1],victims:[{actorID:3,damage:200}]}));a.mechanicReview.targetChecks=[{ruleID:'other'}];b.mechanicReview.rules=[{id:'other',name:'Other'}];other.mechanicReview.rules=[{id:'damage:Fire',name:'Fire'}];
 const raw=[a,b,other],options=View.choices(raw);assert.equal(options.length,3);const selected=View.selectMechanic(raw,JSON.stringify(['Boss','damage:Fire']));assert.equal(selected.length,1);assert.equal(selected[0].mechanicReview.episodes.length,1);assert.equal(selected[0].mechanicReview.targetChecks.length,0);assert.equal(View.aggregate(selected).damage,100);assert.equal(a.mechanicReview.episodes.length,2);assert.equal(View.selectMechanic(raw,''),raw);assert.equal(View.selectMechanic(raw,'invalid'),raw);
});
test('One named mechanic combines dispel and positioning checks without duplicate selector labels',()=>{
 const f=fight();f.mechanicReview.rules=[{id:'dispel:Mark',name:'Mark'},{id:'carry:Mark',name:'Mark'}];f.mechanicReview.episodes=[episode({ruleID:'dispel:Mark'}),episode({ruleID:'carry:Mark'})];assert.equal(View.choices([f]).length,1);const selected=View.selectMechanic([f],JSON.stringify(['Boss','Mark']));assert.equal(selected[0].mechanicReview.rules.length,2);assert.equal(selected[0].mechanicReview.episodes.length,2);
});
