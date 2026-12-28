'use strict';
globalThis.EnchantReview=(()=>{
 const source='https://www.method.gg/wow-forever/class-guides/retribution-paladin/enchants-and-consumables';
 const slots={head:'Голова',neck:'Шея',shoulders:'Плечи',back:'Плащ',chest:'Грудь',wrists:'Наручи',hands:'Перчатки',legs:'Ноги',feet:'Ботинки',weapon:'Оружие'};
 const guide={head:'+8 силы (Arcanum of Voracity)',neck:'+5 силы',shoulders:'Не определено в гайде',back:'+3 ловкости',chest:'+4 ко всем характеристикам',wrists:'+9 силы',hands:'+7 силы',legs:'+8 силы (Arcanum of Voracity)',feet:'+7 ловкости',weapon:'Рыцарь'};
 function observedPlayer(fight,reports,target){const original=fight.players.find(p=>p.name===target),signature=p=>JSON.stringify(Object.entries(p.equipment??{}).sort(([a],[b])=>a.localeCompare(b)).map(([slot,items])=>[slot,items.map(i=>i.itemID)])),score=p=>Object.values(p.equipment??{}).flat().reduce((n,i)=>n+(i.enchants?.length??0),0);let best=original;for(const alias of fight.aliases??[]){const candidate=reports.find(r=>r.code===alias.code)?.fights.find(f=>f.id===alias.id)?.players.find(p=>p.name===target);if(candidate&&signature(candidate)===signature(original)&&score(candidate)>score(best))best=candidate;}return best;}
 function peers(top,catalog){const core=globalThis.RetriAudit,seen=new Set();return (top?.players??[]).slice(0,20).filter(p=>{if(p.className&&p.className!=='Paladin'||p.specName&&p.specName!=='Retribution'||p.buildView?.status!=='complete'||p.buildView.unresolved?.length||core.variant(p,catalog)!=='unsealed-wrath')return false;const key=core.identity(p);if(seen.has(key))return false;seen.add(key);return true;});}
 function analyze(player,top,catalog){const core=globalThis.RetriAudit,variant=core.variant(player,catalog),supported=variant==='unsealed-wrath'&&player.buildView?.status==='complete'&&!player.buildView.unresolved?.length,sample=supported?peers(top,catalog):[];
  const rows=Object.entries(slots).map(([slot,label])=>{const item=player.equipment?.[slot]?.[0],actual=item?.enchants?.filter(e=>e.kind==='permanent')??[],temporary=item?.enchants?.filter(e=>e.kind==='temporary')??[];const tally=new Map();let known=0;
   for(const p of sample){const effects=p.equipment?.[slot]?.[0]?.enchants?.filter(e=>e.kind==='permanent')??[];if(!effects.length)continue;known++;for(const e of new Map(effects.map(e=>[Number(e.id),e])).values()){const v=tally.get(Number(e.id))??{id:Number(e.id),name:e.name,count:0};v.count++;tally.set(v.id,v);}}
   const row={slot,label,item,actual,temporary,known,total:sample.length,top:[...tally.values()].sort((a,b)=>b.count-a.count),guide:guide[slot],status:'unknown',advice:'Нет данных о постоянных чарах; отсутствие чар не установлено.'};
   if(!supported){row.advice='Нет полного подтверждённого билда Unsealed Wrath для этой проверки.';return row;}if(!actual.length)return row;
   const id=Number(actual[0].id);row.status='review';row.advice='Записанные чары известны. Отличие от гайда или большинства само по себе не доказывает худший DPS.';
   if(slot==='chest'&&id===928){row.status='replace';row.advice='Заменить +3 на +4 ко всем характеристикам: прибавка +1 к каждой характеристике. Это прямое улучшение того же эффекта; цену и доступность проверить отдельно.';}
   if(slot==='wrists'&&id===1883){row.status='replace';row.advice='Для цели «больше урона» заменить +7 интеллекта: Method предлагает +9 силы. Если в сопоставимой выборке преобладает +16 силы заклинаний, рассмотреть его как альтернативу для гибридного урона. Интеллект даёт ресурс; точный выигрыш без расчёта статов не установлен.';}
   if(slot==='feet'&&id===8489){row.status='replace';row.advice='Кандидат на замену: +7 ловкости вместо +5 силы заклинаний и брони. Это рекомендация гайда, а не гарантированный выигрыш для любого набора статов; ниже видно, поддерживают ли её топы.';}
   if((slot==='hands'&&id===8207)||(slot==='back'&&id===7667)||(slot==='weapon'&&id===1900)){row.status='keep';row.advice=slot==='weapon'?'Оставить: Рыцарь совпадает с рекомендацией для Deep Ret.':slot==='hands'?'Оставить: +10 силы уже выше +7 силы из предварительной таблицы гайда.':'Оставить: +5 ловкости уже выше +3 из предварительной таблицы гайда.';}
   if(['head','legs'].includes(slot)&&id===2543){row.status='compare';row.advice='Не менять ускорение вслепую на +8 силы: гайд предварительный. Проверить выбор топов ниже; оптимальность зависит от билда и статов.';}
   return row;
  });return {source,guidePatch:'1.60.1',guideUpdated:'2026-11-09',guidePreliminary:true,variant,supported,rows,sample:sample.length,knownCount:rows.filter(r=>r.actual.length).length};
 }
 return {source,analyze,peers,observedPlayer};
})();
if(typeof module!=='undefined')module.exports=globalThis.EnchantReview;
