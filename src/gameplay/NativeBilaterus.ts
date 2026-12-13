// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Adventure Bilaterus.cpp, BilaterusHead.cpp, BilaterusBone.cpp.
// Source parent Widget position is separate from the active head's continuous
// position. Caller projects native pointer-set order, and Draw's passive
// facing side effect once per active model frame.
import type {NativeRunRandom} from './NativeRandom.js';
import {nativeBilaterusInitialDraws} from './NativeInvasion.js';
import {nativeMissileRemoval} from './NativeGround.js';
import type {GroundTarget} from './NativeGround.js';
import {gusRandomShot} from './NativeGus.js';
type Streams=NativeRunRandom['native'];
const tr=Math.trunc;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export interface NativeBilHeadMotion {
 ix:number;iy:number;prev:number;targetVX:number;targetVY:number;
 state:number;change:number;steer:number;swim:number;turn:number;
 delay:number;followX:number;followY:number;followVX:number;followVY:number;
 sample:number;left:boolean;suppressTurn:boolean;
}
export interface NativeBilBoneMotion {
 ix:number;iy:number;vx:number;vy:number;prev:number;
 followX:number;followY:number;followVX:number;followVY:number;
 sample:number;delay:number;flash:number;turn:number;
}
export interface BilHead {
 widgetTicks?:number;
 x:number;y:number;health:number;kind:0|1;vx:number;vy:number;hitFlash:number;frame:number;
 native?:NativeBilHeadMotion;
}
export interface BilBone {widgetId?:number;widgetTicks?:number;x:number;y:number;native?:NativeBilBoneMotion}
export interface NativeBilaterusMotion {ix:number;iy:number}
export interface BilState {
 x:number;y:number;vx:number;vy:number;health:number;frame:number;hitFlash:number;
 age:number;spawn:number;switchTicks:number;firstHeadDefeated:boolean;
 active:BilHead;passive:BilHead|null;bones:BilBone[];nativeBilaterus?:NativeBilaterusMotion;nativeBilOrder?:number[];
}
export function syncNativeBilaterus(b:BilState){
 const h=b.active;
 Object.assign(b,{x:h.x,y:h.y,vx:h.vx,vy:h.vy,health:h.health,frame:h.frame,hitFlash:h.hitFlash});
}
export function initializeNativeBilaterus(b:BilState,x:number,y:number,r:Streams,rattle:()=>void){
 x=tr(x);y=tr(y);
 const draw=nativeBilaterusInitialDraws(r);
 const makeHead=(kind:0|1):BilHead=>{
  const v=draw.heads[kind];
  return {...(r.warp?{widgetTicks:0}:{}),x,y,vx:v.vx,vy:-.5,health:100,hitFlash:0,kind,frame:0,
   native:{ix:x,iy:y,prev:v.vx<0?-1:1,targetVX:0,targetVY:0,state:v.state,change:0,steer:40,swim:0,turn:0,
   delay:100,followX:0,followY:0,followVX:0,followVY:0,sample:12,left:false,suppressTurn:false}};
 };
 b.active=makeHead(0);b.passive=makeHead(1);
 b.bones.splice(0,b.bones.length,...draw.bones.map((vx,i)=>({...(r.warp?{widgetId:i+2,widgetTicks:0}:{}),x,y,native:{ix:x,iy:y,vx,vy:-.5,prev:vx<0?-1:1,followX:0,followY:0,followVX:0,followVY:0,sample:12,delay:100,flash:0,turn:0}})));
 b.nativeBilaterus={ix:0,iy:0};b.spawn=15;b.age=0;b.switchTicks=0;b.firstHeadDefeated=false;
 if(draw.swap)changeNativeBilHead(b,rattle);else rattle();
 if(r.warp)restackNativeBilParts(b);
 syncNativeBilaterus(b);
}
function previous(b:BilState,i:number){
 const bone=i>0?b.bones[i-1]:undefined;
 return bone?{x:bone.x,y:bone.y,vx:bone.native!.vx,vy:bone.native!.vy}:b.active;
}
function followHeadOnChange(b:BilState,h:BilHead){
 const n=h.native!,last=b.bones[5],l=last.native!;
 h.vx=n.left?-1.5:1.5;
 n.followVX=l.vx;n.followVY=l.vy;n.followX=last.x;n.followY=last.y;
 n.left=h.x-n.followX<0;n.suppressTurn=true;
}
export function changeNativeBilHead(b:BilState,rattle:()=>void){
 if(!b.passive)return;
 [b.active,b.passive]=[b.passive,b.active];
 b.active.native!.turn=-b.active.native!.turn;b.passive.native!.turn=-b.passive.native!.turn;
 b.active.vx=b.passive.vx=0;b.bones.reverse();
 followHeadOnChange(b,b.active);
 // Original only refreshes the first five bones, not bone #5.
 for(let i=0;i<5;i++){
  const n=b.bones[i].native!,p=previous(b,i);
  n.followVX=p.vx;n.followVY=p.vy;n.followX=p.x;n.followY=p.y;n.turn=-n.turn;n.vx=0;
 }
 followHeadOnChange(b,b.passive);syncNativeBilaterus(b);rattle();
}
export interface BilWorld<T>{
 paused:boolean;seed:(n:number,site:string)=>number;targets:()=>GroundTarget<T>[];
 eat:(f:T,x:number,y:number,large:boolean)=>void;rattle:()=>void;die:()=>void;
}
function eligible<T>(f:GroundTarget<T>){return f.eligible&&f.delay<=0;}
function eatAt<T>(ix:number,iy:number,w:BilWorld<T>){
 for(const f of w.targets()){
  if(!eligible(f))continue;
  const x=tr(f.x),y=tr(f.y),dx=ix+40-x-f.halfSize,dy=iy+40-y-f.halfSize,d=f.halfSize===80?70:30;
  if(dx>-d&&dx<d&&dy>-d&&dy<d){w.eat(f.ref,x,y,f.halfSize===80);return;}
 }
}
function headAnimation(h:BilHead){
 const n=h.native!;
 if(n.prev<0&&h.vx>0&&n.turn===0&&!n.suppressTurn)n.turn=-20;
 else if(n.prev>0&&h.vx<0&&n.turn===0&&!n.suppressTurn)n.turn=20;
 if(n.turn>0)n.turn--;else if(n.turn<0)n.turn++;
 if(n.turn===0){
  if(++n.swim>19)n.swim=0;
  h.frame=h.kind===0?tr(n.swim/2):Math.abs(n.swim<10?n.swim-9:n.swim-10);
 }else h.frame=n.turn>0?9-tr(n.turn/2):tr(n.turn/2)+9;
 if(h.vx!==n.prev&&h.vx!==0&&n.prev!==0)n.prev=h.vx;
}
function approach(v:number,target:number,step:number){if(v<target)v+=step;if(v>target)v-=step;return v;}
function tickHead<T>(b:BilState,h:BilHead,active:boolean,w:BilWorld<T>){
 const n=h.native!;
 if(!active){
  const last=b.bones[5],l=last.native!;
  if(++n.sample>=12){n.sample=0;n.followVX=l.vx;n.followVY=l.vy;}
  n.followX=last.x;n.followY=last.y;
  h.vx=approach(h.vx,n.followVX,.02);h.vy=approach(h.vy,n.followVY,.02);
  h.x=clamp(h.x,n.followX-40,n.followX+40);h.y=clamp(h.y,n.followY-20,n.followY+20);
 }else{
  let nearest:GroundTarget<T>|undefined,d=100000000;
  for(const f of w.targets())if(eligible(f)){
   const dx=n.ix+40-tr(f.x)-f.halfSize,dy=n.iy+40-tr(f.y)-f.halfSize,dist=dx*dx+dy*dy;
   if(dist<d){d=dist;nearest=f;}
  }
  if(nearest){
   const tx=tr(nearest.x)+40,ty=tr(nearest.y)+40;
   if(h.x+40<tx&&h.vx<1.8)h.vx+=.1;else if(h.x+40>tx&&h.vx> -1.8)h.vx-=.1;
   if(h.y+40<ty&&h.vy<1.8)h.vy+=.1;else if(h.y+40>ty&&h.vy> -1.8)h.vy-=.1;
   if(n.delay<1)eatAt(n.ix,n.iy,w);
  }else{
   if(n.state===0)n.targetVX=-1.5;else if(n.state===1)n.targetVX=1.5;
   else if(n.state===2)n.targetVY=-1.5;else if(n.state===3)n.targetVY=1.5;
   // Original active head uses > then <; not the follower's < then >.
   if(h.vx>n.targetVX)h.vx-=.1;if(h.vx<n.targetVX)h.vx+=.1;
   if(h.vy>n.targetVY)h.vy-=.1;if(h.vy<n.targetVY)h.vy+=.1;
   n.steer++;
   if(++n.change>20){n.change=0;if(w.seed(5,'BilaterusHead::UpdateHead/wander')===0)n.state=w.seed(4,'BilaterusHead::UpdateHead/state');}
  }
 }
 headAnimation(h);
 if(h.x<10){h.x=10;n.targetVX=1.5;h.vx=0;}if(h.x>540){h.x=540;n.targetVX=-1.5;h.vx=0;}
 if(h.y>370){h.y=370;h.vy=0;}if(h.y<95){h.y=95;h.vy=0;}
 h.x+=h.vx/.8;h.y+=h.vy/.8;
 if(h.hitFlash>0)h.hitFlash--;if(n.delay>0)n.delay--;
 n.ix=tr(h.x);n.iy=tr(h.y);
 if(active){b.nativeBilaterus!.ix=n.ix;b.nativeBilaterus!.iy=n.iy;}
 n.suppressTurn=false;
}
function tickBone<T>(b:BilState,i:number,w:BilWorld<T>){
 const bone=b.bones[i],n=bone.native!,p=previous(b,i);
 if(++n.sample>=12){n.sample=0;n.followVX=p.vx;n.followVY=p.vy;}
 n.followX=p.x;n.followY=p.y;
 n.vx=approach(n.vx,n.followVX,.02);n.vy=approach(n.vy,n.followVY,.02);
 if(n.vx!==n.prev&&n.vx!==0&&n.prev!==0)n.prev=n.vx;
 const maxX=i===0?40:30;
 bone.x=clamp(bone.x,n.followX-maxX,n.followX+maxX);bone.y=clamp(bone.y,n.followY-20,n.followY+20);
 bone.x=clamp(bone.x,10,540);bone.y=clamp(bone.y,95,370);
 bone.x+=n.vx/.8;bone.y+=n.vy/.8;
 if(n.flash>0)n.flash--;if(n.delay>0)n.delay--;
 n.ix=tr(bone.x);n.iy=tr(bone.y);
 if(n.delay<1)eatAt(n.ix,n.iy,w);
}
export function tickNativeBilaterus<T>(b:BilState,w:BilWorld<T>){
 if(w.paused)return;
 b.age++;
 if(b.spawn!==0){b.spawn--;return;}
 b.switchTicks++;
 if(!b.firstHeadDefeated&&b.switchTicks>999){changeNativeBilHead(b,w.rattle);b.switchTicks=0;}
 tickHead(b,b.active,true,w);
 for(let i=0;i<6;i++)tickBone(b,i,w);
 if(b.passive)tickHead(b,b.passive,false,w);
 syncNativeBilaterus(b);if(b.active.health<=0)w.die();
}
export function nativeBilDrawSideEffect(b:BilState){
 // DrawHead's unusual reference is bone #0, NOT the tail bone #5.
 if(!b.passive)return;
 const dx=b.passive.x-b.bones[0].x;
 if(dx<36&&dx> -30)b.passive.native!.left=dx<0;
}
export function nativeBilHeadPose(b:BilState,h:BilHead){
 const n=h.native!,base=h.kind===1?0:3;
 if(h!==b.active){
  const dx=h.x-b.bones[0].x;
  if(dx<36&&dx> -30)return {row:base,frame:5-tr(dx/6),mirror:false};
  return {row:base+2,frame:4,mirror:!n.left};
 }
 return {row:base+(n.turn?1:2),frame:h.frame,mirror:n.turn?n.turn>0:h.vx>=0&&(tr(h.vx)!==0||n.prev<0||h.vx>0)};
}
export function shootNativeBilaterus(b:BilState,x:number,y:number,weapon:number,sound:()=>void,die:()=>void,impact:(x:number,y:number)=>void){
 x=tr(x);y=tr(y);const h=b.active;
 if(x<=h.x||x>=h.x+80||y<=h.y||y>=h.y+80||h.hitFlash>0)return false;
 const d=.8*3.5,k=.8*4;
 if(x<h.x+30&&y<h.y+30){h.vx=d;h.vy=d;}else if(x<h.x+30&&y<h.y+50)h.vx=k;
 else if(x<h.x+30){h.vx=d;h.vy=-d;}else if(x<h.x+50&&y<h.y+30)h.vy=k;
 else if(x>h.x+50&&y>h.y+50){h.vx=-d;h.vy=-d;}else if(x>h.x+50&&y<h.y+30){h.vx=-d;h.vy=d;}
 else if(x>h.x+50)h.vx=-k;else if(y>h.y+50)h.vy=-k;
 h.health-=weapon*2+2;sound();h.hitFlash=10;syncNativeBilaterus(b);
 if(h.health<=0)die();
 impact(x-40,y-40);return true;
}
export interface NativeBilFragment {
 kind:3|4|5;x:number;y:number;vx:number;vy:number;age:number;shield:number;frame:number;cycle:number;nativeMissile:{ix:number;iy:number;variant:number;drawRank?:number};removed:boolean;
}
export function initialNativeBilFragment(x:number,y:number,kind:3|4|5,r:Streams):NativeBilFragment{
 const variant=r.global.pick(4,'Missle::Missle/variant'),vx=[-6,-5,-4,4,5,6][r.seed.pick(6,'Missle::Missle/targetlessVX')],vy=[-6,-5,-4,4,4,4][r.seed.pick(6,'Missle::Missle/targetlessVY')];
 return {kind,x,y,vx,vy,age:0,shield:15,frame:1,cycle:1,nativeMissile:{ix:x,iy:y,variant},removed:false};
}
export function tickNativeBilFragment(f:NativeBilFragment,paused:boolean,remove:()=>void){
 if(paused||f.removed)return;
 f.age++;
 if(f.x>580||f.x< -20||f.y>380||f.y<45){remove();return;}
 f.x+=f.vx/.8;f.y+=f.vy/.8;if(f.shield>0)f.shield--;
 f.nativeMissile.ix=tr(f.x);f.nativeMissile.iy=tr(f.y);f.frame=(f.frame+1)%10;if(f.frame===0)f.cycle++;
}
export function removeNativeBilFragment(f:NativeBilFragment,r:Streams,shot:(x:number,y:number,type:number)=>void,sound:()=>void){
 if(f.removed)return;f.removed=true;nativeMissileRemoval(f,r,shot,()=>sound());
}
export function bilFishBurst(r:Streams,x:number,y:number,large:boolean,shot:(x:number,y:number,type:number)=>void){
 const off=large?55:15,p=(n:number,s:string)=>r.seed.pick(n,'Bilaterus::OnFoodAte/'+s);
 for(let i=p(3,'count')+2;i>0;i--){
  let sx:number,sy:number;
  if(r.argumentOrder==='rtl'){sy=y+off+p(20,'y');sx=x+off+p(20,'x');}else{sx=x+off+p(20,'x');sy=y+off+p(20,'y');}
  shot(sx,sy,1);
 }
}
export interface BilDeathWorld{
 fragment:(x:number,y:number,kind:3|4|5)=>void;rattle:()=>void;explode:()=>void;finish:()=>void;
 coin:(x:number,y:number)=>void;bubble:(x:number,y:number)=>void;shot:(x:number,y:number,type:number)=>void;r:Streams;
}
export function dieNativeBilHead(b:BilState,w:BilDeathWorld){
 const h=b.active;
 if(!b.firstHeadDefeated){
  w.fragment(h.native!.ix,h.native!.iy,h.kind===0?4:5);
  changeNativeBilHead(b,w.rattle);b.firstHeadDefeated=true;b.passive=null;
  if(b.nativeBilOrder)b.nativeBilOrder=b.nativeBilOrder.filter(id=>id!==h.kind);
  syncNativeBilaterus(b);w.explode();return;
 }
 const x=b.nativeBilaterus!.ix,y=b.nativeBilaterus!.iy,r=w.r;
 w.coin(x+25,y+25);
 for(const bone of b.bones)w.fragment(bone.native!.ix,bone.native!.iy,3);
 w.fragment(h.native!.ix,h.native!.iy,h.kind===0?4:5);
 w.finish();
 const p=(n:number,s:string)=>r.seed.pick(n,'Bilaterus::Remove/'+s);
 const bubble=(range:number,off:number)=>{
  let sx:number,sy:number;
  if(r.argumentOrder==='rtl'){sy=y+off+p(range,'bubbleY');sx=x+off+p(range,'bubbleX');}else{sx=x+off+p(range,'bubbleX');sy=y+off+p(range,'bubbleY');}
  w.bubble(sx,sy);
 };
 for(let i=p(2,'bubbleCount')+2;i>0;i--){bubble(40,10);bubble(20,20);}
 for(let i=p(3,'shotCount')+4;i>0;i--){gusRandomShot(r,x,y,40,10,3,3,w.shot);gusRandomShot(r,x,y,20,20,3,3,w.shot);}
 w.explode();
}

export type NativeBilPart=BilHead|BilBone;
export function nativeBilPartId(p:NativeBilPart):number{
 return 'kind' in p?p.kind:p.widgetId!;
}
// Bilaterus::OrderInManagerChanged. Head swaps do not themselves invoke
// this hook; Board sort does, including the sort at Board::Update start.
export function restackNativeBilParts(b:BilState):void{
 b.nativeBilOrder=[...(b.passive?[b.passive.kind]:[]),...b.bones.slice().reverse().map(q=>q.widgetId!),b.active.kind];
}
export function nativeBilParts(b:BilState):NativeBilPart[]{
 if(!b.nativeBilOrder)return [];
 const parts:NativeBilPart[]=[b.active,...(b.passive?[b.passive]:[]),...b.bones];
 return b.nativeBilOrder.map(id=>parts.find(p=>nativeBilPartId(p)===id)!).filter(Boolean);
}
// The separately registered head/bone inherits GameObject::Update,
// which ONLY calls Widget::Update. Motion stays in parent Update.
export function tickNativeBilWidget(part:NativeBilPart):void{part.widgetTicks!++;}
