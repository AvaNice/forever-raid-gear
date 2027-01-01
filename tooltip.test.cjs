const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({URL});vm.runInContext(fs.readFileSync(__dirname+'/tooltips.js','utf8'),context);const tooltip=context.ItemTooltips;
test('Tooltip uses actual values, green equip effects, and beta provenance',()=>{
 tooltip.configure({22383:{name:'Sageblade',quality:'epic',itemLevel:64,requiredLevel:59,stats:[{name:'Stamina',value:14},{name:'Hit',value:10,equip:'Equip: Hit by 1%.'}],effects:[],weapon:{min:59,max:109,dps:46.7,speed:1.8},build:'wow_classic_beta-1.60.2.71347',sourceURL:'https://thewowdb.com/wow-forever/item/sageblade-22383/'}});
 const html=tooltip.html(22383,{level:64,slot:'Правая рука'});assert.match(html,/\+14 к выносливости/);assert.match(html,/59–109/);assert.match(html,/tt-effect/);assert.match(html,/beta/);assert.match(html,/TheWoWDB/);
});
test('Untrusted names/effects are escaped and source links are restricted',()=>{
 tooltip.configure({1:{name:'<img onerror=alert(1)>',effects:['<script>alert(1)</script>'],sourceURL:'javascript:alert(1)'}});const html=tooltip.html(1);assert.ok(!html.includes('<img'));assert.ok(!html.includes('<script'));assert.ok(!html.includes('href="javascript:'));assert.match(html,/&lt;script&gt;/);
});
test('Missing metadata and missing effects remain explicit',()=>{
 tooltip.configure({2:{name:'Libram',quality:'rare',stats:[],effects:[]}});assert.match(tooltip.html(2),/не предоставлены/);assert.match(tooltip.html(3),/ещё не загружены/);
});

test('Spell tooltips show the rank and escaped description after the item catalog loads',()=>{
 tooltip.register({'fight-spell-11661':{kind:'spell',name:'Shadow Bolt',level:'60',rank:'10',maxRank:11,description:'Deals <shadow> damage.'}});
 tooltip.configure({});
 const html=tooltip.html('fight-spell-11661');
 assert.match(html,/Shadow Bolt[^]*Ранг заклинания<\/span> 10<\/div>/);
 assert.doesNotMatch(html,/Уровень заклинания|60/);
 assert.match(html,/Deals &lt;shadow&gt; damage\./);
});
