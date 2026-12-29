'use strict';
globalThis.SiteAnalytics=(()=>{
 const id='G-EW9BTEGEBZ',storageKey='flh-analytics-consent';
 let enabled=false,last='',banner;
 const read=()=>{try{return localStorage.getItem(storageKey);}catch{return null;}};
 function screen(route){const p=route?.parts??[];if(p[0]==='guild')return p[1]==='fights'?'guild_fight':'guild_player';if(p[0]==='raid-plan')return 'raid_planner';return 'top_'+(['items','players','consumables'].includes(p[1])?p[1]:'items');}
 function visit(route){if(!enabled)return;const key=(route?.parts??[]).join('/');if(key===last)return;last=key;globalThis.gtag('event','app_screen_view',{screen_name:screen(route)});}
 function enable(){if(enabled)return;enabled=true;globalThis.dataLayer=globalThis.dataLayer||[];globalThis.gtag=function(){dataLayer.push(arguments);};
  gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('js',new Date());gtag('config',id,{allow_google_signals:false,allow_ad_personalization_signals:false});
  const script=document.createElement('script');script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+id;document.head.append(script);
  if(typeof AppRouter!=='undefined')visit(AppRouter.read());
 }
 function choose(value){try{localStorage.setItem(storageKey,value);}catch{}banner.hidden=true;if(value==='granted')enable();else if(enabled){globalThis['ga-disable-'+id]=true;for(const part of document.cookie.split(';')){const name=part.split('=')[0].trim();if(!/^_ga(?:_|$)/.test(name))continue;for(const domain of ['',location.hostname,'.'+location.hostname])document.cookie=name+'=; Max-Age=0; path=/'+(domain?'; domain='+domain:'');}location.reload();}}
 function mount(){banner=document.createElement('section');banner.className='analytics-consent';banner.setAttribute('aria-label','Настройки аналитики');banner.innerHTML='<p>Разрешить Google Analytics считать посещения и повторные визиты? Используются cookies. Отказ не влияет на работу сайта. <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Подробнее</a></p><div><button data-consent="granted">Разрешить</button><button data-consent="denied">Отклонить</button></div>';
  for(const button of banner.querySelectorAll('button'))button.onclick=()=>choose(button.dataset.consent);document.body.append(banner);banner.hidden=read()!==null;
  const settings=document.createElement('button');settings.className='analytics-settings';settings.textContent='Настройки cookies';settings.onclick=()=>{banner.hidden=false;};document.querySelector('.topbar')?.append(settings);if(read()==='granted')enable();
 }
 mount();return {visit,screen};
})();
