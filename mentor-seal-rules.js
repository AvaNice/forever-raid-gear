'use strict';
globalThis.SealRules=(()=>{
 const VERSION='method-seals-1',COMMAND_ECHO=1311703,RIGHT_ECHO=1311704,BATCH=200;
 const source={url:'https://www.method.gg/wow-forever/class-guides/retribution-paladin/rotation-and-playstyle',patch:'1.60.1',updated:'2026-11-09'};
 const definitions=[
  {id:'early-spend',title:'Расходует «Отголосок повиновения» до 3 стаков',instruction:'Накопить 3 стака под «Печатью повиновения», затем переключиться на «Печать праведности» и расходовать их ударом.'},
  {id:'cancel-spend',title:'Возвращается к повиновению до расходования эха',instruction:'После перехода на праведность дождаться расходования «Эха повиновения» ударом, затем вернуться к повиновению.'},
  {id:'unsealed-attacks',title:'Продолжает автоатаки без активной печати',instruction:'Поддерживать печать во время атак. Проверить обновление эффекта после его окончания.'}
 ];
 const row=e=>({time:e[0],type:e[1],source:e[2],target:e[3],ability:e[4],amount:e[5],stack:e[7],tick:e[8]===1,hit:e[9]});
 const landed=e=>e.type==='damage'&&!e.tick&&e.amount>0&&![0,7,8,10,14].includes(e.hit);
 function analyze(packet,fight,p,names={}){
  const rules=definitions.map(d=>({...d,opportunities:0,incidents:[]})),byID=new Map(rules.map(r=>[r.id,r]));
  const coverage={complete:packet?.status==='available',talentKnown:p.buildView?.status==='complete'&&!(p.buildView.unresolved?.length),unsealedTalent:(p.buildView?.trees??[]).some(t=>(t.ranks?.[135222]??0)>0),sealEvents:0,explicitStackEvents:0,echoRemovals:0,checkedSwitches:0,skippedSwitches:0,capRefreshes:0};
  const result={version:VERSION,source,coverage,rules,disabled:[{id:'delay-at-cap',reason:'Задержка переключения при 3 стаках не объявляется ошибкой: нет полного состояния маны, GCD и доступности цели.'},{id:'return-delay',reason:'Задержка возврата к повиновению после расходования не оценивается без состояния ресурса и доступности действия.'}]};
  if(!packet||!Array.isArray(packet.events)||!coverage.complete){result.reason='Для точных правил нужен полный пакет событий.';return result;}
  const events=packet.events.map(row),labels=new Map([...(fight.masterData?.abilities??[]),...(packet.abilities??[])].map(a=>[a.gameID,a.name]));
  const name=id=>names[id]?.en??labels.get(id)??'',family=id=>/^Seal of Command(?:$| \()/i.test(name(id))?'command':/^Seal of Righteousness(?:$| \()/i.test(name(id))?'right':/^Seal of (?:the Crusader|Wisdom|Light|Justice|Fury)(?:$| \()/i.test(name(id))?'other':null;
  const own=events.filter(e=>e.source===p.actorID||e.target===p.actorID),echo={count:null,last:null,changed:null},active=new Map();let knownSeal=false,lastRemoval=null,pending=null,gap=null;
  const trace=e=>({time:e.time,type:e.type,abilityID:e.ability,stacks:Number.isInteger(e.stack)?e.stack:null});
  const near=(time,predicate,window=BATCH)=>own.filter(e=>Math.abs(e.time-time)<=window&&predicate(e));
  const autos=own.filter(e=>e.source===p.actorID&&e.ability===1&&landed(e));
  const inCombat=time=>fight.durationMs-time>=8000&&!own.some(e=>e.type==='death'&&e.target===p.actorID&&Math.abs(e.time-time)<1500);
  const activeFamily=()=>active.size===1?[...active.values()][0]:null;
  const context=(time,target)=>{const before=autos.filter(e=>e.time<time-BATCH&&time-e.time<=6000&&e.target===target).at(-1),after=autos.find(e=>e.time>time+BATCH&&e.time-time<=6000&&e.target===target);return {before,after};};
  function closeGap(){if(gap){if(gap.hits.length>=2&&gap.end-gap.start>1000&&inCombat(gap.start))byID.get('unsealed-attacks').incidents.push({start:gap.start,end:gap.end,label:gap.hits.length+' автоатак без печати',trace:[trace(gap.removal),...gap.hits.slice(0,4).map(trace)]});gap=null;}}
  for(const a of packet.initialAuras??[]){if(a.actorID!==p.actorID)continue;if(family(a.abilityID)){active.set(a.abilityID,family(a.abilityID));knownSeal=true;}if(a.abilityID===COMMAND_ECHO&&Number.isInteger(a.stacks)){echo.count=a.stacks;echo.last=echo.changed={time:0,type:'initial',ability:COMMAND_ECHO,stack:a.stacks};}}
  for(const e of own){
   if(e.target===p.actorID&&e.type==='death'){closeGap();active.clear();knownSeal=false;echo.count=null;pending=null;lastRemoval=null;continue;}
   if(e.target===p.actorID&&family(e.ability)&&['applybuff','refreshbuff','removebuff'].includes(e.type)){
    coverage.sealEvents++;if(e.type==='removebuff'){active.delete(e.ability);lastRemoval=e;if(knownSeal&&!active.size)gap={start:e.time,end:e.time,removal:e,hits:[]};}
    else {active.set(e.ability,family(e.ability));knownSeal=true;closeGap();}
   }
   if(e.target===p.actorID&&e.ability===COMMAND_ECHO){
    if(e.type==='applybuff'){echo.count=Number.isInteger(e.stack)?e.stack:1;echo.changed=echo.last={...e,stack:echo.count};}
    else if(['applybuffstack','removebuffstack'].includes(e.type)){if(Number.isInteger(e.stack)&&e.stack>=0&&e.stack<=3){echo.count=e.stack;echo.changed=echo.last=e;coverage.explicitStackEvents++;}else echo.count=null;}
    else if(e.type==='refreshbuff'){if(echo.count===3)coverage.capRefreshes++;if(echo.count!==null)echo.last={...e,stack:echo.count};}
    else if(e.type==='removebuff'){
     coverage.echoRemovals++;
     if(pending&&activeFamily()==='right'&&echo.count!==null&&echo.last&&e.time-echo.last.time<10000){
      const strikes=near(e.time,x=>x.source===p.actorID&&landed(x)&&[1,20424,25741].includes(x.ability)),hit=strikes.find(x=>x.ability===1)??strikes[0];
      if(hit&&e.time-pending.cast.time<=8000&&coverage.talentKnown&&coverage.unsealedTalent){
       const ctx=context(e.time,hit.target),ambiguous=near(pending.cast.time,x=>x.ability===COMMAND_ECHO&&x.type.endsWith('buffstack')).length>0;
       const eligible=ctx.before&&ctx.after&&inCombat(pending.cast.time)&&!ambiguous;if(eligible){byID.get('early-spend').opportunities++;coverage.checkedSwitches++;}else coverage.skippedSwitches++;
       if(echo.count>0&&echo.count<3&&pending.count===echo.count&&eligible){byID.get('early-spend').incidents.push({start:pending.cast.time,end:e.time,label:echo.count+' из 3 стаков',stacks:echo.count,trace:[trace(pending.stackEvent),trace(pending.cast),{...trace(e),stacks:echo.count},trace(hit),trace(ctx.after)]});}
      }else coverage.skippedSwitches++;
     }
     echo.count=0;echo.last=echo.changed=e;pending=null;
    }
   }
   if(e.source===p.actorID&&e.type==='cast'&&(e.target===-1||e.target===p.actorID||e.target==null)&&family(e.ability)){
    const f=family(e.ability);
    if(f==='right'){
     if(coverage.talentKnown&&coverage.unsealedTalent&&echo.count>0&&echo.count<=3&&echo.last)pending={cast:e,count:echo.count,stackEvent:echo.last};else {pending=null;coverage.skippedSwitches++;}
    }else if(f==='command'&&pending){
     if(coverage.talentKnown&&coverage.unsealedTalent&&e.time-pending.cast.time>BATCH&&e.time-pending.cast.time<=6000&&echo.count===pending.count&&echo.count>0){
      const consumed=near(e.time,x=>x.target===p.actorID&&x.ability===COMMAND_ECHO&&x.type==='removebuff').length;
      const attackBetween=own.some(x=>x.source===p.actorID&&landed(x)&&x.time>pending.cast.time&&x.time<=e.time+BATCH);
      const next=autos.find(x=>x.time>e.time+BATCH&&x.time-e.time<=6000),previous=next?context(pending.cast.time,next.target).before:null;
      byID.get('cancel-spend').opportunities++;
      if(!consumed&&!attackBetween&&previous&&next&&inCombat(e.time))byID.get('cancel-spend').incidents.push({start:pending.cast.time,end:e.time,label:'Переключение обратно без расходования '+echo.count+' стаков',stacks:echo.count,trace:[trace(pending.stackEvent),trace(pending.cast),trace(e),trace(next)]});
     }pending=null;
    }else if(f!=='right')pending=null;
   }
   if(e.source===p.actorID&&e.ability===1&&landed(e)&&knownSeal){byID.get('unsealed-attacks').opportunities++;if(!active.size&&lastRemoval&&e.time-lastRemoval.time>BATCH){if(!gap)gap={start:lastRemoval.time,end:e.time,removal:lastRemoval,hits:[]};gap.hits.push(e);gap.end=e.time;}}
  }
  closeGap();
  for(const r of rules){r.enabled=r.id==='unsealed-attacks'?coverage.sealEvents>0:coverage.talentKnown&&coverage.unsealedTalent&&coverage.explicitStackEvents>0;for(const i of r.incidents)i.trace.sort((a,b)=>a.time-b.time);}
  return result;
 }
 function findings(report){if(!report)return [];return report.rules.filter(r=>r.enabled&&r.incidents.length).map(r=>({id:'seal-'+r.id,title:r.title,kind:'confirmed',body:`Подтверждено эпизодов: ${r.incidents.length}. Правило: ${r.instruction}`,occurrences:r.incidents.length,opportunities:r.opportunities,instruction:r.instruction,ruleVersion:VERSION,source,evidence:r.incidents.map(i=>({...i,ruleId:r.id}))}));}
 return {VERSION,source,definitions,analyze,findings};
})();
if(typeof module!=='undefined')module.exports=globalThis.SealRules;
