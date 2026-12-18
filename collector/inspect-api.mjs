import {createAPI,stageBudget} from './api.mjs';
import {readJSON} from './dataset.mjs';
const config=await readJSON('collector/config.json'),api=await createAPI(config);
console.log('CURRENT KEY QUOTA',JSON.stringify(api.gate.quota));
api.gate.stage(stageBudget('rankings',config,api.gate.quota));
if(api.gate.stageLimit>=6){
 const data=await api.query('query($metric:CharacterRankingMetricType!){worldData{encounter(id:3337){characterRankings(className:"Paladin",specName:"Holy",metric:$metric,page:1,includeCombatantInfo:true)}}}',{metric:'hps'},6,5);
 const ranks=data.worldData?.encounter?.characterRankings?.rankings;
 console.log('HPS VALIDATION',JSON.stringify({count:ranks?.length,specs:[...new Set(ranks?.map(p=>p.spec))],firstHPS:ranks?.[0]?.amount}));
 console.log('QUOTA AFTER VALIDATION',JSON.stringify(api.gate.quota));
}else console.log('HPS check deferred to preserve quota reserve.');
