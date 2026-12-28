const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx=vm.createContext({URLSearchParams});for(const file of ['guild-battle.js','guild-raid-review.js','guild-lockouts.js','guild-mechanic-view.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),ctx);const View=ctx.GuildMechanicView;
const key=(boss,name)=>JSON.stringify([boss,name]),fanKey=key('Sonya Darkhallow','Fan of Knives'),curseKey=key('Kathris the Haunted','Tortured Mind');
const p=(actorID=1,key='one')=>({actorID,key,name:key==='one'?'<Player>':'Other',server:'PvP',className:'Mage'});
const fan=(timeMs=1000,extra={})=>({ruleID:'targets:Fan of Knives',mechanic:'Fan of Knives',kind:'target-limit',timeMs,endMs:timeMs+15000,allowedTargets:1,actualTargets:2,extraTargets:1,totalDamage:300,directDamage:100,bleedDamage:200,damageEventIDs:[0,1],victims:[{actorID:1,damage:100,directDamage:40,bleedDamage:60},{actorID:2,damage:200,directDamage:60,bleedDamage:140}],...extra});
const curse=(extra={})=>({ruleID:'dispel:Tortured Mind',mechanic:'Tortured Mind',kind:'dispel',timeMs:1000,endMs:13000,delayMs:12000,thresholdMs:8000,deadlineMs:12000,required:true,dispelType:'curse',carrierActorID:1,dispelOutcome:'missed-confirmed',endReason:'removed',failureAbilityID:1289434,totalDamage:100,damageEventIDs:[0],victims:[{actorID:1,damage:100}],eligibleDispellers:[{actorID:2,className:'Mage',spells:['Remove Lesser Curse'],status:'alive-during-window'}],...extra});
function fight(name='Sonya Darkhallow',extra={}){return {name,reportCode:'abc',id:13,key:'abc:13',date:100000,startTime:1000,endTime:61000,durationMs:60000,kill:false,players:[p(),p(2,'two')],deaths:[],mechanicReview:{version:2,dataVersion:3,analysisVersion:5,status:'available',rules:[{id:'targets:Fan of Knives',name:'Fan of Knives'}],episodes:[fan()],targetChecks:[fan(),fan(20000,{actualTargets:1,extraTargets:0})],dispels:[],damageEvents:[{id:0,actorID:1,amount:100},{id:1,actorID:2,amount:200}]},...extra};}
test('Fan view shows rule, only problematic applications by default, separate damage and expandable details',()=>{
 const f=fight(),m=View.model([f],fanKey);assert.equal(m.scored.length,2);assert.equal(m.problems.length,1);assert.equal(m.visible.length,1);assert.equal(m.extraTargets,1);assert.equal(m.problemDamage,300);
 const html=View.render([f],fanKey);assert.match(html,/Одно применение/);assert.match(html,/data-mechanic-case=/);assert.equal((html.match(/data-mechanic-case=/g)??[]).length,1);assert.match(html,/&lt;Player&gt;/);assert.match(html,/Кровотечение/);assert.ok(!html.includes('raid-review-header'));assert.ok(!html.includes('Урон группе: источник'));
 assert.equal(View.model([f],fanKey,{showAll:true}).visible.length,2);
});
test('Wipe endings and raid loss are excluded unless explicitly included, including KPI denominators',()=>{
 const f=fight();f.mechanicReview.targetChecks.push(fan(40000,{context:'wipe-end'}));let m=View.model([f],fanKey);assert.equal(m.scored.length,2);assert.equal(m.contextual.length,1);assert.equal(m.problemDamage,300);m=View.model([f],fanKey,{includeContext:true});assert.equal(m.problems.length,2);assert.equal(m.problemDamage,600);
});
test('Dispel view distinguishes confirmed failure, long effect, normal removal and incomplete result',()=>{
 const f=fight('Kathris the Haunted');f.mechanicReview.dispels=[curse(),curse({timeMs:20000,delayMs:9000,dispelOutcome:'dispelled',failureAbilityID:null}),curse({timeMs:35000,delayMs:2000,dispelOutcome:'dispelled',failureAbilityID:null}),curse({timeMs:50000,delayMs:10000,dispelOutcome:'incomplete',endReason:'fight-end',failureAbilityID:null})];
 const m=View.model([f],curseKey);assert.equal(m.confirmed,1);assert.equal(m.review,1);assert.equal(m.visible.length,2);assert.equal(View.model([f],curseKey,{showAll:true}).visible.length,4);const html=View.render([f],curseKey);assert.match(html,/12 секунд/);assert.match(html,/Пропуск подтверждён/);assert.match(html,/dispel-candidates" open/);assert.match(html,/Remove Lesser Curse/);assert.ok(!html.includes('Проблемных эпизодов нет'));
});
test('Pending data and duplicate fight entries do not inflate coverage or falsely report success',()=>{
 const f=fight(),pending=fight('Sonya Darkhallow',{id:14,mechanicReview:{version:2,dataVersion:2,status:'available'}});const m=View.model([f,f,pending],fanKey);assert.equal(m.fights,2);assert.equal(m.pending,1);assert.equal(m.entries.length,2);assert.match(View.render([pending],fanKey),/Ожидаем события/);assert.equal(View.definition(key('Other','Fan of Knives')),null);assert.equal(View.definition('bad'),null);
});
test('Deep links preserve selected mechanic, exact application and wipe context without executable paths',()=>{
 const f=fight(),e=fan(1000,{context:'raid-loss'}),url=View.mechanicURL(f,e);assert.match(url,/#\/guild\/fights\/abc\?/);const params=new URLSearchParams(url.split('?')[1]);assert.equal(params.get('mechanic'),fanKey);assert.equal(params.get('case'),View.caseKey(f,e));assert.equal(params.get('context'),'1');const html=View.render([f],fanKey,{openCase:View.caseKey(f,f.mechanicReview.targetChecks[0])});assert.match(html,/data-mechanic-case="[^\n]*?" open/);assert.match(View.playerURL(f,p()),/guild\/players\/%3Cplayer%3E/);
});
test('Player summary maps stable identities across report actor IDs and does not blame eligible dispellers',()=>{
 const a=fight(),b=fight('Kathris the Haunted',{reportCode:'def',id:18,players:[p(21),p(22,'two')]}),c=fight('Sonya Darkhallow',{reportCode:'ghi',id:15});b.mechanicReview={...b.mechanicReview,episodes:[curse({carrierActorID:21,eligibleDispellers:[{actorID:22}],damageEventIDs:[0]})],damageEvents:[{id:0,actorID:21,amount:100}]};c.mechanicReview={...c.mechanicReview,episodes:[fan(1000,{context:'raid-loss'})]};a.deaths=[{actorID:1,timeMs:20000,status:'review'}];
 const m=View.playerModel([a,a,b,c],'one');assert.equal(m.checked,3);assert.equal(m.involved,2);assert.equal(m.affectedFights,2);assert.equal(m.damage,200);assert.equal(m.missed,1);assert.equal(m.early,1);const other=View.playerModel([b],'two');assert.equal(other.involved,0);assert.equal(other.missed,0);
 const html=View.playerSummary([a,b],'one',a.date);assert.doesNotMatch(html,/<h3>/);assert.match(html,/Бои с механиками для разбора/);assert.doesNotMatch(html,/Пропущенные эффекты на игроке|Получено урона механик/);assert.match(html,/>Разбор<\/a>/);assert.match(html,/не назначает виновного/);
});
test('What to Improve includes the current and previous lockouts and links to each fight week',()=>{
 const now=Date.parse('2026-12-27T12:00:00Z'),start=Date.parse('2026-12-16T04:00:00Z'),reset=Date.parse('2026-12-23T04:00:00Z'),end=Date.parse('2026-12-30T04:00:00Z');
 const fights=[fight(undefined,{id:11,date:start-1}),fight(undefined,{id:12,date:start}),fight(undefined,{id:13,date:reset}),fight(undefined,{id:14,date:end})];
 const html=View.playerSummary(fights,'one',now);
 assert.match(html,/Данные за два последних КД: текущее и предыдущее/);
 assert.match(html,/Проверено боёв: 2/);
 assert.match(html,/lockout=2026-12-16/);
 assert.match(html,/lockout=2026-12-23/);
 const links=[...html.matchAll(/href="([^\"]+)">Разбор<\/a>/g)].map(match=>match[1].replaceAll('&amp;','&'));
 assert.equal(links.length,2);
 for(const [index,link] of links.entries()){
  assert.match(link,/#\/guild\/players\/%3Cplayer%3E\?/);
  const params=new URLSearchParams(link.split('?')[1]);
  assert.equal(params.get('profileTab'),'history');
  assert.equal(params.get('fight'),'abc:'+(index+12));
  assert.equal(params.get('lockout'),index===0?'2026-12-16':'2026-12-23');
 }
 assert.doesNotMatch(html,/lockout=2026-12-(09|30)/);
});
test('Player damage is deduplicated across overlapping rules while source and possible carrier remain distinct roles',()=>{
 const f=fight();f.mechanicReview.episodes=[fan(),fan(2000,{ruleID:'other',mechanic:'Other'}),{...fan(3000),kind:'spill',confidence:'source',carrierActorID:1,victims:[{actorID:2,damage:200}],damageEventIDs:[1]}];const m=View.playerModel([f],'one');assert.equal(m.damage,100);assert.equal(m.affectedFights,1);assert.ok(m.groups.some(g=>g.cases.some(c=>c.role==='Источник побочного урона')));
});
test('Overview offers mechanic cards rather than an unrelated player ranking',()=>{
 const f=fight(),html=View.overview([f]);assert.match(html,/Что разобрать в рейде/);assert.match(html,/data-review-mechanic=/);assert.match(html,/Для разбора: 1/);assert.ok(!html.includes('raid-review-header'));assert.equal(f.mechanicReview.episodes.length,1);
});
