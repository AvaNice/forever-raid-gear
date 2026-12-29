const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=file=>fs.readFileSync(__dirname+'/'+file,'utf8');
function fixture(hash=''){
 const events={},documentEvents={},elements=new Map(),history=[],microtasks=[],timers=[];
 const element=()=>({innerHTML:'',textContent:'',hidden:false,style:{},value:'',nextElementSibling:{textContent:''},querySelector(){return null;},classList:{toggle(){}},setAttribute(){},querySelectorAll(){return[]},scrollIntoView(){},append(){}});
 const location={hash,protocol:'file:'};
 const context=vm.createContext({URLSearchParams,makeTestPlayers:require('./test-fixtures.cjs').makePlayers,console,setInterval:()=>1,fetch:()=>new Promise(()=>{}),location,innerWidth:1400,queueMicrotask:fn=>microtasks.push(fn),setTimeout:fn=>timers.push(fn),addEventListener:(key,fn)=>events[key]=fn,history:Object.fromEntries(['pushState','replaceState'].map(method=>[method,(_,__,hash)=>{location.hash=hash;history.push({method,hash});}])),document:{addEventListener:(key,fn)=>documentEvents[key]=fn,querySelector:element,querySelectorAll:()=>[],createElement:element,getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);}}});
 vm.runInContext(source('router.js'),context);vm.runInContext(source('raid-plan.js'),context);vm.runInContext(source('guild-lockouts.js'),context);vm.runInContext(source('guild-pve-enchants.js'),context);vm.runInContext(source('guild-ui.js'),context);vm.runInContext(source('app.js'),context);vm.runInContext('const fixturePlayers=makeTestPlayers(slots.map(s=>s[0]));',context);vm.runInContext(source('app-routes.js'),context);
 const flushMicrotasks=()=>{while(microtasks.length)microtasks.shift()();};const flush=()=>{flushMicrotasks();while(timers.length){timers.shift()();flushMicrotasks();}};flush();
 return {context,location,history,events,documentEvents,flush,flushMicrotasks,elements,run:code=>vm.runInContext(code,context)};
}
test('Routes safely roundtrip Unicode, reserved characters and empty planner selections',()=>{
 const f=fixture(),router=f.context.AppRouter,route={parts:['guild','players','Øne ßutton /?'],params:{realm:'PvP',boss:'Boss & One',bosses:''}};
 const encoded=router.encode(route),decoded=router.decode(encoded);assert.equal(decoded.parts[2],route.parts[2]);assert.equal(decoded.params.boss,route.params.boss);assert.equal(decoded.params.bosses,'');assert.equal(router.decode('#/%ZZ'),null);
});
test('Mentor is a shared-shell route with independent class, spec and player parameters',()=>{
 const f=fixture();f.run("globalThis.MentorView={route:{parts:['mentor'],params:{}},captureRoute(){return this.route;},applyRoute(r){this.route=r;},mount(){}};AppRoutes.apply({parts:['mentor'],params:{class:'Paladin',spec:'Retribution',player:'A',period:'current',tab:'enchants'}})");f.flush();assert.equal(f.run('state.tab'),'mentor');assert.match(f.location.hash,/#\/mentor\?/);assert.match(f.location.hash,/spec=Retribution/);assert.match(f.location.hash,/tab=enchants/);
});
test('Top deep links restore class, specialization, boss, sample, slot and talents after real data loads',()=>{
 const f=fixture('#/top/players?class=hunter&spec=marksmanship&raid=3001&boss=Onyxia&top=17&slot=weapon&player=2&panel=talents&tree=1');
 assert.equal(f.run('state.classIndex'),2);assert.equal(f.run('state.specIndex'),1);assert.equal(f.run('raids[state.raid].zone'),3001);assert.equal(f.run('state.sampleSize'),17);assert.equal(f.run('state.playerPanel'),'talents');
 f.run("liveDataset={catalog:[],snapshots:[{zoneID:3001,encounterName:'Onyxia',classIndex:2,specIndex:1,players:[{...fixturePlayers[0],rank:1},{...fixturePlayers[1],rank:2}]}]};AppRoutes.reapply()");f.flush();assert.equal(f.run('state.player'),1);assert.equal(f.run('state.talentTree'),1);assert.match(f.location.hash,/class=hunter/);
});
test('Navigation pushes history and Back restores the previous screen without another push',()=>{
 const f=fixture();f.run("setTab('players')");f.documentEvents.click();f.flush();const previous=f.location.hash;assert.match(previous,/#\/top\/players/);assert.equal(f.history.at(-1).method,'pushState');
 f.run("setTab('consumables')");f.documentEvents.click();f.flush();const pushes=f.history.filter(e=>e.method==='pushState').length;
 f.location.hash=previous;f.events.popstate();f.flush();assert.equal(f.run('state.tab'),'players');assert.equal(f.history.filter(e=>e.method==='pushState').length,pushes);
 f.events.hashchange();f.flush();assert.equal(f.history.filter(e=>e.method==='pushState').length,pushes);
});
test('Guild navigation opens separate players and fights pages',()=>{
 const f=fixture();
 f.run("$('guildFightsTab').onclick()");f.documentEvents.click();f.flush();
 assert.match(f.location.hash,/#\/guild\/fights\?/);
 assert.match(f.elements.get('guildView').innerHTML,/<h2>Бои гильдии<\/h2>/);
 f.run("$('guildTab').onclick()");f.documentEvents.click();f.flush();
 assert.match(f.location.hash,/#\/guild\/players\?/);
 assert.match(f.elements.get('guildView').innerHTML,/<h2>Игроки гильдии<\/h2>/);
});
test('Guild Players keeps its fallback until a player is selected',async()=>{
 const f=fixture();
 const host=f.context.document.getElementById('guildView'),roster=f.context.document.getElementById('guildPlayers');
 const button={dataset:{guildPlayer:'0'}};
 host.querySelector=selector=>selector!=='#guildRetry'&&selector.startsWith('#')?f.context.document.getElementById(selector.slice(1)):null;
 roster.querySelectorAll=selector=>selector==='[data-guild-player]'?[button]:[];
 f.run(`const rosterPlayer={key:'["first player","pvp"]',name:'First Player',className:'Mage',reports:[],roleHistory:[],specHistory:[]};
 globalThis.fetch=async()=>({ok:true,json:async()=>({schemaVersion:1,guild:{id:841433},players:[rosterPlayer],reports:[]})});
 $('guildTab').onclick();`);
 await new Promise(resolve=>setImmediate(resolve));f.flush();
 assert.equal(f.run('GuildView.state.selected'),null);
 assert.match(f.location.hash,/#\/guild\/players\?/);
 assert.match(roster.innerHTML,/aria-pressed="false"[^>]*data-guild-player="0"/);
 assert.match(host.innerHTML,/<h2>Выбери игрока<\/h2>/);
 assert.doesNotMatch(host.innerHTML,/guild-profile-heading/);
 button.onclick();f.flush();
 assert.match(host.innerHTML,/<h2>First Player<\/h2>/);
 assert.match(f.location.hash,/#\/guild\/players\/first%20player\?/);
 f.run("$('guildTab').onclick()");f.flush();
 assert.equal(f.run('GuildView.state.selected'),null);
 assert.match(host.innerHTML,/<h2>Выбери игрока<\/h2>/);
 f.run("AppRoutes.apply({parts:['guild','players','unavailable']})");f.flush();
 assert.match(host.innerHTML,/<h2>Игрок не найден<\/h2>/);
 assert.doesNotMatch(host.innerHTML,/guild-profile-heading/);
});
test('Guild player deep links preserve identity and filters until reports arrive',()=>{
 const f=fixture('#/guild/players/ace%20rangers?realm=pvp&raid=3002&boss=Kathris%20the%20Haunted&spec=Affliction&result=all&fight=abc:7&tree=2&panels=talents');
 assert.equal(f.run('state.tab'),'guild');assert.equal(f.run('GuildView.state.selected'),'["ace rangers","pvp"]');assert.equal(f.run('GuildView.state.boss'),'Kathris the Haunted');assert.equal(f.run('GuildView.state.fight'),'abc:7');assert.doesNotMatch(f.location.hash,/tree=/);assert.match(f.location.hash,/panels=talents/);
 f.run('GuildView.filterContext([])');assert.equal(f.run('GuildView.state.raid'),'3002');assert.equal(f.run('GuildView.state.boss'),'Kathris the Haunted');
});
test('Guild fight links preserve the report, fight, filters and roster sort',()=>{
 const f=fixture('#/guild/fights/abc/7?raid=3002&boss=Kathris&result=kill&sort=hps&direction=asc');
 assert.equal(f.run('GuildView.state.mode'),'fights');assert.equal(f.run('GuildView.state.battleReport'),'abc');assert.equal(f.run('GuildView.state.battleFight'),'abc:7');assert.equal(f.run('GuildView.state.battleSort'),'hps');assert.equal(f.run('GuildView.state.battleDirection'),'asc');
});
test('Planner links restore durations, selection, individual attempts and excluded consumables after catalog loads',()=>{
 const f=fixture('#/raid-plan?class=hunter&spec=marksmanship&raid=3002&hours=5&attempts=2&popularity=40&bosses=3337&bossAttempts=3337:4&excluded=123');
 f.run("liveDataset={catalog:[{id:3002,encounters:[{id:3337,name:'First'},{id:3338,name:'Second'}]}],snapshots:[]};AppRoutes.reapply()");f.flush();assert.equal(f.run('raidPlanState.hours'),5);assert.equal(f.run('raidPlanState.bosses.get(3002).ids.size'),1);assert.equal(f.run('raidPlanState.bosses.get(3002).attempts.get(3337)'),4);assert.equal(f.run('raidPlanState.excluded.has(123)'),true);assert.match(f.location.hash,/bosses=3337/);
 f.location.hash='#/raid-plan?raid=3002&bosses=';f.events.hashchange();f.flush();assert.equal(f.run('raidPlanState.bosses.get(3002).ids.size'),0);
});

test('A populated guild profile renders and retains a deep-linked fight',()=>{
 const f=fixture('#/guild/players/name?realm=pvp&fight=abc:7');const host=f.elements.get('guildView');host.querySelector=selector=>selector.startsWith('#')?f.context.document.getElementById(selector.slice(1)):null;
 f.run("const member={key:'[\"name\",\"pvp\"]',name:'Name',className:'Hunter',specName:'Marksmanship',actorID:1,gearAvailable:true,equipment:{weapon:[{name:'Fight weapon',itemID:83,enchants:[{kind:'permanent',id:2504,name:'+30 Spell Power'}]}],neck:[{name:'Fight necklace',itemID:81}],wrists:[{name:'Fight bracers',itemID:82,enchants:[{kind:'permanent',name:'Agility +5'}]}]}};const savedFight={key:'abc:7',id:7,reportCode:'abc',name:'Boss',difficulty:3,date:10000,durationMs:120000,kill:true,players:[member],deaths:[],deathsComplete:true};GuildView.state.index={players:[{...member,reports:['abc']}],reports:[{code:'abc'}],queue:{}};GuildView.state.reports.set('abc',{code:'abc',title:'Report',fights:[savedFight],review:{findings:[]}});GuildView.mount($('guildView'));");f.flush();assert.match(host.innerHTML,/<h2>Name<\/h2>/);assert.match(host.innerHTML,/class="guild-fight-action" href="#\/guild\/fights\/abc\/7\?lockout=[^"]+&amp;panels=results"/);assert.match(host.innerHTML,/<h2>Boss · \d{1,2} (?:January|December), \d{4}, \d{2}:\d{2}<\/h2><p class="guild-fight-role"><strong>Name<\/strong><span aria-hidden="true">·<\/span><span class="guild-fight-role-type"><span class="guild-role-icon" data-role="damage" aria-hidden="true"><\/span><span>DPS<\/span><\/span><span aria-hidden="true">·<\/span><span>Стрельба<\/span><\/p><\/div><div class="guild-fight-links">/);assert.doesNotMatch(host.innerHTML,/<details[^>]+data-guild-panel="gear"/);
 assert.match(host.innerHTML,/<section class="guild-fight-description"[^>]*>\s*<h3[^>]*>Описание боя<\/h3>[^]*?<dt>Результат<\/dt><dd class="is-kill">Килл<\/dd>[^]*?<dt>Длительность<\/dt><dd>2:00<\/dd>[^]*?<dt>Участники<\/dt><dd>1<\/dd>[^]*?<dt>Смерти в рейде<\/dt><dd>0<\/dd>[^]*?<\/section><section class="guild-fight-performance">/);
 assert.doesNotMatch(host.innerHTML,/guild-fight-enchant-review|Недостающие чары и улучшения/);
 assert.match(host.innerHTML,/<section class="guild-armory guild-fight-armory">[\s\S]*class="guild-armory-layout guild-armory-no-model"[\s\S]*Fight weapon[\s\S]*class="guild-armory-enchant">\+30 Spell Power/);
 const fightArmory=host.innerHTML.split('<section class="guild-armory guild-fight-armory">')[1].split('</section>')[0];
 assert.match(fightArmory,/Fight necklace[^]*?guild-armory-missing-enchant[^]*?Enchant Necklace - Agility/);
 assert.match(fightArmory,/Fight bracers[^]*?guild-armory-enchant-upgrade[^]*?Enchant Bracer - Superior Agility/);
 assert.doesNotMatch(fightArmory,/Арсенал Blizzard/);assert.equal(f.run('GuildView.state.fight'),'abc:7');assert.doesNotMatch(host.innerHTML,/Parse % и ilvl|guild-period-stats|Смерти по попыткам|Ранние смерти · все рейды/);assert.match(host.innerHTML,/id="guildKillsOnly"/);assert.match(host.innerHTML,/data-result="kill" selected>01-Jan-70, \d{2}:\d{2} • Boss #1 • Килл • 2:00<\/option>/);
 f.run(source('guild-battle.js'));
 f.run(source('guild-mechanic-view.js'));
 f.run(source('combat-details.js'));
 f.run(source('consumables-ui.js'));
 f.run(source('talents-ui.js'));
 f.run("TalentView.configure({Hunter:['Beast Mastery','Marksmanship','Survival'].map((name,id)=>({name,nodes:[{definitionID:id+1,name:'Recorded talent '+id,maxPoints:5,row:0,col:0}]}))});member.buildView={status:'complete',trees:[{name:'Beast Mastery',points:1,ranks:{1:1}},{name:'Marksmanship',points:5,ranks:{2:5}},{name:'Survival',points:0}]};");
 f.run("GuildView.state.reports.get('abc').fights.push({...savedFight,id:8,key:'abc:8',date:20000,kill:false,raidName:'Test Raid',deathsComplete:false,bossPercentage:12.5});GuildView.mount($('guildView'));");
 assert.match(host.innerHTML,/<section class="guild-fight-talents"><h3>Таланты из этого боя<\/h3><div id="guildTalents">/);
 assert.doesNotMatch(host.innerHTML,/<details[^>]*data-guild-panel="talents"/);
 assert.doesNotMatch(host.innerHTML,/Авторазбор отчёта|guild-auto-review/);
 assert.match(host.innerHTML,/<section class="mechanic-review"><h3>Разбор механик<\/h3>/);
 const talents=host.innerHTML.split('id="guildTalents"')[1];
 assert.equal((talents.match(/class="talent-grid"/g)??[]).length,3);
 assert.match(talents,/data-tooltip-item="fight-talent-2" data-tooltip-rank="5"/);
 assert.doesNotMatch(talents,/data-build-tree|blizzard-talent-/);
 assert.equal((host.innerHTML.match(/\(Последний\)/g)??[]).length,1);
 assert.match(host.innerHTML,/value="abc:8" data-result="wipe"[^>]*>\(Последний\) [^<]+ • Boss #2 • Вайп \(12[.,]5% HP\) • 2:00<\/option>/);
 f.run("const playerDeath={actorID:1,timeMs:1000,remainingMs:119000,order:1,status:'review'};savedFight.deaths=[playerDeath];GuildView.mount($('guildView'));");
 assert.match(host.innerHTML,/<dt>Смерти<\/dt><dd><span class="guild-death-count">1<\/span><\/dd>/);
 assert.match(host.innerHTML,/<section class="guild-fight-death-review" ><h3>Разбор смертей<\/h3>/);
 f.run("const wipe=GuildView.state.reports.get('abc').fights[1];wipe.deaths=[playerDeath];GuildView.state.fight='abc:8';GuildView.mount($('guildView'));");
 const wipeSummary=host.innerHTML.split('<section class="guild-fight-description"')[1].split('</section>')[0];
 assert.match(wipeSummary,/<dt>Результат<\/dt><dd class="is-wipe">Вайп<\/dd>[^]*?<dt>Здоровье босса в конце<\/dt><dd>12[.,]5%<\/dd>/);
 assert.doesNotMatch(wipeSummary,/Смерти в рейде|Test Raid/);
 f.run("wipe.deathsComplete=true;GuildView.mount($('guildView'));");
 assert.doesNotMatch(host.innerHTML,/class="guild-death-count"/);
 f.run("wipe.deaths.push({...playerDeath,timeMs:2000});GuildView.mount($('guildView'));");
 assert.match(host.innerHTML,/<dt>Смерти<\/dt><dd><span class="guild-death-count">2<\/span><\/dd>/);
 f.run("member.dps=800;wipe.players.push({actorID:2,key:'peer',name:'Peer',server:'PvP',className:'Mage',specName:'Fire',dps:600});GuildView.mount($('guildView'));");
 assert.match(host.innerHTML,/<dt>DPS<\/dt><dd>800/);
 assert.match(host.innerHTML,/<dt>Нанесено урона<\/dt><dd>96[^\d<]?000<small class="guild-fight-rank"/);
 const outputTable=()=>host.innerHTML.match(/<table class="battle-table guild-output-table">([\s\S]*?)<\/table>/)?.[1]??'';
 assert.match(host.innerHTML,/<\/section><section class="guild-output" aria-labelledby="guildOutputTitle">/);
 const supportFollowsOutput=()=>assert.match(host.innerHTML,/<\/table>\s*<\/div>\s*<\/div>\s*<\/section><section class="guild-output" aria-labelledby="guildFightSpellsTitle">[^]*?<\/section><section class="guild-fight-support"[^>]*><h3[^>]*>Усиления поддержки<\/h3>[^]*?<h4>Получено<\/h4>[^]*?<h4>Применено<\/h4>[^]*?<\/section><section class="player-consumables">/);
 assert.match(outputTable(),/aria-sort="descending">DPS/);
 assert.match(host.innerHTML,/<option value="dtps">Получено урона<\/option><option value="hps">HPS<\/option><option value="dps" selected>DPS<\/option>/);
 supportFollowsOutput();
 assert.match(outputTable(),/aria-current="page">[^]*<span>Name<\/span>[^]*57[.,]1%[^]*href="#\/guild\/players\/peer\?realm=pvp[^"]+fight=abc%3A8[^"]+profileTab=history/);
 f.run("member.className='Warrior';member.specName='Protection';GuildView.mount($('guildView'));");
 assert.doesNotMatch(host.innerHTML,/<dt>Parse %<\/dt>/);
 assert.equal(outputTable(),'');
 assert.match(host.innerHTML,/<h3 id="guildOutputTitle">Показатели рейда<\/h3>[^]*?<option value="dtps" selected>Получено урона<\/option>[^]*?<p class="description">Для этого боя ещё нет событий\.<\/p>/);
 f.run("Object.assign(member,{className:'Priest',specName:'Holy',hps:300});Object.assign(wipe.players[1],{className:'Druid',specName:'Restoration',hps:500,performance:{healing:60000}});wipe.players.push({actorID:3,key:'mage',name:'Off Role',className:'Mage',specName:'Fire',hps:900});GuildView.mount($('guildView'));");
 assert.match(host.innerHTML,/<p class="guild-fight-role"><strong>Name<\/strong>[^]*?data-role="healer"[^]*?<span>Свет<\/span><\/p>/);
 assert.match(host.innerHTML,/<dt>HPS<\/dt><dd>300/);
 assert.match(host.innerHTML,/<dt>Parse %<\/dt>/);
 assert.match(host.innerHTML,/<dt>Эффективное лечение<\/dt><dd>36[^\d<]?000<small class="guild-fight-rank"/);
 assert.match(outputTable(),/aria-sort="descending">HPS/);
 assert.match(host.innerHTML,/<option value="hps" selected>HPS<\/option>/);
 supportFollowsOutput();
 assert.match(outputTable(),/<span>Peer<\/span>[^]*62[.,]5%[^]*<span>Name<\/span>/);
 assert.doesNotMatch(outputTable(),/Off Role/);
 f.run("const report=GuildView.state.reports.get('abc');report.fights.push({...savedFight,id:9,key:'abc:9',date:30000},{...savedFight,id:10,key:'abc:10',date:40000,name:'Second boss'},{...savedFight,id:11,key:'abc:11',date:10000+GuildLockouts.WEEK});GuildView.state.result='kill';GuildView.mount($('guildView'));");
 assert.doesNotMatch(host.innerHTML,/<option value="abc:8"/);
 assert.match(host.innerHTML,/<option value="abc:9"[^>]*>[^<]* • Boss #3 • Килл/);
 assert.match(host.innerHTML,/<option value="abc:10"[^>]*>[^<]* • Second boss #1 • Килл/);
 assert.match(host.innerHTML,/<option value="abc:11"[^>]*>[^<]* • Boss #1 • Килл/);
});

test('A consumables deep link scrolls once to the section when the exact fight loads',()=>{
 const f=fixture('#/guild/players/name?fight=abc%3A7&profileTab=history&focus=consumables');
 const host=f.elements.get('guildView'),scrolls=[],section={isConnected:true,scrollIntoView:options=>scrolls.push(options.block)};
 host.querySelector=selector=>selector==='.guild-fight .player-consumables'&&host.innerHTML.includes('class="player-consumables"')?section:
  selector.startsWith('#')?f.context.document.getElementById(selector.slice(1)):null;
 f.context.requestAnimationFrame=f.context.setTimeout;
 f.run(source('consumables-ui.js'));
 f.run('const member={key:\'["name","pvp"]\',name:"Name",className:"Druid",specName:"Restoration",actorID:1};GuildView.state.index={players:[{...member,reports:["abc"]}],reports:[{code:"abc"}]};GuildView.mount($("guildView"));');
 f.flush();assert.deepEqual(scrolls,[]);
 f.run('const fight={key:"abc:7",id:7,reportCode:"abc",name:"Boss",date:10000,durationMs:60000,kill:true,players:[member],deaths:[]};GuildView.state.reports.set("abc",{code:"abc",fights:[fight]});GuildView.mount($("guildView"));');
 f.flush();assert.deepEqual(scrolls,['start']);assert.match(f.location.hash,/focus=consumables/);
 f.run('GuildView.mount($("guildView"));');f.flush();assert.deepEqual(scrolls,['start']);
});

test('Support buffs link the other player in each direction and show the current player as text',async()=>{
 const f=fixture('#/guild/players/current?realm=pvp&fight=abc:7');
 const host=f.elements.get('guildView'),performance={isConnected:true},support={innerHTML:''};
 host.querySelector=selector=>selector==='.guild-fight-performance'?performance:selector==='.guild-fight-support'?support:
  selector.startsWith('#')?f.context.document.getElementById(selector.slice(1)):null;
 for(const file of ['raid-effects.js','guild-mechanic-view.js'])f.run(source(file));
 f.run(`const current={key:'["current","pvp"]',name:'Current',className:'Druid',specName:'Restoration',actorID:1};
 const provider={key:'provider',name:'Provider',className:'Priest',actorID:2};
 const recipient={key:'recipient',name:'Recipient',className:'Mage',actorID:3};
 const fight={id:7,key:'abc:7',reportCode:'abc',name:'Boss',date:10000,durationMs:60000,kill:true,
  players:[current,provider,recipient],deaths:[],timeline:{file:'timelines/abc-7.json'}};
 GuildView.state.index={players:[{...current,reports:['abc']}],reports:[{code:'abc'}]};
 GuildView.state.reports.set('abc',{code:'abc',fights:[fight]});
 globalThis.BattleTimeline={load:async()=>({status:'available',events:[[1000,'applybuff',2,1,10060],[2000,'applybuff',1,3,29166],[3000,'applybuff',1,1,6346]]})};
 GuildView.mount($('guildView'));`);
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(support.innerHTML,/<h4>Получено<\/h4>[^]*?<span>От кого<\/span> <a href="#\/guild\/players\/provider\?[^"]*">Provider<\/a>[^]*?<span>Кому<\/span> <span>Current<\/span>/);
 assert.match(support.innerHTML,/<h4>Применено<\/h4>[^]*?<span>От кого<\/span> <span>Current<\/span>[^]*?<span>Кому<\/span> <a href="#\/guild\/players\/recipient\?[^"]*">Recipient<\/a>/);
 const selfBuffs=[...support.innerHTML.matchAll(/<li>[^]*?<\/li>/g)].map(([card])=>card).filter(card=>card.includes('Fear Ward'));
 assert.equal(selfBuffs.length,2);
 for(const card of selfBuffs){
  assert.match(card,/<span>От кого<\/span> <span>Current<\/span>[^]*?<span>Кому<\/span> <span>Current<\/span>/);
  assert.match(card,/<strong>×1<\/strong>/);
 }
 assert.doesNotMatch(support.innerHTML,/#\/guild\/players\/current\?/);
});

test('Raid History shows the selected player’s spell breakdown and switches between ranked DPS and HPS',async()=>{
 const f=fixture('#/guild/players/ace?fight=abc%3A7');
 const host=f.elements.get('guildView'),performance={isConnected:true},spells={innerHTML:''};
 host.querySelector=selector=>selector==='.guild-fight-performance'?performance:selector==='[data-guild-fight-spells]'?spells:
  selector.startsWith('#')?f.context.document.getElementById(selector.slice(1)):null;
 for(const file of ['battle-timeline.js','player-actions.js','item-links.js'])f.run(source(file));
 const select=f.context.document.getElementById('guildFightSpellMetric');
 select.value='dps';
 f.run(`const member={key:'["ace","pvp"]',name:'Ace',className:'Hunter',specName:'Marksmanship',actorID:1};
  const fight={key:'abc:7',id:7,reportCode:'abc',name:'Boss',date:10000,durationMs:10000,kill:true,players:[member],deaths:[],timeline:{file:'timelines/abc-7.json'}};
  GuildView.state.index={players:[{...member,reports:['abc']}],reports:[{code:'abc'}]};
  GuildView.state.reports.set('abc',{code:'abc',fights:[fight]});
  BattleTimeline.load=async()=>({status:'available',abilities:[{gameID:100,name:'Heavy shot'},{gameID:101,name:'Light shot'},{gameID:102,name:'Mend'},{gameID:103,name:'Other player'}],
   events:[[200,'cast',1,9,100],[250,'damage',1,9,101,200],[500,'damage',1,9,100,600],[600,'damage',1,8,100,200],[700,'heal',1,1,102,300],[800,'heal',1,1,102,100],[900,'damage',2,9,103,2000]]});
  GuildView.mount($('guildView'));`);
 assert.match(host.innerHTML,/id="guildOutputTitle"[^]*?id="guildFightSpellsTitle"[^]*?id="guildFightSpellMetric"[^]*?value="dps" selected/);
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(spells.innerHTML,/Heavy shot[^]*?<td>1<\/td><td>800<\/td>[^]*?80%[^]*?<td>80<\/td>[^]*?Light shot[^]*?20%[^]*?<td>20<\/td>/);
 assert.doesNotMatch(spells.innerHTML,/Other player|Mend/);
 select.value='hps';select.onchange();
 assert.match(spells.innerHTML,/Эффективное лечение[^]*?HPS[^]*?Mend[^]*?<td>400<\/td>[^]*?100%[^]*?<td>40<\/td>/);
 assert.doesNotMatch(spells.innerHTML,/Heavy shot|Light shot/);
 f.run('GuildView.mount($("guildView"));');
 assert.match(host.innerHTML,/id="guildFightSpellMetric"[^]*?value="hps" selected/);
});

test('Raid Performance can include other roles on each table and shows DTPS on tank performance',async()=>{
 const f=fixture('#/guild/players/tank?realm=pvp&fight=abc:7');
 const host=f.elements.get('guildView'),performance={isConnected:true},results={innerHTML:''};
 const metric=f.context.document.getElementById('guildOutputMetric'),otherRoles=f.context.document.getElementById('guildOutputOtherRoles');
 metric.value='dtps';otherRoles.checked=false;
 host.querySelector=selector=>selector==='.guild-fight-performance'?performance:selector==='[data-guild-output-results]'?results:
  selector.startsWith('#')?f.context.document.getElementById(selector.slice(1)):null;
 for(const file of ['battle-timeline.js','combat-details.js'])f.run(source(file));
 f.run(`const tank={key:'["tank","pvp"]',name:'Tank',className:'Warrior',specName:'Protection',actorID:1,dps:100,hps:20};
 const healer={key:'healer',name:'Healer',className:'Priest',specName:'Holy',actorID:2,dps:200,hps:200};
 const damage={key:'damage',name:'Damage',className:'Mage',specName:'Fire',actorID:3,dps:300,hps:10};
 const fight={id:7,key:'abc:7',reportCode:'abc',name:'Boss',date:10000,durationMs:60000,kill:true,
  players:[tank,healer,damage],deaths:[],timeline:{file:'timelines/abc-7.json'}};
 GuildView.state.index={players:[{...tank,reports:['abc']}],reports:[{code:'abc'}]};
 GuildView.state.reports.set('abc',{code:'abc',fights:[fight]});
 BattleTimeline.load=async()=>({status:'available',events:[[1000,'damage',4,1,1,12000],[2000,'damage',4,2,1,6000]]});
 GuildView.mount($('guildView'));`);
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(performance.innerHTML,/<dt>DTPS<\/dt><dd>200/);
 assert.doesNotMatch(performance.innerHTML,/<dt>Parse %<\/dt>/);
 const visibleNames=()=>[...results.innerHTML.matchAll(/<th scope="row"><span>([^<]+)<\/span>/g)].map(row=>row[1]);
 for(const [value,defaultRole] of [['dtps','Tank'],['hps','Healer'],['dps','Damage']]){
  otherRoles.checked=false;otherRoles.onchange();metric.value=value;metric.onchange();
  assert.deepEqual(visibleNames(),[defaultRole]);
  otherRoles.checked=true;otherRoles.onchange();
  assert.deepEqual(visibleNames().sort(),['Damage','Healer','Tank']);
 }
});

test('A click render waits until bubbling ends before committing its history entry',()=>{
 const f=fixture(),before=f.location.hash;
 f.run("setTab('players')");f.flushMicrotasks();assert.equal(f.location.hash,before);
 f.documentEvents.click();f.flush();assert.equal(f.history.at(-1).method,'pushState');assert.match(f.location.hash,/#\/top\/players/);
});

test('A selected item survives the loading placeholder until the live snapshot arrives',()=>{
 const f=fixture('#/top/items?class=paladin&spec=protection&raid=3002&slot=chest&item=226992');
 assert.match(f.location.hash,/item=226992/);
 f.run("liveDataset={catalog:[],snapshots:[{zoneID:3002,encounterName:bosses[0],classIndex:0,specIndex:0,players:[{...fixturePlayers[0],equipment:{chest:[{id:226992,itemID:226992,slot:'chest',name:'Soulforge Chestguards'}]}}]}]};AppRoutes.reapply()");f.flush();
 assert.equal(f.run('state.detail'),'item');assert.match(f.elements.get('inspector').innerHTML,/Soulforge Chestguards/);assert.match(f.location.hash,/item=226992/);
 f.run('choosePlayer(0)');f.documentEvents.click();f.flush();assert.ok(!f.location.hash.includes('item=226992'));
});

test('Guild target selections and sorting roundtrip through the fight route',()=>{
 const f=fixture('#/guild/fights/abc/7?targets=12,34&targetSort=name&targetDirection=asc');
 const state=f.context.GuildView.state;assert.deepEqual([...state.battleTargets],[12,34]);assert.equal(state.targetSort,'name');assert.equal(state.targetDirection,'asc');assert.equal(f.context.GuildView.captureRoute().params.targets,'12,34');
 f.run("GuildView.applyRoute({parts:['guild','fights','abc','7'],params:{targets:'none'}})");assert.deepEqual([...state.battleTargets],[]);
 f.run("GuildView.applyRoute({parts:['guild','fights','abc','7'],params:{}})");assert.equal(state.battleTargets,null);
});
