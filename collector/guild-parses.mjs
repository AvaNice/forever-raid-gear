export const parseVersion=4;
export const parseQuery='query($code:String!,$fight:Int!){reportData{report(code:$code){historicalDps:rankings(fightIDs:[$fight],playerMetric:dps,compare:Rankings,timeframe:Historical) historicalHps:rankings(fightIDs:[$fight],playerMetric:hps,compare:Rankings,timeframe:Historical)}}}';
export function needsParses(fight,now=Date.now()) {const old=fight.parseStatus?.version!=null&&fight.parseStatus.version!==parseVersion;const retryCurrent=!old||fight.parsesRetryVersion===parseVersion;return fight.kill&&(!retryCurrent||(fight.parsesRetryAt??0)<=now)&&(old||fight.parseStatus?.state!=='available'||now-Date.parse(fight.parseStatus.fetchedAt)>24*3600000);}
export function applyParses(fight,result,now=new Date().toISOString()){
 let matched=0;
 for(const [alias,timeframe,metric]of [['historicalDps','Historical','dps'],['historicalHps','Historical','hps']]){
  if(!Array.isArray(result?.[alias]?.data))throw Error('Missing Parse response: '+alias);
  for(const rankedFight of result[alias].data){if(Number(rankedFight.fightID)!==fight.id)continue;
   for(const role of Object.values(rankedFight.roles??{}))for(const ranked of role.characters??[]){
    if(ranked.rankPercent===null||ranked.rankPercent===undefined)continue;
    const value=Number(ranked.rankPercent);if(!Number.isFinite(value)||value<0||value>100)continue;
    const matches=fight.players.filter(p=>p.name===ranked.name&&(!ranked.server?.name||p.server===ranked.server.name)&&(!ranked.class||p.className===ranked.class)&&(!ranked.spec||p.specName===ranked.spec));if(matches.length!==1)continue;
    const p=matches[0];p.parses??={};p.parses[timeframe]??={};p.parses[timeframe][metric]={value,fetchedAt:now,compare:'Rankings',timeframe};matched++;
   }
  }
 }
 fight.parseStatus={version:parseVersion,state:matched?'available':'pending',compare:'Rankings',fetchedAt:now};
 if(!matched){fight.parsesRetryAt=Date.parse(now)+6*3600000;fight.parsesRetryVersion=parseVersion;}else{delete fight.parsesRetryAt;delete fight.parsesRetryVersion;}
 return matched;
}
