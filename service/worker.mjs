const origin='https://avanice.github.io';
const codePattern=/^[A-Za-z0-9]{16}$/;
export function reportCode(value){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='forever.warcraftlogs.com'&&!u.username&&!u.password&&/^\/reports\/[A-Za-z0-9]{16}\/?$/.test(u.pathname)?u.pathname.split('/')[2]:null;}catch{return null;}}
export default {async fetch(request,env){
 const u=new URL(request.url),headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Vary':'Origin'};
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
 try{
  if(u.pathname==='/health')return reply({status:'ok'});
  if(!env.DB||!env.QUEUE_TOKEN)return reply({error:'not_configured'},503);
  if(u.pathname.startsWith('/internal/')){
   if(request.headers.get('Authorization')!==`Bearer ${env.QUEUE_TOKEN}`)return reply({error:'unauthorized'},401);
   if(u.pathname==='/internal/pending'&&request.method==='GET')return reply({reports:(await env.DB.prepare("SELECT code,status,created_at,updated_at FROM reports WHERE status IN ('queued','loading') ORDER BY created_at LIMIT 20").all()).results});
   const code=u.pathname.split('/')[2];
   if(request.method!=='POST'||!codePattern.test(code))return reply({error:'not_found'},404);
   const body=await request.json();if(!['loading','available','unavailable','error','empty'].includes(body.status))return reply({error:'invalid_status'},400);
   await env.DB.prepare('UPDATE reports SET status=?,updated_at=?,error=? WHERE code=?').bind(body.status,Date.now(),String(body.error??'').slice(0,200),code).run();return reply({status:body.status});
  }
  if(u.pathname==='/reports'&&request.method==='POST'){
   if(request.headers.get('Origin')!==origin)return reply({error:'origin_not_allowed'},403);
   if(Number(request.headers.get('Content-Length')??0)>2048)return reply({error:'too_large'},413);
   const raw=await request.text();if(raw.length>2048)return reply({error:'too_large'},413);
   const code=reportCode(JSON.parse(raw).url);if(!code)return reply({error:'invalid_url'},400);
   const existing=await env.DB.prepare('SELECT code,status,created_at,updated_at FROM reports WHERE code=?').bind(code).first();if(existing)return reply(existing);
   // Only the hash is retained, and expires after an hour. No IPs or report credentials are stored.
   const now=Date.now(),ip=request.headers.get('CF-Connecting-IP')??'unknown';
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(env.QUEUE_TOKEN+ip+Math.floor(now/3600000))))).map(b=>b.toString(16).padStart(2,'0')).join('');
   // One atomic statement enforces limits even for concurrent submissions.
   const result=await env.DB.prepare(`INSERT OR IGNORE INTO reports(code,status,created_at,updated_at,submitter) SELECT ?,'queued',?,?,? WHERE (SELECT COUNT(*) FROM reports WHERE created_at>?)<40 AND (SELECT COUNT(*) FROM reports WHERE submitter=? AND created_at>?)<3 AND (SELECT COUNT(*) FROM reports WHERE status IN ('queued','loading'))<20`).bind(code,now,now,hash,now-3600000,hash,now-3600000).run();
   await env.DB.prepare('UPDATE reports SET submitter=NULL WHERE created_at<? AND submitter IS NOT NULL').bind(now-3600000).run();
   const row=await env.DB.prepare('SELECT code,status,created_at,updated_at FROM reports WHERE code=?').bind(code).first();return row?reply(row,202):reply({error:'queue_full'},429);
  }
  const code=u.pathname.split('/')[2];
  if(request.method==='GET'&&u.pathname===`/reports/${code}`&&codePattern.test(code)){const row=await env.DB.prepare('SELECT code,status,created_at,updated_at,error FROM reports WHERE code=?').bind(code).first();return row?reply(row):reply({error:'not_found'},404);}
  return reply({error:'not_found'},404);
 }catch{return reply({error:'request_failed'},400);}
}};
