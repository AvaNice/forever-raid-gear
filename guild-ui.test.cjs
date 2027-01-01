const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({URLSearchParams});vm.runInContext(fs.readFileSync(__dirname+'/guild-lockouts.js','utf8'),context);vm.runInContext(fs.readFileSync(__dirname+'/guild-ui.js','utf8'),context);const View=context.GuildView;vm.runInContext("const raids=[{zone:3002,name:'Hyjal Summit',bosses:['Boss']},{zone:3003,name:'Barrow Deeps',bosses:[]},{zone:3001,name:'Onyxia',bosses:['Onyxia']}]",context);
test.beforeEach(()=>{View.state.lockout='all';});
const fight=(date,code='abc')=>({key:code+':1',reportCode:code,id:1,name:'Boss',difficulty:3,date,durationMs:120000,kill:true,deaths:[],players:[{key:'one',name:'Player',className:'Hunter',specName:'Marksmanship',actorID:1,dps:1000},{key:'two',className:'Hunter',specName:'Marksmanship',dps:800}]});

vm.runInContext(fs.readFileSync(__dirname+'/raid-consumables.js','utf8'),context);
vm.runInContext(fs.readFileSync(__dirname+'/guild-pve-enchants.js','utf8'),context);

test('Missing enchants reuse Blizzard Armory items and choose enchants for the active spec and weapon type',()=>{
 vm.runInContext(fs.readFileSync(__dirname+'/tooltips.js','utf8'),context);
 const player={key:'one',name:'Player',className:'Druid'};
 const armory={talents:{main:{trees:[{name:'Balance',points:11},{name:'Restoration',points:40}]}},gear:[
  {slot:'BACK',itemID:44,name:'Unenchanted cloak',itemLevel:62,hasPermanentEnchant:false},
  {slot:'MAIN_HAND',itemID:55,name:'Unenchanted staff',hasPermanentEnchant:false,tooltip:{subtype:'Staff'}},
  {slot:'CHEST',itemID:66,name:'Enchanted robe',hasPermanentEnchant:true},
  {slot:'WRIST',itemID:68,name:'Lower rank bracers',hasPermanentEnchant:true,enchantments:['Enchanted: Healing Spells +15']},
  {slot:'RANGED',itemID:77,name:'Idol',hasPermanentEnchant:false,tooltip:{subtype:'Idol'}}
 ]};
 const html=View.renderImprovementEnchants(player,'Balance',armory);
 assert.match(html,/guild-armory-item.*data-tooltip-item="armory-BACK-44".*Unenchanted cloak.*class="guild-armory-missing-enchant"/s);
 assert.match(html,/Enchant Cloak - Greater Resistance/);
 assert.match(html,/Рекомендуемые чары.*Enchant Weapon - Insight/);
 assert.match(html,/Другие варианты чар.*Enchant 2H Weapon - Mighty Healing Power/);
 assert.match(html,/Lower rank bracers[\s\S]*guild-armory-enchant-upgrade[\s\S]*Enchant Bracer - Healing Power/);
 assert.doesNotMatch(html,/Enchant 2H Weapon - Spellblasting|Enchanted robe|Idol/);
 assert.match(html,/tabindex="0" data-tooltip-item="enchant-Enchant Cloak - Greater Resistance"/);
 assert.match(context.ItemTooltips.html('enchant-Enchant Cloak - Greater Resistance'),/\+5 All Resistances/);
 const overview=View.renderArmory(player,'Balance',armory);
 assert.match(overview,/Lower rank bracers[\s\S]*guild-armory-enchant-upgrade[\s\S]*Enchant Bracer - Healing Power/);
 assert.match(overview,/data-tooltip-item="enchant-Enchant Bracer - Healing Power"/);
 const rogue=View.renderImprovementEnchants({key:'two',className:'Rogue'},'Combat',{gear:[{slot:'NECK',itemID:88,name:'Necklace',hasPermanentEnchant:false}]});
 assert.match(rogue,/Enchant Necklace - Agility/);
});

test('Enchant review uses the latest usable gear snapshot within each recorded role',()=>{
 const player={key:'one',className:'Druid'};
 const now=Date.parse('2026-12-27T13:00:00Z');
 const fightRow=(name,specName,equipment,offset)=>{
  const f={...fight(now-offset,name.replace(/\W/g,'')),name};
  const p={...player,specName,equipment};
  return {f,p};
 };
 const current= {gear:[{slot:'CHEST',itemID:88,name:'Current Armory Chest',hasPermanentEnchant:false}]};
 const rows=[
  fightRow('Later healing fight','Restoration',{},0),
  fightRow('Latest DPS snapshot','Balance',{weapon:[{itemID:62,name:'Fight staff',
   iconURL:'https://wow.zamimg.com/images/wow/icons/large/inv_staff_01.jpg',
   enchants:[{kind:'temporary',name:'Wizard Oil'}]}]},1000),
  fightRow('Latest healing snapshot','Restoration',{wrists:[{itemID:51,name:'Recorded healing bracers',
   enchants:[{kind:'permanent',name:'Healing Spells +15'}]}],hands:[{itemID:61,name:'Unknown gloves'}]},2000),
  fightRow('Older DPS snapshot','Balance',{weapon:[{itemID:71,name:'Older weapon',enchants:[]}]},3000),
  fightRow('Tank fight','Guardian',{head:[{itemID:91,name:'Unknown tank helm'}]},4000)
 ];
 const html=View.renderImprovementEnchants(player,'Balance',current,rows);
 const [,damage,heals,tank]=html.split(/<div class="guild-improve-role" data-enchant-role="(?:damage|healer|tank)">/);
 assert.match(damage,/guild-role-icon" data-role="damage"/);
 assert.match(damage,/\(2 <span lang="ru">боя<\/span><span lang="en">fights<\/span>\)/);
 assert.match(heals,/\(2 <span lang="ru">боя<\/span><span lang="en">fights<\/span>\)/);
 assert.match(tank,/\(1 <span lang="ru">бой<\/span><span lang="en">fight<\/span>\)/);
 assert.match(damage,/Latest DPS snapshot.*inv_staff_01\.jpg.*Fight staff.*Enchant 2H Weapon - Spellblasting/s);
 assert.match(heals,/guild-role-icon" data-role="healer"/);
 assert.match(heals,/Latest healing snapshot.*Recorded healing bracers.*Healing Spells \+15.*Enchant Bracer - Healing Power.*Unknown gloves.*guild-armory-missing-enchant/s);
 assert.match(tank,/guild-role-icon" data-role="tank".*Unknown tank helm.*guild-armory-missing-enchant/s);
 assert.doesNotMatch(html,/Later healing fight|Older weapon|Current Armory Chest|Wizard Oil/);
 assert.match(View.renderImprovementEnchants(player,'Restoration',current,[rows[0]]),/Показан арсенал Blizzard.*Current Armory Chest/s);
 const singleRole=View.renderImprovementEnchants(player,'Restoration',current,[rows[2]]);
 assert.match(singleRole,/Recorded healing bracers/);
 assert.doesNotMatch(singleRole,/data-enchant-role/);
});

test('PvE enchant catalog covers every supported spec and separates upgrades from viable alternatives',()=>{
 const catalog=context.GuildPveEnchants;
 for(const [className,specs] of Object.entries(context.RaidConsumables.specs)){
  for(const spec of Object.keys(specs)){
   const profile=catalog.specs[className][spec];
   assert.ok(profile.wowtbc,className+' '+spec);
   for(const names of Object.values(profile.slots)){
    for(const name of [names].flat())assert.ok(catalog.enchants[name]?.description,name);
   }
   assert.equal(catalog.review({slot:'NECK',hasPermanentEnchant:false},className,spec).choices.length,1);
  }
 }
 const review=(item,c,s)=>catalog.review(item,c,s);
 const names=result=>Array.from(result.choices,choice=>choice.name);
 assert.deepEqual(names(review({slot:'OFF_HAND',inventoryType:'SHIELD'},'Paladin','Protection')),
  ['Enchant Shield - Excellent Stamina','Enchant Shield - Critical Strike']);
 assert.deepEqual(names(review({slot:'OFF_HAND',inventoryType:'WEAPONOFFHAND'},'Rogue','Combat')),['Enchant Weapon - Crusader']);
 assert.deepEqual(names(review({slot:'OFF_HAND',inventoryType:'HOLDABLE'},'Druid','Restoration')),
  ['Enchant Off-Hand - Excellent Spirit','Enchant Off-Hand - Wisdom']);
 assert.equal(review({slot:'RANGED',tooltip:{subtype:'Wand'}},'Mage','Fire').missing,false);
 assert.deepEqual(names(review({slot:'RANGED',tooltip:{subtype:'Crossbow'}},'Hunter','Marksmanship')),['SAF-T Ultra Precision Scope']);
 assert.equal(review({slot:'LEGS',itemLevel:44},'Paladin','Protection').choices.length,0);
 assert.equal(review({slot:'WRIST',enchantments:['Enchanted: Spirit +9']},'Druid','Restoration').upgrade,false);
 assert.equal(review({slot:'WRIST',enchantments:['Enchant Bracer - Lesser Healing Power']},'Druid','Restoration').upgrade,true);

 const gear={talents:{main:{trees:[{name:'Feral',points:41}]}},gear:[{slot:'WRIST',itemID:55,name:'Feral bracers'}]};
 assert.match(View.renderImprovementEnchants({className:'Druid'},'Guardian',gear),/Enchant Bracer - Superior Deflection/);
});

test('Consumable review counts and lists fights within the role played',()=>{
 vm.runInContext(fs.readFileSync(__dirname+'/consumables-ui.js','utf8'),context);
 const now=Date.parse('2026-12-27T12:00:00Z');
 const rum={itemID:21151,name:'Rumsey Rum Black Label',category:'food',activeAtStart:true,observedBuff:true};
 const records=[
  ['Damage used','Shadow',[rum]],['Damage missing','Shadow',[]],['Healing used','Holy',[rum]],['Discipline used','Discipline',[rum]],
  ['Unreviewed healer fight','Holy',undefined]
 ].map(([name,specName,effects],index)=>{
  const f={...fight(now-index*60000,'role'+index),name};
  Object.assign(f.players[0],{className:'Priest',specName,consumables:effects&&{status:'available',castsAvailable:true,effects}});
  return f;
 });
 // The latest fight was healing, but the profile's main role takes precedence.
 records[2].date=now+1000;
 const html=View.renderImprovement(records,'one',now,'damage');
 assert.match(html,/data-consumable-role="damage"[^]*data-consumable-role="healer"/);
 const damage=html.split('data-consumable-role="damage"')[1].split('data-consumable-role="healer"')[0];
 const healer=html.split('data-consumable-role="healer"')[1].split('<h3>Смерти на убийствах')[0];
 assert.match(damage,/guild-role-icon" data-role="damage"/);
 assert.match(healer,/guild-role-icon" data-role="healer"/);
 assert.match(damage,/\(2 <span lang="ru">боя<\/span><span lang="en">fights<\/span>\)/);
 assert.match(healer,/\(3 <span lang="ru">боя<\/span><span lang="en">fights<\/span>\)/);
 assert.doesNotMatch(healer,/Unreviewed healer fight/);
 assert.match(damage,/Rumsey Rum Black Label<\/span><\/span>[^]*?<span>Использовано<\/span> 1<\/span><span class="player-consume-missed"><span>Пропущено<\/span> 1/);
 assert.doesNotMatch(healer.split('<details')[0],/Rumsey Rum Black Label/);
 assert.match(healer,/Rumsey Rum Black Label/);
 assert.match(damage,/Damage used.*Damage missing/s);
 assert.doesNotMatch(damage,/Healing used|Discipline used/);
 assert.match(healer,/Healing used.*Discipline used/s);
 assert.doesNotMatch(healer,/Damage used|Damage missing/);
 const singleRole=View.renderImprovement(records.slice(0,2),'one',now,'damage');
 assert.match(singleRole,/Rumsey Rum Black Label/);
 assert.doesNotMatch(singleRole,/data-consumable-role/);
 const restoration=fight(now,'restoration');
 Object.assign(restoration.players[0],{className:'Druid',specName:'Restoration',consumables:{status:'available',castsAvailable:true,effects:[rum]}});
 const restoSummary=View.renderImprovement([restoration],'one',now,'healer').split('<details class="guild-improve-fights">')[0];
 assert.match(restoSummary,/Kreeg&#39;s Stout Beatdown<\/span><\/span><small class="player-consume-alternatives">[^]*?<small class="player-consume-buff-hint"><span>Более сильная замена для<\/span> Rumsey Rum Black Label<\/small><small class="player-consume-fight-count"><span><span>Использовано<\/span> 1<\/span><span class="player-consume-missed"><span>Пропущено<\/span> 0/);
});

test('What to Improve uses the two most recent lockouts the player actually raided',()=>{
 const now=Date.parse('2026-12-27T12:00:00Z');
 const makeFight=(date,name,participated=true)=>{
  const f={...fight(Date.parse(date),name.replace(/\W/g,'')),name};
  if(!participated)f.players.shift();
  else f.players[0].parses={Today:{dps:{compare:'Parses',version:6,timeframe:'Today',value:45}}};
  return f;
 };
 const newest=makeFight('2026-12-12T12:00:00Z','Latest personal fight');
 const lastWeek=makeFight('2026-11-21T12:00:00Z','Previous personal fight');
 const recentGuild=makeFight('2026-12-26T12:00:00Z','Guild only fight',false);
 const interveningGuild=makeFight('2026-12-02T12:00:00Z','Guild during pause',false);
 const older=makeFight('2026-11-15T12:00:00Z','Older personal fight');
 const html=View.renderImprovement([lastWeek,recentGuild,older,newest,interveningGuild],'one',now,'damage');
 assert.match(html,/Два последних рейдовых КД, в которых участвовал этот игрок/);
 assert.ok(html.includes(context.GuildLockouts.range(context.GuildLockouts.id(newest.date),now)));
 assert.ok(html.includes(context.GuildLockouts.range(context.GuildLockouts.id(lastWeek.date),now)));
 assert.match(html,/Latest personal fight/);
 assert.match(html,/Previous personal fight/);
 assert.doesNotMatch(html,/Guild only fight|Guild during pause|Older personal fight/);
});

test('What to Improve shows kill deaths and excludes deaths in the final 15 seconds of a wipe',()=>{
 for(const file of ['consumables-ui.js','combat-details.js','guild-mechanic-view.js'])
  vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),context);
 const now=Date.parse('2026-12-27T12:00:00Z');
 const old=fight(Date.parse('2026-12-16T03:59:59Z'),'old');
 old.players[0].equipment={head:[{name:'Old item',enchants:[]}]};
 const wipe=fight(Date.parse('2026-12-20T12:00:00Z'),'wipe');
 Object.assign(wipe,{kill:false,startTime:5000,wipeCalledTime:105000,deathsComplete:true,deaths:[
  {actorID:1,timeMs:84999,ability:'Early wipe death'},{actorID:1,timeMs:104999,ability:'Just before final 15 seconds'},
  {actorID:1,timeMs:105000,ability:'At last-15 boundary'},{actorID:1,timeMs:119000,ability:'End of wipe'},
  {actorID:2,timeMs:90000,ability:'Other player'}
 ]});
 const healer=wipe.players[0];
 Object.assign(healer,{className:'Druid',specName:'Restoration',equipment:{
  head:[{name:'Missing chant',enchants:[]}],chest:[{name:'Unknown chant'}],
  weapon:[{name:'Already enchanted',enchants:[{kind:'permanent',id:5}]}]
 },consumables:{status:'available',castsAvailable:true,classBuffsAtPull:['Arcane Brilliance'],effects:[
  {name:"Cleric's Elixir",itemID:250332,category:'elixir',observedBuff:true}
 ]}});
 const kill={...fight(Date.parse('2026-12-26T12:00:00Z'),'kill'),encounterID:1084};
 const rank=value=>({compare:'Parses',version:6,timeframe:'Today',value});
 kill.players[0]={...healer,parses:{Today:{hps:rank(52),dps:rank(1)}},
  consumables:{...healer.consumables,classBuffsAtPull:[],effects:[
   {name:"Greater Cleric's Elixir",itemID:250333,category:'elixir',observedBuff:true},
   {name:"Elixir of Sages",itemID:250338,category:'elixir',observedBuff:true}
  ]}};
 kill.deaths=[{actorID:1,timeMs:40000,ability:'Early death on kill'},{actorID:1,timeMs:119000,ability:'Late death on kill'}];
 const fallback=fight(Date.parse('2026-12-26T13:00:00Z'),'fallback');
 Object.assign(fallback,{kill:false,deathsComplete:true,deaths:[{actorID:1,timeMs:100000,ability:'Wipe without a call'}]});
 const otherBoss={...wipe,key:'other:1',reportCode:'other',name:'Other boss',encounterID:999,deaths:[]};
 const html=View.renderImprovement([old,wipe,kill,fallback,otherBoss],'one',now);
 assert.match(html,/Чары и улучшения.*Снаряжение Blizzard пока недоступно/s);
 assert.doesNotMatch(html,/Old item|Missing chant|Unknown chant|Already enchanted/);
 const [summary,fightDetails,deathDetails]=html.split('<details class="guild-improve-fights">');
 assert.match(summary,/Greater Cleric&#39;s Elixir<\/span><\/span><small class="player-consume-buff-hint"><span>Более сильная замена для<\/span> Cleric&#39;s Elixir<\/small><small class="player-consume-fight-count"><span><span>Использовано<\/span> 1<\/span><span class="player-consume-missed"><span>Пропущено<\/span> 2/);
 assert.match(summary,/Elixir of the Owl<\/span><\/span><small class="player-consume-alternatives">[^]*Elixir of Sages[^]*Elixir of the Grizzly[^]*Здесь рекомендуется только ради \+2%[^]*<small class="player-consume-fight-count"><span><span>Использовано<\/span> 1<\/span><span class="player-consume-missed"><span>Пропущено<\/span> 2<\/span><\/small><\/li>/);
 assert.match(summary,/Необязательные расходники Выжженных земель[^]*Cerebral Cortex Compound/);
 assert.doesNotMatch(summary.split('Необязательные расходники Выжженных земель')[1],/Пропущено/);
 assert.doesNotMatch(summary,/Более сильные варианты|consumable-item-250332|Elixir of Greater Strength/);
 assert.match(summary,/data-tooltip-item="consumable-item-250333"/);
 assert.match(context.ItemTooltips.html('consumable-item-250333'),/healing done by spells and effects by up to 40/);
 assert.match(html,/<details class="guild-improve-fights"><summary>Показать бои <span>\(3\)<\/span>/);
 assert.match(fightDetails,/<span class="guild-improve-outcome kill">Килл<\/span>/);
 assert.match(fightDetails,/<span class="guild-improve-outcome wipe">Вайп<\/span>/);
 assert.match(fightDetails,/<h4>Использованные расходники<\/h4>[\s\S]+?consumable-item-250332[\s\S]+?Рекомендуемые расходники, которых нет в логе/);
 assert.doesNotMatch(fightDetails,/Более сильные варианты|Elixir of Greater Strength/);
 assert.match(html,/<dt>Смертей для разбора<\/dt><dd class="guild-death-count">5<\/dd>/);
 assert.match(fightDetails,/<dt>Всего вайпов<\/dt><dd>3<\/dd>/);
 assert.match(deathDetails,/^<summary>Показать бои <span>\(3\)<\/span><\/summary>/);
 assert.doesNotMatch(fightDetails,/data-improve-deaths/);
 assert.equal([...deathDetails.matchAll(/data-improve-deaths=/g)].length,3);
 for(const name of ['Early wipe death','Just before final 15 seconds','Wipe without a call','Early death on kill','Late death on kill'])assert.ok(html.includes(name),name);
 assert.doesNotMatch(html,/At last-15 boundary|End of wipe|Other player/);
 assert.match(html,/fight=wipe%3A1&amp;profileTab=history/);
 assert.match(html,/Разбор механик/);
 const parses=html.split('<div class="guild-improve-parse-grid">')[1];
 assert.match(parses,/bosses\/1084-icon\.jpg[^]*<h4>[^<·]+<\/h4><p>26 [^<]*2026[^<]*<\/p>/);
 assert.match(parses,/class="guild-role-icon" data-role="healer"[^>]*><\/span><span class="guild-score-percent" data-parse-color="blue">52%<\/span>/);
 assert.match(parses,/title="Открыть в истории рейдов" aria-label="Открыть в истории рейдов"><span aria-hidden="true">◷<\/span><\/a>/);
 assert.doesNotMatch(parses,/guild-improve-outcome|>HPS |data-role="damage"/);

 const rankedFights=[94,25,0,99,75,49,50,95,24,74].map(value=>({
  ...fight(kill.date,'parse-'+value),kill:true,name:'Parse '+value,
  players:[{...healer,consumables:undefined,parses:{Today:{hps:rank(value)}}}]
 }));
 const ranked=View.renderImprovement(rankedFights,'one',now).split('<h3>Парсы</h3>')[1];
 const [legend,cards]=ranked.split('<div class="guild-improve-parse-grid">');
 assert.match(legend,/class="guild-improve-parse-legend"/);
 assert.deepEqual([...legend.matchAll(/data-parse-color="([^"]+)"/g)].map(match=>match[1]),
  ['grey','green','blue','purple','orange','pink','gold']);
 assert.match(legend,/Фиолетовый · Очень хороший<\/span> <small>75–&lt;95%/);
 assert.deepEqual([...cards.matchAll(/<h4>Parse (\d+)<\/h4>/g)].map(match=>Number(match[1])),[0,24,25,49,50,74]);
 assert.doesNotMatch(cards,/data-parse-color="(?:purple|orange|pink)"/);

 const tankFight={...fight(now,'tank'),name:'Tank parse',players:[
  {key:'one',className:'Warrior',specName:'Protection',parses:{Today:{dps:rank(30)}}}
 ]};
 assert.doesNotMatch(View.renderImprovement([tankFight],'one',now,'tank'),/<h3>Парсы<\/h3>/);
 const mixed=View.renderImprovement([tankFight,...rankedFights],'one',now,'tank').split('<h3>Парсы</h3>')[1];
 assert.match(mixed,/Parse 49/);
 assert.doesNotMatch(mixed,/Tank parse/);
});

test('Legacy report URLs retain filters and exact fight URLs retain selection',()=>{
 View.applyRoute({parts:['guild','review','abc'],params:{raid:'3002',boss:'Boss',result:'wipe',reviewSort:'damage'}});let route=View.captureRoute();assert.deepEqual(Array.from(route.parts),['guild','fights','abc']);assert.equal(route.params.reviewSort,undefined);assert.equal(route.params.boss,'Boss');assert.equal(route.params.result,'wipe');
 View.applyRoute({parts:['guild','fights','abc','2'],params:{}});assert.equal(View.state.battleFight,'abc:2');
});
test('Mechanic selection survives overview and fight routes',()=>{
 const mechanic=JSON.stringify(['Sonya Darkhallow','targets:Fan of Knives']);View.applyRoute({parts:['guild','review','abc'],params:{mechanic}});assert.equal(View.captureRoute().params.mechanic,mechanic);View.applyRoute({parts:['guild','fights','abc','13'],params:{mechanic}});assert.equal(View.captureRoute().params.mechanic,mechanic);
});
test('Legacy mechanic links select the fight from the linked episode',()=>{
 const key=JSON.stringify(['Sonya Darkhallow','Fan of Knives']),caseKey=JSON.stringify(['abc',13,'targets:Fan of Knives',1000,null]);View.applyRoute({parts:['guild','review','abc'],params:{mechanic:key,normal:'1',context:'1',case:caseKey}});const r=View.captureRoute();assert.equal(r.params.mechanic,key);assert.deepEqual(Array.from(r.parts),['guild','fights','abc','13']);
});
test('Charts reject legacy rankings and old parse imports, and duplicate merge prefers the new table Parse',()=>{
 const a=fight(10000),b=fight(10500,'second');View.state.selected='one';
 a.players[0].parses={Today:{dps:{value:90,compare:'Rankings',timeframe:'Today',version:4,fetchedAt:'2026-12-20T01:00:00Z'}}};
 assert.ok(!View.resultsChart([a]).includes('class="guild-parse-dot"'));
 a.players[0].parses.Today.dps.compare='Parses';a.players[0].parses.Today.dps.version=5;assert.ok(!View.resultsChart([a]).includes('class="guild-parse-dot"'));
 b.players[0].parses={Today:{dps:{value:82,compare:'Parses',timeframe:'Today',version:6,fetchedAt:'2026-12-20T00:00:00Z'}}};
 assert.match(View.resultsChart(View.canonicalFights([a,b])),/82%/);
});
test('Duplicate loggers merge flask evidence, keep maximum cast count and leave other attempts separate',()=>{
 const a=fight(10000),b=fight(10500,'second'),other=fight(150000,'other');
 const flask={spellID:1293742,name:'Flask of Natural Precision',category:'flask',observedBuff:true,activeAtStart:false,casts:0};
 a.players[0].consumables={status:'available',castsAvailable:true,effects:[{spellID:1,observedBuff:true,activeAtStart:true,casts:2}]};
 b.players[0].consumables={status:'available',castsAvailable:true,effects:[flask,{spellID:1,observedBuff:true,activeAtStart:false,casts:3}]};
 const merged=View.canonicalFights([a,b,other]);assert.equal(merged.length,2);
 const effects=merged[0].players[0].consumables.effects;assert.ok(effects.some(e=>e.spellID===1293742&&e.observedBuff&&!e.activeAtStart));
 assert.equal(effects.find(e=>e.spellID===1).casts,3);assert.equal(effects.find(e=>e.spellID===1).activeAtStart,true);assert.equal(other.players[0].consumables,undefined);
 assert.equal(View.canonicalFights([a,b])[0].players[0].consumables.effects.find(e=>e.spellID===1).casts,3);
 const consumeContext=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/consumables-ui.js','utf8'),consumeContext);
 assert.match(consumeContext.ConsumeView.player(merged[0].players[0]),/Эффекты в бою[\s\S]*Flask of Natural Precision/);
});
test('Duplicate uploads merge while different attempts, rosters and results remain distinct',()=>{
 const a=fight(10000),duplicate=fight(11000,'def');duplicate.players[0].consumables={status:'available'};
 const result=View.canonicalFights([a,duplicate,fight(150000),{...fight(12000),kill:false},{...fight(10000),players:[{key:'other'}]}]);assert.equal(result.length,4);assert.ok(result.includes(duplicate));
});
test('Graphs require matching boss, spec and difficulty and do not invent percentiles',()=>{
 View.state.selected='one';assert.match(View.chart([fight(10000)],'dps'),/выбери одного босса/);
 Object.assign(View.state,{boss:'Boss',spec:'Marksmanship',difficulty:'3'});
 const html=View.chart([fight(10000)],'dps');assert.match(html,/Медиана других игроков/);assert.match(html,/800/);assert.match(html,/data-guild-point/);
 assert.match(View.chart([fight(10000)],'dps',true),/не получен/);
 const bad=fight(10000);bad.name='<img src=x>';assert.ok(!View.chart([bad],'dps').includes('<img src=x>'));
});
test('Performance and deaths stay separate and Parse always uses the normal report table comparison',()=>{
 const f=fight(10000);f.deathsComplete=true;f.deaths=[{actorID:1,timeMs:10000,status:'review'}];f.players[0].parses={Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:82}},Historical:{dps:{version:5,timeframe:'Historical',compare:'Parses',value:79}}};f.players[0].dpsPercentile=99;
 Object.assign(View.state,{selected:'one',boss:'Boss',spec:'Marksmanship',difficulty:'3',parseTimeframe:'Today'});
 assert.ok(!View.chart([f],'dps').includes('class="early"'));assert.match(View.deathChart([f]),/death-review/);assert.match(View.chart([f],'dps',true),/82%/);
 View.state.parseTimeframe='Historical';assert.match(View.chart([f],'dps',true),/82%/);
 const partial=View.deathChart([{...f,deathsComplete:false}]);assert.match(partial,/death-incomplete/);assert.ok(!partial.includes('<rect'));
});
test('Guild history offers boss cards across all raids and narrows them to the selected raid',()=>{
 const first={...fight(10000),zoneID:3001,raidName:'Onyxia',name:'Onyxia',encounterID:251084};
 const second={...fight(20000),zoneID:3002,raidName:'Hyjal Summit',name:'Other',encounterID:3337};
 Object.assign(View.state,{selected:'one',raid:'',boss:''});
 let html=View.filterControls(View.filterContext([first,second]));
 assert.match(html,/Все рейды/);
 assert.match(html,/zones\/zone-3002\.png/);
 assert.match(html,/bosses\/1084-icon\.jpg/);
 assert.doesNotMatch(html,/zone-3003/);
 assert.match(html,/data-history-filter="boss" data-value="" aria-pressed="true"/);
 assert.match(html,/data-history-filter="boss" data-value="Onyxia"/);
 assert.match(html,/data-history-filter="boss" data-value="Other"/);
 View.state.boss="Other";
 assert.deepEqual(Array.from(View.filterContext([first,second]).bossFights),[second]);
 View.state.boss="";
 View.state.raid='3001';
 const filters=View.filterContext([first,second]);
 assert.deepEqual([...filters.bosses.keys()],['Onyxia']);
 html=View.filterControls(filters);
 assert.match(html,/Все боссы/);
 assert.match(html,/bosses\/1084-icon\.jpg/);
 assert.doesNotMatch(html,/3337-icon\.jpg|guildSpec|guildResult/);
});
test('The selected boss remains active in the filter without a fight totals row',()=>{
 const boss={...fight(10000),zoneID:3002,name:'Boss',deaths:[{actorID:1},{actorID:1},{actorID:2}]};
 const otherBoss={...fight(20000),zoneID:3002,name:'Other',kill:false,players:[{...boss.players[0],actorID:42}],deaths:[{actorID:1},{actorID:42}]};
 const otherRaid={...fight(30000),zoneID:3001,name:'Onyxia',kill:false};
 Object.assign(View.state,{selected:'one',raid:'3002',boss:'Boss',result:'kill'});
 const context=View.filterContext([boss,otherBoss,otherRaid]);
 const html=View.filterControls(context);
 assert.match(html,/data-history-filter="boss" data-value="Boss" aria-pressed="true"/);
 assert.doesNotMatch(html,/guild-history-summary|Смерти игрока/);
});
test('Automatic history week prefers current player fights and otherwise selects the previous reset',()=>{
 const now=Date.parse('2026-12-27T14:35:00Z');
 const prior=fight(Date.parse('2026-12-22T20:00:00Z'));
 assert.equal(View.defaultPlayerWeek([prior],now),'previous');
 assert.equal(View.defaultPlayerWeek([prior,fight(now)],now),'current');
 assert.equal(View.defaultPlayerWeek([],now),'previous');
 const saved=View.state.index;
 try{
  View.state.index={reports:[{startTime:Date.parse('2026-12-12T20:00:00Z')}]};
  View.state.lockout='previous';
  const html=View.historyWeekControl(now);
  assert.match(html,/<option value="2026-12-23" >\(Текущая\) Неделя 3: 23-Dec-26 - 30-Dec-26/);
  assert.match(html,/<option value="2026-12-16" selected>Неделя 2: 16-Dec-26 - 23-Dec-26/);
 }finally{View.state.index=saved;}
});
test('Combined chart positions by table Parse, overlays ilvl and annotates DPS without ranking wipes',()=>{
 const kill=fight(10000);kill.players[0].itemLevel=62;kill.players[0].parses={Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:80}}};const wipe={...fight(20000),kill:false,players:[{...kill.players[0],parses:undefined,dps:700}]};View.state.selected='one';
 const html=View.resultsChart([kill,wipe]);assert.ok(!html.includes('на дату боя'));assert.match(html,/guild-parse-line/);assert.match(html,/guild-level-line/);assert.match(html,/DPS 1.?000/);assert.match(html,/DPS 700/);assert.equal((html.match(/class="guild-parse-dot"/g)??[]).length,1);assert.equal((html.match(/class="guild-level-dot"/g)??[]).length,2);assert.match(html,/guild-kill-band/);
});

test('Parse connects recorded kills across wipes without inventing wipe values',()=>{
 const a=fight(10000),b=fight(30000);a.players[0].parses={Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:40}}};b.players[0].parses={Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:80}}};const wipe={...fight(20000),kill:false};View.state.selected='one';
 const html=View.resultsChart([a,wipe,b]);assert.match(html,/class="guild-parse-line" d="M50 126  L670 62"/);assert.equal((html.match(/class="guild-parse-dot"/g)??[]).length,2);
});

test('Overall history ignores raid, boss, specialization and result filters; early chart excludes group and wipe deaths',()=>{
 const a=fight(10000),b={...fight(150000),zoneID:3002,name:'Other boss',key:'abc:2',kill:false,deathsComplete:true};a.deathsComplete=true;a.players[0].itemLevel=62;a.players[0].parses={Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:86}}};b.deaths=[{actorID:1,timeMs:10000,status:'review'},{actorID:1,timeMs:80000,status:'group'},{actorID:1,timeMs:115000,status:'wipe'}];
 Object.assign(View.state,{selected:'one',raid:'missing',boss:'missing',spec:'missing',result:'kill',reports:new Map([['abc',{fights:[a,b]}]])});
 const html=View.overview();assert.match(html,/Other boss/);assert.match(html,/86%/);assert.match(html,/class="death-review"/);assert.ok(!html.includes('<rect class="death-group"'));assert.ok(!html.includes('<rect class="death-wipe"'));assert.match(html,/все рейды и боссы/);
});

test('Item level uses a 40 to 80 axis while Parse remains zero to one hundred',()=>{
 const f=fight(10000);f.players[0].itemLevel=62;f.players[0].parses={Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:80}}};View.state.selected='one';const html=View.resultsChart([f]);assert.match(html,/class="guild-level-dot"[^>]*cy="102"/);assert.match(html,/guild-level-axis" x="42"[^>]*>40</);assert.match(html,/guild-level-axis[^>]*>60</);assert.match(html,/guild-level-axis[^>]*>80</);assert.match(html,/<text x="681"[^>]*>100%<\/text>/);
});


test('Roster sorting survives copied fight URLs',()=>{
 View.applyRoute({parts:['guild','fights','abc','2'],params:{sort:'dispels',direction:'asc'}});const r=View.captureRoute();assert.equal(r.params.sort,'dispels');assert.equal(r.params.direction,'asc');
});


test('Individual fight links preserve independently collapsed sections, including all closed',()=>{
 for(const panels of ['results,targets','']){View.applyRoute({parts:['guild','fights','abc','2'],params:{panels}});assert.equal(View.captureRoute().params.panels,panels);}
 View.applyRoute({parts:['guild','fights','abc','2'],params:{}});assert.deepEqual(Array.from(View.state.battlePanels),['results']);
});


test('Player history and graphs obey the selected lockout and all-time mode restores the full history',()=>{
 const oldReports=View.state.reports;try{View.state.selected='one';View.state.reports=new Map([['a',{fights:[fight(Date.parse('2026-12-15T20:00:00Z'),'a'),fight(Date.parse('2026-12-22T20:00:00Z'),'b')]}]]);View.state.lockout='2026-12-16';assert.equal(View.periodHistory().length,1);assert.match(View.overview(),/История за выбранное КД/);View.state.lockout='2026-12-09';assert.equal(View.periodHistory()[0].reportCode,'a');View.state.lockout='all';assert.equal(View.periodHistory().length,2);}finally{View.state.reports=oldReports;}
});
test('Lockout URLs round-trip for players and fights while legacy links to a specific fight remain accessible',()=>{
 for(const parts of [['guild','players','player'],['guild','review','abc'],['guild','fights','abc','2']]){View.applyRoute({parts,params:{lockout:'2026-12-16'}});assert.equal(View.captureRoute().params.lockout,'2026-12-16');}
 View.applyRoute({parts:['guild','players','player'],params:{}});assert.equal(View.state.lockout,'current');View.applyRoute({parts:['guild','players','player'],params:{fight:'abc:2'}});assert.equal(View.state.lockout,'all');View.applyRoute({parts:['guild','review','abc'],params:{}});assert.equal(View.state.lockout,'all');
});


test('Shared week selector offers all weeks and explicit dates for both views',()=>{
 const now=Date.parse('2026-12-29T12:00:00Z');
 View.state.lockout='current';const html=View.historyWeekControl(now);
 assert.match(html,/id="guildLockout"/);assert.match(html,/>Все недели</);assert.match(html,/value="2026-12-23" selected/);
 View.state.lockout='2026-12-16';
 assert.match(View.historyWeekControl(now,'battleLockout'),/id="battleLockout"[^]*value="2026-12-16" selected/);
});


test('Class search accepts Russian and English independently of display language',()=>{
 for(const [en,ru]of [['Warlock','чернокнижник'],['Priest','жрец'],['Mage','маг'],['Rogue','разбойник'],['Warrior','воин'],['Hunter','охотник'],['Shaman','шаман'],['Druid','друид'],['Paladin','паладин']]){const p={name:'Test Player',className:en};assert.equal(View.matchesPlayer(p,ru),true);assert.equal(View.matchesPlayer(p,en.toUpperCase()),true);assert.equal(View.matchesPlayer(p,'Player'),true);}assert.equal(View.matchesPlayer({name:'Other',className:'Mage'},'жрец'),false);
});
test('Opening the guild section afresh chooses the current lockout',()=>{
 const index=View.state.index;try{View.state.index=null;View.state.lockout='2026-12-09';View.openCurrent();assert.equal(View.state.lockout,'current');assert.equal(View.state.fight,null);}finally{View.state.index=index;}
});

test('Roster role filtering combines search with the selected lockout and retains players who switched roles',()=>{
 const saved={index:View.state.index,role:View.state.role,search:View.state.search,lockout:View.state.lockout,includeOffSpec:View.state.includeOffSpec};try{
 const old=Date.parse('2026-12-15T20:00:00Z'),now=Date.parse('2026-12-22T20:00:00Z');View.state.index={players:[{name:'Hybrid',className:'Paladin',roleHistory:[[old,'damage'],[now,'tank'],[now+1000,'healer']]},{name:'Mage',className:'Mage',roleHistory:[[now,'damage']]},{name:'Unknown',className:'Druid'}]};View.state.search='';View.state.includeOffSpec=true;View.state.role='tank';View.state.lockout='2026-12-16';assert.deepEqual(Array.from(View.rosterPlayers(),p=>p.name),['Hybrid']);View.state.includeOffSpec=false;assert.equal(View.rosterPlayers().length,0);View.state.includeOffSpec=true;View.state.role='healer';assert.equal(View.rosterPlayers()[0].name,'Hybrid');View.state.role='damage';assert.deepEqual(Array.from(View.rosterPlayers(),p=>p.name),['Mage']);View.state.lockout='all';assert.equal(View.rosterPlayers().length,2);View.state.search='паладин';assert.equal(View.rosterPlayers()[0].name,'Hybrid');View.state.lockout='2026-12-16';assert.equal(View.rosterPlayers().length,0);View.state.search='';View.state.role='';assert.equal(View.rosterPlayers().length,3);
 }finally{Object.assign(View.state,saved);}
});

test('Player role filters survive shared routes and reject unsupported roles',()=>{
 for(const role of ['tank','healer','damage']){View.applyRoute({parts:['guild','players','player'],params:{role,offSpec:'1',rosterClass:'Warlock',rosterSpec:'Affliction'}});const route=View.captureRoute().params;assert.equal(route.role,role);assert.equal(route.offSpec,'1');assert.equal(route.rosterSpec,undefined);assert.equal(route.rosterClass,undefined);}View.applyRoute({parts:['guild','players','player'],params:{role:'invalid'}});assert.equal(View.captureRoute().params.role,undefined);
});

test('Parse history keeps tank and damage DPS Parses in separate curves and healer HPS in a third curve',()=>{
 const roles=[['Protection',35,99],['Retribution',80,11],['Protection',45,99],['Holy',13,70]],fights=roles.map(([spec,dps,hps],i)=>{const f=fight((i+1)*10000);f.key='abc:'+i;Object.assign(f.players[0],{className:'Paladin',specName:spec,itemLevel:60+i,parses:{Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:dps},hps:{version:6,timeframe:'Today',compare:'Parses',value:hps}}}});return f;});View.state.selected='one';const html=View.resultsChart(fights),series=role=>html.match(new RegExp('<g class="guild-parse-series" data-parse-role="'+role+'"[^>]*>([\\s\\S]*?)</g>'))?.[1];
 assert.equal((html.match(/data-parse-role=/g)??[]).length,3);assert.equal((series('tank').match(/class="guild-parse-dot"/g)??[]).length,2);assert.match(series('tank'),/>35%</);assert.match(series('tank'),/>45%</);assert.doesNotMatch(series('tank'),/>80%|>99%/);assert.match(series('damage'),/>80%</);assert.match(series('healer'),/>70%</);assert.doesNotMatch(series('healer'),/>13%/);assert.equal((html.match(/class="guild-level-dot"/g)??[]).length,4);for(const role of ['tank','healer','damage'])assert.match(html,new RegExp('data-parse-legend="'+role+'"'));
});

test('A role change with no Parse does not borrow another metric or invent an extra point',()=>{
 const a=fight(10000),b=fight(20000);a.players[0]={...a.players[0],className:'Warrior',specName:'Protection',parses:{Today:{dps:{version:6,timeframe:'Today',compare:'Parses',value:60}}}};b.players[0]={...b.players[0],className:'Warrior',specName:'Fury',parses:undefined};View.state.selected='one';const html=View.resultsChart([a,b]);assert.equal((html.match(/class="guild-parse-dot"/g)??[]).length,1);assert.match(html,/data-parse-role="damage"[^>]*><path class="guild-parse-line" d="\s*"/);assert.match(html,/data-parse-role="tank"/);
});

test('Selecting a fight produces an exact URL and keeps the filters',()=>{
 View.applyRoute({parts:['guild','fights','abc'],params:{raid:'3003',boss:'Boss',result:'wipe'}});assert.equal(View.state.battleFight,null);
 View.selectAttempt('abc:2');const route=View.captureRoute();assert.deepEqual(Array.from(route.parts),['guild','fights','abc','2']);assert.equal(route.params.raid,'3003');assert.equal(route.params.boss,'Boss');assert.equal(route.params.result,'wipe');
});

test('Guild Fights keeps attempts and details inside the selected report',()=>{
 const elements=new Map(),timeline=[],actions=[],mechanics=[],element=()=>({value:'',scrollTop:0,focus(){},querySelectorAll:()=>[],addEventListener(){}}),host={hidden:false,innerHTML:'',querySelector:s=>{if(!elements.has(s))elements.set(s,element());return elements.get(s);},querySelectorAll:s=>s==='[data-battle-attempt]'?[...host.innerHTML.matchAll(/data-battle-attempt="([^"]*)"/g)].map(m=>{const key='attempt:'+m[1];if(!elements.has(key))elements.set(key,{dataset:{battleAttempt:m[1]}});return elements.get(key);}):[]};
 const ctx=vm.createContext({URLSearchParams,setInterval:()=>1,fetch:()=>new Promise(()=>{})});for(const file of ['guild-lockouts.js','guild-battle.js','guild-raid-review.js','guild-mechanic-view.js','guild-ui.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),ctx);
 vm.runInContext("const raids=[{zone:3003,name:'Raid'}]",ctx);
 const V=ctx.GuildView,original=ctx.GuildBattle.mechanics;ctx.GuildBattle.mechanics=f=>{mechanics.push(f);return original(f);};ctx.BattleTimeline={mount:(root,f)=>timeline.push(f),capture:()=>({})};ctx.PlayerActions={mount:(root,f)=>actions.push(f),capture:()=>({})};
 const review={version:2,analysisVersion:6,status:'available',rules:[{id:'one',name:'One'},{id:'two',name:'Two'}],episodes:[],dispels:[],targetChecks:[],damageEvents:[]},a={...fight(Date.parse('2026-12-22T20:00:00Z')),key:'abc:1',zoneID:3003,raidName:'Raid',deathsComplete:true,mechanicReview:review},b={...a,key:'abc:2',id:2,date:a.date+200000,kill:false,bossPercentage:0.3};a.players=b.players=a.players.map(p=>({...p,name:p.name??'Other',consumables:{status:'available',effects:[]}}));
 V.state.index={reports:[{code:'abc',title:'Report',startTime:a.date,endTime:b.date+120000,raids:[{id:3003,name:'Raid'}]}],players:[],queue:{}};V.state.reports.set('abc',{code:'abc',fights:[a,b]});
 const extra={...b,key:'other:4',reportCode:'other',id:4,name:'Another Boss',date:b.date+1000,kill:true};
 V.state.index.reports.push({code:'other',startTime:extra.date,endTime:extra.date+120000,raids:[{id:3003,name:'Raid'}]});
 V.state.reports.set('other',{code:'other',fights:[extra]});
 V.applyRoute({parts:['guild','fights','abc'],params:{lockout:'all'}});V.mount(host);
 assert.match(host.innerHTML,/id="battleLockout"[^]*data-history-filter="raid"[^]*id="battleKillsOnly"/);
 assert.match(host.innerHTML,/<button type="button" id="battleCompare">/);assert.doesNotMatch(host.innerHTML,/guild-jumps|data-guild-jump/);
 assert.match(host.innerHTML,/id="battleReport"/);assert.match(host.innerHTML,/value="abc" selected/);assert.match(host.innerHTML,/value="other"/);
 assert.deepEqual([...host.innerHTML.matchAll(/data-battle-attempt="([^"]*)"/g)].map(m=>m[1]),['abc:2','abc:1']);assert.equal(V.state.battleFight,'abc:2');
 assert.match(host.innerHTML,/data-battle-attempt="abc:2"[^>]*>[^]*?<small>Вайп · 2:00 · 0[.,]3%<\/small>/);
 assert.match(host.innerHTML,/#\/guild\/players\/player\?realm=pvp[^"]*fight=abc%3A2[^"]*profileTab=history/);
 elements.get('#battleKillsOnly').checked=true;elements.get('#battleKillsOnly').onchange();
 assert.doesNotMatch(host.innerHTML,/data-battle-attempt="abc:2"/);
 assert.match(host.innerHTML,/data-battle-attempt="abc:1"/);assert.doesNotMatch(host.innerHTML,/data-battle-attempt="other:4"/);assert.equal(V.state.battleReport,'abc');
 assert.doesNotMatch(host.innerHTML,/data-battle-attempt=""|raid-performance-table|Фласка · 2 ч/);
 assert.deepEqual([...host.innerHTML.matchAll(/data-battle-panel="([^"]+)"\s+open>/g)].map(match=>match[1]),['results']);
 elements.get('attempt:abc:1').onclick();
 assert.match(host.innerHTML,/class="battle-table guild-output-table guild-fight-roster-table"/);
 const roster=host.innerHTML.split('guild-fight-roster-table"')[1].split('</table>')[0];
 assert.doesNotMatch(roster,/2ч фласка|На старте|В бою|battle-consumes/);
 assert.match(host.innerHTML,/data-battle-panel="consumables"\s*><summary>Расходники<\/summary>[^]*?guild-fight-consumables-table[^]*?На старте/);
 assert.match(host.innerHTML,/#\/guild\/players\/player\?realm=pvp[^"]*fight=abc%3A1[^"]*profileTab=history/);
 for(const panel of ['results','timeline','actions','mechanics','targets'])assert.match(host.innerHTML,new RegExp('data-battle-panel="'+panel+'"'));assert.equal(timeline.at(-1),a);assert.equal(actions.at(-1),a);
 elements.get('#battleMechanic').onchange({target:{value:JSON.stringify(['Boss','One'])}});assert.equal(V.state.battleFight,'abc:1');assert.equal(timeline.at(-1),a);assert.equal(actions.at(-1),a);assert.equal(mechanics.at(-1).mechanicReview.rules.length,1);assert.equal(a.mechanicReview.rules.length,2);
 V.state.reports.get('other').fights.push(...Array.from({length:12},(_,i)=>({...extra,id:5+i,key:'other:'+(5+i),date:extra.date+10000*(i+1)})));
 elements.get('#battleReport').value='other';elements.get('#battleReport').onchange();
 const cards=()=>[...host.innerHTML.matchAll(/data-battle-attempt="([^"]+)"/g)];
 assert.equal(cards().length,10);
 assert.equal(cards()[0][1],'other:16');assert.equal(V.state.battleFight,'other:16');
 assert.match(host.innerHTML,/<span class="battle-attempt-more" aria-hidden="true">\.\.\.<\/span><\/div>[^]*?id="battleShowAttempts"[^>]*aria-expanded="false"/);
 elements.get('#battleShowAttempts').onclick();assert.equal(cards().length,13);assert.ok(cards().every(card=>card[1].startsWith('other:')));
 assert.match(host.innerHTML,/id="battleShowAttempts"[^>]*aria-expanded="true"/);
 assert.doesNotMatch(host.innerHTML,/battle-attempt-more/);
 elements.get('#battleShowAttempts').onclick();assert.equal(cards().length,10);
 assert.deepEqual(Array.from(V.captureRoute().parts),['guild','fights','other','16']);
 V.selectAttempt(null);V.mount(host);assert.equal(V.state.battleReport,'other');assert.ok(cards().every(card=>card[1].startsWith('other:')));
});


test('Guild roster spec uses the current lockout and includes off-spec on request',()=>{
 const saved={...View.state};
 try{
  const recent=Date.parse('2026-12-22T20:00:00Z');
  const older=recent-7*86400000;
  const report={code:'legacy',startTime:recent,endTime:recent+3000};
  const players=[
   {key:'main',className:'Warlock',specHistory:[[recent,'Affliction'],[recent+1000,'Affliction'],[recent+2000,'Destruction']]},
   {key:'off',className:'Warlock',reports:['legacy']},
   {key:'older',className:'Warlock',specHistory:[[older,'Affliction']]},
   {key:'other-class',className:'Mage',specHistory:[[recent,'Affliction']]}
  ];
  View.state.index=null;
  View.applyRoute({parts:['guild','players'],params:{rosterClass:'Warlock',rosterSpec:'Affliction',lockout:'2026-12-16'}});
  View.state.index={players,reports:[report]};
  View.state.reports=new Map([['legacy',{fights:['Destruction','Destruction','Affliction'].map((specName,i)=>({
   date:recent+i*1000,players:[{key:'off',specName}]
  }))}]]);
  assert.deepEqual(Array.from(View.rosterPlayers(),p=>p.key),['main']);
  View.state.index=null;
  View.applyRoute({parts:['guild','players'],params:{rosterClass:'Warlock',rosterSpec:'Affliction',offSpec:'1',lockout:'2026-12-16'}});
  View.state.index={players,reports:[report]};
  assert.deepEqual(Array.from(View.rosterPlayers(),p=>p.key),['main','off']);
  assert.equal(View.captureRoute().params.offSpec,'1');
 }finally{Object.assign(View.state,saved);}
});

test('The player header ranks specs by recorded role usage across lockouts and labels off-specs',()=>{
 vm.runInContext(fs.readFileSync(__dirname+'/dropdown.js','utf8'),context);
 const previous=View.state.lockout;
 View.state.lockout='current';
 try{
  const className='Priest';
  const specHistory=['Holy','Holy','Discipline','Discipline','Shadow','Shadow','Shadow']
   .map((spec,index)=>[Date.UTC(2026,11,10)+index*1000,spec,56+index]);
  const player={key:'one',className,specHistory};
  const summary=View.characterSpecSummary(player,[]);
  assert.equal(summary.role,'healer');
  assert.equal(summary.main,'Discipline');
  assert.deepEqual([...summary.offSpecs],['Shadow','Holy']);
  assert.equal(summary.itemLevel,62);
  const html=View.renderProfileDetails(player,summary);
  assert.match(html,/<span>Priest<\/span>.*spell_holy_wordfortitude\.jpg.*Послушание.*spell_shadow_shadowwordpain\.jpg.*Тьма.*\(вторичная специализация\).*ilvl 62/);
  assert.doesNotMatch(html,/guild-role-icon/);
  assert.equal([...html.matchAll(/class="guild-profile-off-spec"/g)].length,2);
  const druid={key:'one',className:'Druid'};
  const logged=fight(Date.UTC(2026,11,11));
  Object.assign(logged.players[0],{className:'Druid',specName:'Balance',itemLevel:60});
  const fallback=View.characterSpecSummary(druid,[logged]);
  assert.equal(fallback.main,'Balance');
  assert.equal(fallback.offSpecs.length,0);
  assert.equal(fallback.itemLevel,60);
 }finally{View.state.lockout=previous;}
});
test('Personal raid scores count unique recorded kills and average boss-level parse summaries',()=>{
 const raid={zone:3003,bosses:['Boss','Second Boss',"Del’lynar Songwood",'Unkilled']};
 function kill(date,{name='Boss',metric='dps',parse,rank,rate=125,durationMs=45000,zoneID=3003,kill=true}={}){
  const f={...fight(date,'report'+date),zoneID,name,durationMs,kill};
  const p=f.players[0];
  if(metric==='hps')Object.assign(p,{className:'Priest',specName:'Holy'});
  p[metric]=rate;
  if(rank!==undefined)p.rankings={Today:{[metric]:{compare:'Rankings',timeframe:'Today',version:1,value:rank}}};
  if(parse!==undefined)p.parses={Today:{[metric]:{compare:'Parses',timeframe:'Today',version:6,value:parse}}};
  return f;
 }
 const first=kill(1000,{parse:40}),dupe=kill(2000,{parse:40});
 const fights=[first,dupe,kill(30000,{parse:80,rate:620}),kill(60000,{metric:'hps',rate:750,durationMs:31000}),
  kill(90000,{name:'Second Boss',parse:0}),kill(120000,{name:"Del'lynar Songwood",parse:99,rank:100}),
  kill(150000,{name:'Unkilled',parse:99,kill:false}),kill(180000,{zoneID:3002,parse:99}),kill(210000,{parse:99})];
 fights.at(-1).players.shift();
 const score=View.raidScoreStats(View.canonicalFights(fights),raid,'one');
 assert.equal(score.kills,5);
 assert.equal(score.bossesKilled,3);
 assert.equal(score.rows.length,4);
 assert.equal(score.bestAverage,60);
 assert.equal(score.medianAverage,159/3);
 assert.equal(score.rows[2].best,100);
 assert.equal(score.rows[2].median,99);
 assert.equal(score.rows[2].parseFallback,false);
 const {metrics,...boss}=score.rows[0];
 assert.deepEqual(boss,{name:'Boss',kills:3,dps:620,hps:750,fastest:31000,best:80,median:60,parseFallback:true});
 assert.deepEqual({...metrics.dps},{best:80,median:60,parseFallback:true});
 assert.equal(score.rows[1].best,0);
 assert.equal(score.rows[3].best,null);
});
test('Character Overview defaults to the most-played role and allows either metric across all roles',()=>{
 const raid={zone:3002,bosses:['Boss']};
 const records=[
  {className:'Paladin',specName:'Protection',dps:400,hps:15},
  {className:'Paladin',specName:'Holy',dps:40,hps:900},
  {className:'Paladin',specName:'Holy',dps:60,hps:950}
 ].map((player,index)=>{
  const f={...fight(index+1,'role'+index),zoneID:raid.zone,durationMs:45000+index*1000};
  Object.assign(f.players[0],player,{parses:{Today:Object.fromEntries(
   ['dps','hps'].map(metric=>[metric,{compare:'Parses',timeframe:'Today',version:6,value:30+index*10}])
  )}});
  return f;
 });
 const onyxia={...fight(5000),zoneID:3001,name:'Onyxia'};
 Object.assign(onyxia.players[0],records[1].players[0],{parses:{Today:{hps:{compare:'Parses',timeframe:'Today',version:6,value:90}}}});
 const combined=View.profileRaidScores([...records,onyxia],'one','hps');
 assert.match(combined,/<dl class="guild-score-summary">[^]*?70%[^]*?65%[^]*?Записанные убийства<\/dt><dd>4<\/dd>[^]*?Боссов убито<\/dt><dd>2 \/ 2<\/dd>[^]*?<\/dl>/);
 assert.equal((combined.match(/<dl class="guild-score-summary">/g)??[]).length,1);
 assert.deepEqual([...combined.matchAll(/<h4 id="guildScoreRaidTitle-\d+">([^<]+)<\/h4>/g)].map(match=>match[1]),['Hyjal Summit','Barrow Deeps','Onyxia']);
 assert.equal((combined.match(/<table class="battle-table guild-score-table">/g)??[]).length,3);
 assert.doesNotMatch(combined,/id="guildScoreRaid"|guildCombinedScores/);
 assert.match(combined,/Среднее по всем рейдам/);
 const html=View.profileRaidScores(records,'one');
 assert.match(html,/<select id="guildScoreMetric">[\s\S]*<option value="hps" selected>HPS<\/option>/);
 assert.match(html,/Макс\. HPS.*<td>950<\/td><td>3<\/td><td>0:45<\/td>/s);
 const damage=View.profileRaidScores(records,'one','dps');
 assert.match(damage,/<option value="dps" selected>DPS<\/option>/);
 assert.match(damage,/Макс\. DPS.*<td>400<\/td><td>3<\/td><td>0:45<\/td>/s);
 const onlyTank=View.profileRaidScores(records.slice(0,1),'one','hps');
 assert.match(onlyTank,/<select id="guildScoreMetric">\s*<option value="dps">DPS<\/option><option value="hps" selected>HPS<\/option>/);
 assert.match(onlyTank,/Макс\. HPS[^]*<td>15<\/td><td>1<\/td><td>0:45<\/td>/);
 const onlyHealers=View.profileRaidScores(records.slice(1),'one');
 assert.match(onlyHealers,/<select id="guildScoreMetric">\s*<option value="dps">DPS<\/option><option value="hps" selected>HPS<\/option>/);
 const healerDamage=View.profileRaidScores(records.slice(1),'one','dps');
 assert.match(healerDamage,/Макс\. DPS[^]*<td>60<\/td><td>2<\/td><td>0:46<\/td>/);
});
test('Current raid averages include tank DPS and preserve eligible off-spec scores',()=>{
 const current=[{zone:3002,bosses:['A','B']},{zone:3001,bosses:['C']}];
 function ranked(zoneID,name,specName,dps,hps,kill=true){
  const f={...fight(1000),name,zoneID,kill};
  f.players[0]={key:'one',className:'Priest',specName,parses:{Today:Object.fromEntries(
   Object.entries({dps,hps}).map(([metric,value])=>[metric,{compare:'Parses',timeframe:'Today',version:6,value}])
  )}};
  return f;
 }
 const records=[ranked(3002,'A','Shadow',50,100),ranked(3002,'A','Shadow',70,100),ranked(3002,'A','Holy',100,80),
  ranked(3002,'B','Discipline',100,70),ranked(3001,'C','Shadow',90,100),ranked(3001,'C','Holy',100,90),
  ranked(3003,'D','Shadow',100,100),ranked(3001,'C','Shadow',100,100,false),ranked(3001,'C','Holy',100,99,false)];
 const tank=ranked(3002,'A','Protection',100,100);
 tank.players[0].className='Warrior';
 const {averages,bossesKilled,totalBosses}=View.currentRaidSummary([...records,tank],current,'one');
 assert.equal(bossesKilled,3);
 assert.equal(totalBosses,3);
 const extra=ranked(3002,'Unlisted', 'Shadow',null,null);
 const partial=View.currentRaidSummary([records[0],records[1],extra,records.at(-1)],current,'one');
 assert.equal(partial.bossesKilled,1);
 assert.equal(partial.totalBosses,3);
 assert.deepEqual({...averages.dps},{best:95,median:80});
 assert.deepEqual({...averages.hps},{best:80,median:80});
 const {averages:healer}=View.currentRaidSummary(records.slice(2,4),current,'one');
 assert.deepEqual({...healer.dps},{best:null,median:null});
 assert.deepEqual({...healer.hps},{best:75,median:75});
 assert.equal(View.currentRaidSummary([tank],current,'one').bossesKilled,1);
 const tankCard=View.profileBestAverages([tank],current,'one','tank');
 assert.match(tankCard,/<th scope="row">DPS<\/th>[^]*data-parse-color="gold">100%[^]*<progress [^>]*value="1" max="3">/);
 assert.doesNotMatch(tankCard,/<strong>TANK<\/strong>/);
 const mixedCard=View.profileBestAverages([...records,tank],current,'one','tank');
 assert.match(mixedCard,/<th scope="row">DPS<\/th>.*95%.*80%/);
 assert.match(mixedCard,/<th scope="row">HPS<\/th>/);
});
test('Death recap shows damage and healing received in the eight seconds before death',()=>{
 vm.runInContext(fs.readFileSync(__dirname+'/battle-timeline.js','utf8'),context);
 vm.runInContext(fs.readFileSync(__dirname+'/combat-details.js','utf8'),context);
 const f={deaths:[{actorID:1,timeMs:10000,ability:'Killing blow'},{actorID:2,timeMs:10000}]};
 const events=[[1999,'heal',11,1,1,99],[2000,'damage',10,1,1,100],[3000,'heal',11,1,2,250],
  [8000,'damage',10,2,2,200],[8500,'heal',1,2,2,450],[9000,'heal',11,1,2,0],
  [10000,'damage',10,1,3,300],[10000,'death',null,1],[10000,'heal',11,1,2,400],
  [11000,'damage',10,1,5,500],[12000,'heal',1,1,2,650],[13000,'death',null,1]];
 const recaps=context.CombatDetails.deathRecaps({events},f,1);
 assert.deepEqual(Array.from(recaps,r=>r.death.timeMs),[10000,13000]);
 assert.equal(recaps[0].death.ability,'Killing blow');
 assert.deepEqual(Array.from(recaps[0].events,event=>[event.type,event.amount]),[['damage',100],['heal',250],['damage',300]]);
 assert.deepEqual(Array.from(recaps[1].events,event=>[event.type,event.amount]),[['damage',500],['heal',650]]);
});
test('Fight performance uses the fight role, cached table metrics, and complete event totals',()=>{
 vm.runInContext(fs.readFileSync(__dirname+'/battle-timeline.js','utf8'),context);
 vm.runInContext(fs.readFileSync(__dirname+'/combat-details.js','utf8'),context);
 const parse=value=>({compare:'Parses',version:6,timeframe:'Today',value});
 const tank={actorID:1,className:'Warrior',specName:'Protection',dps:600,parses:{Today:{dps:parse(87)}}};
 const heals={actorID:2,className:'Priest',specName:'Holy',dps:999,hps:500,parses:{Today:{dps:parse(99),hps:parse(53)}},performance:{healing:10000,overheal:2500,healingActiveMs:18000}};
 const hybrid={actorID:3,className:'Druid',specName:'Restoration',hps:300,performance:{healing:6000,overheal:1000,healingActiveMs:10000}};
 const dd={actorID:4,className:'Mage',specName:'Fire',dps:800,hps:10,parses:{Today:{dps:parse(87)}}};
 const encounter={durationMs:20000,players:[tank,heals,hybrid,dd],deathsComplete:true,deaths:[{actorID:1}]};
 const packet={status:'available',events:[[1000,'damage',10,1,15,400],[2000,'heal',2,1,16,200],[3000,'interrupt',1,10,17],[4000,'dispel',2,1,18],[5000,'cast',4,10,19],[5000,'damage',4,10,19,100],[10000,'damage',4,10,19,100]]};
 const tankStats=View.fightPerformance(encounter,tank,packet);
 assert.equal(tankStats.role,'tank');
 assert.equal(tankStats.values.dpsParse,87);
 assert.deepEqual({...tankStats.rankFor('dps')},{place:3,count:3,lowerFirst:false});
 assert.deepEqual({...tankStats.rankFor('dpsParse')},{place:2,count:3,lowerFirst:false});
 assert.equal(tankStats.values.damageTaken,400);
 assert.equal(tankStats.values.receivedHealing,200);
 assert.equal(tankStats.values.interrupts,1);
 assert.deepEqual({...tankStats.rankFor('damageTaken')},{place:1,count:4,lowerFirst:false});
 assert.deepEqual({...tankStats.rankFor('interrupts')},{place:1,count:4,lowerFirst:false});
 assert.equal(tankStats.values.deaths,1);
 const partialDeaths=View.fightPerformance({...encounter,deathsComplete:false},tank);
 assert.equal(partialDeaths.values.deaths,1);
 assert.equal(View.fightPerformance({...encounter,deathsComplete:false},dd).values.deaths,null);
 const healerStats=View.fightPerformance(encounter,heals,packet);
 assert.equal(healerStats.metric,'hps');
 assert.equal(healerStats.values.hpsParse,53);
 assert.deepEqual({...healerStats.rankFor('hps')},{place:1,count:2,lowerFirst:false});
 const lowestHealer=View.fightPerformance(encounter,hybrid,packet);
 assert.deepEqual({...lowestHealer.rankFor('hps')},{place:2,count:2,lowerFirst:false});
 assert.deepEqual({...lowestHealer.rankFor('healing')},{place:2,count:2,lowerFirst:false});
 assert.equal(healerStats.rankFor('hpsParse'),null);
 assert.equal(healerStats.values.overheal,20);
 assert.deepEqual({...healerStats.rankFor('overheal')},{place:2,count:2,lowerFirst:true});
 assert.equal(healerStats.values[healerStats.activeKey],90);
 assert.deepEqual({...healerStats.rankFor(healerStats.activeKey)},{place:1,count:2,lowerFirst:false});
 assert.equal(healerStats.estimated,false);
 assert.deepEqual(Array.from(healerStats.otherHealers,p=>p.actorID),[3]);
 assert.equal(healerStats.values.dispels,1);
 assert.deepEqual({...healerStats.rankFor('dispels')},{place:1,count:4,lowerFirst:false});
 const otherDamage={actorID:5,className:'Warlock',specName:'Affliction',dps:200};
 const damageEncounter={...encounter,players:[...encounter.players,otherDamage]};
 const damageStats=View.fightPerformance(damageEncounter,dd,packet);
 assert.equal(damageStats.role,'damage');
 assert.equal(damageStats.estimated,true);
 assert.equal(damageStats.values[damageStats.activeKey],25);
 assert.deepEqual({...damageStats.rankFor('damage')},{place:1,count:2,lowerFirst:false});
 assert.deepEqual({...damageStats.rankFor('dps')},{place:1,count:2,lowerFirst:false});
 const lowerDamage=View.fightPerformance(damageEncounter,otherDamage,packet);
 assert.deepEqual({...lowerDamage.rankFor('dps')},{place:2,count:2,lowerFirst:false});
 assert.equal(View.fightPerformance(encounter,dd,packet).rankFor('dps'),null);
 assert.equal(View.fightPerformance(encounter,{...dd,dps:undefined}).rankFor('dps'),null);
 assert.equal(View.fightPerformance(encounter,tank,{...packet,status:'partial'}).rankFor('damageTaken'),null);
});
test('Raid score colors and links remain valid after removing the personal raid selector',()=>{
 for(const [score,color] of [[0,'grey'],[25,'green'],[50,'blue'],[75,'purple'],[95,'orange'],[99,'pink'],[99.99,'pink'],[100,'gold']]){
  assert.match(View.scorePercent(score),new RegExp('data-parse-color="'+color+'"'));
 }
 assert.equal(View.scorePercent(null),'—');
 View.applyRoute({parts:['guild','players','Player'],params:{raid:'3002',scoreRaid:'3001'}});
 assert.equal(View.captureRoute().params.raid,'3002');
 assert.equal(View.captureRoute().params.scoreRaid,undefined);
});

test('Guild profiles preserve their selected tab and open old fight links in Raid History',()=>{
 const parts=['guild','players','one'];
 View.applyRoute({parts,params:{}});
 assert.equal(View.captureRoute().params.profileTab,'character');
 View.applyRoute({parts,params:{fight:'abc:1'}});
 assert.equal(View.captureRoute().params.profileTab,'history');
 View.applyRoute({parts,params:{fight:'abc:1',profileTab:'character'}});
 assert.equal(View.captureRoute().params.profileTab,'character');
 assert.equal(View.captureRoute().params.fight,'abc:1');
 View.applyRoute({parts,params:{fight:'abc:1',profileTab:'improve'}});
 assert.equal(View.captureRoute().params.profileTab,'improve');
 View.applyRoute({parts,params:{profileTab:'constructor'}});
 assert.equal(View.captureRoute().params.profileTab,'character');
});
