import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,access,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {selectRelease,promotion,validTag} from './release.mjs';
import {buildSite} from './build-site.mjs';
import {safeDataPath,siteFiles} from './site-files.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('Scheduled data refresh pins the deployed tag even when main contains unreleased code',()=>{
 assert.deepEqual(selectRelease({event:'schedule',ref:'refs/heads/main',production:{tag:'v1.2.0'},bootstrap:'v0.1.0'}),{tag:'v1.2.0',release:false});
 assert.deepEqual(selectRelease({event:'workflow_dispatch',production:{tag:'v1.2.0'},input:'v1.1.0'}),{tag:'v1.1.0',release:true});
 assert.deepEqual(selectRelease({event:'push',ref:'refs/tags/v1.3.0',production:{tag:'v1.2.0'}}),{tag:'v1.3.0',release:true});
 assert.throws(()=>selectRelease({event:'push',ref:'refs/heads/main',bootstrap:'v0.1.0'}));
});
test('Actual release control commits can be promoted and rolled back without touching main, data or the worktree',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'forever-release-test-'));try{
  const bare=join(folder,'remote.git'),work=join(folder,'work');await mkdir(work);const git=(args,cwd=work)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
  git(['init','--bare',bare],folder);git(['init','-b','main']);git(['config','user.name','Release test']);git(['config','user.email','release-test@example.invalid']);git(['remote','add','origin',bare]);await writeFile(join(work,'source.txt'),'first');git(['add','source.txt']);git(['commit','-m','first']);const first=git(['rev-parse','HEAD']);git(['tag','v0.1.0']);git(['branch','codex/data']);await writeFile(join(work,'source.txt'),'second');git(['commit','-am','second']);const second=git(['rev-parse','HEAD']);git(['tag','v0.1.1']);git(['push','origin','main','codex/data','--tags']);
  const helper=fileURLToPath(new URL('./release.mjs',import.meta.url)),activate=(tag,sha)=>execFileSync(process.execPath,[helper,'activate'],{cwd:work,env:{...process.env,RELEASE_TAG:tag,RELEASE_COMMIT:sha,DATA_COMMIT:first,GITHUB_RUN_ID:'test'},stdio:'pipe'});
  activate('v0.1.0',first);activate('v0.1.1',second);activate('v0.1.0',first);const actual=JSON.parse(git(['--git-dir',bare,'show','codex/production:production.json']));assert.equal(actual.tag,'v0.1.0');assert.equal(actual.previousTag,'v0.1.1');assert.equal(actual.releases['v0.1.1'],second);assert.equal(git(['--git-dir',bare,'rev-parse','main']),second);assert.equal(git(['--git-dir',bare,'rev-parse','codex/data']),first);assert.equal(git(['status','--porcelain']),'');
 }finally{if(!folder.startsWith(join(tmpdir(),'forever-release-test-')))throw Error('Unsafe test cleanup');await rm(folder,{recursive:true,force:true});}
});
test('Promotion records rollback history without altering the durable data branch, and rejects moved tags',()=>{
 const first=promotion(null,'v1.0.0','a'.repeat(40),'1'.repeat(40),'1'),second=promotion(first,'v1.1.0','b'.repeat(40),'2'.repeat(40),'2'),rollback=promotion(second,'v1.0.0','a'.repeat(40),'3'.repeat(40),'3');
 assert.equal(rollback.tag,'v1.0.0');assert.equal(rollback.previousTag,'v1.1.0');assert.equal(rollback.dataCommit,'3'.repeat(40));assert.equal(rollback.releases['v1.1.0'],'b'.repeat(40));assert.equal(second.tag,'v1.1.0');assert.throws(()=>promotion(rollback,'v1.0.0','c'.repeat(40),null,'4'),/moved/);
 for(const tag of ['main','v01.0.0','v1.0','v1.0.0-beta','../v1.0.0','v1.0.0\nmalicious'])assert.equal(validTag(tag),false);
});
test('Public packaging includes only referenced browser assets, notices and allowlisted cached data',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'forever-release-test-'));try{
  const source=join(folder,'source'),output=join(folder,'public');for(const dir of ['locales','LICENSES','data/guild','data/imports/timelines','.queue','service'])await mkdir(join(source,dir),{recursive:true});
  for(const [path,value]of Object.entries({'index.html':'<link href="style.css?v=@@BUILD@@"><script src="app.js?v=@@BUILD@@"></script>','app.js':'console.log("real");','style.css':'body{}','locales/en-ui.json':'{}','LICENSES/NOTICE.txt':'Third party notice','data/live.json':'{}','data/guild/index.json':'{}','data/imports/timelines/abc-1.json':'{}','data/private.json':'private','.queue/state.json':'private','service/worker.mjs':'private'}))await writeFile(join(source,path),value);
  await buildSite({source,output,tag:'v1.2.3',commit:'a'.repeat(40),dataCommit:'b'.repeat(40)});assert.match(await readFile(join(output,'index.html'),'utf8'),/v1.2.3-/);assert.doesNotMatch(await readFile(join(output,'index.html'),'utf8'),/@@BUILD@@/);assert.equal(JSON.parse(await readFile(join(output,'version.json'),'utf8')).tag,'v1.2.3');await access(join(output,'data/imports/timelines/abc-1.json'));
  for(const path of ['.queue/state.json','service/worker.mjs','data/private.json'])await assert.rejects(access(join(output,path)));
  const frontend=join(folder,'frontend-release');await buildSite({source,output:frontend,includeData:false});await assert.rejects(access(join(frontend,'data/live.json')));assert.equal(safeDataPath('data/../.env'),false);
 }finally{if(!folder.startsWith(join(tmpdir(),'forever-release-test-')))throw Error('Unsafe test cleanup');await rm(folder,{recursive:true,force:true});}
});
test('A top-level public asset directory cannot redirect packaging outside the selected source',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'forever-release-test-'));try{
  const source=join(folder,'source'),other=join(folder,'other');await mkdir(source);await mkdir(other);await writeFile(join(source,'index.html'),'<script src="app.js"></script>');await writeFile(join(source,'app.js'),'');await mkdir(join(source,'locales'));await writeFile(join(other,'private.txt'),'test-only private file');await symlink(other,join(source,'LICENSES'),'junction');await assert.rejects(siteFiles(source),/Symlink/);
 }finally{if(!folder.startsWith(join(tmpdir(),'forever-release-test-')))throw Error('Unsafe test cleanup');await rm(folder,{recursive:true,force:true});}
});
