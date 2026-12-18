import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
export const root=new URL('../',import.meta.url);
export async function readJSON(path,fallback){try{return JSON.parse(await readFile(new URL(path,root),'utf8'));}catch(error){if(error.code==='ENOENT'&&fallback!==undefined)return fallback;throw error;}}
export async function writeJSON(path,data){const url=new URL(path,root);await mkdir(new URL('./',url),{recursive:true});await writeFile(new URL(url.href+'.tmp'),JSON.stringify(data));await rename(new URL(url.href+'.tmp'),url);}
export async function loadDataset(){
 const dataset=await readJSON('data/live.json',{schemaVersion:1,source:'warcraftlogs',catalog:[],snapshots:[]});
 for(let i=0;i<dataset.snapshots.length;i++){
  const snapshot=dataset.snapshots[i];if(!snapshot.dataFile)continue;
  if(!/^snapshots\/[0-9-]+\.json$/.test(snapshot.dataFile))throw Error('Invalid snapshot path');
  dataset.snapshots[i]=await readJSON('data/'+snapshot.dataFile);
 }
 dataset.snapshots=dataset.snapshots.filter(s=>Array.isArray(s.players));
 return dataset;
}
