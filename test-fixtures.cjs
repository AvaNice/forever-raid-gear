// Explicit test fixtures, never included in the published site.
exports.makePlayers=(slotKeys,count=15)=>Array.from({length:count},(_,i)=>({
 rank:i+1,name:'Player '+(i+1),guild:'Test guild',realm:'PvP',dps:2000-i*40,
 reportURL:'https://forever.warcraftlogs.com/reports/abcd#fight=1',
 equipment:Object.fromEntries(slotKeys.map((slot,index)=>{const item=v=>({id:1000+index*10+v,itemID:1000+index*10+v,slot,variant:v,name:'Test item '+index+'-'+v,source:'Test source'});const variant=i%4;return [slot,['rings','trinkets'].includes(slot)?[item(variant),item((variant+1)%4)]:[item(variant)]];}))
}));
