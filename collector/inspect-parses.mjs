import {createAPI} from './api.mjs';
import {readJSON} from './dataset.mjs';
const code=process.env.REPORT_CODE,fight=Number(process.env.FIGHT_ID);
if(!/^[a-zA-Z0-9]{1,32}$/.test(code??'')||!Number.isSafeInteger(fight)||fight<1)throw Error('Invalid public fight reference');
const api=await createAPI({...await readJSON('collector/config.json'),apiHost:'forever.warcraftlogs.com'});
const query='query($code:String!,$fight:Int!){reportData{report(code:$code){historical:rankings(fightIDs:[$fight],playerMetric:dps,compare:Rankings,timeframe:Historical) today:rankings(fightIDs:[$fight],playerMetric:dps,compare:Rankings,timeframe:Today)}}}';
const report=(await api.query(query,{code,fight},12,10)).reportData.report;
for(const [alias,result]of Object.entries(report)){console.log('PARSE RESPONSE',alias,JSON.stringify(result));}
