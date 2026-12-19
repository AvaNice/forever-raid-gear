import {createAPI} from './api.mjs';
import {readJSON,writeJSON} from './dataset.mjs';
const api=await createAPI({...await readJSON('collector/config.json'),apiHost:'forever.warcraftlogs.com'});
const listing=await api.query('query{reportData{reports(guildName:"I SHO",guildServerSlug:"pvp",guildServerRegion:"eu",limit:10){data{code title startTime endTime visibility guild{id name}} has_more_pages}}}');
await writeJSON('.cache/guild-probe.json',listing);
console.log('GUILD REPORTS',JSON.stringify(listing.reportData));
const code=listing.reportData?.reports?.data?.[0]?.code;
if(code){
 const meta=await api.query('query($code:String!){reportData{report(code:$code){code title startTime endTime guild{id name} masterData{actors{id name type subType server}} fights{id encounterID name startTime endTime kill difficulty friendlyPlayers friendlySpecs bossPercentage wipeCalledTime}}}}',{code});
 const report=meta.reportData?.report,fight=report?.fights?.find(f=>f.encounterID>0&&f.kill);await writeJSON('.cache/guild-probe.json',{listing,report});
 console.log('REPORT META',JSON.stringify({code,actors:report?.masterData?.actors?.filter(a=>a.type==='Player').slice(0,3),fight}));
 if(fight){const sample=await api.query('query($code:String!,$fight:Int!){reportData{report(code:$code){playerDetails(fightIDs:[$fight],includeCombatantInfo:true) damage:table(fightIDs:[$fight],dataType:DamageDone) healing:table(fightIDs:[$fight],dataType:Healing) deaths:events(fightIDs:[$fight],dataType:Deaths,limit:10000){data nextPageTimestamp} ranks:rankings(fightIDs:[$fight],playerMetric:dps)}}}',{code,fight:fight.id},10,5);await writeJSON('.cache/guild-probe.json',{listing,report,fight:sample.reportData?.report});console.log('FIGHT RANKS',JSON.stringify(sample.reportData?.report?.ranks).slice(0,10000));}
}
