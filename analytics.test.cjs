const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('Analytics waits for consent and records route categories without sending player identities',()=>{
 const buttons=['granted','denied'].map(value=>({dataset:{consent:value}})),elements=[],header=[],scripts=[],saved=new Map();
 const context=vm.createContext({localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)},location:{hostname:'example.org'},document:{cookie:'',head:{append:s=>scripts.push(s)},body:{append:e=>elements.push(e)},querySelector:s=>s==='.topbar'?{append:e=>header.push(e)}:null,createElement:()=>({setAttribute(){},querySelectorAll:()=>buttons})}});
 vm.runInContext(fs.readFileSync(__dirname+'/analytics.js','utf8'),context);
 assert.deepEqual(elements.map(e=>e.className),['analytics-consent']);
 assert.deepEqual(header.map(e=>e.className),['analytics-settings']);
 const route={parts:['guild','players','Private Name'],params:{search:'Private Search'}};
 context.SiteAnalytics.visit(route);assert.equal(scripts.length,0);assert.equal(context.dataLayer,undefined);
 buttons[0].onclick();assert.equal(scripts.length,1);
 context.SiteAnalytics.visit(route);context.SiteAnalytics.visit(route);
 const events=context.dataLayer.filter(args=>args[0]==='event');assert.equal(events.length,1);assert.equal(events[0][2].screen_name,'guild_player');assert.ok(!JSON.stringify(events).includes('Private'));
 assert.equal(context.SiteAnalytics.screen({parts:['raid-plan']}),'raid_planner');
});
