'use strict';
globalThis.I18n=(()=>{
 const version=document.currentScript?.src?new URL(document.currentScript.src).search:'';
 const key='flh-language';let language='ru',ui={},spells={},game={},descriptions={},reverse={},englishPattern=null,observer=null;
 try{if(localStorage.getItem(key)==='en')language='en';}catch{}
 let spellRanks={},unrankedSpells=new Set();
 const records=new WeakMap(),attributes=new WeakMap(),escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 function gameName(value){const map=language==='ru'?game:reverse;if(map[value])return map[value];return value.split(/(\n| · |: | — | ×\d+)/).map(part=>map[part]??part).join('');}
 function spellRank(id){return spellRanks[id]??(unrankedSpells.has(id)?0:undefined);}
 function spellName(id,fallback){const row=spells[id];return row?.[language]??row?.en??fallback;}
 function text(value){const source=String(value??''),trimmed=source.trim();let result=source;const unknown=trimmed.match(/^(?:Способность|Ability) #(\d+)$/);if(unknown){const resolved=spellName(unknown[1],null);if(resolved)return source.replace(trimmed,resolved);}
  if(language==='ru'){
   const effectPrefix=trimmed.match(/^(Equip: |Use: )/),description=descriptions[effectPrefix?trimmed.slice(effectPrefix[0].length):trimmed];
   if(description)return source.replace(trimmed,(effectPrefix?(effectPrefix[0]==='Equip: '?'Если на персонаже: ':'Использование: '):'')+description);
   // Source data stays in English; display strings are localized.
   const terms={'Unique':'Уникальный','Unique-Equipped':'Уникальный используемый','Binds when equipped':'Становится персональным при надевании','Binds when picked up':'Становится персональным при получении','Soulbound':'Персональный предмет'};
   if(terms[trimmed])return source.replace(trimmed,terms[trimmed]);
   const exact=game[trimmed];if(exact)return source.replace(trimmed,exact);
   const classes={Paladin:'Паладин',Warrior:'Воин',Hunter:'Охотник',Rogue:'Разбойник',Priest:'Жрец',Shaman:'Шаман',Mage:'Маг',Warlock:'Чернокнижник',Druid:'Друид'};
   result=gameName(source);for(const [en,ru]of Object.entries(classes))result=result.replace(new RegExp('(^|[ ·,])'+en+'(?=$|[ ·,])','g'),'$1'+ru);
  }else{
   if(ui[trimmed])return source.replace(trimmed,ui[trimmed]);
   if(reverse[trimmed])return source.replace(trimmed,reverse[trimmed]);
   if(englishPattern)result=source.replace(englishPattern,match=>ui[match]);
   result=gameName(result);
  }return result;
 }
 function observe(){observer?.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','placeholder','alt','label']});}
 function nodeText(node){const parent=node.parentElement;if(!parent||parent.closest('script,style,[data-i18n-skip],#languageSelect'))return;
  const saved=records.get(node),source=saved&&node.nodeValue===saved.output?saved.source:node.nodeValue,output=text(source);records.set(node,{source,output});if(node.nodeValue!==output)node.nodeValue=output;
 }
 function element(el){if(el.matches?.('script,style,[data-i18n-skip]'))return;let saved=attributes.get(el);if(!saved){saved={};attributes.set(el,saved);}for(const name of ['title','aria-label','placeholder','alt','label']){if(!el.hasAttribute(name))continue;const current=el.getAttribute(name),old=saved[name],source=old&&current===old.output?old.source:current,output=text(source);saved[name]={source,output};if(current!==output)el.setAttribute(name,output);}
  if(el.tagName==='A'){const href=el.getAttribute('href');if(href?.startsWith('https://www.wowhead.com/forever/'))el.setAttribute('href',href.replace(/\/forever\/(?:ru\/)?/,'/forever/'+(language==='ru'?'ru/':'')));}
 }
 function walk(root){if(root.nodeType===3){nodeText(root);return;}if(root.nodeType!==1||root.closest?.('script,style,[data-i18n-skip]'))return;element(root);const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);while(walker.nextNode()){const node=walker.currentNode;if(node.nodeType===3)nodeText(node);else element(node);}}
 function refresh(root=document.body){observer?.disconnect();walk(root);observe();}
 function setLanguage(value){if(!['ru','en'].includes(value))return;language=value;try{localStorage.setItem(key,value);}catch{}document.documentElement.lang=value;document.querySelector('#languageSelect').value=value;refresh();document.dispatchEvent(new CustomEvent('languagechange',{detail:value}));}
 const control=document.createElement('label');control.className='language-control';control.setAttribute('data-i18n-skip','');control.innerHTML='<span class="sr-only">Язык / Language</span><select id="languageSelect" aria-label="Язык / Language"><option value="ru">Русский</option><option value="en">English</option></select>';document.querySelector('.topbar')?.append(control);const select=control.querySelector('select');select.value=language;select.onchange=()=>setLanguage(select.value);document.documentElement.lang=language;
 const ready=Promise.all([fetch('locales/en-ui.json'+version).then(r=>{if(!r.ok)throw Error('UI translations unavailable');return r.json();}),fetch('locales/ru-game.json'+version).then(r=>{if(!r.ok)throw Error('Game translations unavailable');return r.json();}),fetch('locales/spells.json'+version).then(r=>r.ok?r.json():{}).catch(()=>({}))]).then(([translations,catalog,spellCatalog])=>{spells=spellCatalog.spells??{};spellRanks=spellCatalog.rankCatalog?.ranked??{};unrankedSpells=new Set(spellCatalog.rankCatalog?.unranked);ui=translations;game=catalog.names;descriptions=catalog.texts??{};for(const [en,ru]of Object.entries(game))reverse[ru]??=en;englishPattern=new RegExp(Object.keys(ui).sort((a,b)=>b.length-a.length).map(escape).join('|'),'g');observer=new MutationObserver(changes=>{observer.disconnect();for(const change of changes){if(change.type==='childList'){for(const node of change.addedNodes)walk(node);}else walk(change.target);}observe();});refresh();}).catch(error=>{console.warn('Localization could not be loaded.',error);});
 return {text,spellName,spellRank,ready,setLanguage,get language(){return language;},get locale(){return language==='en'?'en-US':'ru-RU';}};
})();
