const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/guild-battle.js','utf8'),ctx);const Battle=ctx.GuildBattle;
const fight={id:2,reportCode:'abc',name:'Boss',durationMs:180000,kill:false,deathsComplete:true,players:[{actorID:1,name:'<Player>',specName:'Marksmanship',className:'Hunter',dps:1000,hps:0,itemLevel:60,parses:{Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:82}}},consumables:{status:'available',effects:[]}},{actorID:2,name:'Healer',specName:'Holy',className:'Priest',dps:10,hps:800,itemLevel:62},{actorID:3,name:'Missing',specName:'Protection',className:'Warrior',dps:null,hps:null,itemLevel:null}],deaths:[{actorID:1,timeMs:20000,status:'review'},{actorID:2,timeMs:160000,status:'wipe'}]};
test('Wipes show reported remaining boss health; kills and missing values do not invent a percentage',()=>{
 assert.match(Battle.remainingHealth({...fight,bossPercentage:23.45}),/23,5%/);assert.match(Battle.remainingHealth({...fight,bossPercentage:0}),/0%/);
 for(const bossPercentage of [undefined,null,-1,10001])assert.equal(Battle.remainingHealth({...fight,bossPercentage}),'');
 assert.equal(Battle.remainingHealth({...fight,kill:true,bossPercentage:15}),'');
 assert.match(Battle.render({...fight,bossPercentage:23.45},{code:'abc'}),/осталось 23,5% босса/);
});
test('Battle summaries retain missing chemistry and measurements rather than inventing zeros',()=>{
 const s=Battle.summary(fight);assert.equal(s.players,3);assert.equal(s.dps,1010);assert.equal(s.itemLevel,61);assert.equal(s.chemistry,1);assert.equal(s.early,1);
 assert.equal(Battle.summary({...fight,deathsComplete:false}).deaths,null);
 const html=Battle.render(fight,{code:'abc',title:'Report'});assert.match(html,/&lt;Player&gt;/);assert.ok(!html.includes('<Player>'));assert.match(html,/Нет данных/);assert.match(html,/82%/);
});
test('Battle sorting links original player indices and leaves unknown results last',()=>{
 assert.equal(Battle.sortedPlayers(fight,'hps')[0].index,1);assert.equal(Battle.sortedPlayers(fight,'dps','asc').at(-1).index,2);
});
test('Simultaneous group deaths collapse into one expandable episode',()=>{
 const groups=Battle.deathGroups({...fight,deaths:[{actorID:1,timeMs:10000,status:'group',abilityID:5},{actorID:2,timeMs:10020,status:'group',abilityID:5},{actorID:1,timeMs:40000,status:'review',abilityID:6}]});assert.equal(groups.length,2);assert.equal(groups[0].rows.length,2);
});

test('Flask coverage counts all eight two-hour buffs observed anywhere in the fight, not loaded chemistry or potion casts',()=>{
 const buffs=[17626,17627,17628,17629,1293740,1293741,1293742,1293743];
 const player=(name,effects,status='available')=>({name,consumables:{status,effects}});
 const active=spellID=>({spellID,observedBuff:true,activeAtStart:true});
 const players=buffs.map((id,i)=>player('Flask '+i,[active(id),active(id)]));
 players.push(player('Elixir',[active(17538)]),player('Drank later',[{...active(17626),activeAtStart:false,casts:1}]),player('Cast only',[{spellID:17626,casts:1}]),player('Unknown',[],'unavailable'));
 const f={...fight,players},s=Battle.summary(f);assert.equal(s.flasks,9);assert.equal(s.chemistry,11);assert.equal(s.flaskUnknown,1);assert.deepEqual([...s.flaskMissing],['Elixir','Cast only']);
 const html=Battle.render(f,{});assert.match(html,/Фласка · 2 ч/);assert.match(html,/>9\/12</);assert.match(html,/Нет данных: 1/);assert.ok(!html.includes('<span>Химия'));assert.doesNotMatch(html,/2ч фласка/);const consumables=Battle.fightConsumables(f);assert.doesNotMatch(consumables,/2ч фласка/);assert.match(consumables,/<th scope="col">На старте<\/th><th scope="col">В бою<\/th>/);assert.equal(Battle.sortedPlayers(f,'flask','asc')[0].name,'Elixir');assert.equal(Battle.sortedPlayers(f,'flask','desc')[0].name,'Flask 0');assert.equal(Battle.sortedPlayers(f,'flask','asc').at(-1).name,'Unknown');
});

test('Guild fight consumables show per-phase recommendations that link to the exact player fight',()=>{
 const env=vm.createContext({URLSearchParams});
 for(const file of ['raid-consumables.js','item-links.js','consumables-ui.js','guild-battle.js','guild-mechanic-view.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),env);
 const player={name:'Test Druid',server:'PvP',className:'Druid',specName:'Restoration',actorID:1,
  consumables:{status:'available',castsAvailable:true,classBuffsAtPull:[],effects:[
   {name:'Rumsey Rum Black Label',itemID:21151,spellID:25804,category:'alcohol',observedBuff:true,activeAtStart:true},
   {name:'Flask of Distilled Wisdom',itemID:13511,spellID:17627,category:'flask',observedBuff:true,activeAtStart:true},
   {name:'Superior Mana Potion',itemID:13443,spellID:17530,category:'potion',casts:2}
  ]}};
 const f={...fight,zoneID:3002,players:[player]};
 const review=env.ConsumeView.consumableReview(player,{zoneID:f.zoneID});
 const cells=[...env.GuildBattle.fightConsumables(f).matchAll(/<td>([^]*?)<\/td>/g)].map(m=>m[1]);
 assert.equal(cells.length,2);
 assert.match(cells[0],/item=13511[^]*item=21151|item=21151[^]*item=13511/);
 assert.match(cells[1],/item=13443[^]*×2/);
 for(const [i,phase] of ['prep','combat'].entries()){
  const missing=review.checks[phase].filter(entry=>!entry.used).length;
  assert.ok(missing>0);
  assert.ok(cells[i].includes('Пропущено</span> '+missing+' · <span>Более сильные варианты</span> 1'));
  assert.match(cells[i],/#\/guild\/players\/test%20druid\?[^\x22]*fight=abc%3A2[^\x22]*profileTab=history[^\x22]*focus=consumables/);
 }
 const noCasts={...player,consumables:{...player.consumables,castsAvailable:false,effects:[]}};
 const missingOnly=env.GuildBattle.fightConsumables({...f,players:[noCasts]});
 assert.equal((missingOnly.match(/focus=consumables/g)??[]).length,1);
 assert.match(missingOnly,/Пропущено<\/span> \d+<\/a>/);
 assert.doesNotMatch(missingOnly,/Более сильные варианты/);
 const noBuffCoverage={...noCasts,consumables:{...noCasts.consumables,buffsAvailable:false}};
 const alternativesOnly=env.GuildBattle.fightConsumables({...f,players:[{...noBuffCoverage,consumables:{...noBuffCoverage.consumables,effects:[player.consumables.effects[0]]}}]});
 assert.match(alternativesOnly,/focus=consumables"><span>Более сильные варианты<\/span> 1<\/a>/);
 assert.doesNotMatch(alternativesOnly,/Пропущено/);
 assert.doesNotMatch(env.GuildBattle.fightConsumables({...f,players:[noBuffCoverage]}),/battle-consume-review/);
});

test('Selected target totals sum each target once and preserve player links, while incomplete data stays unknown',()=>{
 const f={...fight,durationMs:100000,targetDamage:{status:'available',targets:[{id:10,name:'Fire Totem',players:[{actorID:1,total:100},{actorID:2,total:50}]},{id:11,name:'Frost Totem',players:[{actorID:2,total:200}]}]}};
 const rows=Battle.targetRows(f,[10,11,10]);assert.equal(rows[0].actorID,2);assert.equal(rows[0].damage,250);assert.equal(rows[0].targetDps,2.5);assert.equal(rows[0].index,1);
 assert.equal(Battle.targetRows(f,[10])[0].damage,100);assert.equal(Battle.targetRows(f,[])[0].damage,0);
 const html=Battle.targetPanel(f,[10]);assert.match(html,/Все тотемы/);assert.match(html,/data-damage-target="10" checked/);assert.ok(!html.includes('data-damage-target="11" checked'));
 assert.match(Battle.targetPanel(f,[]),/Выбери цели/);
 f.targetDamage.targets[1].players=undefined;assert.equal(Battle.targetRows(f,[11])[0].damage,null);assert.match(Battle.targetPanel(f,[11]),/загружаются/);
});
test('Mechanics show evidence, escaped participants, victims and a bounded timestamp link, including player filtering',()=>{
 const f={...fight,startTime:1000,endTime:181000,mechanicReview:{version:2,status:'available',guide:'https://example.com/guide',rules:[{name:'Roots',thresholdMs:3000}],dispels:[],episodes:[{timeMs:5000,endMs:11000,kind:'dispel',mechanic:'<Roots>',carrierActorID:1,dispellerID:2,delayMs:6000,thresholdMs:3000,endReason:'dispel',totalDamage:123,victims:[{actorID:1,damage:123,hits:2}]}]}};
 const html=Battle.mechanics(f);assert.match(html,/&lt;Roots&gt;/);assert.match(html,/&lt;Player&gt;/);assert.match(html,/Диспелил: Healer/);assert.match(html,/123/);assert.match(html,/#fight=2&amp;type=dispels&amp;start=3000&amp;end=15000/);assert.match(Battle.mechanics(f,3),/не найдено/);assert.ok(!Battle.mechanics(f,3).includes('&lt;Roots&gt;'));
 assert.equal(Battle.mechanicLink({...f,reportCode:'bad<script>'},f.mechanicReview.episodes[0]),'#');assert.match(Battle.mechanics({...f,mechanicReview:undefined}),/загружаются/);
});
test('Mandatory dispels show class-compatible candidates and outcomes without claiming every death was caused by failure',()=>{
 const e={kind:'dispel',timeMs:1000,endMs:13000,dispelOutcome:'missed-confirmed',dispelType:'curse',failureAbilityID:1289434,eligibleDispellers:[{actorID:1,className:'Mage',spells:['Remove Lesser Curse'],status:'alive-during-window',aliveMs:12000},{actorID:2,className:'Druid',spells:['Remove Curse'],status:'dead-entire-window',aliveMs:0}]};
 const html=Battle.dispelEvidence(fight,e);assert.match(html,/&lt;Player&gt;/);assert.match(html,/Remove Lesser Curse/);assert.match(html,/Был мёртв всё окно/);assert.match(html,/Контроль разума/);assert.match(html,/не назначает ответственного/);assert.match(Battle.mechanicLink({...fight,startTime:1000,endTime:181000},e),/type=debuffs/);
 const check={kind:'target-limit',actualTargets:2,allowedTargets:1,extraTargets:1,directDamage:400,bleedDamage:600};assert.match(Battle.targetLimitEvidence(check),/лишних целей: 1/);assert.match(Battle.targetLimitEvidence(check),/кровотечение: 600/);
});


test('Raid results weight rates by participation time, use kill Parses by role and preserve missing data',()=>{
 const record=value=>({version:6,timeframe:'Today',compare:'Parses',value});
 const a={...fight,id:1,durationMs:60000,kill:true,players:[{...fight.players[0],key:'one',dps:100,hps:0,parses:{Today:{dps:record(80)}}},{...fight.players[1],key:'two',hps:400,parses:{Today:{dps:record(99),hps:record(60)}}}]};
 const b={...fight,id:2,durationMs:180000,kill:false,players:[{...a.players[0],actorID:20,dps:200,parses:{Today:{dps:record(100)}}}],deaths:[{actorID:20,status:'review'}]};
 const m=Battle.raidModel([a,b,a]);assert.equal(m.fights.length,2);assert.equal(m.kills,1);const one=m.rows.find(p=>p.key==='one'),two=m.rows.find(p=>p.key==='two');assert.equal(one.damage,42000);assert.equal(one.dps,175);assert.equal(one.parse,80);assert.equal(one.deaths,2);assert.equal(one.early,2);assert.equal(two.parse,60);assert.equal(two.hps,400);assert.equal(two.attempts,1);
 const missing=Battle.raidModel([{...a,deathsComplete:false,players:[{...a.players[0],dps:null,hps:null,parses:null}]}]).rows[0];assert.equal(missing.damage,null);assert.equal(missing.dps,null);assert.equal(missing.parse,null);assert.equal(missing.deaths,null);
 const targetFallback=Battle.raidModel([{...a,players:[{...a.players[0],dps:null}],targetDamage:{status:'available',targets:[{players:[{actorID:1,total:1234}]}]}}]);assert.equal(targetFallback.damage,1234);assert.equal(targetFallback.rows[0].dps,1234/60);
 const html=Battle.raidSummary([a,b],{sort:'parse'});assert.match(html,/Результаты рейда/);assert.match(html,/Средний Parse %/);assert.match(html,/&lt;Player&gt;/);assert.match(html,/data-raid-performance-sort/);assert.ok(html.includes('#/guild/fights/abc/1'));
});


test('Raid results count completed dispels across each player’s fights and keep incomplete data unknown',async()=>{
 const a={...fight,id:6,timeline:{file:'timelines/abc-6.json'},players:fight.players.map((p,i)=>({...p,key:'player-'+i}))};
 const b={...a,id:7,timeline:{file:'timelines/abc-7.json'},players:[{...a.players[0],actorID:20}]};
 const packets=new Map([[6,{status:'available',events:[[10,'dispel',1,2],[20,'dispel',1,2],[30,'cast',1,2],[40,'steal',2,1]]}],
  [7,{status:'available',events:[[50,'dispel',20,3]]}]]);
 ctx.BattleTimeline={load:async f=>packets.get(f.id)};
 const cells=a.players.map(p=>({dataset:{raidDispels:p.key},parentElement:p.key}));
 const rendered=[];
 const root={querySelectorAll:()=>cells,tBodies:[{append:(...rows)=>rendered.push(rows)}]};
 assert.match(Battle.raidSummary([a,b]),/<button data-raid-performance-sort="dispels">Диспелы<\/button>/);
 assert.match(Battle.render(a,{}),/data-raid-dispels="player-0"/);
 await Battle.mountDispels(root,[a,b],'asc');assert.deepEqual(cells.map(cell=>cell.textContent),['3','0','0']);
 assert.deepEqual(rendered.at(-1),['player-1','player-2','player-0']);
 const incomplete={...b,id:8,timeline:{file:'timelines/abc-8.json'}};
 packets.set(8,{status:'partial',events:[[50,'dispel',20,3]]});
 await Battle.mountDispels(root,[a,incomplete],'desc');assert.deepEqual(cells.map(cell=>cell.textContent),['—','0','0']);
 assert.deepEqual(rendered.at(-1),['player-1','player-2','player-0']);
});

test('Raid chemistry preserves pull effects and sums casts across fights without hiding unknown coverage',()=>{
 const effects=[{spellID:17626,name:'Flask',observedBuff:true,activeAtStart:true,casts:0},{spellID:123,name:'Potion',casts:2}];
 const a={...fight,id:1,players:[{...fight.players[0],key:'one',consumables:{status:'available',effects}}]},b={...a,id:2,players:[{...a.players[0],consumables:{status:'available',effects:[{spellID:123,name:'Potion',casts:3}]}}]},c={...a,id:3,players:[{...a.players[0],consumables:null}]};
 const p=Battle.raidModel([a,b,c]).rows[0];assert.equal(p.chemistryCount,2);assert.equal(p.flaskCount,1);assert.equal(p.consumables.effects.find(e=>e.spellID===123).casts,5);assert.equal(p.consumables.effects.find(e=>e.spellID===17626).activeAtStart,true);const html=Battle.raidSummary([a,b,c]);assert.doesNotMatch(html,/2ч фласка|На старте|В бою|×5/);
});

test('Opening an attempt from the summary retains the common scope and collapsed panels',()=>{
 const html=Battle.raidSummary([fight],{lockout:'2026-12-16',fightParams:{raid:'3003',boss:'Boss',result:'wipe',panels:'results,timeline',performanceSort:'parse'}}),href=html.match(/href="([^"]+)">Открыть бой →/)?.[1].replace(/&amp;/g,'&');assert.ok(href.startsWith('#/guild/fights/abc/2?'));const params=new URLSearchParams(href.split('?')[1]);for(const [key,value]of Object.entries({lockout:'2026-12-16',raid:'3003',boss:'Boss',result:'wipe',panels:'results,timeline',performanceSort:'parse'}))assert.equal(params.get(key),value);
});
