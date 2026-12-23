// Headless checks with explicit test fixtures; no browser rendering is simulated.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const elements = new Map();
function element() { return { innerHTML:'',textContent:'',hidden:false,style:{},value:'',nextElementSibling:{textContent:''},classList:{toggle(){}},setAttribute(){},querySelectorAll(){return []},scrollIntoView(){},showModal(){},close(){},append(){} }; }
const context = vm.createContext({makeTestPlayers:require('./test-fixtures.cjs').makePlayers,document:{querySelector(){return element();},createElement(){return element();},querySelectorAll(){return [];},getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);}},innerWidth:1400,location:{protocol:"file:"}});
vm.runInContext(fs.readFileSync(__dirname+'/app.js','utf8'),context);
vm.runInContext(`
  if(roster.length!==0)throw Error('No fabricated players before real data');
  const fixturePlayers=makeTestPlayers(slots.map(s=>s[0]));liveDataset={snapshots:[]};
  for(let r=0;r<raids.length;r++) for(let c=0;c<classes.length;c++) for(let s=0;s<classes[c][2].length;s++) for(let b=0;b<raids[r].bosses.length;b++) {
    state.raid=r;state.classIndex=c;state.specIndex=s;state.boss=b;liveDataset.snapshots=[{zoneID:raids[r].zone,encounterName:raids[r].bosses[b],classIndex:c,specIndex:s,metric:rankingMetric(),players:fixturePlayers}];contextChanged();
    if(bosses!==raids[r].bosses||$('raidCrumb').textContent!==raids[r].name||$('bossSelect').value!==String(b))throw Error('Raid context');
    if(roster.length!==15||new Set(roster.map(p=>p.name)).size!==15)throw Error('Roster uniqueness');
    for(let i=1;i<15;i++)if(roster[i].dps>=roster[i-1].dps)throw Error('DPS ordering');
    for(const [slot] of slots){
      state.slot=slot;
      const stats=popularity();
      for(const row of stats){
        const actual=roster.filter(p=>p.equipment[slot].some(item=>item.id===row.item.id)).length;
        if(row.players.length!==actual||actual>15)throw Error('Wrong ownership count');
      }
      if(slot!=='rings'&&slot!=='trinkets'&&stats.reduce((n,x)=>n+x.players.length,0)!==15)throw Error('Missing equipment');
    }
  }
  state.raid=0;state.classIndex=0;state.specIndex=0;state.boss=0;state.slot='neck';liveDataset.snapshots=[{zoneID:raids[0].zone,encounterName:raids[0].bosses[0],classIndex:0,specIndex:0,metric:'dps',players:fixturePlayers}];contextChanged();
  state.item=popularity()[0].item.id;state.detail='item';renderDetail();
  if(!$('inspector').innerHTML.includes('КТО НОСИТ'))throw Error('Item detail');
  choosePlayer(14);if(!$('inspector').innerHTML.includes(roster[14].name)||!$('inspector').innerHTML.includes('paperdoll'))throw Error('Player detail');
  $('bossSelect').onchange({target:{value:'12'}});
  $('raidSelect').onchange({target:{value:'2'}});
  if(state.boss!==0||state.player!==0||bosses.length!==1||$('bossName').textContent!=='Onyxia'||state.item!==null)throw Error('Raid switching reset');
  $('raidSelect').onchange({target:{value:'1'}});
  $('bossSelect').onchange({target:{value:'8'}});
  if($('bossName').textContent!=='Umbrinoth')throw Error('Barrow Deeps optional boss');
  setTab('players');if($('playersView').hidden||!$('gearView').hidden)throw Error('Player tab');
  $('classSelect').onchange({target:{value:'6'}});$('specSelect').onchange({target:{value:'1'}});
  if(state.classIndex!==6||state.specIndex!==1||!$('specTag').textContent.includes('Огонь'))throw Error('Specialization selection');
`, context);
assert.ok(elements.get('inspector').innerHTML.includes('Нет загруженных комплектов'));
console.log('PASS: 644 raid/class/spec/boss combinations; ownership, deduplication, ranking, item/player detail, tabs and selectors. Browser rendering not checked.');

vm.runInContext(`
  const sample=fixturePlayers[0];
  liveDataset={snapshots:[{zoneID:3002,encounterName:raids[0].bosses[0],classIndex:0,specIndex:0,players:[{...sample,name:'<img src=x>',rank:1,reportURL:'https://forever.warcraftlogs.com/reports/abcd#fight=1'}]}]};
  state.raid=0;state.boss=0;state.classIndex=0;state.specIndex=0;contextChanged();
  if(roster.length!==1||!$('inspector').innerHTML.includes('&lt;img src=x&gt;')||$('inspector').innerHTML.includes('<img src=x>'))throw Error('Live content escaping');
  if(!$('items').innerHTML.includes('из 1 с экипировкой'))throw Error('Real denominator');
  liveDataset.limits={equipment:20,consumables:20};liveDataset.snapshots[0].players=[{...sample,rank:10,reportURL:'https://forever.warcraftlogs.com/reports/abcd#fight=1'},{...sample,name:'Other',rank:18,reportURL:'https://forever.warcraftlogs.com/reports/abcd#fight=2'}];contextChanged();
  const gapItem=popularity()[0];if(gapItem.players.join(',')!=='0,1')throw Error('Ranking gaps must use roster indices for ownership');
  state.item=gapItem.item.id;state.detail='item';renderDetail();if(!$('inspector').innerHTML.includes('Other'))throw Error('Owner detail with ranking gaps');choosePlayer(1);if(!$('inspector').innerHTML.includes('18 / 20'))throw Error('Actual rank must not use loaded player count');
  state.specIndex=1;contextChanged();
  if(roster.length!==0||!$('inspector').innerHTML.includes('Нет загруженных комплектов'))throw Error('Uncollected context must not fabricate demo players');
`,context);
console.log('PASS: live data rendering, safe names, actual sample denominator and empty contexts.');
