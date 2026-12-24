import test from 'node:test';
import assert from 'node:assert/strict';
import {quotaLedger,topRemaining,recordQuotaUsage} from './quota-budget.mjs';
import {QuotaGate} from './api.mjs';
import {canContinue} from './next-run.mjs';
const config={topShare:.4,logsReserve:.5,reserveApplication:30,reserveDatabase:10,runMinutes:10},q=(application=0,database=0)=>({limitPerHour:9000,databaseLimitPerHour:3200,pointsSpentThisHour:application,databasePointsSpentThisHour:database,pointsResetIn:3000});
test('Top budgets apply to both quota dimensions and persist across collector runs',()=>{
 const state={};assert.deepEqual(topRemaining(state,config,q()),{application:3600,database:1280});recordQuotaUsage(state,q(),'top',3500,1200);const restored=JSON.parse(JSON.stringify(state)),gate=new QuotaGate(config,{state:restored,bucket:'top'});gate.quota=q(3500,1200);assert.doesNotThrow(()=>gate.check(90,70));assert.throws(()=>gate.check(101,0),/top-20 application/);assert.throws(()=>gate.check(1,81),/top-20 database/);
});
test('Logs can use the unused top share while top work stops at 40 percent',()=>{
 const state={};recordQuotaUsage(state,q(),'top',3600,1280);const top=new QuotaGate(config,{state,bucket:'top'}),logs=new QuotaGate(config,{state,bucket:'logs'});top.quota=logs.quota=q(3600,1280);assert.throws(()=>top.check(1),/top-20/);assert.doesNotThrow(()=>logs.check(4000,1600));state.lastQuota=logs.quota;assert.equal(canContinue(state,config,{ranking:true}),false);assert.equal(canContinue(state,config,{ranking:true,bucket:'logs',databaseCost:10}),true);
});
test('Unknown earlier usage is conservatively charged to top work, and a real reset clears the ledger',()=>{
 const state={};assert.equal(topRemaining(state,config,q(4000,1400)).application,0);const old=state.quotaUsage;topRemaining(state,config,q(4001,1401));assert.equal(state.quotaUsage,old);assert.deepEqual(topRemaining(state,config,q(0,0),old.resetAt+1000),{application:3600,database:1280});assert.notEqual(state.quotaUsage,old);
});
test('Quota probes use the operations reserve; failed requests are still charged to the workload',()=>{
 const state={};recordQuotaUsage(state,q(),'operations',1,0);assert.equal(topRemaining(state,config,q(1)).application,3600);const gate=new QuotaGate(config,{state,bucket:'top'});gate.quota=q(1);gate.update(null,6,'top',5);assert.deepEqual(topRemaining(state,config,gate.quota),{application:3594,database:1275});assert.equal(state.quotaUsage.operations.application,1);
});

test('A corrected cost estimate in the same WCL hour cannot reopen the top budget',()=>{const state={};recordQuotaUsage(state,q(),'top',3600,1280);const resetAt=state.quotaUsage.resetAt;assert.equal(topRemaining(state,config,q(3590,1270)).application,0);assert.equal(state.quotaUsage.resetAt,resetAt);});
