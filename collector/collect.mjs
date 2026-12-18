import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import {groups,identity,reportRef,directGear,detailsGear,detailsPlayer} from './normalize.mjs';

const root=new URL('../',import.meta.url);
const config=JSON.parse(await readFile(new URL('config.json',import.meta.url),'utf8'));
const clientID=process.env.WCL_CLIENT_ID;
const clientSecret=process.env.WCL_CLIENT_SECRET;
if(!clientID||!clientSecret)throw new Error('Add WCL_CLIENT_ID and WCL_CLIENT_SECRET in GitHub Settings → Secrets and variables → Actions.');
// Fixed official hosts: credentials are never sent to user-provided URLs.
const tokenResponse=await fetch('https://www.warcraftlogs.com/oauth/token',{
  method:'POST',headers:{Authorization:`Basic ${Buffer.from(`${clientID}:${clientSecret}`).toString('base64')}`,'Content-Type':'application/x-www-form-urlencoded'},
  body:'grant_type=client_credentials',signal:AbortSignal.timeout(30000)
});
if(!tokenResponse.ok)throw new Error(`Warcraft Logs authorization failed: HTTP ${tokenResponse.status}`);
const {access_token:token}=await tokenResponse.json();
if(!token)throw new Error('Warcraft Logs did not return an access token');
if(process.env.GITHUB_ACTIONS)process.stdout.write(`::add-mask::${token}\n`);
let requests=0;
async function graphql(query,variables={}){
  if(++requests>65)throw new Error('Collector request budget exceeded');
  const response=await fetch('https://www.warcraftlogs.com/api/v2/client',{
    method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
    body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(60000)
  });
  if(!response.ok)throw new Error(`Warcraft Logs query failed: HTTP ${response.status}`);
  const body=await response.json();
  // Do not echo raw API bodies or OAuth responses to public job logs.
  if(body.errors?.length)throw new Error('Warcraft Logs rejected a GraphQL query. Check schema/permissions before publishing.');
  if(!body.data)throw new Error('Warcraft Logs query returned no data');
  return body.data;
}
const catalog=[];
for(const id of [3002,3003,3001]){
  const data=await graphql('query($id:Int!){worldData{zone(id:$id){id name encounters{id name}}}}',{id});
  const zone=data.worldData?.zone;
  if(!zone?.encounters?.length)throw new Error(`No encounters returned for Forever zone ${id}`);
  catalog.push(zone);
}
const snapshots=[];
const reportCacheFile=new URL('../.cache/report-details.json',import.meta.url);
let cachedReports={};try{cachedReports=JSON.parse(await readFile(reportCacheFile,'utf8'));}catch{}
const reportCache=new Map(Object.entries(cachedReports).filter(([,entry])=>Date.now()-entry.savedAt<3*24*3600000).map(([key,entry])=>[key,entry.data]));
for(const target of config.targets){
  const zone=catalog.find(z=>z.id===target.zoneID);
  const encounter=zone?.encounters.find(e=>e.id===target.encounterID);
  if(!encounter)throw new Error('Configured encounter is not in the expected Forever raid');
  const seen=new Set(),players=[],warnings=[];
  for(let page=1;page<=config.maxPages&&players.length<config.limit;page++){
    const result=await graphql(`query($id:Int!,$className:String!,$specName:String!,$page:Int!){worldData{encounter(id:$id){characterRankings(className:$className,specName:$specName,metric:dps,page:$page,includeCombatantInfo:true)}}}`,{id:target.encounterID,className:target.className,specName:target.specName,page});
    const rankings=result.worldData?.encounter?.characterRankings;
    if(!Array.isArray(rankings?.rankings))throw new Error('Unexpected rankings shape; refusing to publish guesses');
    for(const row of rankings.rankings){
      const key=identity(row);if(seen.has(key))continue;seen.add(key);
      const ref=reportRef(row);
      if(!ref){warnings.push('Result without a report/fight reference omitted');continue;}
      let equipment=directGear(row);
      let buildPlayer=row;
      if(!equipment){
        const cacheKey=`${ref.code}:${ref.fightID}`;
        if(!reportCache.has(cacheKey)){
          const detail=await graphql('query($code:String!,$fight:Int!){reportData{report(code:$code){playerDetails(fightIDs:[$fight],includeCombatantInfo:true)}}}',{code:ref.code,fight:ref.fightID});
          reportCache.set(cacheKey,detail.reportData?.report?.playerDetails);
          cachedReports[cacheKey]={savedAt:Date.now(),data:detail.reportData?.report?.playerDetails};
        }
        equipment=detailsGear(reportCache.get(cacheKey),row);
        buildPlayer=detailsPlayer(reportCache.get(cacheKey),row)??row;
      }
      // Keep exactly the top unique players. Missing gear is visible, never replaced with a lower rank.
      const build={talents:buildPlayer.combatantInfo?.talents??buildPlayer.talents??null,talentTree:buildPlayer.combatantInfo?.talentTree??buildPlayer.talentTree??null};
      players.push({rank:players.length+1,characterID:row.id??null,name:row.name,guild:row.guild?.name??'—',realm:row.server?.name??'',race:typeof buildPlayer.race==='string'?buildPlayer.race:null,actorID:Number.isInteger(buildPlayer.id)?buildPlayer.id:null,dps:Number(row.amount),equipment:equipment??Object.fromEntries(groups.map(slot=>[slot,[]])),build,gearAvailable:!!equipment,report:ref,reportURL:`https://forever.warcraftlogs.com/reports/${ref.code}#fight=${ref.fightID}`});
      if(players.length===config.limit)break;
    }
    if(!rankings.hasMorePages)break;
  }
  if(!players.length||!players.some(p=>p.gearAvailable))throw new Error('No usable real equipment found; existing published data will not be overwritten.');
  if(players.some(p=>!Number.isFinite(p.dps)))throw new Error('Invalid DPS returned by API');
  snapshots.push({...target,encounterName:encounter.name,metric:'dps',players,warnings});
  console.log(`Collected ${target.className}/${target.specName}: ${players.length} players, ${players.filter(p=>p.gearAvailable).length} with equipment.`);
}
const dataset={schemaVersion:1,source:'warcraftlogs',generatedAt:new Date().toISOString(),catalog,snapshots};
await mkdir(new URL('../.cache/',import.meta.url),{recursive:true});await writeFile(reportCacheFile,JSON.stringify(cachedReports));
const dir=new URL('data/',root);await mkdir(dir,{recursive:true});
const temp=new URL('live.json.tmp',dir),output=new URL('live.json',dir);
await writeFile(temp,JSON.stringify(dataset,null,2)+'\n');await rename(temp,output);
console.log(`Saved live dataset (${requests} API requests).`);
