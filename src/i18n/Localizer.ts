// SPDX-License-Identifier: AGPL-3.0-only
import type {ResourceManager} from 'poplib-web';
import {catalogs} from './catalogs.generated.js';
export const LOCALES=['en','zh-CN','zh-TW'] as const;
export type Locale=typeof LOCALES[number];
export function validLocale(value:unknown):value is Locale{return LOCALES.includes(value as Locale);}
export function resolveLocale(value:unknown,fallback:Locale='en'):Locale{return validLocale(value)?value:fallback;}
export function browserLocale(value:string):Locale{
 const s=value.toLowerCase();if(s.startsWith('zh'))return /(?:hant|tw|hk|mo)/.test(s)?'zh-TW':'zh-CN';return 'en';
}
const own=(obj:object,k:string)=>Object.prototype.hasOwnProperty.call(obj,k);
const escapeRE=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
type Pattern={key:string;re:RegExp;indices:number[]};
const patterns:Pattern[]=Object.keys(catalogs.en).filter(k=>/\{\d+\}/.test(k)&&k!=='{0}: {1}'&&k!=='{0} - {1}').map(key=>{
 const indices:number[]=[];let prev=0,pattern='^';
 for(const m of key.matchAll(/\{(\d+)\}/g)){pattern+=escapeRE(key.slice(prev,m.index))+'(.+?)';indices.push(Number(m[1]));prev=m.index!+m[0].length;}
 return {key,re:new RegExp(pattern+escapeRE(key.slice(prev))+'$','s'),indices};
}).sort((a,b)=>b.key.replace(/\{\d+\}/g,'').length-a.key.replace(/\{\d+\}/g,'').length);
export class Localizer{
 private cache=new Map<string,string>();
 constructor(readonly locale:Locale='en'){}
 t(key:string,...values:(string|number)[]):string{
  const table=catalogs[this.locale]??catalogs.en;
  const text=own(table,key)?table[key]:own(catalogs.en,key)?catalogs.en[key]:key;
  return text.replace(/\{(\d+)\}/g,(m,n)=>values[Number(n)]===undefined?m:String(values[Number(n)]));
 }
 /** Presentation-only adapter for existing English messages and templates.
  * Do not call on player-entered names, source paths, saved state or IDs. */
 text(value:string):string{
  if(this.locale==='en'||!value)return value;
  const old=this.cache.get(value);if(old!==undefined)return old;
  let translated=value;
  const table=catalogs[this.locale];
  if(own(table,value))translated=table[value];
  else{
   for(const p of patterns){const m=p.re.exec(value);if(!m)continue;const args:string[]=[];p.indices.forEach((n,i)=>args[n]=m[i+1]);translated=this.t(p.key,...args);break;}
  }
  if(this.cache.size>=4096)this.cache.clear();this.cache.set(value,translated);return translated;
 }
}
const EN=new Localizer(),bound=new WeakMap<ResourceManager,Localizer>();
export function bindLocale(res:ResourceManager,locale:Locale){const l=new Localizer(locale);bound.set(res,l);return l;}
export function localizer(res:ResourceManager){return bound.get(res)??EN;}
export function tr(res:ResourceManager,key:string,...args:(string|number)[]){return localizer(res).t(key,...args);}
export function lt(res:ResourceManager,value:string){return localizer(res).text(value);}
export function localizeParts(res:ResourceManager,value:string){return value.split(' / ').map(s=>s.startsWith('Diet: ')?tr(res,'Diet: {0}',lt(res,s.slice(6))):lt(res,s)).join(' / ');}
