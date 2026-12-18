const id=process.env.WCL_CLIENT_ID,secret=process.env.WCL_CLIENT_SECRET;
if(!id||!secret)throw Error('Missing repository secrets');
const tokenResponse=await fetch('https://www.warcraftlogs.com/oauth/token',{method:'POST',headers:{Authorization:`Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
if(!tokenResponse.ok)throw Error(`OAuth HTTP ${tokenResponse.status}`);
const {access_token:token}=await tokenResponse.json();console.log(`::add-mask::${token}`);
async function query(query,variables={}){const r=await fetch('https://www.warcraftlogs.com/api/v2/client',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(`API HTTP ${r.status}`);const b=await r.json();if(b.errors){console.log('Query rejected:',b.errors.map(e=>e.message).join('; ').replaceAll(token,'[hidden]').slice(0,1000));return null;}return b.data;}
const schema=await query('{__type(name:"RateLimitData"){fields{name}}}');
const names=schema?.__type.fields.map(f=>f.name)??[];
const fields=['limitPerHour','pointsSpentThisHour','pointsResetIn','databaseLimitPerHour','databasePointsSpentThisHour','currentRequest'].filter(n=>names.includes(n)).join(' ');
if(!fields)throw Error('Quota schema unavailable');
console.log('QUOTA BEFORE',JSON.stringify((await query(`{rateLimitData{${fields}}}`))?.rateLimitData));
const ranks=await query(`{worldData{encounter(id:3337){characterRankings(className:"Paladin",specName:"Protection",metric:dps,page:1,includeCombatantInfo:true)}} rateLimitData{${fields}}}`);
console.log('RANKING COST',JSON.stringify(ranks?.rateLimitData));
const row=ranks?.worldData.encounter.characterRankings.rankings?.[0];
if(row){
 console.log('RANKING FIELDS',Object.keys(row).join(','),'RACE',JSON.stringify(row.race??null));
 console.log('RANKING GEAR',JSON.stringify(row.gear).slice(0,3000));
 console.log('RANKING TALENTS',JSON.stringify({talents:row.talents,points:row.talent_points}).slice(0,3000));
 console.log('SERVER',JSON.stringify(row.server));
 const ref=row.report;
 const details=await query(`query($code:String!,$fight:Int!){reportData{report(code:$code){playerDetails(fightIDs:[$fight],includeCombatantInfo:true)}} rateLimitData{${fields}}}`,{code:ref.code,fight:ref.fightID});
 console.log('PLAYER DETAILS COST',JSON.stringify(details?.rateLimitData));
 const pd=details?.reportData?.report?.playerDetails;
 const source=pd?.data?.playerDetails??pd?.playerDetails??pd?.data??pd;
 const all=Array.isArray(source)?source:Object.values(source??{}).flatMap(v=>Array.isArray(v)?v:[]);
 const actor=all.find(p=>p.name===row.name);
 if(actor){
  const buffs=await query('query($code:String!,$fight:Int!,$source:Int!){reportData{report(code:$code){table(fightIDs:[$fight],dataType:Buffs,sourceID:$source)}}}',{code:ref.code,fight:ref.fightID,source:actor.id});
  console.log('BUFF TABLE',JSON.stringify(buffs?.reportData?.report?.table).slice(0,12000));
 }

 const game=await query('query($id:Int!){characterData{character(id:$id){gameData}}}',{id:row.id});
 const data=game?.characterData?.character?.gameData;
 console.log('CHARACTER GAME DATA FIELDS',data?Object.keys(data).join(','):'none','RACE',JSON.stringify(data?.race??data?.character?.race??null));
 const events=await query('query($code:String!,$fight:Int!){reportData{report(code:$code){events(fightIDs:[$fight],dataType:CombatantInfo,limit:1){data}}}}',{code:ref.code,fight:ref.fightID});
 const event=events?.reportData?.report?.events?.data?.[0];
 console.log('COMBATANT EVENT FIELDS',Object.keys(event??{}).join(','),'RACE',JSON.stringify(event?.race??event?.raceID??null));
}
console.log('QUOTA AFTER',JSON.stringify((await query(`{rateLimitData{${fields}}}`))?.rateLimitData));
