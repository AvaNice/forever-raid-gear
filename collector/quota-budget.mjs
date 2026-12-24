const categories=['top','logs','operations'];
export function quotaLedger(state,quota,now=Date.now()){
 if(!quota)return null;const resetAt=now+Math.max(1,quota.pointsResetIn??3600)*1000,old=state.quotaUsage;
 // A cheaper/failed request can reduce our estimate without resetting WCL's hour.
 const reset=!old||resetAt>old.resetAt+30000&&(now>=old.resetAt-1000||quota.pointsSpentThisHour<(old.lastApplication??0)-1||quota.databasePointsSpentThisHour<(old.lastDatabase??0)-1);
 if(reset)state.quotaUsage={resetAt,lastApplication:quota.pointsSpentThisHour,lastDatabase:quota.databasePointsSpentThisHour,top:{application:quota.pointsSpentThisHour,database:quota.databasePointsSpentThisHour},logs:{application:0,database:0},operations:{application:0,database:0}};
 return state.quotaUsage;
}
export function topRemaining(state,config,quota,now=Date.now()){
 const ledger=quotaLedger(state,quota,now);if(!ledger)return {application:0,database:0};const share=Math.max(0,Math.min(config.topShare??1,1-(config.logsReserve??0)));
 return {application:Math.max(0,Math.floor(quota.limitPerHour*share)-ledger.top.application),database:Math.max(0,Math.floor(quota.databaseLimitPerHour*share)-ledger.top.database)};
}
export function recordQuotaUsage(state,quota,bucket,application,database,now=Date.now()){
 const ledger=quotaLedger(state,quota,now);if(!ledger)return;const group=categories.includes(bucket)?bucket:'operations';ledger[group].application+=application;ledger[group].database+=database;ledger.lastApplication=quota.pointsSpentThisHour+application;ledger.lastDatabase=quota.databasePointsSpentThisHour+database;
}
