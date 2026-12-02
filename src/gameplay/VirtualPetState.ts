// SPDX-License-Identifier: AGPL-3.0-only
import type {VirtualTankData} from './VirtualTank.js';
export interface VirtualPetRuntime{
 ampClicks:number; ampCool:number; brinkMeals:number; brinkRest:number; walterTicks:number; zorfDrops:number; x?:number;y?:number;right?:boolean;
 lastRight?:boolean;turn?:number;hide?:number;spit?:number;birthInterval?:number;outputInterval?:number;
 nikoCollected?:boolean;gashBite?:number;noteX?:number;noteY?:number;
 vx?:number;vy?:number;chaseTicks?:number;skillCooldown?:number;skillPose?:number;guardTicks?:number;guarding?:boolean;morph?:{ticks:number;x:number;y:number;right:boolean};

}
export interface VirtualPreyCorpse{x:number;y:number;diet:'guppy'|'oscar'|'ultra';remaining:number;revive:number;}
export const newVirtualPetRuntime=():VirtualPetRuntime=>({ampClicks:0,ampCool:0,brinkMeals:0,brinkRest:0,walterTicks:0,zorfDrops:0});
const caps={ampClicks:2,ampCool:20,brinkMeals:1000000,brinkRest:108,walterTicks:40,zorfDrops:1000000} as const;
const integer=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const number=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
export function validateVirtualPetRuntime(value:unknown):VirtualPetRuntime[]{
 if(!Array.isArray(value)||value.length!==24)throw Error('Invalid virtual pet runtime');
 return value.map((v,slot)=>{
  if(!v||Object.keys(caps).some(k=>!integer(v[k],0,caps[k as keyof typeof caps])))throw Error('Invalid virtual pet counters');
  if((v.x!==undefined||v.y!==undefined||v.right!==undefined)&&(!number(v.x,10,550)||!number(v.y,65,370)||typeof v.right!=='boolean'))throw Error('Invalid virtual pet position');
  for(const [key,min,max] of [['turn',-20,20],['hide',0,9],['spit',0,10],['gashBite',0,10]] as const)
   if(v[key]!==undefined&&!integer(v[key],min,max))throw Error('Invalid virtual pet animation');
  for(const [key,min,max] of [['chaseTicks',0,5],['skillCooldown',0,90],['skillPose',0,20],['guardTicks',0,120]] as const)
   if(v[key]!==undefined&&!integer(v[key],min,max))throw Error('Invalid virtual pet skill timer');
  if((v.vx!==undefined||v.vy!==undefined)&&(!number(v.vx,-12,12)||!number(v.vy,-12,12)))throw Error('Invalid virtual pet velocity');
  if(v.guarding!==undefined&&typeof v.guarding!=='boolean')throw Error('Invalid virtual pet guard flag');
  if(v.morph!==undefined&&(slot!==19||!v.morph||!integer(v.morph.ticks,1,20)||!number(v.morph.x,10,550)||!number(v.morph.y,65,370)||typeof v.morph.right!=='boolean'))throw Error('Invalid Presto transform state');
  if(v.outputInterval!==undefined&&!integer(v.outputInterval,1080,1279))throw Error('Invalid pet output interval');
  if(v.birthInterval!==undefined&&![930,1230,2000].includes(v.birthInterval))throw Error('Invalid Prego interval');
  for(const key of ['lastRight','nikoCollected'])if(v[key]!==undefined&&typeof v[key]!=='boolean')throw Error('Invalid virtual pet flag');
  if((v.noteX!==undefined||v.noteY!==undefined)&&(!number(v.noteX,0,640)||!number(v.noteY,0,480)))throw Error('Invalid Meryl note origin');
  return {ampClicks:v.ampClicks,ampCool:v.ampCool,brinkMeals:v.brinkMeals,brinkRest:v.brinkRest,walterTicks:v.walterTicks,zorfDrops:v.zorfDrops,...(v.x!==undefined?{x:v.x,y:v.y,right:v.right}:{}),
   ...(v.lastRight!==undefined?{lastRight:v.lastRight}:{}),...(v.turn!==undefined?{turn:v.turn}:{}),
   ...(v.hide!==undefined?{hide:v.hide}:{}),...(v.spit!==undefined?{spit:v.spit}:{}),
   ...(v.birthInterval!==undefined?{birthInterval:v.birthInterval}:{}),...(v.outputInterval!==undefined?{outputInterval:v.outputInterval}:{}),...(v.nikoCollected!==undefined?{nikoCollected:v.nikoCollected}:{}),
   ...(v.gashBite!==undefined?{gashBite:v.gashBite}:{}),
   ...(v.vx!==undefined?{vx:v.vx,vy:v.vy}:{}),...(v.chaseTicks!==undefined?{chaseTicks:v.chaseTicks}:{}),
   ...(v.skillCooldown!==undefined?{skillCooldown:v.skillCooldown}:{}),...(v.skillPose!==undefined?{skillPose:v.skillPose}:{}),
   ...(v.guardTicks!==undefined?{guardTicks:v.guardTicks}:{}),...(v.guarding!==undefined?{guarding:v.guarding}:{}),...(v.morph!==undefined?{morph:{ticks:v.morph.ticks,x:v.morph.x,y:v.morph.y,right:v.morph.right}}:{}),...(v.noteX!==undefined?{noteX:v.noteX,noteY:v.noteY}:{})};
 });
}
export function validateVirtualPreyCorpses(value:unknown):VirtualPreyCorpse[]{
 if(!Array.isArray(value)||value.length>32)throw Error('Invalid temporary prey corpses');
 return value.map(v=>{
  if(!v||!['guppy','oscar','ultra'].includes(v.diet)||!number(v.x,20,620)||!number(v.y,65,435)||!integer(v.remaining,1,125)||!integer(v.revive,0,10))throw Error('Invalid temporary prey corpse');
  return {x:v.x,y:v.y,diet:v.diet,remaining:v.remaining,revive:v.revive};
 });
}
export function virtualPetPosition(d:VirtualTankData,slot:number,ambientOnly=false):[number,number,boolean]{
 const r=d.petRuntime?.[slot];if(!ambientOnly&&r?.x!==undefined&&r.y!==undefined)return [r.x,r.y,r.right??false];
 const id=slot===19?d.prestoForm:slot,t=d.tick*.012+slot*1.35,ground=id===0||id===7||id===14;
 const x=id===1?[95,175,65,145,67,160][d.background-1]:id===16?230+Math.sin(t*.35)*220:270+Math.sin(t*.35)*235;
 const y=id===1?[253,163,156,260,185,176][d.background-1]:ground?id===7?365:id===14?355:360:id===15?320:Math.min(id===4?270:345,190+Math.cos(t*.22+slot)*85);
 if(!ambientOnly&&id!==1&&r?.morph){
  // Existing idle pets use an ambient path, not a native velocity integrator.
  // Blend toward that path from the previous form's position during the glow.
  const q=r.morph.ticks/20;
  return [x+(r.morph.x-x)*q,y+(r.morph.y-y)*q,q>.5?r.morph.right:Math.cos(t*.35)>0];
 }
 return [x,y,Math.cos(t*.35)>0];
}
