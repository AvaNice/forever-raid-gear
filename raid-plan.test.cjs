const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/raid-plan.js','utf8'),context);const Plan=context.RaidPlan;
const effect=(itemID,category='flask',spellID=itemID)=>({itemID,spellID,name:'Item '+itemID,category,observedBuff:true,activeAtStart:true,casts:0});
const player=(effects,rank=1)=>({rank,consumables:{status:'available',castsAvailable:true,effects}});
const boss=(id,effects)=>({id,name:'Boss '+id,players:[player(effects)]});
const catalog={1:{groupKey:'flask',buffs:{1:{durationSeconds:7200,survivesDeath:true}}},2:{groupKey:'strength',buffs:{2:{durationSeconds:3600,survivesDeath:false}}},3:{groupKey:'flask',buffs:{3:{durationSeconds:7200,survivesDeath:true}}}};
test('A two-hour flask is shared across bosses and requires two doses for a three-hour raid',()=>{
 const result=Plan.build([boss(1,[effect(1)]),boss(2,[effect(1)]),boss(3,[effect(1)])],catalog,{hours:3});assert.equal(result.rows[0].quantity,2);
 const wipes=Plan.build([boss(1,[effect(1)])],catalog,{hours:3,attempts:5});assert.equal(wipes.rows[0].quantity,2);
});
test('Failed attempts replenish nonpersistent buffs while successful boss transitions reuse them',()=>{
 const result=Plan.build([boss(1,[effect(2,'elixir')]),boss(2,[effect(2,'elixir')])],catalog,{hours:1,attempts:3});assert.equal(result.rows[0].quantity,5);
});
test('Changing the exclusive flask cancels its remaining duration',()=>{
 const result=Plan.build([boss(1,[effect(1)]),boss(2,[effect(3)]),boss(3,[effect(1)])],catalog,{hours:1});assert.equal(result.rows.find(r=>r.itemID===1).quantity,2);assert.equal(result.rows.find(r=>r.itemID===3).quantity,1);
});
test('Combat quantities use recorded counts including nonusers and multiply by attempts',()=>{
 const e={...effect(9,'potion'),observedBuff:false,activeAtStart:false,casts:2};const b={id:1,name:'Boss',players:[player([e]),player([e],2),player([],3),player([e],4)]};
 const result=Plan.build([b],{}, {hours:1,attempts:3});assert.equal(result.rows[0].quantity,6);
});
test('Per-boss attempts change consumable quantities and copied totals independently',()=>{
 const potion={...effect(9,'potion'),observedBuff:false,activeAtStart:false,casts:2};
 const result=Plan.build([boss(1,[potion,effect(2,'elixir')]),boss(2,[potion,effect(2,'elixir')])],catalog,{hours:1,attempts:1,attemptsByBoss:{1:3}});
 assert.equal(result.totalAttempts,4);assert.equal(result.bosses[0].attempts,3);assert.equal(result.bosses[1].attempts,1);
 assert.equal(result.rows.find(r=>r.itemID===9).quantity,8);assert.equal(result.rows.find(r=>r.itemID===2).quantity,3);
 assert.match(Plan.copyText(result),/4 попытки всего/);assert.match(Plan.copyText(result),/Boss 1 \(3 попытки\), Boss 2 \(1 попытка\)/);
 const html=Plan.controls([{id:1,name:'First'},{id:2,name:'Second'}],new Set([1]),result.options);
 assert.match(html,/data-plan-attempts="1"[^>]*value="3"/);assert.match(html,/data-plan-attempts="2"[^>]*value="1"/);
 assert.equal((html.match(/ checked/g)??[]).length,1);
});
test('Repeated effects from the same item do not double count a single consumption',()=>{
 const effects=[{...effect(9,'potion',10),activeAtStart:false,casts:1},{...effect(9,'potion',11),activeAtStart:false,casts:1}];const result=Plan.build([boss(1,effects)],{});assert.equal(result.rows[0].quantity,1);
});
test('Unavailable bosses, unidentified food and unknown durations never become fabricated quantities',()=>{
 const unknown={...effect(null,'food',99),name:'Well Fed'};const result=Plan.build([boss(1,[effect(8,'elixir'),unknown]),{id:2,name:'Missing',players:[]}],{});
 assert.equal(result.covered,1);assert.equal(result.missing.length,1);assert.equal(result.rows[0].unknownQuantity,true);assert.equal(result.unresolved[0].name,'Well Fed');assert.ok(Plan.copyText(result).includes('Нет данных: Missing'));
});
test('Top range and popularity exclude out-of-range players and rare panic consumables',()=>{
 const b={id:1,name:'Boss',players:[player([],1),player([],2),player([{...effect(9,'potion'),activeAtStart:false,casts:1}],48)]};assert.equal(Plan.build([b],{}, {top:20}).rows.length,0);
});
test('Boss controls default to all checked when every encounter is selected, and text is escaped',()=>{
 const html=Plan.controls([{id:1,name:'<Boss>'},{id:2,name:'Other'}],new Set([1,2]),{top:20,hours:3,attempts:1,threshold:30});assert.equal((html.match(/ checked/g)??[]).length,2);assert.match(html,/&lt;Boss&gt;/);
 const plan=Plan.build([boss(1,[{...effect(1),name:'<Flask>'}])],catalog);const rendered=Plan.render(plan);assert.ok(rendered.includes('&lt;Flask&gt;'));assert.ok(!rendered.includes('<Flask>'));assert.ok(!Plan.copyText(plan,new Set([1])).includes('<Flask>'));
});
