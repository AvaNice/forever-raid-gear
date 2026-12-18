import {readJSON,writeJSON} from './dataset.mjs';
import {targetKey} from './queue.mjs';
const dataset=await readJSON('data/live.json'),state=await readJSON('.queue/state.json',{jobs:{}}),headers=[];
for(const snapshot of dataset.snapshots){
 const key=targetKey(snapshot),dataFile=`snapshots/${key}.json`;
 await writeJSON('data/'+dataFile,snapshot);
 const {players,...header}=snapshot;
 headers.push({...header,count:players.length,dataFile,status:players.length?'ready':'empty'});
}
const saved=new Set(headers.map(targetKey));
for(const target of dataset.targets??[])if(!saved.has(targetKey(target))){const job=state.jobs[targetKey(target)]??{};headers.push({...target,count:0,status:job.error?'retrying':'queued',progress:job.pending?.players?.length??0});}
dataset.snapshots=headers;
await writeJSON('data/live.json',dataset);
console.log(`Published manifest: ${headers.length} contexts, ${saved.size} snapshot files.`);
