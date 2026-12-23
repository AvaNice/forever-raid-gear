const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/guild-battle.js','utf8'),ctx);const Battle=ctx.GuildBattle;
const fight={id:2,reportCode:'abc',name:'Boss',durationMs:180000,kill:false,deathsComplete:true,players:[{actorID:1,name:'<Player>',specName:'Marksmanship',className:'Hunter',dps:1000,hps:0,itemLevel:60,parses:{Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:82}}},consumables:{status:'available',effects:[]}},{actorID:2,name:'Healer',specName:'Holy',className:'Priest',dps:10,hps:800,itemLevel:62},{actorID:3,name:'Missing',specName:'Protection',className:'Warrior',dps:null,hps:null,itemLevel:null}],deaths:[{actorID:1,timeMs:20000,status:'review'},{actorID:2,timeMs:160000,status:'wipe'}]};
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
 const html=Battle.render(f,{});assert.match(html,/Фласка · 2 ч/);assert.match(html,/>9\/12</);assert.match(html,/Нет данных: 1/);assert.ok(!html.includes('<span>Химия'));assert.match(html,/2ч фласка/);assert.match(html,/Не замечена/);assert.equal(Battle.sortedPlayers(f,'flask','asc')[0].name,'Elixir');assert.equal(Battle.sortedPlayers(f,'flask','desc')[0].name,'Flask 0');assert.equal(Battle.sortedPlayers(f,'flask','asc').at(-1).name,'Unknown');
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
