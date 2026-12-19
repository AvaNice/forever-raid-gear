import {loadGuild,saveGuild} from './guild-store.mjs';
import {readJSON} from './dataset.mjs';
import {applyFightRaid} from './guild-analysis.mjs';
const guild=await loadGuild();
if(guild.reports.length){const dataset=await readJSON('data/live.json',{catalog:[]});for(const report of guild.reports)for(const fight of report.fights??[])applyFightRaid(fight,dataset.catalog??[]);await saveGuild(guild);console.log(`Rebuilt automatic reviews for ${guild.reports.length} guild reports without API calls.`);}
