'use strict';
globalThis.RaidScope=(()=>{
 const raids=[{"id":3002,"name":"Hyjal Summit","encounters":[{"id":3337,"name":"Bandalar, Summit Guardian"},{"id":3338,"name":"Old Gloomlurker"},{"id":3345,"name":"Gharalis the Abyssal"},{"id":3346,"name":"Kathris the Haunted"},{"id":3344,"name":"Ancient of Decay"},{"id":3339,"name":"Time-Lost Battalion"},{"id":3340,"name":"Sylvestris Dusksong"},{"id":3341,"name":"Anara Chillwind"},{"id":3342,"name":"Elder Minderel"},{"id":3343,"name":"Tracker Stillwind"},{"id":3347,"name":"Council of Thorns"},{"id":3348,"name":"Nythus the Dreambound"},{"id":3349,"name":"The Wild King"}]},{"id":3003,"name":"Barrow Deeps","encounters":[{"id":3491,"name":"Chillhowl"},{"id":3486,"name":"Elder Tangleclaw"},{"id":3489,"name":"Khalith the Dreadspinner"},{"id":3483,"name":"Well of Sorrow"},{"id":3484,"name":"Amethrax"},{"id":3487,"name":"Del'lynar Songwood"},{"id":3485,"name":"Ravus and Darlissa"},{"id":3490,"name":"Sonya Darkhallow"},{"id":3488,"name":"Umbrinoth"}]},{"id":3001,"name":"Onyxia","encounters":[{"id":251084,"name":"Onyxia"}]}];
 const encounters=new Map(raids.flatMap(r=>r.encounters.map(e=>[e.id,r]))),zones=new Set(raids.map(r=>r.id));
 const isRaidFight=f=>encounters.has(f.encounterID);
 function filterReport(r){if(Array.isArray(r.fightCatalog))r.fightCatalog=r.fightCatalog.filter(isRaidFight);r.fights=(r.fights??[]).filter(isRaidFight);for(const f of r.fights){const raid=encounters.get(f.encounterID);f.zoneID=raid.id;f.raidName=raid.name;}r.raidScopeVersion=1;return r;}
 const isRaidHeader=h=>h.raidScopeVersion===1?h.fightCount>0:(h.raids??[]).some(r=>zones.has(Number(r.id)));
 function filterIndex(index){index.reports=(index.reports??[]).filter(isRaidHeader);const codes=new Set(index.reports.map(r=>r.code));index.players=(index.players??[]).map(p=>({...p,reports:(p.reports??[]).filter(c=>codes.has(c))})).filter(p=>p.reports.length);return index;}
 return {raids,isRaidFight,isRaidHeader,filterReport,filterIndex};
})();
if(typeof module!=='undefined')module.exports=globalThis.RaidScope;
