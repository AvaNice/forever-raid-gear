import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{reportCode} from './worker.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
test('Admission accepts only Forever public-report URLs, not arbitrary fetch destinations',()=>{
 assert.equal(reportCode('https://forever.warcraftlogs.com/reports/WtxBJ8gw1K6GHVP9#fight=3'),'WtxBJ8gw1K6GHVP9');
 for(const s of ['http://forever.warcraftlogs.com/reports/WtxBJ8gw1K6GHVP9','https://forever.warcraftlogs.com.evil.test/reports/WtxBJ8gw1K6GHVP9','https://a:b@forever.warcraftlogs.com/reports/WtxBJ8gw1K6GHVP9','https://127.0.0.1/','WtxBJ8gw1K6GHVP9'])assert.equal(reportCode(s),null);
});
test('Queue deduplicates reports, bounds admission, protects state changes and drains completed work',async()=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('./0001_queue.sql',import.meta.url),'utf8'));
 const env={QUEUE_TOKEN:'test-only',DB:{prepare(sql){let values=[];return {bind(...args){values=args;return this;},async first(){return sqlite.prepare(sql).get(...values)??null;},async all(){return {results:sqlite.prepare(sql).all(...values)};},async run(){return sqlite.prepare(sql).run(...values);}};}}};
 const post=code=>worker.fetch(new Request('https://queue.test/reports',{method:'POST',headers:{Origin:'https://avanice.github.io','CF-Connecting-IP':'test-ip'},body:JSON.stringify({url:'https://forever.warcraftlogs.com/reports/'+code})}),env);
 try{
  assert.equal((await post('Abcdefghijklmn01')).status,202);assert.equal((await post('Abcdefghijklmn01')).status,200);
  assert.equal((await post('Abcdefghijklmn02')).status,202);assert.equal((await post('Abcdefghijklmn03')).status,202);assert.equal((await post('Abcdefghijklmn04')).status,429);
  const pending=()=>worker.fetch(new Request('https://queue.test/internal/pending',{headers:{Authorization:'Bearer test-only'}}),env);
  assert.equal((await (await pending()).json()).reports.length,3);
  assert.equal((await worker.fetch(new Request('https://queue.test/internal/Abcdefghijklmn01',{method:'POST',body:JSON.stringify({status:'available'})}),env)).status,401);
  assert.equal((await worker.fetch(new Request('https://queue.test/internal/Abcdefghijklmn01',{method:'POST',headers:{Authorization:'Bearer test-only'},body:JSON.stringify({status:'available'})}),env)).status,200);
  assert.equal((await (await pending()).json()).reports.length,2);
  const publicStatus=await (await worker.fetch(new Request('https://queue.test/reports/Abcdefghijklmn01'),env)).json();assert.equal(publicStatus.status,'available');assert.equal(publicStatus.submitter,undefined);
 }finally{sqlite.close();}
});
test('Internal queue requires a secret; submissions require the site origin',async()=>{
 const env={DB:{},QUEUE_TOKEN:'test-only'},base='https://example.test';
 assert.equal((await worker.fetch(new Request(base+'/internal/pending'),env)).status,401);
 assert.equal((await worker.fetch(new Request(base+'/reports',{method:'POST',body:'{}'}),env)).status,403);
 assert.equal((await worker.fetch(new Request(base+'/reports',{method:'POST',headers:{Origin:'https://avanice.github.io'},body:'{}'}),env)).status,400);
});
