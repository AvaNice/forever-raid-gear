import test from 'node:test';
import assert from 'node:assert/strict';
import {mechanicsVersion} from './mechanics-rules.mjs';
import {parseVersion,rankingVersion} from './guild-parses.mjs';
import {guildWork} from './guild-work.mjs';
const now=Date.parse('2026-12-19T13:00:00Z'),state={guild:{listedAt:now,page:1}};
const fight={performanceVersion:1,mechanicReview:{version:mechanicsVersion},targetDamage:{status:'available'},id:1,endTime:120000,timeline:{version:1,endTime:120000,status:'available'},kill:true,rankingStatus:{version:rankingVersion},players:[{actorID:1,consumables:{status:'available'}}],parseStatus:{version:parseVersion,state:'available',fetchedAt:new Date(now).toISOString()}};
const guild={reports:[{catalogVersion:2,fightCatalog:[fight],fights:[fight]}]};
test('Guild work takes priority until discovery, fight, Parse and chemistry tasks finish',()=>{
 assert.equal(guildWork(guild,state,now).ready,false);
 assert.equal(guildWork(guild,{},now).discovery,true);
 assert.equal(guildWork({reports:[{...guild.reports[0],fights:[]}]},state,now).fights,1);
 assert.equal(guildWork({reports:[{...guild.reports[0],fights:[{...fight,parseStatus:undefined}]}]},state,now).parses,1);
 assert.equal(guildWork({reports:[{...guild.reports[0],fights:[{...fight,players:[{actorID:1}]}]}]},state,now).consumables,1);
});
test('Delayed retries release the queue, while five-minute polling restores guild priority',()=>{
 const waiting={...fight,parseStatus:undefined,parsesRetryAt:now+3600000,players:[{actorID:1,consumableRetryAt:now+3600000}]};
 assert.equal(guildWork({reports:[{...guild.reports[0],fights:[waiting]}]},state,now).ready,false);
 assert.equal(guildWork(guild,state,now+299999).discovery,false);assert.equal(guildWork(guild,state,now+300000).discovery,true);
});


test('Timeline pages remain guild work until complete, and delayed retries yield quota to other work',()=>{
 const partial={...fight,timeline:{version:1,endTime:fight.endTime,status:'partial'}},g={reports:[{...guild.reports[0],fights:[partial]}]};assert.equal(guildWork(g,state,now).timelines,1);partial.timeline.retryAt=now+3600000;assert.equal(guildWork(g,state,now).ready,false);
});
