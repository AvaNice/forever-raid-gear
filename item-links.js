'use strict';
globalThis.ItemLinks=(()=>{
 function url(item){const id=Number(typeof item==='object'?(item?.itemID!==undefined?item.itemID:item?.id):item),valid=n=>Number.isSafeInteger(n)&&n>0&&n<=100000000;if(valid(id))return 'https://www.wowhead.com/forever/item='+id;const spell=Number(typeof item==='object'?item?.spellID:null);return valid(spell)?'https://www.wowhead.com/forever/spell='+spell:null;}
 function render(item,html,attributes=''){const href=url(item);return href?`<a href="${href}" target="_blank" rel="noopener noreferrer" ${attributes}>${html}</a>`:`<span ${attributes}>${html}</span>`;}
 return {url,render};
})();
