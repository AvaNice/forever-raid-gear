import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
const commit=execFileSync('git',['ls-remote','--heads','origin','codex/data'],{encoding:'utf8'}).trim().split(/\s/)[0];
if(!/^[a-f0-9]{40}$/.test(commit))throw Error('Missing durable data commit');
if(process.env.GITHUB_OUTPUT)await writeFile(process.env.GITHUB_OUTPUT,`commit=${commit}\n`,{flag:'a'});
console.log(`Published data snapshot: ${commit}`);
