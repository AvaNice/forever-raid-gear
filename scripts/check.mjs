import {readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {siteFiles} from './site-files.mjs';
const source=resolve(process.argv[2]??'.');
const root=await readdir(source),folders=['collector','service','scripts'],files=[...root.filter(f=>/\.(js|cjs|mjs)$/.test(f))];
for(const folder of folders){try{for(const file of await readdir(resolve(source,folder)))if(/\.(js|cjs|mjs)$/.test(file))files.push(folder+'/'+file);}catch(e){if(e.code!=='ENOENT')throw e;}}
function run(args){const result=spawnSync(process.execPath,args,{cwd:source,stdio:'inherit'});if(result.status!==0)process.exit(result.status??1);}
await siteFiles(source);
for(const file of files)run(['--check',file]);
run(['check.cjs']);run(['--test',...files.filter(f=>/\.test\.(cjs|mjs|js)$/.test(f)).sort()]);
