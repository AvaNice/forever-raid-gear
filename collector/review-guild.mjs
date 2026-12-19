import {loadGuild,saveGuild} from './guild-store.mjs';
const guild=await loadGuild();
if(guild.reports.length){await saveGuild(guild);console.log(`Rebuilt automatic reviews for ${guild.reports.length} guild reports without API calls.`);}
