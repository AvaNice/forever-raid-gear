const id=process.env.WCL_CLIENT_ID,secret=process.env.WCL_CLIENT_SECRET;
if(!id||!secret)throw Error('Missing repository secrets');
const tokenResponse=await fetch('https://www.warcraftlogs.com/oauth/token',{method:'POST',headers:{Authorization:`Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
if(!tokenResponse.ok)throw Error(`OAuth HTTP ${tokenResponse.status}`);
const {access_token:token}=await tokenResponse.json();console.log(`::add-mask::${token}`);
async function query(query,variables={}){const r=await fetch('https://www.warcraftlogs.com/api/v2/client',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(`API HTTP ${r.status}`);const b=await r.json();if(b.errors){console.log('Query rejected:',b.errors.map(e=>e.message).join('; ').replaceAll(token,'[hidden]').slice(0,1000));return null;}return b.data;}
console.log('CLASS CATALOG',JSON.stringify(await query('{gameData{classes{id name specs{id name}}}}')));
console.log('QUOTA',JSON.stringify(await query('{rateLimitData{limitPerHour pointsSpentThisHour pointsResetIn databaseLimitPerHour databasePointsSpentThisHour currentRequest}}')));
