import {reportRef} from './normalize.mjs';
import {QuotaPause} from './api.mjs';
export function reportBatchQuery(refs){
 const declarations=[],fields=[],variables={};
 refs.forEach((ref,i)=>{declarations.push(`$code${i}:String!`,`$fight${i}:Int!`);variables[`code${i}`]=ref.code;variables[`fight${i}`]=ref.fightID;fields.push(`r${i}:report(code:$code${i}){playerDetails(fightIDs:[$fight${i}],includeCombatantInfo:true)}`);});
 return {query:`query(${declarations.join(',')}){reportData{${fields.join(' ')}}}`,variables};
}
export async function prefetchReports(rows,reports,api){
 const unique=new Map();for(const row of rows){const ref=reportRef(row);if(!ref)continue;const key=`${ref.code}:${ref.fightID}`;if(!reports[key]?.data)unique.set(key,ref);}
 const refs=[...unique.values()].slice(0,10);if(!refs.length)return;
 // Reduce the batch near a quota boundary; individual processing can continue from cache.
 let count=refs.length;while(count){try{api.gate.check(count*2,0);break;}catch(error){if(!(error instanceof QuotaPause))throw error;count--;}}
 if(!count)return;
 const selected=refs.slice(0,count),request=reportBatchQuery(selected),data=await api.query(request.query,request.variables,count*2);
 selected.forEach((ref,i)=>{const details=data.reportData?.[`r${i}`]?.playerDetails;if(details)reports[`${ref.code}:${ref.fightID}`]={savedAt:Date.now(),data:details};});
}
