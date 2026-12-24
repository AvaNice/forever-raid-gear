import test from 'node:test';
import assert from 'node:assert/strict';
import {Writable} from 'node:stream';
import {finished} from 'node:stream/promises';
import {createHandler} from './dev-server.mjs';
async function request(handler,url,method='GET'){
 const chunks=[],headers={};let status=200;const res=new Writable({write(chunk,encoding,callback){chunks.push(Buffer.from(chunk));callback();}});res.setHeader=(k,v)=>headers[k.toLowerCase()]=v;res.writeHead=(n,h={})=>{status=n;for(const [k,v]of Object.entries(h))res.setHeader(k,v);};await handler({url,method},res);await finished(res);return {status,headers,body:Buffer.concat(chunks).toString()};
}
test('Contributor preview serves browser assets but cannot expose repository metadata, queue, server or credentials',async()=>{
 const handler=await createHandler();assert.match((await request(handler,'/')).body,/Forever Logs Helper/);assert.doesNotMatch((await request(handler,'/')).body,/@@BUILD@@/);
 for(const path of ['/.git/config','/.env','/.queue/state.json','/service/worker.mjs','/package.json'])assert.equal((await request(handler,path)).status,404);
 assert.equal((await request(handler,'/','POST')).status,405);
});
test('Missing cache reads use only the fixed public data origin and never WCL APIs or credentials',async()=>{
 const calls=[],handler=await createHandler({fetchPublic:async(url,options)=>{calls.push({url,options});return new Response('{"code":"test"}',{headers:{'Content-Type':'application/json'}});}});
 const response=await request(handler,'/data/imports/ContributorPreviewTestOnly.json');assert.equal(response.status,200);assert.equal(calls[0].url,'https://avanice.github.io/forever-raid-gear/data/imports/ContributorPreviewTestOnly.json');assert.equal(calls[0].options.headers,undefined);assert.equal(JSON.parse(response.body).code,'test');assert.equal((await request(handler,'/data/../../.env')).status,404);
});
