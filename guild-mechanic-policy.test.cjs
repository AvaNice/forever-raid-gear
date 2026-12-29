const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Policy=require('./guild-mechanic-policy.js');
const players=[{actorID:1,key:'war',name:'Warrior tank',className:'Warrior',specName:'Protection'},{actorID:2,key:'pal',name:'Paladin tank',className:'Paladin',specName:'Protection'},{actorID:3,key:'dd',name:'Damage',className:'Hunter',specName:'Marksmanship'},{actorID:4,key:'heal',name:'Healer',className:'Druid',specName:'Restoration'},{actorID:5,key:'unknown',name:'Unknown'}];
const chain=(ids,timeMs=1000)=>({kind:'damage',ruleID:'damage:Chain Lightning',mechanic:'Chain Lightning',timeMs,victims:ids.map(actorID=>({actorID,damage:100,hits:1})),damageEventIDs:ids.map(actorID=>actorID-1),totalDamage:ids.length*100});
const fight=episodes=>({reportCode:'abc',id:1,name:'The Wild King',players,date:100000,startTime:1000,endTime:61000,durationMs:60000,kill:true,deaths:[],mechanicReview:{version:2,dataVersion:2,analysisVersion:6,status:'available',rules:[{id:'damage:Chain Lightning',name:'Chain Lightning'}],damageEvents:players.map(p=>({id:p.actorID-1,actorID:p.actorID,amount:100})),dispels:[],episodes}});

test('Wild King allows one tank and two tanks, but retains a non-tank even as the only target',()=>{
 const f=fight([chain([1]),chain([1,2],10000),chain([1,3],20000),chain([3],30000),chain([1,2,4],40000)]),before=JSON.stringify(f);
 const r=Policy.review(f);assert.deepEqual(r.episodes.map(e=>e.timeMs),[20000,30000,40000]);assert.ok(r.episodes.every(e=>e.roleAssessment.status==='non-tank-hit'));assert.equal(JSON.stringify(f),before);assert.equal(r.damageEvents,f.mechanicReview.damageEvents);assert.equal(Policy.review({...f,mechanicReview:r}).note,r.note);
});

test('Roles are taken from this fight, with explicit tank roles and Guardian supported; unknowns are not guessed',()=>{
 assert.equal(Policy.role({className:'Druid',specName:'Guardian'}),'tank');assert.equal(Policy.role({className:'Druid',specName:'Feral'}),'non-tank');assert.equal(Policy.role({role:'Tank',className:'Warrior',specName:'Fury'}),'tank');assert.equal(Policy.role({className:'Warrior'}),null);
 const f=fight([chain([1,5]),chain([1,99])]);assert.equal(Policy.review(f).episodes.length,2);assert.ok(Policy.review(f).episodes.every(e=>e.roleAssessment.status==='roles-unknown'));
 const updated={...f,players:players.map(p=>p.actorID===1?{...p,specName:'Fury'}:p)};assert.equal(Policy.assess(updated,chain([1])).status,'non-tank-hit');
});

test('Other bosses, Chain Lightning on Elder Tangleclaw, and other Wild King mechanics are unchanged',()=>{
 const f=fight([chain([1,2]),{...chain([1]),ruleID:'damage:Assimilation',mechanic:'Assimilation'}]);assert.equal(Policy.review(f).episodes.length,1);const other={...f,name:'Elder Tangleclaw'};assert.equal(Policy.review(other),other.mechanicReview);assert.equal(Policy.review({name:'The Wild King'}),undefined);
});

test('Old cached episodes are filtered consistently in player, raid and individual-fight views',()=>{
 const ctx=vm.createContext({URLSearchParams});for(const file of ['guild-mechanic-policy.js','guild-battle.js','guild-raid-review.js','guild-lockouts.js','guild-mechanic-view.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),ctx);
 const normal=fight([chain([1]),chain([1,2],10000)]),mixed=fight([chain([1,3],20000)]);
 assert.equal(ctx.GuildMechanicView.playerModel([normal],'war').involved,0);assert.equal(ctx.GuildRaidReview.aggregate([normal]).damage,0);assert.equal(ctx.GuildRaidReview.aggregate([normal]).spacingEpisodes.length,0);assert.doesNotMatch(ctx.GuildBattle.mechanics(normal),/class="mechanic-episode /);assert.doesNotMatch(ctx.GuildMechanicView.overview([normal]),/Для разбора: 2/);
 assert.equal(ctx.GuildMechanicView.playerModel([mixed],'dd').involved,1);assert.equal(ctx.GuildRaidReview.aggregate([mixed]).damage,200);assert.match(ctx.GuildBattle.mechanics(mixed),/class="mechanic-episode /);assert.match(ctx.GuildMechanicView.overview([mixed]),/Для разбора: 1/);
 assert.equal(normal.mechanicReview.episodes.length,2);
});

test('Real I SHO Wild King attempt 64 excludes four tank-only chains and keeps six mixed applications',()=>{
 const {fight:f}=require('./fixtures/wild-king-chain.json'),r=Policy.review(f);assert.equal(f.mechanicReview.episodes.length,10);assert.equal(r.episodes.length,6);assert.ok(r.episodes.every(e=>e.roleAssessment.status==='non-tank-hit'));
 const normal=f.mechanicReview.episodes.filter(e=>Policy.assess(f,e).status==='allowed');assert.equal(normal.length,4);assert.ok(normal.every(e=>e.victims.every(v=>Policy.role(f.players.find(p=>p.actorID===v.actorID))==='tank')));
});
