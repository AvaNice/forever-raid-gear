'use strict';
globalThis.AppRouter=(()=>{
 let adapter=null,queued=false,push=false,applying=false,last='';
 function decode(hash){
  try{const value=String(hash??'').replace(/^#/,'');if(!value.startsWith('/')||value.length>12000)return null;const mark=value.indexOf('?'),path=mark<0?value:value.slice(0,mark),query=mark<0?'':value.slice(mark+1);return {parts:path.split('/').filter(Boolean).map(decodeURIComponent),params:Object.fromEntries(new URLSearchParams(query))};}catch{return null;}
 }
 function encode(route){const query=new URLSearchParams();for(const key of Object.keys(route.params??{}).sort()){const value=route.params[key];if(value!==undefined&&value!==null)query.set(key,String(value));}return '#/'+route.parts.map(v=>encodeURIComponent(String(v))).join('/')+(query.size?'?'+query.toString():'');}
 function sync(replace=true){
  if(!adapter||applying)return;push||=!replace;if(queued)return;queued=true;
  setTimeout(()=>{queued=false;if(applying)return;const hash=encode(adapter.capture()),method=push?'pushState':'replaceState';push=false;if(location.hash!==hash)history[method](null,'',hash);last=location.hash;globalThis.SiteAnalytics?.visit(decode(last));},0);
 }
 function restore(){if(!adapter||location.hash===last)return;last=location.hash;push=false;applying=true;try{adapter.apply(decode(location.hash));}finally{applying=false;}sync();}
 function start(value){
  adapter=value;last='';if(location.hash)restore();else sync();
  addEventListener('popstate',restore);addEventListener('hashchange',restore);
  document.addEventListener('click',()=>sync(false));document.addEventListener('change',()=>sync(false));document.addEventListener('input',()=>sync(true));document.addEventListener('toggle',()=>sync(false),true);
 }
 return {decode,encode,start,refresh:()=>sync(),read:()=>decode(location.hash)};
})();
