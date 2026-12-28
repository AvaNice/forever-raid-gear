'use strict';const p=new URLSearchParams(location.search);if(p.has('player')){p.set('class','Paladin');p.set('spec','Retribution');}location.replace('index.html#/mentor'+(p.size?'?'+p:''));
