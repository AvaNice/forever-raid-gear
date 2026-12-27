const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/doll.js','utf8'),context);
const {Doll}=context,item=(itemID,name='Item '+itemID)=>({itemID,name});
const a={name:'<A>',className:'Mage',equipment:{head:[item(1)],finger:[item(2),item(3)],extra:[item(9,'<img src=x>')]}};
const b={name:'B',className:'Mage',equipment:{head:[item(1)],rings:[item(3),item(4)]}};

test('Rings compare as a set, aliases match and unusual slots are still shown, escaped',()=>{
 assert.equal(Doll.differences(a,b),2);
 const html=Doll.render({player:a,other:b});
 for(const id of [1,2,3,9])assert.ok(html.includes(`data-delta-item="${id}"`));
 assert.ok(!html.includes('<img src=x>'));assert.ok(!html.includes('<A>'));
 assert.equal(html.match(/data-diff="true"/g).length,2);
});
test('A single doll marks no differences and missing gear is stated, not drawn',()=>{
 assert.ok(!Doll.render({player:a}).includes('data-diff="true"'));
 assert.match(Doll.render({player:{equipment:{head:[]}}}),/Нет данных об экипировке/);
});
