const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const timeline=fs.readFileSync(__dirname+'/battle-timeline.js','utf8'),source=fs.readFileSync(__dirname+'/player-actions.js','utf8');
function context(extra={}){const ctx=vm.createContext(extra);vm.runInContext(timeline,ctx);vm.runInContext(source,ctx);return ctx;}
const P=context().PlayerActions;
const event=(time,type,ability,hitType=1,amount=10,target=9,tick=null)=>[time,type,1,target,ability,amount,null,null,tick,hitType];
test('Melee attempts use attack outcomes once, with exact hit/dodge/parry/miss percentages',()=>{
 const events=[];for(let i=0;i<90;i++){events.push(event(i,'cast',1));events.push(event(i,'damage',1,i<63?1:7,i<63?10:0));}events.push([100,'damage',2,9,1,100,null,null,null,2]);
 const rows=P.summarize({events},1),r=rows[0];assert.equal(rows.length,1);assert.equal(r.casts,90);assert.equal(r.attacks,90);assert.equal(r.landed,63);assert.equal(r.dodge,27);assert.equal(100*r.landed/r.attacks,70);assert.equal(100*r.dodge/r.attacks,30);assert.equal(r.damage,630);
});
test('AoE, healing ticks, passive effects and utility outcomes never inflate the number of uses',()=>{
 const events=[event(0,'begincast',20),event(10,'cast',20),event(10,'heal',20),event(10,'heal',20,2),event(20,'heal',20,1,10,9,1),event(30,'heal',20,1,10,9,1),event(40,'damage',30,1,20,9,1),event(50,'cast',40),event(50,'dispel',40)];
 const rows=P.summarize({events},1),heal=rows.find(r=>r.abilityID===20),passive=rows.find(r=>r.abilityID===30),utility=rows.find(r=>r.abilityID===40);assert.equal(heal.casts,1);assert.equal(heal.heals,4);assert.equal(heal.healTicks,2);assert.equal(heal.healing,40);assert.equal(heal.attacks,0);assert.equal(passive.casts,0);assert.equal(passive.ticks,1);assert.equal(passive.attacks,0);assert.equal(utility.casts,1);assert.equal(utility.dispels,1);
});
test('Known WCL outcomes distinguish avoidance, partial mitigation and zero-damage hits',()=>{
 const events=[0,1,2,3,4,5,6,7,8,10,14,16,17,99].map((hit,i)=>event(i,'damage',10,hit,0));events.push([...event(20,'miss',10,null,0),null,null,'DODGE']);
 const r=P.summarize({events},1)[0];assert.equal(r.attacks,15);assert.equal(r.landed,8);assert.equal(r.crit,3);assert.equal(r.miss,1);assert.equal(r.dodge,2);assert.equal(r.parry,1);assert.equal(r.immune,1);assert.equal(r.resist,1);assert.equal(r.block,2);assert.equal(r.absorb,1);assert.equal(r.glancing,1);assert.equal(r.unknown,1);assert.equal(r.damage,0);
});
test('Player selection, sorting and search survive pending routes, reloads and stay fight-specific',async()=>{
 const packet={version:1,reportCode:'abc',fightID:1,endTime:1000,events:[event(100,'cast',10),event(101,'damage',10)]},ctx=context({fetch:async()=>({ok:true,json:async()=>packet})}),P=ctx.PlayerActions,f={key:'abc:1',reportCode:'abc',id:1,endTime:1000,players:[{actorID:1,name:'<Player>'}],timeline:{file:'timelines/abc-1.json'}},r={masterData:{abilities:[{gameID:10,name:'<Spell>'}],actors:[{id:9,name:'Boss'}]}};
 P.restore(f.key,{actionPlayer:'1',actionSearch:'Spell',actionSort:'damage',actionDirection:'asc'});assert.equal(P.capture(f.key).actionPlayer,'1');const root={isConnected:true,innerHTML:'',querySelector:()=>null};P.mount(root,f,r);await new Promise(resolve=>setImmediate(resolve));assert.match(root.innerHTML,/&lt;Spell&gt;/);assert.match(root.innerHTML,/&lt;Player&gt;/);assert.match(root.innerHTML,/data-pa-ability="10"/);assert.equal(P.capture(f.key).actionPlayer,1);assert.equal(P.capture(f.key).actionDirection,'asc');assert.equal(P.capture('abc:2').actionPlayer,undefined);
 root.onchange({target:{hasAttribute:()=>true,value:''}});assert.equal(P.capture(f.key).actionPlayer,undefined);assert.match(root.innerHTML,/Выбери игрока, чтобы/);
});

test('Effect uptime unions overlapping targets, refreshes do not restart a known aura, and other casters stay separate',()=>{
 const aura=(t,type,source,target,ability=50)=>[t,type,source,target,ability];
 const packet={status:'available',durationMs:10000,events:[aura(1000,'applydebuff',1,9),aura(2000,'applydebuff',2,9),aura(3000,'refreshdebuff',1,9),aura(4000,'applydebuff',1,10),aura(5000,'removedebuff',1,9),aura(7000,'removedebuff',2,9),aura(8000,'removedebuff',1,10)]};const r=P.summarize(packet,1).find(r=>r.abilityID===50);assert.equal(r.uptimeMs,7000);assert.equal(r.uptime,70);assert.equal(r.casts,0);
});
test('Initial owned effects, missing starts, incomplete pages and ambiguous removals never invent full uptime',()=>{
 let packet={status:'available',durationMs:10000,initialAuras:[{actorID:1,sourceID:1,abilityID:60}],events:[[4000,'removebuff',1,1,60]]};assert.equal(P.uptimes(packet,1,10000).get(60).uptime,40);
 packet={status:'available',events:[[2000,'refreshdebuff',1,9,50],[6000,'removedebuff',1,9,50]]};assert.equal(P.uptimes(packet,1,10000).get(50).uptime,null);
 packet={status:'partial',events:[[1000,'applydebuff',1,9,50],[6000,'removedebuff',1,9,50]]};assert.equal(P.uptimes(packet,1,10000).get(50).uptime,null);
 packet={status:'available',events:[[1000,'applydebuff',1,9,50],[2000,'applydebuff',2,9,50],[6000,'removedebuff',3,9,50]]};assert.equal(P.uptimes(packet,1,10000).get(50).uptime,null);
});
test('Known cast duration is separate from effect uptime; unfinished casts do not acquire a guessed end',()=>{
 const packet={status:'available',durationMs:10000,events:[event(1000,'begincast',20),event(3000,'cast',20),event(4000,'begincast',30)]},rows=P.summarize(packet,1),cast=rows.find(r=>r.abilityID===20),unfinished=rows.find(r=>r.abilityID===30);assert.equal(cast.castMs,2000);assert.equal(cast.uptime,null);assert.equal(unfinished.castMs,null);assert.equal(cast.casts,1);
});
test('Periodic damage and healing contribute hits and crits without inflating casts or direct attack counts',()=>{
 const packet={events:[event(0,'cast',20),event(100,'damage',20,2,30,9,1),event(200,'damage',20,1,20,9,1),event(300,'damage',20,0,0),event(400,'heal',30,2,40,1,1)]},rows=P.summarize(packet,1),damage=rows.find(r=>r.abilityID===20),heal=rows.find(r=>r.abilityID===30);assert.equal(damage.casts,1);assert.equal(damage.hits,2);assert.equal(damage.crits,1);assert.equal(damage.misses,1);assert.equal(damage.attacks,1);assert.equal(damage.results,3);assert.equal(heal.hits,1);assert.equal(heal.crits,1);assert.equal(heal.casts,0);
});
