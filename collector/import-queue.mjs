const codePattern=/^[A-Za-z0-9]{16}$/;
async function request(path,body){
 const base=process.env.IMPORT_QUEUE_URL,token=process.env.IMPORT_QUEUE_TOKEN;
 if(!base||!token)return null;
 const u=new URL(base);if(u.protocol!=='https:'||u.hostname!=='forever-log-intake.peppyacorn65536.chatgpt.site')throw Error('Invalid intake origin');
 const headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
 if(process.env.IMPORT_QUEUE_BYPASS)headers['OAI-Sites-Authorization']=`Bearer ${process.env.IMPORT_QUEUE_BYPASS}`;
 const r=await fetch(new URL(path,u),{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error(`Report queue HTTP ${r.status}`);return r.json();
}
export async function intakePending(){try{return ((await request('/internal/pending'))?.reports??[]).filter(r=>codePattern.test(r.code));}catch{console.warn('Report queue unavailable; continuing already cached reports.');return [];}}

export async function intakeUpdate(code,status){if(!codePattern.test(code))throw Error('Invalid report code');try{return await request(`/internal/${code}`,{status});}catch{console.warn('Report queue status update deferred.');}}
