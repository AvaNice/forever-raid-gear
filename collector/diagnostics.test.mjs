import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnostics} from './api.mjs';
test('Timing, internal allocation and actual quota exhaustion are reported separately',()=>{
 const config={reserveApplication:30,reserveDatabase:10};
 const api={gate:{started:Date.now(),spent:100,stageLimit:100,quota:{limitPerHour:9000,pointsSpentThisHour:1000,databaseLimitPerHour:3200,databasePointsSpentThisHour:50}},metrics:{requests:2,apiWaitMs:200,slowestRequestMs:150,kinds:{}}};
 assert.equal(diagnostics(api,config,'Run time budget reached').stop,'time_budget');
 assert.equal(diagnostics(api,config,'Stage budget reached').stop,'stage_allocation');
 api.gate.quota.pointsSpentThisHour=8969;
 const result=diagnostics(api,config,'Stage budget reached');assert.equal(result.stop,'application_quota_reserve');assert.equal(result.applicationRemaining,31);assert.equal(result.averageRequestMs,100);
 assert.equal(diagnostics(api,config,'Hourly database quota reserve reached').stop,'database_quota');
});
