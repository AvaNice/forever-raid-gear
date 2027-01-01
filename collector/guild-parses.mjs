export const parseVersion=6;
export const rankingVersion=1;
export const parseQuery='query($code:String!,$fight:Int!){reportData{report(code:$code){todayDps:rankings(fightIDs:[$fight],playerMetric:dps,compare:Parses,timeframe:Today) todayHps:rankings(fightIDs:[$fight],playerMetric:hps,compare:Parses,timeframe:Today) rankDps:rankings(fightIDs:[$fight],playerMetric:dps,compare:Rankings,timeframe:Today) rankHps:rankings(fightIDs:[$fight],playerMetric:hps,compare:Rankings,timeframe:Today)}}}';
const minute=60000;
export function needsParses(fight,now=Date.now()) {
 const old=fight.parseStatus?.version!=null&&fight.parseStatus.version!==parseVersion,retryCurrent=!old||fight.parsesRetryVersion===parseVersion;
 let retryAt=fight.parsesRetryAt??0;
 // Migrate old six-hour no-data waits without refetching already available historical values.
 if(fight.parseStatus?.state==='pending'&&!fight.parsesPendingAttempts&&!fight.parsesError){const checked=Date.parse(fight.parseStatus.fetchedAt);if(Number.isFinite(checked))retryAt=Math.min(retryAt,checked+5*minute);}
 return fight.kill&&(!retryCurrent||retryAt<=now)&&(old||fight.rankingStatus?.version!==rankingVersion||fight.parseStatus?.state!=='available'||now-Date.parse(fight.parseStatus.fetchedAt)>24*3600000);
}
export function dueParseFights(reports,now=Date.now()){
 return reports.flatMap(r=>(r.fights??[]).filter(f=>needsParses(f,now)).map(f=>({r,f}))).sort((a,b)=>Number(a.f.parseStatus?.state==='available')-Number(b.f.parseStatus?.state==='available')||(b.f.date??0)-(a.f.date??0));
}
export function applyParses(fight,result,now=new Date().toISOString()){
 if(fight.parseStatus?.version!==parseVersion){delete fight.parsesPendingAttempts;delete fight.parsesRetryAt;delete fight.parsesRetryVersion;}
 const queries=[['todayDps','dps',false],['todayHps','hps',false],['rankDps','dps',true],['rankHps','hps',true]];
 for(const [alias] of queries)if(!Array.isArray(result?.[alias]?.data))throw Error('Missing Parse or Ranking response: '+alias);
 for(const player of fight.players)if(player.rankings?.Today)delete player.rankings.Today;
 let matched=0,rankedCharacters=0,rankedValues=0,unmatchedValues=0;
 for(const [alias,metric,ranking] of queries){
  const field=ranking?'rankings':'parses',compare=ranking?'Rankings':'Parses',version=ranking?rankingVersion:parseVersion;
  for(const rankedFight of result[alias].data){if(Number(rankedFight.fightID)!==fight.id)continue;
   for(const role of Object.values(rankedFight.roles??{}))for(const ranked of role.characters??[]){
    if(!ranking)rankedCharacters++;
    if(ranked.rankPercent==null||ranked.rankPercent==='')continue;
    const value=Number(ranked.rankPercent);if(!Number.isFinite(value)||value<0||value>100)continue;
    if(!ranking)rankedValues++;
    const matches=fight.players.filter(p=>p.name===ranked.name&&(!ranked.server?.name||p.server===ranked.server.name)&&(!ranked.class||p.className===ranked.class)&&(!ranked.spec||p.specName===ranked.spec));if(matches.length!==1){if(!ranking)unmatchedValues++;continue;}
    const p=matches[0];p[field]??={};p[field].Today??={};p[field].Today[metric]={version,value,fetchedAt:now,compare,timeframe:'Today'};
    if(!ranking)matched++;
   }
  }
 }
 const healer=p=>['Paladin:Holy','Priest:Holy','Priest:Discipline','Shaman:Restoration','Druid:Restoration'].includes(p.className+':'+p.specName);
 const missingPlayers=fight.players.filter(p=>{const record=p.parses?.Today?.[healer(p)?'hps':'dps'];return !Number.isFinite(record?.value)||record.compare!=='Parses'||record.version!==parseVersion||record.timeframe!=='Today';}).length;
 fight.parseStatus={version:parseVersion,state:!matched?'pending':missingPlayers?'partial':'available',compare:'Parses',fetchedAt:now,rankedCharacters,rankedValues,unmatchedValues,missingPlayers};
 fight.rankingStatus={version:rankingVersion,fetchedAt:now};
 delete fight.parsesError;
 if(missingPlayers||!matched){fight.parsesPendingAttempts=(fight.parsesPendingAttempts??0)+1;const recent=Date.parse(now)-(fight.date??0)<24*3600000,delay=recent?Math.min(60,5*2**Math.min(4,fight.parsesPendingAttempts-1))*minute:6*3600000;fight.parsesRetryAt=Date.parse(now)+delay;fight.parsesRetryVersion=parseVersion;}else{delete fight.parsesRetryAt;delete fight.parsesRetryVersion;delete fight.parsesPendingAttempts;}
 return matched;
}
