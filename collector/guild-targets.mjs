export const targetDamageVersion=1;
export const targetCatalogQuery='query($code:String!,$fight:Int!){reportData{report(code:$code){targets:table(fightIDs:[$fight],dataType:DamageDone,viewBy:Target)}}}';
export const targetDamageQuery='query($code:String!,$fight:Int!,$target:Int!){reportData{report(code:$code){damage:table(fightIDs:[$fight],dataType:DamageDone,targetID:$target)}}}';
export const needsTargetDamage=(fight,now=Date.now())=>fight.targetDamage?.status!=='available'&&(fight.targetDamageRetryAt??0)<=now;
export function applyTargetCatalog(fight,response){
 const entries=response?.data?.entries;if(!Array.isArray(entries))throw Error('Missing target catalog');
 fight.targetDamage={version:targetDamageVersion,status:'pending',targets:[...new Map(entries.filter(e=>Number.isSafeInteger(e.id)&&e.id>0).map(e=>[e.id,{id:e.id,name:e.name??`#${e.id}`,total:Number.isFinite(e.total)?e.total:null}])).values()]};
}
export function applyTargetDamage(fight,id,response){
 const entries=response?.data?.entries;if(!Array.isArray(entries))throw Error('Missing target damage');
 const target=fight.targetDamage.targets.find(t=>t.id===id);if(!target)throw Error('Unknown damage target');
 const players=entries.filter(e=>fight.players.some(p=>p.actorID===e.id)).map(e=>({actorID:e.id,total:e.total}));
 if(players.some(p=>!Number.isFinite(p.total)||p.total<0))throw Error('Invalid target damage amount');
 target.players=players;
}
export function finishTargetDamage(fight,now=new Date().toISOString()){
 if(fight.targetDamage?.targets.every(t=>Array.isArray(t.players))){fight.targetDamage.status='available';fight.targetDamage.fetchedAt=now;delete fight.targetDamageRetryAt;return true;}return false;
}
