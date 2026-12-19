const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const normalize=value=>value.replace(/\r\n/g,'\n').replace(/\s+/g,' ').trim();
// Match resolved tooltip values to their client placeholders. Never evaluate client formulas.
function tokens(template){
 const result=[];let literal='';const flush=()=>{if(literal){result.push({literal});literal='';}};
 for(let i=0;i<template.length;){if(template[i]!=='$'){literal+=template[i++];continue;}flush();const start=i;
  if(template.startsWith('${',i)){let depth=1;i+=2;while(i<template.length&&depth){if(template[i]==='{')depth++;if(template[i]==='}')depth--;i++;}if(depth)return null;const format=template.slice(i).match(/^\.\d+/)?.[0]??'';i+=format.length;result.push({key:template.slice(start,i)});continue;}
  const plural=template.slice(i).match(/^\$l([^;$]+);/);if(plural){result.push({plural:plural[1].split(':')});i+=plural[0].length;continue;}
  const gender=template.slice(i).match(/^\$[gG]([^;$]+);/);if(gender){result.push({gender:gender[1].split(':')});i+=gender[0].length;continue;}
  const special=template.slice(i).match(/^(?:\$[/*]\d+(?:\.\d+)?;[sSmMoO]\d+|\$proccooldown)/);if(special){result.push({key:special[0]});i+=special[0].length;continue;}
  const variable=template.slice(i).match(/^\$(?:\d+)?[sSmMoOdDtTuUnNaAxXqQwWhHeEiIbBzZ]\d*/);if(!variable)return null;result.push({key:variable[0]});i+=variable[0].length;
 }flush();return result;
}
function valueInRussian(value){return value.replace(/ (?:to|-) /g,'–').replace(/\b(?:hrs?|hours?)\b/g,'ч').replace(/\b(?:mins?|minutes?)\b/g,'мин').replace(/\b(?:secs?|seconds?)\b/g,'сек').replace(/\bdays?\b/g,'дн.');}
export function localizeEffect(englishTemplate,russianTemplate,resolved){
 if(!englishTemplate||!russianTemplate||!/[А-Яа-яЁё]/.test(russianTemplate))return null;
 const en=tokens(normalize(englishTemplate)),ru=tokens(russianTemplate.replace(/\r\n/g,'\n'));if(!en||!ru)return null;
 const keys=[],pattern=en.map(token=>{if(token.literal)return escape(token.literal);if(token.plural||token.gender)return '(?:'+(token.plural??token.gender).map(escape).join('|')+')';keys.push(token.key);return '(-?\\d[\\d.,]*(?: (?:to|-) -?\\d[\\d.,]*)?(?: (?:sec(?:ond)?s?|min(?:ute)?s?|hr(?:s)?|hours?|days?))?)';}).join('');
 const match=normalize(resolved).match(new RegExp('^'+pattern+'$'));if(!match)return null;const values=new Map();for(let i=0;i<keys.length;i++){if(values.has(keys[i])&&values.get(keys[i])!==match[i+1])return null;values.set(keys[i],match[i+1]);}
 let lastNumber=null,valid=true;const output=ru.map(token=>{if(token.literal)return token.literal;if(token.gender){valid=false;return '';}if(token.plural){if(lastNumber===null){valid=false;return '';}const n=Math.abs(Number(lastNumber));const index=token.plural.length===3?n%10===1&&n%100!==11?0:n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?1:2:n===1?0:1;return token.plural[index]??'';}if(!values.has(token.key)){valid=false;return '';}const value=values.get(token.key);lastNumber=value.match(/^-?[\d.,]+/)?.[0]??null;return valueInRussian(value);}).join('');
 const numbers=value=>(value.match(/-?\d+(?:[.,]\d+)*/g)??[]).map(Number).sort((a,b)=>a-b);
 return valid&&!output.includes('$')&&JSON.stringify(numbers(resolved))===JSON.stringify(numbers(output))?output:null;
}
