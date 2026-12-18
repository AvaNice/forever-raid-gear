import {loadDataset,writeJSON} from './dataset.mjs';
await writeJSON('data/live.json',await loadDataset());
