import {createAPI} from './api.mjs';
import {readJSON} from './dataset.mjs';
const code=process.env.REPORT_CODE,fight=Number(process.env.FIGHT_ID);
if(!/^[a-zA-Z0-9]{1,32}$/.test(code??'')||!Number.isSafeInteger(fight)||fight<1)throw Error('Invalid fight');
const api=await createAPI({...await readJSON('collector/config.json'),apiHost:'forever.warcraftlogs.com'});
const r=await api.query('query($code:String!,$fight:Int!){reportData{report(code:$code){targets:table(fightIDs:[$fight],dataType:DamageDone,viewBy:Target)}}}',{code,fight},3);
console.log('TARGETS',JSON.stringify(r.reportData.report.targets));
const target=r.reportData.report.targets?.data?.entries?.[0]?.id;
if(Number.isInteger(target)){const d=await api.query('query($code:String!,$fight:Int!,$target:Int!){reportData{report(code:$code){damage:table(fightIDs:[$fight],dataType:DamageDone,targetID:$target)}}}',{code,fight,target},3);console.log('DAMAGE',JSON.stringify(d.reportData.report.damage));}
