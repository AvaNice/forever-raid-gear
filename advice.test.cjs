const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/advice.js','utf8'),context);
const {Advice}=context,flask={spellID:17628,name:'Supreme Power',observedBuff:true};
const player=(actorID,dps,more={})=>({actorID,dps,name:'P'+actorID,className:'Hunter',specName:'Marksmanship',itemLevel:61,consumables:{status:'available',effects:[flask]},...more});
const casts=list=>new Map(list.map(([id,count])=>[id,{id,name:'#'+id,count}]));

test('Comparison picks the best same-spec player of the fight and never a slower or different spec',()=>{
 const me=player(1,500),fight={players:[me,player(2,600),player(3,700),player(4,900,{specName:'Survival'}),player(5,400)]};
 assert.equal(Advice.rival(fight,me).actorID,3);assert.equal(Advice.rival(fight,me,fight.players[1]).actorID,2);
 assert.equal(Advice.rival(fight,me,fight.players[3]).actorID,3);assert.equal(Advice.rival(fight,fight.players[2]),null);
});
test('Cards are ordered death, shots, abilities, consumables, gear; rare and consumed casts are ignored',()=>{
 const elixir={spellID:17538,name:'Elixir of the Mongoose',observedBuff:true};
 const me=player(1,500),best=player(2,700,{itemLevel:66,consumables:{status:'available',effects:[flask,elixir]}});
 const fight={durationMs:60000,players:[me,best],deaths:[{actorID:1,timeMs:30000}],deathsComplete:true};
 const result=Advice.analyze(fight,me,best,{mine:casts([[75,60],[1,10],[2,29]]),best:casts([[75,100],[1,30],[2,30],[3,4],[17538,6]])});
 assert.deepEqual(Array.from(result.cards,c=>c.kind),['death','auto','casts','consumables','gear']);
 assert.equal(result.cards[1].less,40);assert.deepEqual(Array.from(result.cards[2].rows,r=>r.id),[1]);
 assert.deepEqual(Array.from(result.cards[3].rows,r=>r.name),['Elixir of the Mongoose']);assert.equal(result.less,29);
});
test('Missing data is never reported as fine',()=>{
 const me=player(1,500,{consumables:{status:'unavailable'},itemLevel:undefined}),best=player(2,700);
 const result=Advice.analyze({durationMs:60000,players:[me,best],deaths:[],deathsComplete:false},me,best,null);
 assert.equal(result.cards.length,0);assert.equal(result.fine.length,0);
});
