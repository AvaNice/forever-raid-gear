import {topRemaining,recordQuotaUsage} from './quota-budget.mjs';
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
export function stageBudget(phase,config,quota,state){
 if(!quota)return 0;
 const available=Math.max(0,quota.limitPerHour-quota.pointsSpentThisHour-quotaReserves(config,quota).application);
 const allocation=state&&phase==='rankings'?Math.min(available,topRemaining(state,config,quota).application):available;
 return Math.floor(allocation*(phase==='rankings'?config.rankingShare:1));
}
export function diagnostics(api,config,paused,extra={}){
 const q=api.gate.quota,reserve=quotaReserves(config,q),remaining=q?q.limitPerHour-q.pointsSpentThisHour:null;
 let stop='finished';
 if(paused==='Run time budget reached')stop='time_budget';
 else if(paused==='API rate limit reached')stop='server_rate_limit';
 else if(paused?.includes('database'))stop='database_quota';
 else if(paused?.includes('application'))stop='application_quota';
 else if(paused==='Stage budget reached')stop=remaining!=null&&remaining<=reserve.application+20?'application_quota_reserve':'stage_allocation';
 if(paused?.startsWith('Hourly top-20'))stop='top_budget';
 return {stop,elapsedMs:Date.now()-api.gate.started,requests:api.metrics.requests,apiWaitMs:api.metrics.apiWaitMs,averageRequestMs:api.metrics.requests?Math.round(api.metrics.apiWaitMs/api.metrics.requests):0,slowestRequestMs:api.metrics.slowestRequestMs,applicationSpent:Math.round(api.gate.spent*100)/100,applicationRemaining:remaining==null?null:Math.round(remaining*100)/100,databaseRemaining:q?q.databaseLimitPerHour-q.databasePointsSpentThisHour:null,stageBudget:api.gate.stageLimit,requestKinds:api.metrics.kinds,...extra};
}
export class QuotaGate {
 constructor(config,{state={},bucket='top'}={}){this.config=config;this.state=state;this.bucket=bucket;this.quota=null;this.spent=0;this.stageSpent=0;this.stageLimit=Infinity;this.started=Date.now();}
 stage(limit){this.stageLimit=limit;this.stageSpent=0;}
 check(application=1,database=0){
  if(Date.now()-this.started>(this.config.runMinutes??8)*60000)throw new QuotaPause('Run time budget reached');
  if(this.stageSpent+application>this.stageLimit)throw new QuotaPause('Stage budget reached');
  if(this.quota&&this.bucket==='top'){const budget=topRemaining(this.state,this.config,this.quota);if(budget.application<application)throw new QuotaPause('Hourly top-20 application budget reached');if(budget.database<database)throw new QuotaPause('Hourly top-20 database budget reached');}
  const reserve=quotaReserves(this.config,this.quota);
  if(this.quota&&this.quota.limitPerHour-this.quota.pointsSpentThisHour<application+reserve.application)throw new QuotaPause('Hourly application quota reserve reached');
  if(this.quota&&database>0&&this.quota.databaseLimitPerHour-this.quota.databasePointsSpentThisHour<database+reserve.database)throw new QuotaPause('Hourly database quota reserve reached');
 }
 update(quota,estimate=1,bucket=this.bucket,estimatedDatabase=0){
  const cost=Number(quota?.currentRequest?.total)||estimate;
  if(quota||this.quota)recordQuotaUsage(this.state,quota??this.quota,bucket,cost,quota?.currentRequest?.database??estimatedDatabase);
  this.spent+=cost;this.stageSpent+=cost;
  if(quota)this.quota={...quota,pointsSpentThisHour:quota.pointsSpentThisHour+cost,databasePointsSpentThisHour:quota.databasePointsSpentThisHour+(quota.currentRequest?.database??0)};
  else if(this.quota){this.quota.pointsSpentThisHour+=cost;this.quota.databasePointsSpentThisHour+=estimatedDatabase;}
 }
}
export async function createAPI(config,options={}){
 const apiHost=config.apiHost==='forever.warcraftlogs.com'?'forever.warcraftlogs.com':'www.warcraftlogs.com';
 const id=process.env.WCL_CLIENT_ID,secret=process.env.WCL_CLIENT_SECRET;
 if(!id||!secret)throw Error('Missing WCL repository secrets');
 const auth=await fetch('https://www.warcraftlogs.com/oauth/token',{method:'POST',headers:{Authorization:`Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials',signal:AbortSignal.timeout(30000)});
 if(!auth.ok)throw Error(`OAuth HTTP ${auth.status}`);
 const {access_token:token}=await auth.json();if(!token)throw Error('Missing access token');
 if(process.env.GITHUB_ACTIONS)console.log(`::add-mask::${token}`);
 const gate=new QuotaGate(config,options);
 const metrics={requests:0,apiWaitMs:0,slowestRequestMs:0,kinds:{}};
 async function query(query,variables={},cost=1,database=0){
  const quotaOnly=/^\s*\{\s*rateLimitData\b/.test(query);
  gate.check(cost,database);
  const kind=query.includes('characterRankings')?'rankings':query.includes('playerDetails')?'reports':query.includes('table(')?'tables':query.includes('rateLimitData')?'quota':'catalog';
  const start=Date.now(),before=gate.spent;metrics.requests++;metrics.kinds[kind]??={requests:0,ms:0,points:0};
  try{
  if(!query.includes('rateLimitData')){const end=query.lastIndexOf('}');query=query.slice(0,end)+` rateLimitData{${quotaFields}}`+query.slice(end);}
  const r=await fetch(`https://${apiHost}/api/v2/client`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(60000)});
  if(r.status===429){const pause=new QuotaPause('API rate limit reached');pause.retryAt=Date.now()+Math.max(1,Number(r.headers.get('retry-after'))||60)*1000;throw pause;}
  if(!r.ok){gate.update(null,cost,gate.bucket,database);throw Error(`API HTTP ${r.status}`);}
  const body=await r.json();gate.update(body.data?.rateLimitData,cost,quotaOnly?'operations':gate.bucket,database);
  if(body.errors?.length||!body.data)throw Error('GraphQL query rejected: '+(body.errors??[]).map(e=>String(e.message??'').replace(/[\x00-\x1f]/g,' ').slice(0,400)).join('; '));
  return body.data;
  }finally{const ms=Date.now()-start;metrics.apiWaitMs+=ms;metrics.slowestRequestMs=Math.max(metrics.slowestRequestMs,ms);const entry=metrics.kinds[kind];entry.requests++;entry.ms+=ms;entry.points=Math.round((entry.points+gate.spent-before)*100)/100;await options.save?.();}
 }
 await query(`{rateLimitData{${quotaFields}}}`);
 return {query,gate,metrics};
}
