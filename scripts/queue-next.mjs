import {execFileSync} from 'node:child_process';
const gh=args=>execFileSync('gh',args,{encoding:'utf8'});
const repo=process.env.GITHUB_REPOSITORY,run=Number(process.env.GITHUB_RUN_ID);
if(!repo||!run)throw Error('Run this continuation only inside Actions');
const pending=JSON.parse(gh(['run','list','--repo',repo,'--workflow','pages.yml','--limit','100','--json','databaseId,status'])).some(r=>r.databaseId!==run&&['pending','queued','waiting','requested'].includes(r.status));
if(pending)console.log('Another deployment or collection is already queued; it will resume the released version.');
else if(process.env.CONTINUE_LOADING==='true')gh(['workflow','run','pages.yml','--repo',repo,'--ref','main','-f','refresh=true']);
else if(/^\d+$/.test(process.env.WAKE_AT??'')&&Number(process.env.WAKE_AT)>0)gh(['workflow','run','collector-wake.yml','--repo',repo,'--ref','main','-f','wake_at='+process.env.WAKE_AT]);
