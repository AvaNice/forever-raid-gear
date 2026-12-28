'use strict';
globalThis.MentorAnalysis=(()=>{
 const canonical=s=>String(s??'').replace(/\s*\(Rank \d+\)$/i,'').trim().toLowerCase();
 function analyze(packet,fight,player,names={},profile=globalThis.MentorSpecs?.get(player.className,player.specName)){
  const result={complete:false,profile:profile?.slug,rules:[],idle:[]};
  if(!profile||packet?.status!=='available'||!Array.isArray(packet.events)||!Number.isFinite(player.actorID))return result;
  if(packet.fightID!==undefined&&packet.fightID!==fight.id||packet.reportCode&&fight.reportCode&&packet.reportCode!==fight.reportCode||packet.endTime!==undefined&&fight.endTime!==undefined&&packet.endTime!==fight.endTime)return result;
  if(profile.specialized==='fury-basic'&&globalThis.FuryRules)return FuryRules.analyze(packet,fight,player,names);
  if(profile.specialized==='balance-basic'&&globalThis.BalanceRules)return BalanceRules.analyze(packet,fight,player,names);
  const labels=new Map([...(fight.masterData?.abilities??[]),...(packet.abilities??[])].map(a=>[a.gameID,a.name]));
  const name=id=>id===1?'melee':canonical(names[id]?.en??labels.get(id));
  const events=packet.events.map((r,i)=>({time:r[0],type:r[1],source:r[2],target:r[3],abilityID:r[4],amount:r[5],extra:r[6],stack:r[7],tick:r[8]===1,instance:r[11]??null,index:i})).filter(e=>Number.isFinite(e.time)&&e.time>=0&&e.time<=fight.durationMs).sort((a,b)=>a.time-b.time||a.index-b.index);
  const actors=new Map([...(fight.masterData?.actors??[]),...(packet.actors??[])].map(a=>[a.id,a]));
  const boss=id=>actors.get(id)?.type==='NPC'&&(actors.get(id)?.subType==='Boss'||actors.get(id)?.name===fight.name);
  const key=e=>JSON.stringify([e.target,e.instance]);
  const attacks=new Set(profile.attacks.map(canonical)),own=e=>e.source===player.actorID;
  const offensive=e=>own(e)&&boss(e.target)&&((e.type==='cast'&&attacks.has(name(e.abilityID)))||(e.type==='damage'&&!e.tick&&(e.abilityID===1||attacks.has(name(e.abilityID)))));
  function context(start,end,target=null,instance=null,{knownAbsence=false}={}){
   const window=events.filter(e=>e.time>start+200&&e.time<end-200);
   const ignored=e=>own(e)&&profile.ignoreOwnDebuffs?.includes(e.abilityID);
   const activeDebuffs=new Set();for(const e of events){if(e.time>start)break;if(e.target!==player.actorID||ignored(e))continue;if(['applydebuff','refreshdebuff'].includes(e.type))activeDebuffs.add(e.abilityID);if(e.type==='removedebuff')activeDebuffs.delete(e.abilityID);}if(!knownAbsence&&activeDebuffs.size)return null;
   if(window.some(e=>(e.type==='death'&&e.target===player.actorID)||(!knownAbsence&&e.target===player.actorID&&!ignored(e)&&['applydebuff','refreshdebuff'].includes(e.type))||(own(e)&&['dispel','interrupt','heal','resurrect'].includes(e.type))))return null;
   // Only the profile's known offensive casts may occur in this window. Support,
   // shapeshifts, potions, AoE, target switches and unknown casts exclude it.
   if(window.some(e=>own(e)&&e.type==='cast'&&(!attacks.has(name(e.abilityID))||!boss(e.target)||(target!==null&&(e.target!==target||e.instance!==instance)))))return null;
   if(window.some(e=>own(e)&&e.type==='damage'&&!e.tick&&e.amount>0&&(!boss(e.target)||(target!==null&&(e.target!==target||e.instance!==instance)))))return null;
   const hits=window.filter(e=>offensive(e)&&(target===null||e.target===target&&e.instance===instance));
   if(new Set(hits.map(key)).size!==1)return null;
   const unique=[...new Set(hits.map(e=>e.time))];
   if(unique.length<3||unique.at(-1)-unique[0]<2000)return null;
   // A few casts after a long movement/transition window do not establish
   // continuous offense for the entire gap.
   if(unique[0]-start>4000||end-unique.at(-1)>4000||unique.some((t,i)=>i>0&&t-unique[i-1]>4000))return null;
   return {events:hits,actions:unique.length};
  }
  for(const definition of profile.rules.filter(d=>!['arms-basic','mm-basic'].includes(d.type))){
   const rule={...definition,opportunities:0,incidents:[]},effect=canonical(definition.effect),shared=profile.sharedEffects?.map(canonical).includes(effect);
   const matching=e=>name(e.abilityID)===effect&&(definition.self?e.target===player.actorID:boss(e.target)&&(shared||own(e)));
   if(definition.type==='aura-gap'&&definition.sustained){
    const pending=new Map(),present=new Map();let alive=true;
    if(definition.self)for(const a of packet.initialAuras??[])if(a.actorID===player.actorID&&name(a.abilityID)===effect){const k=JSON.stringify([player.actorID,null]),ids=present.get(k)??new Set();ids.add(a.abilityID);present.set(k,ids);}
    function close(k,end,restored=null){const removal=pending.get(k);if(!removal)return;pending.delete(k);rule.opportunities++;
     const stream=events.filter(e=>e.time>removal.time+200&&e.time<end-200&&own(e)),clusters=[];let current=null;
     for(const e of stream){if(e.type==='cast'&&!attacks.has(name(e.abilityID))||e.type==='damage'&&!e.tick&&e.amount>0&&(!boss(e.target)||!definition.self&&key(e)!==k)||['heal','dispel','interrupt','resurrect'].includes(e.type)){current=null;continue;}if(!offensive(e)||!definition.self&&key(e)!==k)continue;if(!current||key(current.at(-1))!==key(e)||e.time-current.at(-1).time>4000){current=[e];clusters.push(current);}else current.push(e);}
     const windows=[];for(const c of clusters){const start=c[0].time,stop=c.at(-1).time;if(stop-start<definition.minMs||fight.durationMs-start<(definition.minRemainingMs??30000))continue;const ctx=context(start-201,stop+201,c[0].target,c[0].instance,{knownAbsence:true});if(!ctx)continue;windows.push({start,end:stop,events:ctx.events.length,trace:ctx.events});}
     if(!windows.length)return;rule.incidents.push({start:windows[0].start,end:windows.at(-1).end,duration:windows.at(-1).end-windows[0].start,activeMs:windows.reduce((n,w)=>n+w.end-w.start,0),removedAt:removal.time,removedAbilityID:removal.abilityID,groupEffect:shared||effect==='battle shout',restoredAt:restored?.time??null,windows:windows.map(({trace,...w})=>w),trace:[removal,...windows.flatMap(w=>w.trace),...(restored?[restored]:[])]});
    }
    for(const e of events){
     if(e.target===player.actorID&&e.type==='death'){for(const k of [...pending.keys()])close(k,e.time);alive=false;present.clear();continue;}
     if(e.target===player.actorID&&e.type==='resurrect'){alive=true;pending.clear();present.clear();continue;}
     if(!alive||!matching(e))continue;const k=key(e);
     const ids=present.get(k)??new Set();present.set(k,ids);
     if(e.type===(definition.self?'removebuff':'removedebuff')){ids.delete(e.abilityID);if(!ids.size&&!pending.has(k))pending.set(k,e);}
     if(['applybuff','refreshbuff','applydebuff','refreshdebuff'].includes(e.type)){ids.add(e.abilityID);close(k,e.time,e);}
    }
    for(const k of [...pending.keys()])close(k,fight.durationMs);
   }else if(definition.type==='early-refresh'){
    const active=new Map();for(const e of events){if(!own(e)||!boss(e.target)||name(e.abilityID)!==effect)continue;const k=key(e)+':'+e.abilityID;
     if(e.type==='removedebuff')active.delete(k);
     if(e.type==='applydebuff')active.set(k,e);
     if(e.type!=='refreshdebuff')continue;const old=active.get(k);active.set(k,e);if(!old)continue;rule.opportunities++;
     const age=e.time-old.time,cast=events.find(c=>own(c)&&c.type==='cast'&&c.abilityID===e.abilityID&&key(c)===key(e)&&Math.abs(c.time-e.time)<=200);
     if(!cast||age<(definition.minAgeMs??1000)||age>(definition.maxAgeMs??6000)||fight.durationMs-e.time<10000)continue;
     if(events.some(x=>x.target===player.actorID&&['death','resurrect'].includes(x.type)&&x.time>=old.time&&x.time<=e.time))continue;
     rule.incidents.push({start:cast.time,end:e.time,duration:0,evidenceStart:old.time,ageMs:age,effectID:e.abilityID,trace:[old,cast,e]});
    }
   }else if(definition.type==='proc-overwrite'){
    let active=null;for(const e of events){if(e.target!==player.actorID||name(e.abilityID)!==effect)continue;if(e.type==='removebuff'){active=null;continue;}if(e.type==='applybuff'){active=e;continue;}if(e.type!=='refreshbuff')continue;const previous=active;active=e;if(!previous)continue;rule.opportunities++;
     if(e.time-previous.time<definition.minMs||fight.durationMs-e.time<3000)continue;
     if(events.some(c=>own(c)&&['cast','begincast'].includes(c.type)&&name(c.abilityID)===canonical(definition.spender)&&c.time>=previous.time-200&&c.time<=e.time+500))continue;
     const ctx=context(previous.time,e.time);if(!ctx)continue;
     rule.incidents.push({start:previous.time,end:e.time,duration:e.time-previous.time,effectID:e.abilityID,trace:[previous,...ctx.events,e]});
    }
   }else if(definition.type==='aura-gap'){
    const pending=new Map();
    for(const e of events){if(!matching(e))continue;const k=key(e);
     if(e.type===(definition.self?'removebuff':'removedebuff')){if(!pending.has(k))pending.set(k,e);}
     if(['applybuff','refreshbuff','applydebuff','refreshdebuff'].includes(e.type)&&pending.has(k)){
      const start=pending.get(k);pending.delete(k);rule.opportunities++;const duration=e.time-start.time;
      if(duration<definition.minMs||e.time>fight.durationMs-3000)continue;
      const ctx=context(start.time,e.time,definition.self?null:e.target,definition.self?null:e.instance);if(!ctx)continue;
      rule.incidents.push({start:start.time,end:e.time,duration,target:e.target,instance:e.instance,actions:ctx.actions,trace:[start,...ctx.events,e]});
     }
    }
   }else if(definition.type==='proc-expired'){
    let active=null;
    for(const e of events){
     if(e.target!==player.actorID||name(e.abilityID)!==effect)continue;
     if(['applybuff','refreshbuff'].includes(e.type))active=e;
     if(e.type!=='removebuff'||!active)continue;
     const start=active;active=null;rule.opportunities++;
     if(e.time-start.time<definition.minMs||e.time>fight.durationMs-3000)continue;
     if(events.some(x=>x.time>=start.time-200&&x.time<=e.time+500&&((own(x)&&['cast','begincast'].includes(x.type)&&name(x.abilityID)===canonical(definition.spender))||(x.type==='dispel'&&x.target===player.actorID&&name(x.extra)===effect))))continue;
     const ctx=context(start.time,e.time);if(!ctx)continue;
     const targets=new Set(ctx.events.map(key));if(targets.size!==1)continue;
     rule.incidents.push({start:start.time,end:e.time,duration:e.time-start.time,actions:ctx.actions,trace:[start,...ctx.events,e]});
    }
   }else if(definition.type==='shot-gap'){
    const shots=events.filter(e=>own(e)&&boss(e.target)&&name(e.abilityID)===effect&&['damage','miss'].includes(e.type));
    for(let i=1;i<shots.length;i++){
     const a=shots[i-1],b=shots[i];if(key(a)!==key(b))continue;rule.opportunities++;
     if(b.time-a.time<definition.minMs||events.some(e=>own(e)&&e.type==='begincast'&&e.time>a.time&&e.time<b.time))continue;
     const ctx=context(a.time,b.time,b.target,b.instance);if(!ctx)continue;
     rule.incidents.push({start:a.time,end:b.time,duration:b.time-a.time,actions:ctx.actions,trace:[a,...ctx.events,b]});
    }
   }
   result.rules.push(rule);
  }
  // A bounded no-button interval with continuing melee is observable. No inference
  // of AFK, range, resources or lost casts for casters who simply stop doing damage.
  const casts=events.filter(e=>own(e)&&e.type==='cast');
  const idle={id:'melee-idle',type:'idle',label:'Нет завершённых нажатий при продолжающихся автоатаках',minMs:10000,opportunities:0,incidents:[]};
  for(let i=1;i<casts.length;i++){
   const a=casts[i-1],b=casts[i];idle.opportunities++;
   if(b.time-a.time<idle.minMs||events.some(e=>own(e)&&e.type==='begincast'&&e.time>a.time&&e.time<b.time))continue;
   const ctx=context(a.time,b.time);if(!ctx)continue;
   const autos=ctx.events.filter(e=>e.type==='damage'&&e.abilityID===1);if(autos.length<3||new Set(autos.map(key)).size!==1)continue;
   idle.incidents.push({start:a.time,end:b.time,duration:b.time-a.time,actions:autos.length,trace:[a,...autos,b]});
  }
  if(!profile.specialized)result.rules.push(idle);result.idle=idle.incidents;result.complete=true;
  if(profile.specialized==='arms-basic'&&globalThis.ArmsRules){const extra=ArmsRules.analyze(packet,fight,player,names);result.rules.push(...extra.rules);result.coverage=extra.coverage;result.version=extra.version;if(globalThis.FuryRules){const shout=FuryRules.analyzeBattleShout(packet,fight,player,names).rules.find(r=>r.id==='fury-shout-gap');if(shout){const at=result.rules.findIndex(r=>r.id==='gap-battle-shout');result.rules[at]={...shout,id:'gap-battle-shout',label:'Атаки без «Боевого крика»'};}}}
  if(profile.specialized==='mm-basic'&&globalThis.MarksmanshipRules){const extra=MarksmanshipRules.analyze(packet,fight,player,names);result.rules.push(...extra.rules);result.version=extra.version;}
  return result;
 }
 const evidenceRules=(audit,id=null)=>(audit?.rules??[]).filter(r=>r.incidents?.length&&(!id||r.id===id));
 function groups(records){
  const map=new Map();for(const record of records)for(const rule of record.metrics?.specAudit?.rules??[]){
   const g=map.get(rule.id)??{id:rule.id,title:rule.label,type:rule.type,advice:rule.advice,checked:0,opportunities:0,occurrences:0,examples:[]};
   if(rule.opportunities)g.checked++;g.opportunities+=rule.opportunities;g.occurrences+=rule.incidents.length;
   if(rule.incidents.length)g.examples.push({record,incidents:rule.incidents});map.set(rule.id,g);
  }
  return [...map.values()].map(g=>({...g,count:g.examples.length,recurring:g.occurrences>=3&&g.examples.length>=2})).sort((a,b)=>Number(b.recurring)-Number(a.recurring)||b.occurrences-a.occurrences);
 }
 const identity=p=>p.key??JSON.stringify([String(p.name??'').toLowerCase(),String(p.server??'').toLowerCase()]);
 function topPlayers(me,top){return [...new Map((top?.players??[]).filter(p=>(!p.className||p.className===me.className)&&(!p.specName||p.specName===me.specName)).map(p=>[identity(p),p])).values()].slice(0,20);}
 function talents(me,top,catalog){
  const core=globalThis.RetriAudit,valid=topPlayers(me,top).filter(p=>p.buildView?.status==='complete'&&!p.buildView.unresolved?.length),mine=core.ranks(me);
  const similarity=p=>{const r=core.ranks(p),ids=new Set([...Object.keys(mine),...Object.keys(r)]);let shared=0,all=0;for(const id of ids){shared+=Math.min(mine[id]??0,r[id]??0);all+=Math.max(mine[id]??0,r[id]??0);}return all?shared/all:0;};
  const matched=valid.filter(p=>similarity(p)>=.75);
  const list=catalog.flatMap(t=>(t.nodes??[]).map(n=>{const chosen=mine[n.definitionID]??0,distribution=matched.map(p=>core.ranks(p)[n.definitionID]??0),expected=core.median(distribution),picked=valid.filter(p=>(core.ranks(p)[n.definitionID]??0)>0).length;return {...n,mine:chosen,picked,total:valid.length,variantCount:matched.length,expected,rare:valid.length>=10&&chosen>0&&picked===0,missing:matched.length>=5&&expected>chosen&&distribution.filter(v=>v>=Math.ceil(expected)).length/matched.length>=.8};}));
  return {list,total:valid.length,matched:matched.length,variant:'similar-talents',complete:me.buildView?.status==='complete'&&!me.buildView.unresolved?.length};
 }
 function candidates(fights,fight,me){
  const core=globalThis.RetriAudit,rows=fights.filter(f=>f.encounterID===fight.encounterID&&f.difficulty===fight.difficulty&&f.kill===fight.kill&&f.durationMs/fight.durationMs>=.65&&f.durationMs/fight.durationMs<=1.5&&core.week(f.date)<=core.week(fight.date)).flatMap(f=>f.players.filter(p=>p.className===me.className&&p.specName===me.specName&&identity(p)!==identity(me)).map(p=>({fight:f,player:p,week:core.week(f.date),sameVariant:false})));
  if(!rows.length)return {players:[]};const period=Math.max(...rows.map(r=>r.week));return {period,players:[...new Map(rows.filter(r=>r.week===period).map(r=>[identity(r.player),r])).values()]};
 }
 return {VERSION:'observed-dps-1',canonical,analyze,evidenceRules,groups,topPlayers,talents,candidates};
})();
if(typeof module!=='undefined')module.exports=globalThis.MentorAnalysis;
