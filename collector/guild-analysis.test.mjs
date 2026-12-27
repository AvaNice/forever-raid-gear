import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyDeaths,guildIdentity,normalizeFight,buildGuildReview,equipmentItemLevel,applyFightItemLevels,guildRoleFor,applyFightPerformance,needsFightPerformance} from './guild-analysis.mjs';

test('Guild roster roles distinguish tank, healer and damage specializations of hybrid classes',()=>{
 for(const [className,specName,expected]of [['Paladin','Protection','tank'],['Warrior','Protection','tank'],['Druid','Guardian','tank'],['Paladin','Holy','healer'],['Priest','Discipline','healer'],['Priest','Holy','healer'],['Shaman','Restoration','healer'],['Druid','Restoration','healer'],['Druid','Feral','damage'],['Druid','Balance','damage'],['Warrior','Arms','damage'],['Paladin','Retribution','damage'],['Priest','Shadow','damage'],['Shaman','Enhancement','damage'],['Hunter','Marksmanship','damage'],['Rogue','Subtlety','damage'],['Mage','Fire','damage'],['Warlock','Affliction','damage']])assert.equal(guildRoleFor({className,specName}),expected);
 assert.equal(guildRoleFor({className:'Druid',specName:''}),null);
});
test('Early isolated deaths are separated from the final wipe cluster',()=>{
 const f={durationMs:180000,startTime:1000,kill:false,players:Array.from({length:10},(_,i)=>({actorID:i})),deathsComplete:true,deaths:[{actorID:1,timeMs:58000},...Array.from({length:5},(_,i)=>({actorID:i+2,timeMs:165000+i*1000}))]};
 const d=classifyDeaths(f);assert.equal(d[0].status,'review');assert.equal(d[0].remainingMs,122000);assert.ok(d.slice(1).every(d=>d.status==='wipe'));
 assert.ok(classifyDeaths({...f,wipeCalledTime:51000}).every(d=>d.status==='wipe'));
 assert.ok(classifyDeaths({...f,deathsComplete:false}).every(d=>d.status==='incomplete'));
 assert.equal(classifyDeaths({...f,durationMs:59000,deaths:[{actorID:1,timeMs:5000}]})[0].status,'short');
});
test('Item level excludes cosmetics, preserves unknowns and prefers reported WCL levels',()=>{
 const equipment={head:[{itemLevel:60}],weapon:[{itemLevel:70}],shirt:[{itemLevel:999}],tabard:[{itemLevel:999}],offhand:[]};
 assert.deepEqual(equipmentItemLevel(equipment),{itemLevel:65,itemLevelSource:'equipment',itemLevelCount:2});assert.equal(equipmentItemLevel({}).itemLevel,null);
 const f={players:[{actorID:3,equipment}]};applyFightItemLevels(f);assert.equal(f.players[0].itemLevel,65);
 applyFightItemLevels(f,{friendlyPlayers:[3],friendlyItemLevels:[62]});assert.equal(f.players[0].itemLevel,62);assert.equal(f.players[0].itemLevelSource,'warcraftlogs');
});
test('Automatic reviews require repeated evidence and never count final wipe deaths as individual patterns',()=>{
 const p={key:'one',actorID:1,name:'Name',specName:'Spec'},fights=Array.from({length:5},(_,i)=>({id:i,name:'Boss',difficulty:3,kill:false,durationMs:180000,deathsComplete:true,players:[p],deaths:i<3?[{actorID:1,timeMs:10000,status:'review',abilityID:42}]:[{actorID:1,timeMs:170000,status:'wipe',abilityID:42}]}));
 let r=buildGuildReview({fights,fightCatalog:Array(6)});assert.equal(r.complete,false);assert.equal(r.findings.length,1);assert.equal(r.findings[0].cases.length,3);assert.equal(r.findings[0].eligibleAttempts,5);
 assert.equal(buildGuildReview({fights:fights.slice(0,3)}).findings.length,0);
});
test('Kills retain deaths, repeated deaths remain distinct and identities include server',()=>{
 const d=classifyDeaths({durationMs:180000,kill:true,startTime:0,players:[],deathsComplete:true,deaths:[{actorID:1,timeMs:10000},{actorID:1,timeMs:170000}]});assert.equal(d.length,2);assert.equal(d[0].status,'review');assert.equal(d[1].status,'late');assert.notEqual(guildIdentity('Name','PvP'),guildIdentity('Name','PvE'));
});
test('Fight performance stores known table totals, overheal and active time without inventing missing values',()=>{
 const fight={players:[{actorID:1},{actorID:2}]};
 const damage={data:{entries:[{id:1,total:1000,activeTime:30000}]}};
 const healing={data:{entries:[{id:2,total:900,overheal:200,activeTime:19000}]}};
 assert.equal(applyFightPerformance(fight,{damage}),false);
 assert.equal(needsFightPerformance(fight),true);
 assert.equal(applyFightPerformance(fight,{damage,healing}),true);
 assert.equal(needsFightPerformance(fight),false);
 assert.deepEqual(fight.players[0].performance,{damage:1000,healing:null,damageActiveMs:30000,healingActiveMs:null,overheal:null});
 assert.deepEqual(fight.players[1].performance,{damage:null,healing:900,damageActiveMs:null,healingActiveMs:19000,overheal:200});
});
test('Whole-fight DPS uses full duration, absent tables stay unknown',()=>{
 const f=normalizeFight({code:'abc',startTime:10000,masterData:{actors:[{id:1,name:'Name',server:'PvP',type:'Player',subType:'Hunter'}]}},{id:1,startTime:0,endTime:120000,friendlyPlayers:[1],friendlySpecs:['Marksmanship']},{damage:{data:{entries:[{id:1,total:120000}]}},deaths:{data:[]}});assert.equal(f.players[0].dps,1000);assert.equal(f.players[0].hps,null);assert.equal(f.players[0].gearAvailable,false);
});

test('Deaths after at least a quarter of the raid is down are not early, and repeat death events do not inflate losses',()=>{
 const base={durationMs:600000,startTime:0,kill:false,players:Array.from({length:20},(_,i)=>({actorID:i+1})),deathsComplete:true};const deaths=Array.from({length:7},(_,i)=>({actorID:i+1,timeMs:20000*(i+1)}));
 const rows=classifyDeaths({...base,deaths});assert.equal(rows[4].status,'review');assert.equal(rows[5].status,'raid-loss');assert.equal(rows[5].deadBeforeCount,5);assert.equal(rows[6].status,'raid-loss');
 const repeats=classifyDeaths({...base,deaths:[...Array.from({length:6},(_,i)=>({actorID:1,timeMs:20000*(i+1)})),{actorID:2,timeMs:160000}]});assert.equal(repeats.at(-1).status,'review');assert.equal(repeats.at(-1).deadBeforeCount,1);
 const revived=classifyDeaths({...base,deaths:deaths.slice(0,6),resurrections:[{actorID:1,timeMs:110000}]});assert.equal(revived.at(-1).status,'review');
});
