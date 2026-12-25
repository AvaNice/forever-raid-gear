export const timelineVersion=1;
export const timelineFile=(r,f)=>{if(!/^[a-zA-Z0-9]+$/.test(r.code)||(!Number.isSafeInteger(f.id)||f.id<=0))throw Error('Invalid timeline identity');return `timelines/${r.code}-${f.id}.json`;};
export const timelineCurrent=f=>f.timeline?.version===timelineVersion&&f.timeline.endTime===f.endTime&&f.timeline.status==='available';
export const needsTimeline=(f,now=Date.now())=>!timelineCurrent(f)&&(f.timeline?.retryAt??0)<=now;
export const eventTypes=['begincast','cast','damage','heal','applybuff','applydebuff','refreshbuff','refreshdebuff','removebuff','removedebuff','applybuffstack','applydebuffstack','removebuffstack','removedebuffstack','death','resurrect','dispel','interrupt','summon','resourcechange','miss','aurabroken','steal','combatantinfo'];
export const timelineQuery='query($code:String!,$fight:Int!,$start:Float!,$end:Float!,$filter:String!){reportData{report(code:$code){events(fightIDs:[$fight],dataType:All,startTime:$start,endTime:$end,filterExpression:$filter,limit:10000){data nextPageTimestamp}}}}';
export const timelineRequest=(r,f,p)=>({query:timelineQuery,variables:{code:r.code,fight:f.id,start:p.nextPageTimestamp??f.startTime,end:f.endTime,filter:eventTypes.map(type=>`type = "${type}"`).join(' OR ')}});
export function newTimeline(r,f){return {version:timelineVersion,reportCode:r.code,fightID:f.id,startTime:f.startTime,endTime:f.endTime,durationMs:f.durationMs,status:'partial',nextPageTimestamp:f.startTime,actors:r.masterData?.actors??[],abilities:r.masterData?.abilities??[],initialAuras:[],events:[]};}
// Tuple fields: relative time, type, source, target, ability, amount, extra ability,
// stacks, periodic tick, hit type, source instance, target instance, miss type. Keep identical
// hits: several real hits can have exactly the same timestamp and amount.
export function appendTimelinePage(p,f,page,now=new Date().toISOString()){
 if(!Array.isArray(page?.data))throw Error('Missing timeline events');
 const next=page.nextPageTimestamp,start=p.nextPageTimestamp??f.startTime;
 if(next!=null&&(!Number.isFinite(next)||next<=start))throw Error('Timeline cursor did not advance');
 const abilities=new Map((p.abilities??[]).map(a=>[a.gameID,a]));
 const remember=(id,ability)=>{if(Number.isSafeInteger(id)&&id>0&&typeof ability?.name==='string'&&ability.name.trim()&&!abilities.get(id)?.name)abilities.set(id,{gameID:id,name:ability.name,...(ability.icon?{icon:ability.icon}:{})});};
 for(const e of page.data){if(!Number.isFinite(e.timestamp)||e.timestamp<start||e.timestamp>f.endTime)continue;
  remember(e.abilityGameID??e.ability?.guid,e.ability);remember(e.extraAbilityGameID??e.extraAbility?.guid,e.extraAbility);
  if(e.type==='combatantinfo'){for(const a of e.auras??[]){const id=a.ability??a.abilityGameID??a.guid;if(Number.isFinite(id))p.initialAuras.push({actorID:e.sourceID??e.targetID,abilityID:id,sourceID:a.source,stacks:a.stacks});}continue;}
  if(!eventTypes.includes(e.type))continue;
  const amount=Number.isFinite(e.amount)?e.amount:Number.isFinite(e.resourceChange)?e.resourceChange:null;
  const row=[e.timestamp-f.startTime,e.type,e.sourceID??null,e.targetID??null,e.abilityGameID??e.ability?.guid??0,amount,e.extraAbilityGameID??e.extraAbility?.guid??null,e.stack??null,e.tick===true?1:null,e.hitType??null,e.sourceInstance??null,e.targetInstance??null,e.missType??null];while(row.at(-1)===null)row.pop();p.events.push(row);
 }
 p.abilities=[...abilities.values()];p.nextPageTimestamp=next??null;p.status=next==null?'available':'partial';p.updatedAt=now;
 return p;
}
export function timelineManifest(r,f,p){return {version:timelineVersion,file:timelineFile(r,f),endTime:f.endTime,status:p.status,eventCount:p.events.length,updatedAt:p.updatedAt};}
