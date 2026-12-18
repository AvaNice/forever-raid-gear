export class QuotaPause extends Error {}
export const quotaFields='limitPerHour pointsSpentThisHour pointsResetIn databaseLimitPerHour databasePointsSpentThisHour currentRequest';
export function quotaReserves(config,quota){return {application:Math.max(config.reserveApplication,Math.ceil((quota?.limitPerHour??0)*0.003)),database:Math.max(config.reserveDatabase,Math.ceil((quota?.databaseLimitPerHour??0)*0.005))};}
export const waitingForReset=(state,now=Date.now())=>(state.cooldownUntil??0)>now&&process.env.FORCE_API_RECHECK!=='true';
export function rememberQuotaWindow(state,gate,config,now=Date.now()){
 if(!gate.quota)return;
 state.lastQuota=gate.quota;state.quotaCheckedAt=now;
 const remaining=gate.quota.limitPerHour-gate.quota.pointsSpentThisHour;
 if(remaining<=quotaReserves(config,gate.quota).application+6)state.cooldownUntil=now+Math.max(1,gate.quota.pointsResetIn)*1000+1000;
 else delete state.cooldownUntil;
}
export function stageBudget(phase,config,quota){
 if(!quota)return 0;
 const available=Math.max(0,quota.limitPerHour-quota.pointsSpentThisHour-quotaReserves(config,quota).application);
 return Math.floor(available*(phase==='rankings'?config.rankingShare:1));
}
export class QuotaGate {
 constructor(config){this.config=config;this.quota=null;this.spent=0;this.stageSpent=0;this.stageLimit=Infinity;this.started=Date.now();}
 stage(limit){this.stageLimit=limit;this.stageSpent=0;}
 check(application=1,database=0){
  if(Date.now()-this.started>(this.config.runMinutes??8)*60000)throw new QuotaPause('Run time budget reached');
  if(this.stageSpent+application>this.stageLimit)throw new QuotaPause('Stage budget reached');
  const reserve=quotaReserves(this.config,this.quota);
  if(this.quota&&(this.quota.limitPerHour-this.quota.pointsSpentThisHour<application+reserve.application||database>0&&this.quota.databaseLimitPerHour-this.quota.databasePointsSpentThisHour<database+reserve.database))throw new QuotaPause('Hourly quota reserve reached');
 }
 update(quota,estimate=1){
  const cost=Number(quota?.currentRequest?.total)||estimate;
  this.spent+=cost;this.stageSpent+=cost;
  if(quota)this.quota={...quota,pointsSpentThisHour:quota.pointsSpentThisHour+cost,databasePointsSpentThisHour:quota.databasePointsSpentThisHour+(quota.currentRequest?.database??0)};
  else if(this.quota)this.quota.pointsSpentThisHour+=cost;
 }
}
export async function createAPI(config){
 const id=process.env.WCL_CLIENT_ID,secret=process.env.WCL_CLIENT_SECRET;
 if(!id||!secret)throw Error('Missing WCL repository secrets');
 const auth=await fetch('https://www.warcraftlogs.com/oauth/token',{method:'POST',headers:{Authorization:`Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials',signal:AbortSignal.timeout(30000)});
 if(!auth.ok)throw Error(`OAuth HTTP ${auth.status}`);
 const {access_token:token}=await auth.json();if(!token)throw Error('Missing access token');
 if(process.env.GITHUB_ACTIONS)console.log(`::add-mask::${token}`);
 const gate=new QuotaGate(config);
 async function query(query,variables={},cost=1,database=0){
  gate.check(cost,database);
  if(!query.includes('rateLimitData')){const end=query.lastIndexOf('}');query=query.slice(0,end)+` rateLimitData{${quotaFields}}`+query.slice(end);}
  const r=await fetch('https://www.warcraftlogs.com/api/v2/client',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(60000)});
  if(r.status===429){const pause=new QuotaPause('API rate limit reached');pause.retryAt=Date.now()+Math.max(1,Number(r.headers.get('retry-after'))||60)*1000;throw pause;}
  if(!r.ok){gate.update(null,cost);throw Error(`API HTTP ${r.status}`);}
  const body=await r.json();gate.update(body.data?.rateLimitData,cost);
  if(body.errors?.length||!body.data)throw Error('GraphQL query rejected');
  return body.data;
 }
 await query(`{rateLimitData{${quotaFields}}}`);
 return {query,gate};
}
