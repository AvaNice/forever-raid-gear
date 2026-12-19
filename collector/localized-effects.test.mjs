import test from 'node:test';
import assert from 'node:assert/strict';
import {localizeEffect} from './localized-effects.mjs';
test('Client placeholders preserve resolved values, changed word order and localized duration units',()=>{
 assert.equal(localizeEffect('Adds $s1 health for $d.','На $d повышает здоровье на $s1.','Adds 1200 health for 2 hrs.'),'На 2 ч повышает здоровье на 1200.');
 assert.equal(localizeEffect('Chance: ${$s1}.1%.','Вероятность: ${$s1}.1%.','Chance: 1.0%.'),'Вероятность: 1.0%.');
});
test('Unsafe or mismatched templates fall back without inventing values',()=>{
 assert.equal(localizeEffect('Adds $s1 health.','Добавляет $s2 здоровья.','Adds 30 health.'),null);
 assert.equal(localizeEffect('Adds $s1 health.','Добавляет $s1 здоровья.','Adds 30 mana.'),null);
 assert.equal(localizeEffect('Adds 20 health.','Добавляет 10 здоровья.','Adds 20 health.'),null);
 assert.equal(localizeEffect('Adds $s1 health.','Добавляет $@spellname(1).','Adds 30 health.'),null);
});
test('Plural forms and repeated values are matched without evaluating client expressions',()=>{
 assert.equal(localizeEffect('Adds $s1 $lpoint:points;.','Добавляет $s1 $lочко:очка:очков;.','Adds 3 points.'),'Добавляет 3 очка.');
 assert.equal(localizeEffect('$s1 then $s1.','$s1, затем $s1.','2 then 3.'),null);
});

test('Damage ranges and formatted client fields keep their resolved values',()=>{
 assert.equal(localizeEffect('Deals $s1 damage.','Наносит $s1 ед. урона.','Deals 20 to 30 damage.'),'Наносит 20–30 ед. урона.');
 assert.equal(localizeEffect('Cooldown: $/1000;s1 sec.','Восстановление: $/1000;s1 сек.','Cooldown: 2 sec.'),'Восстановление: 2 сек.');
 assert.equal(localizeEffect('Triggers every $proccooldown sec.','Срабатывает раз в $proccooldown сек.','Triggers every 10 sec.'),'Срабатывает раз в 10 сек.');
});
