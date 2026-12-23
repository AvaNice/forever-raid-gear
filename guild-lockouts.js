'use strict';
globalThis.GuildLockouts=(()=>{
 // Blizzard's Forever EU schedule: Wednesday 05:00 CET = 04:00 UTC.
 // https://worldofwarcraft.blizzard.com/en-us/news/24320506/
 const WEEK=7*86400000,ANCHOR=Date.UTC(1970,0,7,4);
 const start=timestamp=>ANCHOR+Math.floor((Number(timestamp)-ANCHOR)/WEEK)*WEEK;
 const id=timestamp=>new Date(start(timestamp)).toISOString().slice(0,10);
 function normalize(value){
  if(['current','previous','all'].includes(value))return value;
  if(typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)){const date=Date.parse(value+'T04:00:00Z');if(Number.isFinite(date)&&id(date)===value)return value;}
  return 'current';
 }
 function period(value,now=Date.now()){
  const scope=normalize(value);if(scope==='all')return null;
  const from=scope==='current'?start(now):scope==='previous'?start(now)-WEEK:Date.parse(scope+'T04:00:00Z');
  return {start:from,end:from+WEEK,id:id(from)};
 }
 const contains=(timestamp,value,now)=>{const p=period(value,now);return !p||Number.isFinite(timestamp)&&timestamp>=p.start&&timestamp<p.end;};
 const filter=(fights,value,now)=>fights.filter(f=>contains(f.date,value,now));
 function reportMatches(report,value,now){const p=period(value,now);return !p||report.startTime<p.end&&(report.endTime??report.startTime)>=p.start;}
 function choices(reports,now=Date.now()){
  const ids=new Set([id(now),id(start(now)-WEEK)]);
  for(const r of reports){if(!Number.isFinite(r.startTime))continue;const end=Math.min(r.endTime??r.startTime,r.startTime+WEEK*52);for(let t=start(r.startTime);t<=end;t+=WEEK)ids.add(id(t));}
  return [...ids].sort().reverse();
 }
 function range(value,now=Date.now(),locale=globalThis.I18n?.locale??'ru-RU'){
  const p=period(value,now);if(!p)return '';
  const date=t=>new Date(t).toLocaleDateString(locale,{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
  return date(p.start)+' — '+date(p.end);
 }
 return {WEEK,start,id,normalize,period,contains,filter,reportMatches,choices,range};
})();
