import {readJSON,writeJSON} from './dataset.mjs';
import {needsParses,parseVersion} from './guild-parses.mjs';
import {buildGuildReview,applyFightItemLevels,classifyDeaths} from './guild-analysis.mjs';
export const guildConfig={id:841433,name:'I SHO',server:'PvP',region:'EU',url:'https://forever.warcraftlogs.com/guild/eu/pvp/i%20sho'};
export async function loadGuild(){const index=await readJSON('data/guild/index.json',{schemaVersion:1,guild:guildConfig,reports:[],players:[]});const reports=[];for(const header of index.reports){if(!/^[a-zA-Z0-9]+$/.test(header.code))throw Error('Invalid guild report code');reports.push(await readJSON(`data/guild/${header.code}.json`));}return {...index,reports};}
export async function saveGuild(data){
 const players=new Map();
 for(const r of data.reports){for(const f of r.fights??[]){applyFightItemLevels(f,r.fightCatalog?.find(c=>c.id===f.id));f.deaths=classifyDeaths(f);f.deathAnalysisVersion=2;}r.review=buildGuildReview(r);await writeJSON(`data/guild/${r.code}.json`,r);for(const f of r.fights??[])for(const p of f.players??[]){let entry=players.get(p.key);if(!entry){entry={key:p.key,name:p.name,server:p.server,className:p.className,reports:[],fightCount:0,lastSeen:0};players.set(p.key,entry);}if(!entry.reports.includes(r.code))entry.reports.push(r.code);entry.fightCount++;entry.lastSeen=Math.max(entry.lastSeen,f.date);}}
 const kills=data.reports.flatMap(r=>(r.fights??[]).filter(f=>f.kill));data.queue={...data.queue,pendingParses:kills.filter(f=>f.parseStatus?.version!==parseVersion||f.parseStatus?.state!=='available').length,dueParses:kills.filter(f=>needsParses(f)).length};
 const reports=data.reports.map(r=>({code:r.code,title:r.title,startTime:r.startTime,endTime:r.endTime,raids:[...new Map((r.fights??[]).filter(f=>f.zoneID).map(f=>[f.zoneID,{id:f.zoneID,name:f.raidName}])).values()],fightCount:r.fightCatalog?.length??0,collectedCount:r.fights?.length??0,chemistryCount:(r.fights??[]).reduce((n,f)=>n+f.players.filter(p=>p.consumables?.status==='available').length,0),parseUpdatedAt:(r.fights??[]).map(f=>f.parseStatus?.fetchedAt??'').sort().at(-1)??'',catalogVersion:r.catalogVersion??0,deathAnalysisVersion:2,file:`${r.code}.json`}));
 await writeJSON('data/guild/index.json',{...data,reports,players:[...players.values()].sort((a,b)=>a.name.localeCompare(b.name))});
}
