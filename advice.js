'use strict';
// "What to check" cards for one damage dealer against the best player of the same spec in the same fight.
// Plain rules over log data. The log shows what differs, not why, so the wording stays "check".
globalThis.Advice=(()=>{
 const t=(ru,en)=>globalThis.I18n?.language==='en'?en:ru;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const stamp=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
 const flasks=new Set([17626,17627,17628,17629,1293740,1293741,1293742,1293743]);
 const autoShots=new Set([75,5019]); // Auto Shot, wand Shoot
 const support=['Paladin:Holy','Priest:Holy','Priest:Discipline','Shaman:Restoration','Druid:Restoration','Paladin:Protection','Warrior:Protection','Druid:Guardian'];
 const spec=p=>p.className+':'+p.specName;

 // The player to compare with: `preferred` when it fits, else the best of the same spec in this fight.
 function rival(fight,player,preferred){
  const fits=p=>p&&p.actorID!==player.actorID&&spec(p)===spec(player)&&fight.players.includes(p);
  if(fits(preferred))return preferred;
  return fight.players.filter(p=>fits(p)&&p.dps>player.dps).sort((a,b)=>b.dps-a.dps)[0]??null;
 }
 const effects=p=>p.consumables?.status==='available'?p.consumables.effects??[]:null;
 const isFlask=e=>e.observedBuff&&flasks.has(Number(e.spellID));
 const isFood=e=>e.observedBuff&&e.name==='Well Fed';

 // casts: {mine: Map(id -> {id,name,icon,count}), best: Map} or null when the events are not available.
 function analyze(fight,me,best,casts){
  const cards=[],fine=[];
  const deaths=(fight.deaths??[]).filter(d=>d.actorID===me.actorID).sort((a,b)=>a.timeMs-b.timeMs);
  if(deaths.length)cards.push({kind:'death',level:'bad',time:deaths[0].timeMs,ability:deaths[0].ability,left:Math.max(0,fight.durationMs-deaths[0].timeMs),count:deaths.length,rows:[]});
  else if(fight.deathsComplete)fine.push({kind:'alive'});

  const mine=effects(me),theirs=effects(best);
  if(casts){
   const consumed=new Set([...(mine??[]),...(theirs??[])].map(e=>Number(e.spellID)));
   const rows=[...casts.best.values()].filter(c=>!consumed.has(c.id)&&c.count>=5)
    .map(c=>({id:c.id,name:c.name,icon:c.icon,mine:casts.mine.get(c.id)?.count??0,best:c.count}));
   const auto=rows.filter(r=>autoShots.has(r.id)&&r.mine<r.best*.8);
   if(auto.length)cards.push({kind:'auto',level:'bad',less:Math.round(100*(1-auto[0].mine/auto[0].best)),rows:auto});
   const rare=rows.filter(r=>!autoShots.has(r.id)&&r.mine<r.best*.75).sort((a,b)=>(b.best-b.mine)-(a.best-a.mine)).slice(0,3);
   if(rare.length)cards.push({kind:'casts',level:'bad',rows:rare});
   if(!auto.length&&!rare.length&&rows.length)fine.push({kind:'casts'});
  }
  if(mine&&theirs){
   const rows=[];
   if(!mine.some(isFlask))rows.push({flask:true});else fine.push({kind:'flask'});
   if(mine.some(isFood))fine.push({kind:'food'});else if(theirs.some(isFood))rows.push({food:true});
   // Different flasks are equally fine; everything else the best player had and this one did not.
   const have=new Set(mine.map(e=>e.name));
   for(const e of theirs)if(!isFlask(e)&&!isFood(e)&&!have.has(e.name)){have.add(e.name);rows.push({id:Number(e.spellID),name:e.name});}
   if(rows.length)cards.push({kind:'consumables',level:'warn',rows:rows.slice(0,4)});
  }
  if(Number.isFinite(me.itemLevel)&&Number.isFinite(best.itemLevel)){
   const gap=best.itemLevel-me.itemLevel;
   if(gap>=3)cards.push({kind:'gear',level:'warn',mine:me.itemLevel,best:best.itemLevel,rows:[]});
   else fine.push({kind:'gear',mine:me.itemLevel,best:best.itemLevel});
  }
  return {cards,fine,less:best.dps>0?Math.round(100*(1-me.dps/best.dps)):0};
 }

 const number=n=>n.toLocaleString(globalThis.I18n?.locale??'ru-RU',{maximumFractionDigits:1});
 function words(card){
  switch(card.kind){
   case 'death':return [t('Смерть в бою','A death during the fight'),
    t('Первая смерть на '+stamp(card.time)+', до конца боя оставалось '+stamp(card.left)+'. Мёртвый персонаж не наносит урона, поэтому часть различий ниже может быть из-за этого.','First death at '+stamp(card.time)+' with '+stamp(card.left)+' left. A dead character deals no damage, so some differences below may come from this.'),
    t('Разобраться, от чего была смерть.','Find out what caused the death.')];
   case 'auto':return [t('Обычные выстрелы шли реже','Fewer automatic shots'),
    t('Автоматических выстрелов на '+card.less+'% меньше. Так бывает из-за движения, неудачной дистанции, позднего старта или задания в бою.','Automatic shots are '+card.less+'% lower. Movement, bad range, a late start or a fight assignment can all cause this.'),
    t('Посмотреть, где в бою были паузы.','Look for gaps during the fight.')];
   case 'casts':return [t('Важные способности нажимались реже','Key abilities were used less often'),
    t('Сравнение числа применений за этот бой.','Number of uses in this fight.'),
    t('Проверить, почему они не нажимались.','Check why they were not pressed.')];
   case 'consumables':return [t('Не все усиления использованы','Some consumables are missing'),
    t('Этого в логе не видно, а у лучшего было.','Not seen in the log, while the best player had it.'),
    t('Взять перед рейдом то, чего не хватает.','Bring the missing items to the raid.')];
   default:return [t('Вещи слабее','Weaker gear'),
    t('Средний уровень предметов '+number(card.mine)+' против '+number(card.best)+'.','Average item level '+number(card.mine)+' against '+number(card.best)+'.'),
    t('Сравнить вещи по слотам.','Compare gear slot by slot.')];
  }
 }
 const fineText=f=>({alive:t('Ни одной смерти','No deaths'),casts:t('Способности нажимались не реже','Abilities were used often enough'),flask:t('Настой был','Flask was active'),food:t('Еда была','Food buff was active')})[f.kind]
  ??t('Уровень вещей близок: ','Item level is close: ')+number(f.mine)+t(' и ',' and ')+number(f.best);
 const icon=row=>globalThis.Delta?.spellIcon(row.id,row.name,row.icon)??'<span></span>';
 function row(r){
  if(r.flask)return `<div class="advice-row"><span class="delta-icon">⚗</span><span>${t('Настой на 2 часа','2-hour flask')}</span><b><i>${t('нет','no')}</i></b></div>`;
  if(r.food)return `<div class="advice-row"><span class="delta-icon">🍖</span><span>${t('Сытость от еды','Food buff')}</span><b><i>${t('нет','no')}</i> / ${t('есть','yes')}</b></div>`;
  const value=r.best===undefined?`<i>${t('нет','no')}</i> / ${t('есть','yes')}`:`<i>${r.mine}</i> / ${r.best}`;
  return `<div class="advice-row">${icon(r)}<span>${esc(r.name)}</span><b>${value}</b></div>`;
 }
 const actions={auto:'timeline',casts:'timeline',death:'results',gear:'gear',consumables:'gear'};
 const card=(c,i)=>{const [title,text,todo]=words(c);return `<article class="advice-card" data-level="${c.level}"><span class="advice-number">${i+1}</span>
  <div><h3>${title}</h3><p>${text}</p><button type="button" data-advice-go="${actions[c.kind]}">${todo} →</button></div><div>${c.rows.map(row).join('')}</div></article>`;};
 const note=text=>`<div class="advice-hero"><h2>${text}</h2></div>`;

 function view(fight,me,best,result,hasCasts){
  const bar=(p,side,label)=>`<div class="advice-bar" data-side="${side}"><span>${esc(p.name)}${label?` <small>${label}</small>`:''}</span><div><i style="width:${100*p.dps/Math.max(me.dps,best.dps)}%"></i></div><b>${number(Math.round(p.dps))}</b></div>`;
  const behind=result.less>0;
  const headline=behind?t('Урона на '+result.less+'% меньше, чем у лучшего с той же специализацией.',result.less+'% less damage than the best player of the same spec.'):t('Урон не ниже, чем у игрока для сравнения.','Damage is not behind the compared player.');
  const main=result.cards[0];
  const top=result.cards.slice(0,3),rest=result.cards.slice(3);
  return `<div class="advice-hero"><small>${esc(fight.name)} · ${stamp(fight.durationMs)} · ${esc(me.name)}</small>
   <h2>${headline}${behind&&main?'<br>'+t('Главное: ','Main point: ')+words(main)[0].toLocaleLowerCase()+'.':''}</h2>
   ${bar(me,'b')}${bar(best,'a',t('для сравнения','compared with'))}<small>${t('Цифры — урон в секунду (DPS).','Numbers are damage per second (DPS).')}</small></div>
   ${top.length?`<h4>${t('Что проверить, по порядку','What to check, in order')}</h4>${top.map(card).join('')}`:`<h4>${t('Заметных различий по правилам сайта не найдено.','No notable differences found.')}</h4>`}
   ${rest.length?`<details class="advice-more"><summary>${t('Ещё','More')} · ${rest.length}</summary>${rest.map((c,i)=>card(c,i+3)).join('')}</details>`:''}
   ${result.fine.length?`<h4>${t('С этим всё в порядке','These are fine')}</h4><div class="advice-fine">${result.fine.map(f=>`<span>${fineText(f)}</span>`).join('')}</div>`:''}
   ${hasCasts?'':`<p class="description">${t('События боя недоступны, поэтому способности не сравнивались.','Fight events are unavailable, so abilities were not compared.')}</p>`}`;
 }

 async function mount(root,fight,me,preferred){
  if(!root)return;
  if(support.includes(spec(me))){root.innerHTML=note(t('Разбор пока есть только для бойцов. Лекарей и танков по урону не сравниваем.','The review covers damage dealers only for now. Healers and tanks are not compared by damage.'));return;}
  if(!Number.isFinite(me.dps)){root.innerHTML=note(t('В этом бою нет данных об уроне игрока.','There is no damage data for this player.'));return;}
  const best=rival(fight,me,preferred);
  if(!best){
   const alone=!fight.players.some(p=>p!==me&&spec(p)===spec(me));
   root.innerHTML=note(alone?t('В этом бою нет второго игрока той же специализации, сравнить не с кем.','No other player of this spec in the fight to compare with.'):t('Это лучший результат своей специализации в этом бою.','This is the best result for the spec in this fight.'));return;
  }
  root.innerHTML=note(t('Считаем…','Working…'));
  const packet=await BattleTimeline.load(fight).catch(()=>null);
  if(!root.isConnected)return;
  const counts=p=>Delta.series(packet,p.actorID,fight.durationMs,4000,'dps').counts;
  const casts=packet?.status==='available'&&fight.durationMs>0?{mine:counts(me),best:counts(best)}:null;
  root.innerHTML=view(fight,me,best,analyze(fight,me,best,casts),Boolean(casts));
  Delta.watch(root);
 }
 return {rival,analyze,view,mount};
})();
