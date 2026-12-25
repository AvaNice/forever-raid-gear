// Explicit spell IDs avoid ambiguous reverse lookups between identically named effects.
export function spellNames(russianRows,tooltipSets){
 const names={};
 for(const row of russianRows)if(/^\d+$/.test(row.ID)&&row.Name_lang)names[row.ID]={ru:row.Name_lang};
 for(const spells of tooltipSets)for(const [id,tip]of Object.entries(spells??{}))if(/^\d+$/.test(id)&&typeof tip.n==='string'&&tip.n.trim())(names[id]??={}).en=tip.n;
 return names;
}
