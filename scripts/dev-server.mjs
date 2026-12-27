import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,join} from 'node:path';
import {Readable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import {siteFiles,safeDataPath} from './site-files.mjs';
export async function createHandler({root=resolve('.'),fetchPublic=fetch}={}){
 const files=new Set(await siteFiles(root));return async(req,res)=>{try{
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
 const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\//,'')||'index.html',data=safeDataPath(path);
 if(!files.has(path)&&!data){res.writeHead(404);res.end();return;}
 let exists=false;try{exists=(await stat(join(root,path))).isFile();}catch{}
 res.setHeader('Cache-Control','no-store');
 if(!exists&&data){const remote=await fetchPublic('https://avanice.github.io/forever-raid-gear/'+path,{redirect:'error',signal:AbortSignal.timeout(60000)});res.writeHead(remote.status,{'Content-Type':'application/json'});if(req.method==='HEAD'||!remote.body){res.end();return;}Readable.fromWeb(remote.body).pipe(res);return;}
 if(!exists){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',path.endsWith('.html')?'text/html; charset=utf-8':path.endsWith('.js')?'text/javascript; charset=utf-8':path.endsWith('.css')?'text/css; charset=utf-8':path.endsWith('.json')?'application/json':path.endsWith('.png')?'image/png':'text/plain; charset=utf-8');
 if(req.method==='HEAD'){res.end();return;}if(path==='index.html'){res.end((await readFile(join(root,path),'utf8')).replaceAll('@@BUILD@@','development'));return;}createReadStream(join(root,path)).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(502);res.end('Preview request failed');}
};}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const port=Number(process.env.PORT??4173);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');createServer(await createHandler()).listen(port,'127.0.0.1',()=>console.log(`Forever Logs Helper: http://127.0.0.1:${port}\nMissing public /data/*.json files are read from the published site; no WCL API calls or credentials.`));

}
