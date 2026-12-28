'use strict';
globalThis.EnchantDisplay=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const en=()=>globalThis.I18n?.locale?.startsWith('en');
 function lines(item){const entries=Array.isArray(item?.enchants)?item.enchants:[];if(!entries.length)return [en()?'Enchants: no data':'Чары: нет данных'];return entries.map(e=>(e.kind==='temporary'?(en()?'Temporary: ':'Временное усиление: '):e.kind==='on-use'?(en()?'On use: ':'При использовании: '):(en()?'Enchant: ':'Чары: '))+(globalThis.I18n?.text?.(e.name??'')??e.name??'#'+e.id));}
 const html=item=>lines(item).map(line=>`<small class="equipment-enchant">${esc(line)}</small>`).join('');
 return {lines,html};
})();
if(typeof module!=='undefined')module.exports=globalThis.EnchantDisplay;
