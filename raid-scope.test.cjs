const test=require('node:test'),assert=require('node:assert/strict'),scope=require('./raid-scope.js');
test('Raid classification uses exact raid encounter IDs, never report titles or group size',()=>{
 assert.equal(scope.isRaidFight({encounterID:3490,friendlyPlayers:[1,2]}),true);
 assert.equal(scope.isRaidFight({encounterID:251084}),true);
 assert.equal(scope.isRaidFight({encounterID:999,name:'Onyxia',friendlyPlayers:Array(40).fill(1)}),false);
 assert.equal(scope.isRaidFight({encounterID:0}),false);
});
test('Mixed reports retain raid fights and catalogs; five-player dungeons cannot enter player history',()=>{
 const r=scope.filterReport({fightCatalog:[{id:1,encounterID:3490},{id:2,encounterID:999}],fights:[{id:1,encounterID:3490},{id:2,encounterID:999}]});
 assert.deepEqual(r.fights.map(f=>f.id),[1]);assert.deepEqual(r.fightCatalog.map(f=>f.id),[1]);assert.equal(r.fights[0].zoneID,3003);
 const index=scope.filterIndex({reports:[{code:'raid',raids:[{id:3003}]},{code:'dungeon',raids:[]},{code:'empty',raidScopeVersion:1,fightCount:0}],players:[{name:'Raider',reports:['raid','dungeon']},{name:'Dungeon only',reports:['dungeon']}]});
 assert.deepEqual(index.reports.map(r=>r.code),['raid']);assert.equal(index.players.length,1);assert.deepEqual(index.players[0].reports,['raid']);
 const empty=scope.filterReport({fightCatalog:[{encounterID:999}],fights:[{encounterID:999}]});assert.equal(empty.fights.length,0);assert.equal(empty.fightCatalog.length,0);
});
