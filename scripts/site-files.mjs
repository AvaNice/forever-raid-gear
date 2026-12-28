import {readFile,readdir,lstat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
export async function siteFiles(source){
 const files=new Set(['index.html']);let html=await readFile(join(source,'index.html'),'utf8');try{html+='\n'+await readFile(join(source,'mentor.html'),'utf8');files.add('mentor.html');}catch(e){if(e.code!=='ENOENT')throw e;}
 for(const match of html.matchAll(/(?:src|href)="([^"?#]+)(?:[^\"]*)"/g)){
  const file=match[1];if(!/\.(js|css)$/.test(file))continue;
  if(!/^[a-zA-Z0-9-]+\.(js|css)$/.test(file))throw Error('Only local root-level scripts and styles can be published');
  files.add(file);
 }
 async function walk(folder){if((await lstat(join(source,folder))).isSymbolicLink())throw Error('Symlink in public assets');for(const name of await readdir(join(source,folder))){const file=folder+'/'+name,info=await lstat(join(source,file));if(info.isSymbolicLink())throw Error('Symlink in public assets');if(info.isDirectory())await walk(file);else files.add(file);}}
 for(const folder of ['locales','LICENSES'])await walk(folder);
 const assets=await lstat(join(source,'assets')).catch(error=>{if(error.code!=='ENOENT')throw error;});
 if(assets)await walk('assets');
 return [...files].sort();
}
export const safeDataPath=path=>/^data\/(live\.json|snapshots\/[0-9-]+\.json|(guild|imports)\/((index|[a-zA-Z0-9]+)\.json|timelines\/[a-zA-Z0-9]+-\d+\.json))$/.test(path);
export function outputPath(source,output){const root=resolve(source),target=resolve(output);if(target===root||root.startsWith(target+'/')||root.startsWith(target+'\\'))throw Error('Output must not contain source');return target;}
