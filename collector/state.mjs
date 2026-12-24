import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,rm,readdir,open} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {root} from './dataset.mjs';
const cwd=fileURLToPath(root),branch='codex/data',ref='refs/remotes/origin/'+branch;
const git=(args,options={})=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['pipe','pipe','pipe'],...options});
const exists=()=>git(['ls-remote','--heads','origin',branch]).trim().length>0;
if(process.argv[2]==='restore'){
 if(exists()){
  git(['fetch','--depth=1','origin',`+${branch}:${ref}`]);
  const paths=git(['ls-tree','-r','--name-only',ref]).trim().split('\n').filter(Boolean);
  for(const path of paths){if(!/^(data\/live\.json|data\/snapshots\/[0-9-]+\.json|data\/(guild|imports)\/((index|[a-zA-Z0-9]+)\.json|timelines\/[a-zA-Z0-9]+-\d+\.json)|\.queue\/state\.json)$/.test(path))throw Error('Unexpected durable data path');await mkdir(new URL('./',new URL(path,root)),{recursive:true});const output=await open(new URL(path,root),'w');try{git(['show',`${ref}:${path}`],{stdio:['ignore',output.fd,'pipe']});}finally{await output.close();}}
  console.log(`Restored durable queue (${paths.length} files).`);
 }else console.log('No durable queue yet; using the initial snapshot if provided.');
}else if(process.argv[2]==='save'){
 await mkdir(new URL('.cache/',root),{recursive:true});const index=fileURLToPath(new URL('.cache/durable-git-index',root));
 const env={...process.env,GIT_INDEX_FILE:index,GIT_AUTHOR_NAME:'Forever Gear data',GIT_AUTHOR_EMAIL:'55665610+AvaNice@users.noreply.github.com',GIT_COMMITTER_NAME:'Forever Gear data',GIT_COMMITTER_EMAIL:'55665610+AvaNice@users.noreply.github.com'};
 try{
  let parent=null;if(exists()){git(['fetch','--depth=1','origin',`+${branch}:${ref}`]);parent=git(['rev-parse',ref]).trim();}
  git(['read-tree','--empty'],{env});
  const paths=['data/live.json','.queue/state.json'];
  for(const folder of ['guild','imports'])try{for(const entry of await readdir(new URL(`data/${folder}/`,root))){if(entry==='timelines'){for(const file of await readdir(new URL(`data/${folder}/timelines/`,root))){if(!/^[a-zA-Z0-9]+-\d+\.json$/.test(file))throw Error('Unexpected timeline filename');paths.push(`data/${folder}/timelines/`+file);}continue;}if(!/^(index|[a-zA-Z0-9]+)\.json$/.test(entry))throw Error('Unexpected guild filename');paths.push(`data/${folder}/`+entry);}}catch(error){if(error.code!=='ENOENT')throw error;}
  try{for(const entry of await readdir(new URL('data/snapshots/',root))){if(!/^[0-9-]+\.json$/.test(entry))throw Error('Unexpected snapshot filename');paths.push('data/snapshots/'+entry);}}catch(error){if(error.code!=='ENOENT')throw error;}
  git(['add','-f','--',...paths],{env});const tree=git(['write-tree'],{env}).trim();
  if(parent&&tree===git(['rev-parse',`${parent}^{tree}`]).trim())console.log('Durable data unchanged.');
  else{const args=['commit-tree',tree,...(parent?['-p',parent]:[])];const commit=git(args,{env,input:'Update cached raid snapshots and queue\n'}).trim();git(['push','origin',`${commit}:refs/heads/${branch}`]);console.log('Saved durable queue and snapshots.');}
 }finally{await rm(index,{force:true});}
}else throw Error('Use restore or save');
