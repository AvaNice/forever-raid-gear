import {createAPI} from './api.mjs';import {readJSON} from './dataset.mjs';
const code=process.env.REPORT_CODE,fight=Number(process.env.FIGHT_ID);if(!/^[a-zA-Z0-9]{1,32}$/.test(code??'')||!Number.isSafeInteger(fight)||fight<1)throw Error('Invalid fight');
const api=await createAPI({...await readJSON('collector/config.json'),apiHost:'forever.warcraftlogs.com'});
const r=await api.query('query($code:String!,$fight:Int!,$filter:String){reportData{report(code:$code){casts:events(fightIDs:[$fight],dataType:Casts,filterExpression:$filter,limit:10000){data nextPageTimestamp} debuffs:events(fightIDs:[$fight],dataType:Debuffs,filterExpression:$filter,limit:10000){data nextPageTimestamp} dispels:events(fightIDs:[$fight],dataType:Dispels,limit:10000){data nextPageTimestamp} damage:events(fightIDs:[$fight],dataType:DamageTaken,filterExpression:$filter,limit:10000){data nextPageTimestamp}}}}',{code,fight,filter:process.env.EVENT_FILTER||null},6);
for(const [kind,page]of Object.entries(r.reportData.report)){const types={};for(const e of page.data??[])types[e.type]=(types[e.type]??0)+1;console.log('MECHANICS',kind,JSON.stringify({count:page.data?.length,nextPageTimestamp:page.nextPageTimestamp,types,samples:page.data?.slice(0,30),abilities:[...new Set((page.data??[]).map(e=>e.abilityGameID))]}));}
const meta=await api.query('query($code:String!){reportData{report(code:$code){fights{id startTime endTime}}}}',{code},1),f=meta.reportData.report.fights.find(f=>f.id===fight);
for(const variant of ['start-only','bounded','no-start']){
 const range=variant==='start-only'?',startTime:$start':variant==='bounded'?',startTime:$start,endTime:$end':'';
 const vars=variant==='start-only'?',$start:Float':variant==='bounded'?',$start:Float,$end:Float':'';
 const data=await api.query('query($code:String!,$fight:Int!,$kind:EventDataType!'+vars+'){reportData{report(code:$code){events(fightIDs:[$fight],dataType:$kind'+range+',limit:10000){data nextPageTimestamp}}}}',{code,fight,kind:'Dispels',...(variant==='no-start'?{}:{start:f.startTime,...(variant==='bounded'?{end:f.endTime}:{})})},2);
 const page=data.reportData.report.events;console.log('RANGE',variant,JSON.stringify({start:f.startTime,end:f.endTime,count:page.data?.length,sample:page.data?.slice(0,2),nextPageTimestamp:page.nextPageTimestamp}));
}
