import test from 'node:test';
import assert from 'node:assert/strict';
import {safeIconURL,normalizeMetadata} from './item-metadata.mjs';
const item={id:22383,name:'Sageblade',version:'forever',links:{html:'https://thewowdb.com/wow-forever/item/sageblade-22383/'},stats:[{name:'Stamina',value:14},{name:'Hit',value:10,equip:'Equip: Improves your chance to hit by 1%.'}],quality:'epic',icon_url:'https://render.worldofwarcraft.com/us/icons/56/inv_sword_51.jpg',weapon:{damage_min:59,damage_max:109,dps:46.7,speed:1.8},effects:[]};
test('Metadata preserves actual stat values and equip text without inventing effects',()=>{const result=normalizeMetadata(item,22383);assert.equal(result.stats[1].equip,item.stats[1].equip);assert.equal(result.weapon.speed,1.8);assert.deepEqual(result.effects,[]);assert.equal(result.armor,null);});
test('Rejects another game version or item ID',()=>{assert.throws(()=>normalizeMetadata({...item,version:'retail'},22383));assert.throws(()=>normalizeMetadata(item,272434));});
test('Icons reject script URLs, unrelated hosts, and embedded credentials',()=>{assert.equal(safeIconURL('javascript:alert(1)'),null);assert.equal(safeIconURL('https://evil.example/x.jpg'),null);assert.equal(safeIconURL('https://a:b@thewowdb.com/x.jpg'),null);assert.equal(safeIconURL(item.icon_url),item.icon_url);});
