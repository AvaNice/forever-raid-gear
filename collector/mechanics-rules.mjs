// Thresholds are review cutoffs, not a claim that the guide specifies this exact reaction time.
// Match spell IDs through the report's English master data; never guess by substring or raid-wide damage.
export const mechanicsVersion=2;
export const rulesCheckedAt='2026-12-22';
const icy=slug=>`https://www.icy-veins.com/wow-forever/${slug}-boss-guide`;
const revenant='https://www.revenantwow.com/raid-strats.html';
const dispel=(name,seconds=4,mode='immediate',extra={})=>({id:'dispel:'+name,kind:'dispel',name,auraNames:[name],reviewAfterMs:seconds*1000,mode,...extra});
const carry=(name,damageNames=[name],extra={})=>({id:'carry:'+name,kind:'carry',name,auraNames:[name],damageNames,window:'active',...extra});
const hazard=(name,extra={})=>({id:'damage:'+name,kind:'damage',name,damageNames:[name],...extra});
const boss=(name,source,rules,note='')=>({name,source,checkedAt:rulesCheckedAt,rules,note});
export const mechanicBosses=[
 boss('Bandalar, Summit Guardian','https://www.method.gg/wow-forever/raids/hyjal-summit/bandalar',[
  dispel('Entangling Roots',3),carry("Heaven's Wrath",["Heaven's Wrath"],{window:'removal',windowMs:1200,spacing:{mode:'splash',yards:10}})]),
 boss('Old Gloomlurker',icy('old-gloomlurker'),[], 'В гайде нет подтверждённого диспела или переносимого эффекта для этих проверок.'),
 boss('Gharalis the Abyssal',revenant,[carry('Reeking Miasma')]),
 boss('Kathris the Haunted',icy('kathris-the-haunted'),[carry('Soul Rip',['Soul Rip'],{window:'removal',windowMs:1000,excludeDispeller:true})], 'Урон по диспелящему Soul Rip предусмотрен механикой и исключён из побочного урона.'),
 boss('Ancient of Decay',revenant,[dispel('Mycosis',8,'move-first'),hazard('Spore Explosion')]),
 boss('Time-Lost Battalion',revenant,[dispel('Fel Kindling'),dispel('Curse of the Mountain'),dispel('Arcane Bloom',5,'move-first'),dispel('Poison Spear',6),carry('Fel Kindling'),carry('Arcane Bloom',['Arcane Bloom'],{window:'removal',windowMs:1200}),carry('Chaos Brand',['Fel Fire'])]),
 boss('Sylvestris Dusksong',revenant,[dispel('Ruination',8,'immediate',{deadlineMs:10000})]),
 boss('Anara Chillwind','https://www.method.gg/wow-forever/raids/hyjal-summit/anara-chillwind',[
  dispel('Lunar Mark',6,'move-first'),dispel('Umbral Mark',6,'move-first'),dispel('Lunar Fire',6,'move-first'),dispel('Umbral Fire',6,'move-first'),
  carry('Lunar Mark',['Lunar Venting','Collapsing Star'],{window:'removal',windowMs:1200}),carry('Umbral Mark',['Umbral Venting','Umbral Void'],{window:'removal',windowMs:1200}),
  carry('Lunar Fire',['Lunar Fire'],{window:'removal',windowMs:1200,spacing:{mode:'splash'}}),carry('Umbral Fire',['Umbral Fire'],{window:'removal',windowMs:1200,spacing:{mode:'splash'}}),hazard('Starfall'),hazard('Collapsing Star'),hazard('Umbral Void')]),
 boss('Elder Minderel',revenant,[dispel('Enfeeble',8,'immediate',{deadlineMs:10000}),dispel('Wither',6),dispel('Bloom',6),dispel('Lucent Beam'),dispel('Debilitate',6)]),
 boss('Tracker Stillwind',revenant,[hazard('Freezing Trap')], 'Попадания ловушки показываются без назначения её владельца: для этого нужны дополнительные доказательства.'),
 boss('Council of Thorns',revenant,[dispel('Enfeeble',8,'immediate',{deadlineMs:10000}),dispel('Bloom',6),hazard('Hurricane')]),
 boss('Nythus the Dreambound',revenant,[hazard('Emerald Lightning',{spacing:{mode:'chain'}})], 'Освобождение из колючек не считается диспелом. Попадания цепной молнии не доказывают, кто стоял неправильно.'),
 boss('The Wild King',revenant,[dispel('Malignancy',6),hazard('Assimilation'),hazard('Chain Lightning',{spacing:{mode:'chain'}})]),
 boss('Chillhowl',icy('chillhowl'),[hazard('Snowlder Toss'),hazard('Stalagmite Upheaval'),hazard('Furious Smash'),hazard('Snowdrift')]),
 boss('Elder Tangleclaw',icy('elder-tangleclaw'),[hazard('Chain Lightning',{spacing:{mode:'chain'}})], 'Crushing Waters снимается уничтожением пузыря; ожидание диспела по нему не оценивается.'),
 boss('Khalith the Dreadspinner',icy('khalith-the-dreadspinner'),[dispel('Ruinous Blight',6)]),
 boss('Amethrax',icy('amethrax'),[hazard('Unstable Amethyst')], 'Танковые удары и разделяемый урон не считаются невынесенным эффектом.'),
 boss('Well of Sorrow',icy('well-of-sorrow'),[carry('Power Overwhelming',['Power Overwhelming'],{auraType:'Buffs'})]),
 boss('Ravus and Darlissa',icy('ravus-and-darlissa'),[], 'Primal Attraction требует контроля и урона по очарованным, а не стандартного диспела. Автоматическое обвинение по этой механике отключено.'),
 boss("Del'lynar Songwood",icy('dellynar-songwood'),[carry('Runic Tempest',['Runic Tempest'],{spacing:{mode:'splash',yards:5}}),hazard('Overflowing Mana')]),
 boss('Sonya Darkhallow',icy('sonya-darkhallow'),[hazard('Shadow Barrage')], 'Урон от зоны не связывается с выбранной целью без подтверждения источника.'),
 boss('Umbrinoth',icy('umbrinoth'),[dispel('Mark of Doom',7,'move-first',{deadlineMs:10000}),carry('Mark of Doom',['Mark of Doom'],{window:'removal',windowMs:1200}),carry('Mark of Chaos',['Legion Flame']),hazard('Rain of Chaos')]),
 boss('Onyxia',icy('onyxia'),[hazard('Tail Sweep'),hazard('Fire Breath'),hazard('Eruption')])
];
export const bossMechanics=name=>mechanicBosses.find(b=>b.name===name)??null;
const normalized=s=>String(s??'').trim().toLowerCase().replace(/[’‘]/g,"'");
export function resolveMechanics(report,fight){
 const boss=bossMechanics(fight.name);if(!boss)return {boss:null,rules:[],auraIDs:[],buffIDs:[],damageIDs:[]};
 const ids=names=>(report.masterData?.abilities??[]).filter(a=>names.some(n=>normalized(n)===normalized(a.name))).map(a=>a.gameID);
 const rules=boss.rules.map(r=>({...r,auraIDs:ids(r.auraNames??[]),damageIDs:ids(r.damageNames??(r.kind==='dispel'?r.auraNames:[]))}));
 return {boss,rules,auraIDs:[...new Set(rules.filter(r=>r.auraType!=='Buffs').flatMap(r=>r.auraIDs))],buffIDs:[...new Set(rules.filter(r=>r.auraType==='Buffs').flatMap(r=>r.auraIDs))],damageIDs:[...new Set(rules.flatMap(r=>r.damageIDs))]};
}
