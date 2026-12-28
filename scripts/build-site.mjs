import {mkdir,readFile,writeFile,copyFile,readdir,lstat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {siteFiles,safeDataPath,outputPath} from './site-files.mjs';
export async function buildSite({source='.',output='public',tag='development',commit='local',dataCommit=null,includeData=true}={}){
 source=resolve(source);output=outputPath(source,output);await mkdir(output,{recursive:true});
 const files=await siteFiles(source);
 async function copy(file){const from=join(source,file);if((await lstat(from)).isSymbolicLink())throw Error('Symlink in public files');await mkdir(resolve(output,file,'..'),{recursive:true});await copyFile(from,join(output,file));}
 for(const file of files)await copy(file);
 for(const file of files.filter(f=>f.endsWith('.html'))){let html=await readFile(join(output,file),'utf8');html=html.replaceAll('@@BUILD@@',encodeURIComponent(tag+'-'+commit));await writeFile(join(output,file),html);}
 if(includeData){async function data(folder){let names;try{if((await lstat(join(source,folder))).isSymbolicLink())throw Error('Symlink in data');names=await readdir(join(source,folder));}catch(e){if(e.code==='ENOENT')return;throw e;}for(const name of names){const file=folder+'/'+name,info=await lstat(join(source,file));if(info.isSymbolicLink())throw Error('Symlink in data');if(info.isDirectory())await data(file);else if(safeDataPath(file))await copy(file);}}await data('data');}
 const version={tag,commit,dataCommit,builtAt:new Date().toISOString()};await writeFile(join(output,'version.json'),JSON.stringify(version,null,2)+'\n');return version;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const flags=Object.fromEntries(process.argv.slice(2).map((arg,i,all)=>arg.startsWith('--')?[arg.slice(2),all[i+1]]:[]).filter(pair=>pair.length));
 const version=await buildSite({source:flags.source??'.',output:flags.output??'public',tag:process.env.RELEASE_TAG??'development',commit:process.env.RELEASE_COMMIT??'local',dataCommit:process.env.DATA_COMMIT??null,includeData:!process.argv.includes('--no-data')});console.log(JSON.stringify(version));
}
