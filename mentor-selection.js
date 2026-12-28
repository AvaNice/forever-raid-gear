'use strict';
globalThis.MentorSelection=(()=>{
 const classes={Paladin:'Паладин',Warrior:'Воин',Hunter:'Охотник',Rogue:'Разбойник',Priest:'Жрец',Shaman:'Шаман',Mage:'Маг',Warlock:'Чернокнижник',Druid:'Друид'};
 const specs={Paladin:['Protection','Holy','Retribution'],Warrior:['Arms','Fury','Protection'],Hunter:['BeastMastery','Marksmanship','Survival'],Rogue:['Assassination','Combat','Subtlety'],Priest:['Discipline','Holy','Shadow'],Shaman:['Elemental','Enhancement','Restoration'],Mage:['Arcane','Fire','Frost'],Warlock:['Affliction','Demonology','Destruction'],Druid:['Balance','Feral','Guardian','Restoration']};
 const labels={Protection:'Защита',Holy:'Свет',Retribution:'Воздаяние',Arms:'Оружие',Fury:'Неистовство',BeastMastery:'Повелитель зверей',Marksmanship:'Стрельба',Survival:'Выживание',Assassination:'Ликвидация',Combat:'Бой',Subtlety:'Скрытность',Discipline:'Послушание',Shadow:'Тьма',Elemental:'Стихии',Enhancement:'Совершенствование',Restoration:'Исцеление',Arcane:'Тайная магия',Fire:'Огонь',Frost:'Лёд',Affliction:'Колдовство',Demonology:'Демонология',Destruction:'Разрушение',Balance:'Баланс',Feral:'Сила зверя',Guardian:'Страж'};
 const supported=(cls,spec)=>!!globalThis.MentorSpecs?.get(cls,spec);
 function normalize(params={}){const cls=Object.hasOwn(classes,params.class)?params.class:'';const spec=(specs[cls]??[]).includes(params.spec)?params.spec:'';return {className:cls,specName:spec,player:cls&&spec&&typeof params.player==='string'?params.player:''};}
 function players(fights,identity){return [...new Map(fights.flatMap(f=>f.players??[]).map(p=>[JSON.stringify([identity(p),p.className,p.specName]),p])).values()].sort((a,b)=>a.name.localeCompare(b.name));}
 return {classes,specs,labels,supported,normalize,players};
})();
if(typeof module!=='undefined')module.exports=globalThis.MentorSelection;
