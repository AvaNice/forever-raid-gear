import test from 'node:test';
import assert from 'node:assert/strict';
import {reportBatchQuery,prefetchReports} from './report-batch.mjs';
import {QuotaPause} from './api.mjs';
test('Report aliases bind codes and fight IDs as variables',()=>{
 const request=reportBatchQuery([{code:'first',fightID:1},{code:'second',fightID:2}]);assert.match(request.query,/r0:report/);assert.match(request.query,/r1:report/);assert.ok(!request.query.includes('first'));assert.deepEqual(request.variables,{code0:'first',fight0:1,code1:'second',fight1:2});
});
test('Shared fights are fetched once, cached fights skipped, and batches shrink to remaining quota',async()=>{
 const reports={'cached:1':{data:{exists:true}}};let calls=0;
 const api={gate:{check(cost){if(cost>2)throw new QuotaPause('reserve');}},async query(query,variables,cost){calls++;assert.equal(cost,2);assert.equal(Object.keys(variables).length,2);return {reportData:{r0:{playerDetails:{good:true}}}};}};
 await prefetchReports([{report:{code:'cached',fightID:1}},{report:{code:'fresh',fightID:2}},{report:{code:'fresh',fightID:2}},{report:{code:'later',fightID:3}}],reports,api);
 assert.equal(calls,1);assert.deepEqual(reports['fresh:2'].data,{good:true});assert.ok(!reports['later:3']);
});
