import test from 'node:test';
import assert from 'node:assert/strict';
import {canContinue,wakeAt} from './next-run.mjs';
const config={reserveApplication:30,reserveDatabase:10};
test('Immediate chaining requires work, application quota, database quota and no cooldown',()=>{
 const state={lastQuota:{limitPerHour:9000,pointsSpentThisHour:3000,databaseLimitPerHour:3200,databasePointsSpentThisHour:100}};
 assert.ok(canContinue(state,config,true,100));assert.ok(!canContinue(state,config,false,100));assert.ok(!canContinue({...state,cooldownUntil:200},config,true,100));
 assert.ok(!canContinue({lastQuota:{...state.lastQuota,pointsSpentThisHour:8970}},config,true,100));
 assert.ok(!canContinue({lastQuota:{...state.lastQuota,databasePointsSpentThisHour:3190}},config,true,100));
 assert.ok(canContinue({lastQuota:{...state.lastQuota,databasePointsSpentThisHour:3190}},config,{ranking:false,consumables:true},100));
});
test('Exhausted quota schedules an absolute wake-up while immediate work does not',()=>{
 const state={quotaCheckedAt:1000,cooldownUntil:122000,lastQuota:{limitPerHour:9000,pointsSpentThisHour:8969,pointsResetIn:120,databaseLimitPerHour:3200,databasePointsSpentThisHour:100}};
 assert.equal(wakeAt(state,config,{ranking:true},2000),122000);
 assert.equal(wakeAt(state,config,{ranking:false,consumables:false},2000),0);
 assert.equal(wakeAt({...state,cooldownUntil:0,lastQuota:{...state.lastQuota,pointsSpentThisHour:100}},config,{ranking:true},2000),0);
 assert.equal(wakeAt(state,config,{ranking:true},200000),260000);
});
