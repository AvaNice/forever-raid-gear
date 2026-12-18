import {readJSON,writeJSON} from './dataset.mjs';
import {makeConsumableCatalog} from './consumable-catalog.mjs';
const dataset=await readJSON('data/live.json');
try{
 const db=await readJSON('.cache/wowsims-db.json'),base=await readJSON('.cache/wowsims-tooltips.json'),extra=await readJSON('.cache/wowsims-tooltips_extra.json');
 dataset.consumableCatalog=makeConsumableCatalog(db.data.consumables,{...extra.data.spells,...base.data.spells});
 dataset.consumableCatalogUpdatedAt=new Date(db.savedAt).toISOString();
 console.log(`Consumable planning catalog: ${Object.keys(dataset.consumableCatalog).length} items.`);
}catch{console.warn('Consumable catalog cache unavailable; keeping previously verified metadata.');}
await writeJSON('data/live.json',dataset);
