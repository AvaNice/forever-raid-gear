import {execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export const validTag=tag=>/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag??'');
export function selectRelease({event,ref,input,production,bootstrap}){
 const release=event==='push'&&ref?.startsWith('refs/tags/')||!!input;
 const tag=event==='push'?ref?.replace(/^refs\/tags\//,''):input||production?.tag||bootstrap;
 if(!validTag(tag))throw Error('An existing stable vX.Y.Z release tag is required');
 return {tag,release};
}
export function promotion(previous,tag,commit,dataCommit,run){
 if(!validTag(tag)||!/^[a-f0-9]{40}$/.test(commit))throw Error('Invalid release identity');
 if(previous?.releases?.[tag]&&previous.releases[tag]!==commit)throw Error('Release tag was moved; create a new tag instead');
 return {schemaVersion:1,tag,commit,dataCommit,previousTag:previous?.tag===tag?previous.previousTag??null:previous?.tag??null,run,activatedAt:new Date().toISOString(),releases:{...previous?.releases,[tag]:commit}};
}
const branch='codex/production',remoteRef='refs/remotes/origin/'+branch;
const git=(args,options={})=>execFileSync('git',args,{encoding:'utf8',stdio:['pipe','pipe','pipe'],...options}).trim();
async function production(){if(!git(['ls-remote','--heads','origin',branch]))return {value:null,commit:null};git(['fetch','--no-tags','--depth=1','origin',`+refs/heads/${branch}:${remoteRef}`]);return {value:JSON.parse(git(['show',`${remoteRef}:production.json`])),commit:git(['rev-parse',remoteRef])};}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const command=process.argv[2],previous=await production();
 if(command==='resolve'){
  const config=JSON.parse(await readFile('release-config.json','utf8')),selected=selectRelease({event:process.env.GITHUB_EVENT_NAME,ref:process.env.GITHUB_REF,input:process.env.REQUESTED_TAG,production:previous.value,bootstrap:config.bootstrapTag});
  git(['fetch','--no-tags','--depth=1','origin',`refs/tags/${selected.tag}:refs/tags/${selected.tag}`]);
  const commit=git(['rev-parse',`${selected.tag}^{commit}`]);promotion(previous.value,selected.tag,commit,null,null);
  const dataCommit=git(['ls-remote','--heads','origin','codex/data']).split(/\s/)[0];if(!/^[a-f0-9]{40}$/.test(dataCommit))throw Error('Durable data branch is missing');
  const refresh=!selected.release&&(process.env.GITHUB_EVENT_NAME==='schedule'||process.env.REQUEST_REFRESH==='true');
  const output={tag:selected.tag,commit,data_commit:dataCommit,release:String(selected.release),refresh:String(refresh)};
  if(process.env.GITHUB_OUTPUT)await writeFile(process.env.GITHUB_OUTPUT,Object.entries(output).map(([k,v])=>`${k}=${v}`).join('\n')+'\n',{flag:'a'});console.log(JSON.stringify(output));
 }else if(command==='activate'){
  const value=promotion(previous.value,process.env.RELEASE_TAG,process.env.RELEASE_COMMIT,process.env.DATA_COMMIT,process.env.GITHUB_RUN_ID),folder=await mkdtemp(join(tmpdir(),'forever-production-'));
  try{const env={...process.env,GIT_INDEX_FILE:join(folder,'index'),GIT_AUTHOR_NAME:'Forever Logs releases',GIT_AUTHOR_EMAIL:'55665610+AvaNice@users.noreply.github.com',GIT_COMMITTER_NAME:'Forever Logs releases',GIT_COMMITTER_EMAIL:'55665610+AvaNice@users.noreply.github.com'};
   const blob=git(['hash-object','-w','--stdin'],{input:JSON.stringify(value,null,2)+'\n'});git(['read-tree','--empty'],{env});git(['update-index','--add','--cacheinfo',`100644,${blob},production.json`],{env});const tree=git(['write-tree'],{env});const commit=git(['commit-tree',tree,...(previous.commit?['-p',previous.commit]:[])],{env,input:`Deploy ${value.tag}\n`});git(['push','origin',`${commit}:refs/heads/${branch}`]);console.log(`Active release: ${value.tag}`);
  }finally{if(!folder.startsWith(join(tmpdir(),'forever-production-')))throw Error('Unsafe temporary directory');await rm(folder,{recursive:true,force:true});}
 }else throw Error('Use resolve or activate');
}
