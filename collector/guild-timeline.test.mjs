import test from 'node:test';
import assert from 'node:assert/strict';
import {newTimeline,appendTimelinePage,timelineRequest,timelineManifest,needsTimeline,timelineFile} from './guild-timeline.mjs';
const r={code:'abc',masterData:{actors:[{id:1,name:'Player'}],abilities:[{gameID:10,name:'Spell'}]}},f={id:2,startTime:1000,endTime:11000,durationMs:10000};
test('Named abilities observed in events are retained without overwriting existing WCL metadata',()=>{
 const p=newTimeline(r,f);appendTimelinePage(p,f,{data:[{timestamp:2000,type:'dispel',ability:{guid:20,name:'Cleanse'},extraAbility:{guid:30,name:'Debuff'}},{timestamp:3000,type:'cast',ability:{guid:10,name:'Alternate'}}]});
 assert.equal(p.abilities.find(a=>a.gameID===20).name,'Cleanse');assert.equal(p.abilities.find(a=>a.gameID===30).name,'Debuff');assert.equal(p.abilities.find(a=>a.gameID===10).name,'Spell');assert.equal(p.events[0][6],30);
});
test('Timeline pages are fight bounded, preserve identical real hits and resume at the server cursor',()=>{
 const p=newTimeline(r,f),req=timelineRequest(r,f,p);assert.equal(req.variables.start,1000);assert.equal(req.variables.end,11000);assert.match(req.query,/dataType:All/);assert.match(req.variables.filter,/begincast/);
 const hit={timestamp:2000,type:'damage',sourceID:3,targetID:1,abilityGameID:10,amount:42,tick:true};appendTimelinePage(p,f,{data:[{...hit,timestamp:999},hit,hit,{...hit,timestamp:11001}],nextPageTimestamp:3000},'date1');assert.equal(p.events.length,2);assert.equal(p.events[0][0],1000);assert.equal(p.events[0][8],1);assert.equal(p.status,'partial');assert.equal(timelineRequest(r,f,p).variables.start,3000);
 appendTimelinePage(p,f,{data:[{timestamp:4000,type:'cast',sourceID:1,abilityGameID:10}],nextPageTimestamp:null},'date2');assert.equal(p.status,'available');assert.equal(p.events.length,3);const meta=timelineManifest(r,f,p);assert.equal(meta.file,'timelines/abc-2.json');assert.equal(meta.eventCount,3);assert.equal(needsTimeline({...f,timeline:meta}),false);assert.equal(needsTimeline({...f,endTime:12000,timeline:meta}),true);
});
test('Initial aura snapshots survive and malformed or nonadvancing pages are rejected',()=>{
 const p=newTimeline(r,f);appendTimelinePage(p,f,{data:[{timestamp:1000,type:'combatantinfo',sourceID:1,auras:[{ability:10,source:1,stacks:2}]}],nextPageTimestamp:2000});assert.equal(p.initialAuras[0].abilityID,10);assert.equal(p.events.length,0);assert.throws(()=>appendTimelinePage(p,f,{data:[],nextPageTimestamp:2000}),/advance/);assert.throws(()=>appendTimelinePage(p,f,{}),/Missing/);assert.throws(()=>timelineFile({code:'../x'},f),/identity/);
});
