import {createAPI,stageBudget} from './api.mjs';
import {readJSON} from './dataset.mjs';
import {reportBatchQuery} from './report-batch.mjs';
const config=await readJSON('collector/config.json'),api=await createAPI(config);
console.log('CURRENT KEY QUOTA',JSON.stringify(api.gate.quota));
api.gate.stage(stageBudget('rankings',config,api.gate.quota));
if(api.gate.stageLimit>=6){
 const data=await api.query('query($metric:CharacterRankingMetricType!){worldData{encounter(id:3337){characterRankings(className:"Paladin",specName:"Holy",metric:$metric,page:1,includeCombatantInfo:true)}}}',{metric:'hps'},6,5);
 const ranks=data.worldData?.encounter?.characterRankings?.rankings;
 console.log('HPS VALIDATION',JSON.stringify({count:ranks?.length,specs:[...new Set(ranks?.map(p=>p.spec))],firstHPS:ranks?.[0]?.amount}));
 const refs=ranks?.slice(0,2).map(p=>({code:p.report.code,fightID:p.report.fightID}))??[];
 if(refs.length===2){const request=reportBatchQuery(refs),started=Date.now();const batch=await api.query(request.query,request.variables,4);console.log('BATCH VALIDATION',JSON.stringify({reports:Object.values(batch.reportData??{}).filter(r=>r?.playerDetails).length,elapsedMs:Date.now()-started,cost:api.gate.quota.currentRequest}));}
 console.log('QUOTA AFTER VALIDATION',JSON.stringify(api.gate.quota));
}else console.log('HPS check deferred to preserve quota reserve.');
