'use strict';
globalThis.AppRoutes=(()=>{
 const classKeys=['paladin','warrior','hunter','rogue','priest','shaman','mage','warlock','druid'];
 const specKeys=[['protection','holy','retribution'],['arms','fury','protection'],['beastmastery','marksmanship','survival'],['assassination','combat','subtlety'],['discipline','holy','shadow'],['elemental','enhancement','restoration'],['arcane','fire','frost'],['affliction','demonology','destruction'],['balance','feral','guardian','restoration']];
 let pendingRank=null,pendingItem=null;
 const bounded=(value,min,max,fallback)=>{const n=Number(value);return value!==undefined&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;};
 const text=(value,max=250)=>typeof value==='string'?value.slice(0,max):'';
 const list=value=>text(value,4000).split(',').filter(Boolean).map(Number).filter(n=>Number.isSafeInteger(n)&&n>=0);
 const pairs=value=>new Map(text(value,4000).split(',').map(p=>p.split(':').map(Number)).filter(p=>p.length===2&&Number.isSafeInteger(p[0])&&p[0]>=0&&Number.isInteger(p[1])&&p[1]>=1&&p[1]<=20));
 function capture(){
  if(state.tab==='mentor'&&typeof MentorView!=='undefined')return MentorView.captureRoute();
  if(state.tab==='reports')return ReportView.captureRoute();
  if(state.tab==='guild'&&typeof GuildView!=='undefined')return GuildView.captureRoute();
  const params={class:classKeys[state.classIndex],spec:specKeys[state.classIndex][state.specIndex],raid:raids[state.raid].zone,top:state.sampleSize};
  if(state.tab==='raidPlan'){
   const selection=raidPlanState.routeSelection?.zone===raids[state.raid].zone?raidPlanState.routeSelection:raidPlanState.bosses.get(raids[state.raid].zone);
   return {parts:['raid-plan'],params:{...params,hours:raidPlanState.hours,attempts:selection?.defaultAttempts??raidPlanState.attempts,popularity:raidPlanState.threshold,bosses:selection?.ids?[...selection.ids].sort((a,b)=>a-b).join(','):undefined,bossAttempts:selection?.attempts?[...selection.attempts].sort((a,b)=>a[0]-b[0]).map(p=>p.join(':')).join(','):undefined,excluded:[...raidPlanState.excluded].sort((a,b)=>a-b).join(',')}};
  }
  return {parts:['top',({gear:'items',players:'players',consumables:'consumables'})[state.tab]??'items'],params:{...params,boss:bosses[state.boss],slot:state.slot,player:pendingRank??roster[state.player]?.rank??state.player+1,panel:state.playerPanel,peer:state.playerPanel==='compare'?state.peer:undefined,tree:state.talentTree,item:state.detail==='item'||state.item===pendingItem?state.item:undefined}};
 }
 function apply(route){
  const parts=route?.parts??[],p=route?.params??{};
  if(parts[0]==='mentor'&&typeof MentorView!=='undefined'){MentorView.applyRoute(route);state.tab='mentor';render();return;}
  if(parts[0]==='reports'){ReportView.applyRoute(route);state.tab='reports';render();return;}
  if(parts[0]==='guild'&&typeof GuildView!=='undefined'){
   GuildView.applyRoute(route);state.tab='guild';render();return;
  }
  const cls=classKeys.indexOf(p.class);state.classIndex=cls>=0?cls:0;
  const spec=specKeys[state.classIndex].indexOf(p.spec);state.specIndex=spec>=0?spec:0;
  const raid=raids.findIndex(r=>String(r.zone)===p.raid);state.raid=raid>=0?raid:0;bosses=raids[state.raid].bosses;
  const boss=bosses.indexOf(p.boss);state.boss=boss>=0?boss:0;
  state.sampleSize=Math.floor(bounded(p.top,1,20,20));state.slot=slots.some(s=>s[0]===p.slot)?p.slot:'neck';
  state.playerPanel=['talents','compare'].includes(p.panel)?p.panel:'gear';state.peer=p.peer===undefined?undefined:Math.floor(bounded(p.peer,1,20,1));state.talentTree=p.tree===undefined?null:Math.floor(bounded(p.tree,0,2,0));
  pendingRank=Math.floor(bounded(p.player,1,20,1));state.player=0;state.item=text(p.item,100)||null;pendingItem=state.item;state.detail=state.item?'item':'player';
  state.tab=parts[0]==='raid-plan'?'raidPlan':({players:'players',consumables:'consumables',items:'gear'})[parts[1]]??'gear';
  if(state.tab==='raidPlan'){
   raidPlanState.hours=bounded(p.hours,.25,12,4);raidPlanState.attempts=Math.floor(bounded(p.attempts,1,20,1));raidPlanState.threshold=bounded(p.popularity,1,100,30);raidPlanState.excluded=new Set(list(p.excluded));
   raidPlanState.bosses.clear();raidPlanState.routeSelection=p.bosses===undefined?null:{zone:raids[state.raid].zone,ids:new Set(list(p.bosses)),attempts:pairs(p.bossAttempts),defaultAttempts:raidPlanState.attempts};
  }else state.topTab=state.tab;
  $('classSelect').value=String(state.classIndex);renderSpecs();$('specSelect').value=String(state.specIndex);$('raidSelect').value=String(state.raid);
  generate();resolvePlayer();render();if(liveDataset&&state.tab!=='raidPlan')ensureSnapshot();
 }
 function resolvePlayer(){if(pendingRank===null||!liveDataset)return;const snapshot=realSnapshot();if(!Array.isArray(snapshot?.players))return;const found=roster.findIndex(p=>p.rank===pendingRank);state.player=found>=0?found:0;pendingRank=null;pendingItem=null;}
 AppRouter.start({capture,apply});
 return {capture,apply,resolvePlayer,clearPendingItem(){pendingItem=null;},reapply(){const route=AppRouter.read();if(!route)return false;apply(route);return true;}};
})();
