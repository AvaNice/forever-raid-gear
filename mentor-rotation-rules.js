'use strict';
globalThis.RotationRules=(()=>{
 const VERSION='rotation-observations-1';
 const source={url:'https://www.method.gg/wow-forever/class-guides/retribution-paladin/rotation-and-playstyle',patch:'1.60.1',updated:'2026-11-09'};
 const definitions=[
  {id:'judgement-before-consecration',title:'Освящение отодвигает «Правосудие» на одной цели',instruction:'На одной цели отслеживать КД «Правосудия» и ставить его выше «Освящения», учитывая задачи рейда.'},
  {id:'holy-before-consecration',title:'Освящение отодвигает «Священный удар» на одной цели',instruction:'На одной цели ставить «Священный удар» выше «Освящения». Отслеживать его КД отдельно; не менять этот порядок автоматически в AoE.'},
  {id:'cap-before-consecration',title:'Освящение отодвигает расходование 3 стаков',instruction:'После более приоритетных ударов расходовать 3 стака переключением на праведность, прежде чем вставлять «Освящение» на одной цели.'},
  {id:'return-before-consecration',title:'Освящение отодвигает возврат к повиновению',instruction:'После расходования эха возвращаться к повиновению перед «Освящением» на одной цели, если нет более приоритетного действия или отдельной задачи.'}
 ];
 const decode=e=>({time:e[0],type:e[1],source:e[2],target:e[3],abilityID:e[4],amount:e[5],stack:e[7],tick:e[8]===1,hit:e[9],targetInstance:e[11]??1});
 const landed=e=>e.type==='damage'&&e.amount>0&&![0,7,8,10,14].includes(e.hit);
 const rank=(p,id)=>(p.buildView?.trees??[]).reduce((n,t)=>n+(t.ranks?.[id]??0),0);
 function analyze(packet,fight,p,names={}){
  const rules=definitions.map(r=>({...r,opportunities:0,incidents:[]})),byID=new Map(rules.map(r=>[r.id,r]));
  const out={version:VERSION,source,complete:packet?.status==='available',rules,coverage:{consecrations:0,singleTargetSlots:0,excludedAoE:0,excludedRange:0,excludedDebuff:0,excludedUtility:0,excludedBuild:0},idle:[],sealTiming:{caps:[],returns:[],recasts:[]},idleThresholdMs:10000,limits:['Остаток маны и готовность GCD не записаны. КД — расчёт по клиенту, не событие готовности.','Это конкретные отклонения порядка действий от гайда, а не расчёт потерянных применений или DPS.','Одна цель означает одну наблюдаемую цель в окне; будущие адды и назначения заранее из событий не известны.']};
  if(!out.complete||!Array.isArray(packet?.events))return out;
  const build=p.buildView,valid=build?.status==='complete'&&!build.unresolved?.length;
  if(!valid){out.coverage.excludedBuild++;return out;}
  const events=packet.events.map(decode).filter(e=>Number.isFinite(e.time)&&e.time>=0&&e.time<=fight.durationMs).sort((a,b)=>a.time-b.time);
  const actors=new Map((packet.actors??fight.masterData?.actors??[]).map(a=>[a.id,a]));
  const labels=new Map((packet.abilities??[]).map(a=>[a.gameID,a.name]));
  const name=id=>names[id]?.en??labels.get(id)??'';
  const own=events.filter(e=>e.source===p.actorID),casts=own.filter(e=>e.type==='cast'&&![1,20424].includes(e.abilityID));
  const autos=own.filter(e=>e.abilityID===1&&landed(e));
  const support=e=>e.type==='cast'&&/^(Cleanse|Purify|Flash of Light|Holy Light|Lay on Hands|Hammer of Justice|Blessing of |Greater Blessing of |Divine Shield|Divine Protection|Redemption|Turn Evil|Repentance)/i.test(name(e.abilityID));
  const trace=e=>({time:e.time,type:e.type,abilityID:e.abilityID,stacks:Number.isInteger(e.stack)?e.stack:null});
  const sameTarget=e=>e.target+':'+e.targetInstance;
  const after=(time,id)=>casts.find(e=>e.time>time+200&&e.abilityID===id);
  const deaths=events.filter(e=>e.type==='death'&&e.target===p.actorID);
  const unsealed=rank(p,135222)>0,shield=rank(p,142627)>0,holyCooldown=shield?6000:10000,judgeCooldown=10000-1000*rank(p,135235);
  const debuffs=new Set(),buffs=new Set(),seals=new Map();let echo=null,cap=null,spent=null,lastHoly=null,lastJudge=null,capRecorded=false;
  const sealFamily=id=>/^Seal of Command(?:$| \()/i.test(name(id))?'command':/^Seal of Righteousness(?:$| \()/i.test(name(id))?'right':null;
  for(const a of packet.initialAuras??[])if(a.actorID===p.actorID){buffs.add(a.abilityID);const family=sealFamily(a.abilityID);if(family)seals.set(a.abilityID,family);if(a.abilityID===1311703&&Number.isInteger(a.stacks)){echo=a.stacks;if(echo===3)cap={time:0,type:'initial',abilityID:1311703,stack:3};}}
  const active=()=>seals.size===1?[...seals.values()][0]:null;
  for(const e of events){
   if(e.target===p.actorID){
    if(['applydebuff','refreshdebuff','applydebuffstack'].includes(e.type))debuffs.add(e.abilityID);
    if(e.type==='removedebuff')debuffs.delete(e.abilityID);
    if(['applybuff','refreshbuff','applybuffstack'].includes(e.type))buffs.add(e.abilityID);
    if(e.type==='removebuff')buffs.delete(e.abilityID);
    if(e.type==='death'){seals.clear();echo=null;cap=null;spent=null;lastHoly=null;lastJudge=null;}
    const family=sealFamily(e.abilityID);
    if(family){if(['applybuff','refreshbuff'].includes(e.type))seals.set(e.abilityID,family);if(e.type==='removebuff')seals.delete(e.abilityID);}
    if(e.abilityID===1311703){
     if(e.type==='applybuff'){echo=e.stack??1;cap=echo===3?e:null;capRecorded=false;}
     if(['applybuffstack','removebuffstack'].includes(e.type)){echo=Number.isInteger(e.stack)?e.stack:null;if(echo===3&&!cap){cap=e;capRecorded=false;}if(echo!==3)cap=null;}
     if(e.type==='removebuff'){
      const hit=own.find(a=>[1,20424,25741].includes(a.abilityID)&&landed(a)&&Math.abs(a.time-e.time)<=200);
      spent=active()==='right'&&hit?{...e,target:hit.target,targetInstance:hit.targetInstance}:null;echo=0;cap=null;
     }
    }
   }
   if(e.source!==p.actorID||e.type!=='cast')continue;
   if(e.abilityID===10333)lastHoly=e;
   if(e.abilityID===20271)lastJudge=e;
   if([20920,21084].includes(e.abilityID)){
    const previous=events.filter(a=>a.target===p.actorID&&sealFamily(a.abilityID)&&['applybuff','refreshbuff','removebuff'].includes(a.type)&&a.time<e.time-200).at(-1);
    if(previous&&previous.type!=='removebuff'&&previous.abilityID===e.abilityID&&e.time-previous.time<=20000)out.sealTiming.recasts.push({start:e.time,end:e.time,abilityID:e.abilityID,previousAt:previous.time,remainingMs:30000-(e.time-previous.time),classification:'early-refresh',trace:[trace(previous),trace(e)]});
    if(e.abilityID===21084&&cap&&!capRecorded){const attacks=autos.filter(a=>a.time>cap.time+200&&a.time<e.time-200);out.sealTiming.caps.push({start:cap.time,end:e.time,duration:e.time-cap.time,extraAttacks:attacks.length,utilityActions:casts.filter(a=>a.time>cap.time&&a.time<e.time&&support(a)).length,classification:'timing-only',trace:[trace(cap),...attacks.slice(0,5).map(trace),trace(e)]});capRecorded=true;}
    if(e.abilityID===20920&&spent){const attacks=autos.filter(a=>a.time>spent.time+200&&a.time<e.time-200);out.sealTiming.returns.push({start:spent.time,end:e.time,duration:e.time-spent.time,extraAttacks:attacks.length,utilityActions:casts.filter(a=>a.time>spent.time&&a.time<e.time&&support(a)).length,classification:'timing-only',trace:[trace(spent),...attacks.slice(0,5).map(trace),trace(e)]});spent=null;}
   }
   if(e.abilityID!==20924)continue;out.coverage.consecrations++;
   if(fight.durationMs-e.time<8000)continue;
   // Any observed second enemy (including a second instance) excludes the ST rule.
   const targets=new Set(events.filter(a=>a.type==='damage'&&a.amount>0&&Math.abs(a.time-e.time)<=8000&&actors.get(a.target)?.type==='NPC'&&actors.get(a.source)?.type!=='NPC').map(sameTarget));
   if(targets.size!==1){out.coverage.excludedAoE++;continue;}
   const swing=autos.filter(a=>Math.abs(a.time-e.time)<=400&&targets.has(sameTarget(a))&&actors.get(a.target)?.subType==='Boss').sort((a,b)=>Math.abs(a.time-e.time)-Math.abs(b.time-e.time))[0];
   if(!swing){out.coverage.excludedRange++;continue;}
   if(debuffs.size){out.coverage.excludedDebuff++;continue;}
   if(casts.some(a=>support(a)&&Math.abs(a.time-e.time)<=4000)){out.coverage.excludedUtility++;continue;}
   const manaException=[...buffs].some(id=>/clearcasting|free.?cast|illumination|divine favor/i.test(name(id)));
   if(manaException)continue;
   out.coverage.singleTargetSlots++;
   const extra=autos.filter(a=>a.time>e.time+200&&a.time<e.time+8000&&sameTarget(a)===sameTarget(swing));
   const context={start:e.time,end:e.time+2000,label:'Освящение при одной наблюдаемой цели',target:swing.target,targetName:actors.get(swing.target)?.name,costWitness:'Успешное Освящение ранга 5; мана до применения не измерена',confidence:'guide-deviation',trace:[trace(e),trace(swing)]};
   const holy=byID.get('holy-before-consecration');if(lastHoly){holy.opportunities++;const next=after(e.time,10333);
    if(e.time-lastHoly.time>=holyCooldown+1000&&next&&next.time-e.time<=5000&&!deaths.some(d=>d.time>=lastHoly.time&&d.time<=next.time))holy.incidents.push({...context,end:next.time,label:'Священный удар после Освящения',sincePreviousMs:e.time-lastHoly.time,nominalCooldownMs:holyCooldown,deferralMs:next.time-e.time,trace:[trace(lastHoly),trace(e),trace(swing),trace(next)].sort((a,b)=>a.time-b.time)});
   }
   const judge=byID.get('judgement-before-consecration');if(lastJudge){judge.opportunities++;const next=after(e.time,20271);
    if(e.time-lastJudge.time>=judgeCooldown+1000&&next&&next.time-e.time<=5000&&!deaths.some(d=>d.time>=lastJudge.time&&d.time<=next.time))judge.incidents.push({...context,end:next.time,label:'Правосудие после Освящения',sincePreviousMs:e.time-lastJudge.time,nominalCooldownMs:judgeCooldown,deferralMs:next.time-e.time,trace:[trace(lastJudge),trace(e),trace(swing),trace(next)].sort((a,b)=>a.time-b.time)});
   }
   const capRule=byID.get('cap-before-consecration');if(unsealed&&active()==='command'&&echo===3&&cap){capRule.opportunities++;const next=after(e.time,21084),hit=next?extra.find(a=>a.time<next.time-200):null;
    if(next&&hit&&next.time-e.time<=10000&&e.time-cap.time>=2000)capRule.incidents.push({...context,end:next.time,stacks:3,label:'3 стака удерживаются через Освящение и следующую автоатаку',capAt:cap.time,capHoldMs:next.time-cap.time,extraAttacks:extra.filter(a=>a.time<next.time-200).length,trace:[trace(cap),trace(e),trace(swing),trace(hit),trace(next)].sort((a,b)=>a.time-b.time)});
   }
   const returnRule=byID.get('return-before-consecration');if(unsealed&&active()==='right'&&spent){returnRule.opportunities++;const next=after(e.time,20920),hit=next?extra.find(a=>a.time<next.time-200&&sameTarget(a)===sameTarget(spent)):null;
    if(next&&hit&&next.time-e.time<=10000&&e.time-spent.time>=2000)returnRule.incidents.push({...context,end:next.time,label:'Возврат к повиновению после Освящения и лишней автоатаки',spentAt:spent.time,returnDelayMs:next.time-spent.time,extraAttacks:extra.filter(a=>a.time<next.time-200).length,trace:[trace(spent),trace(e),trace(swing),trace(hit),trace(next)].sort((a,b)=>a.time-b.time)});
   }
  }
  // Idle is a fact about absent completed actions, never an AFK or lost-DPS verdict.
  for(let i=1;i<casts.length;i++){const a=casts[i-1],b=casts[i];if(b.time-a.time<out.idleThresholdMs)continue;
   const attacks=autos.filter(e=>e.time>a.time+200&&e.time<b.time-200&&actors.get(e.target)?.subType==='Boss');
   if(attacks.length>=3&&!own.some(e=>e.type==='begincast'&&e.time>a.time&&e.time<b.time)&&!deaths.some(e=>e.time>=a.time&&e.time<=b.time))out.idle.push({start:a.time,end:b.time,duration:b.time-a.time,attacks:attacks.length,trace:[trace(a),...attacks.map(trace),trace(b)]});
  }
  return out;
 }
 function findings(report){if(!report)return [];return report.rules.filter(r=>r.incidents.length).map(r=>({id:'rotation-'+r.id,title:r.title,kind:'rotation',body:'Повторяемое отклонение порядка от Method. Полная готовность действия и потерянный DPS не измерены.',occurrences:r.incidents.length,opportunities:r.opportunities,instruction:r.instruction,ruleVersion:VERSION,source,evidence:r.incidents}));}
 return {VERSION,source,definitions,analyze,findings};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotationRules;
