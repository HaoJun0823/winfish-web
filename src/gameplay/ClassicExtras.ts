// SPDX-License-Identifier: AGPL-3.0-only
// Original Board::DoCheatCode, DrawTankBackground, PlayBirthSound and KeyChar.
// A cosmetic preference bitmask and per-board ephemeral input/effect state.
// No simulation entropy, progression, rewards, or live-run fields are changed.
import {cosmeticRand} from './ClassicEffects.js';
export const CLASSIC_CODES=['wavy','prego','void','space','zombie','welovebetatesters','supermegaultra','time'] as const;
export type ClassicCode=typeof CLASSIC_CODES[number];
export const EXTRA={wavy:1,prego:2,void:4,space:8,zombie:16,breeder:32,ultra:64,time:128} as const;
export function validClassicExtras(v:unknown):v is number{
 return typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=255&&(v&12)!==12;
}
export function toggleClassicCode(flags:number,code:ClassicCode){
 const bit=1<<CLASSIC_CODES.indexOf(code);
 let next=flags^bit;
 if(code==='void')next&=~EXTRA.space;
 if(code==='space')next&=~EXTRA.void;
 return next;
}
export class ClassicCodeInput{
 private suffix='';
 reset(){this.suffix='';}
 push(key:string):ClassicCode|undefined{
  if(!/^[a-z]$/i.test(key)){this.reset();return;}
  this.suffix=(this.suffix+key.toLowerCase()).slice(-17);
  const code=CLASSIC_CODES.find(c=>this.suffix.endsWith(c));
  if(code)this.reset();
  return code;
 }
}
interface Bubble{start:number;x:number;y:number;salt:number;}
interface State{flags:number;serial:number;bubbles:Bubble[];notice?:{text:string;start:number};}
const states=new WeakMap<object,State>();
const state=(owner:object)=>{let s=states.get(owner);if(!s){s={flags:0,serial:0,bubbles:[]};states.set(owner,s);}return s;};
export function setClassicExtras(owner:object,flags:number){if(!validClassicExtras(flags))throw Error('Invalid classic extras');state(owner).flags=flags;}
export function classicExtras(owner:object){return states.get(owner)?.flags??0;}
export function hasExtra(owner:object,flag:number){return (classicExtras(owner)&flag)!==0;}
export function classicBirthSound(owner:object,kind:'prego'|'breeder',normal='BABY'){
 const f=classicExtras(owner);
 return f&EXTRA.ultra?'FART2':f&(kind==='prego'?EXTRA.prego:EXTRA.breeder)?'FART':normal;
}
export function manualBubbles(owner:object,tick:number):readonly Bubble[]{
 const s=states.get(owner);if(!s)return [];
 s.bubbles=s.bubbles.filter(b=>tick>=b.start&&tick-b.start<220);
 return s.bubbles;
}
export function requestClassicBubbles(owner:object,tick:number,origin?:readonly [number,number]){
 const s=state(owner);manualBubbles(owner,tick);
 const serial=++s.serial,count=2+cosmeticRand(tick,serial,3);
 for(let i=0;i<count&&s.bubbles.length<50;i++){
  const salt=serial*7+i;
  s.bubbles.push({start:tick,x:(origin?.[0]??150)+cosmeticRand(tick,salt,22),y:(origin?.[1]??400)+cosmeticRand(tick,salt+5,6),salt});
 }
}
export function showClassicExtraNotice(owner:object,tick:number,text:string){state(owner).notice={text,start:tick};}
export function classicExtraNotice(owner:object,tick:number){
 const notice=states.get(owner)?.notice;
 return notice&&tick>=notice.start&&tick-notice.start<150?notice.text:undefined;
}
