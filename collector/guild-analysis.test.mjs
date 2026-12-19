import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyDeaths,guildIdentity,normalizeFight} from './guild-analysis.mjs';
test('Early isolated deaths are separated from the final wipe cluster',()=>{
 const f={durationMs:180000,startTime:1000,kill:false,players:Array.from({length:10},(_,i)=>({actorID:i})),deathsComplete:true,deaths:[{actorID:1,timeMs:58000},...Array.from({length:5},(_,i)=>({actorID:i+2,timeMs:165000+i*1000}))]};
 const d=classifyDeaths(f);assert.equal(d[0].status,'review');assert.equal(d[0].remainingMs,122000);assert.ok(d.slice(1).every(d=>d.status==='wipe'));
 assert.ok(classifyDeaths({...f,wipeCalledTime:51000}).every(d=>d.status==='wipe'));
 assert.ok(classifyDeaths({...f,deathsComplete:false}).every(d=>d.status==='incomplete'));
 assert.equal(classifyDeaths({...f,durationMs:59000,deaths:[{actorID:1,timeMs:5000}]})[0].status,'short');
});
test('Kills retain deaths, repeated deaths remain distinct and identities include server',()=>{
 const d=classifyDeaths({durationMs:180000,kill:true,startTime:0,players:[],deathsComplete:true,deaths:[{actorID:1,timeMs:10000},{actorID:1,timeMs:170000}]});assert.equal(d.length,2);assert.equal(d[0].status,'review');assert.equal(d[1].status,'late');assert.notEqual(guildIdentity('Name','PvP'),guildIdentity('Name','PvE'));
});
test('Whole-fight DPS uses full duration, absent tables stay unknown',()=>{
 const f=normalizeFight({code:'abc',startTime:10000,masterData:{actors:[{id:1,name:'Name',server:'PvP',type:'Player',subType:'Hunter'}]}},{id:1,startTime:0,endTime:120000,friendlyPlayers:[1],friendlySpecs:['Marksmanship']},{damage:{data:{entries:[{id:1,total:120000}]}},deaths:{data:[]}});assert.equal(f.players[0].dps,1000);assert.equal(f.players[0].hps,null);assert.equal(f.players[0].gearAvailable,false);
});
