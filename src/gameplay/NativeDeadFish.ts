// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Adventure: DeadFish.cpp / Shadow.cpp / Board's shadow list.
// Resurrection timer and floating state are represented, but Angie is
// outside the ordinary Tank 4 experiment's supported pet selection.
export interface NativeCorpse {
 type:number;vx:number;vy:number;speedMod:number;frame:number;heal:number;floating:boolean;opacity:number;
}
export interface NativeDeadOwner{
 x:number;y:number;age:number;remaining?:number;nativeCorpse?:NativeCorpse;
}
export interface ShadowOwner{x:number;y:number;nativeShadowId?:number;worldX?:number;worldY?:number;nativeMotion?:{xd:number;yd:number}}
export interface NativeShadow{id:number;x:number;y:number;size:number;shade:number;opacity:number}
export function initialCorpse(x:number,y:number,vx:number,vy:number,speedMod:number,type:number):NativeCorpse{
 return {type,vx,vy:vy-(Math.trunc(x)<115||vy< -3?1:2),speedMod,frame:0,heal:100,floating:false,opacity:1};
}
export function tickNativeCorpse(d:NativeDeadOwner,paused:boolean,shadow:(opacity:number)=>void,remove:()=>void,revive:()=>void):void{
 if(paused)return;
 const n=d.nativeCorpse!;
 d.age++;let timer=d.remaining!;
 if(n.heal>=0&&n.heal<=10){n.heal--;n.frame=n.heal;}
 else if(n.type===8||n.type===9)n.frame=timer>105?9-Math.trunc((timer-106)/2):9;
 else n.frame=timer>=106?9-Math.trunc((timer-106)/2):timer===104||timer===103?8:timer===102||timer===101?7:timer<=100?6:9;
 if(timer<105){n.opacity=Math.max(0,n.opacity-.02);shadow(n.opacity);}
 if(timer<=0){remove();return;}
 if(n.heal<1){remove();revive();return;}
 if(n.type===6&&d.y>300||(n.type===8||n.type===9)&&d.y>365||d.y>370||timer>105)d.remaining=--timer;
 if(n.vx<0)n.vx=Math.min(0,n.vx+.03);else if(n.vx>0)n.vx=Math.max(0,n.vx-.03);
 if(!n.floating){if(n.vy<2)n.vy+=.05;}
 else if(n.vy< -1.5)n.vy+=.05;else if(n.vy> -1.5)n.vy-=.05;
 d.x=Math.max(10,Math.min(540,d.x+n.vx/n.speedMod));
 d.y=Math.max(85,Math.min(n.type===6?310:n.type===8||n.type===9?370:380,d.y+n.vy/n.speedMod));
}
const tr=(x:number)=>Math.trunc(x)||0;
export function shadowWidgetPoint(owner:ShadowOwner):[number,number]{
 return [owner.worldX??tr(owner.x),owner.worldY??tr(owner.y)];
}
export function attachNativeShadow(list:NativeShadow[],owner:ShadowOwner,size:number,drawY:()=>number):NativeShadow|undefined{
 if(owner.nativeShadowId!==undefined||list.length>=40)return;
 let id=1;const used=new Set(list.map(s=>s.id));while(used.has(id))id++;
 const s={id,x:-200,y:drawY(),size,shade:tr((shadowWidgetPoint(owner)[1]-50)/2),opacity:1};
 owner.nativeShadowId=id;list.push(s);return s;
}
export function removeNativeShadow(list:NativeShadow[],owner:ShadowOwner):void{
 const i=list.findIndex(s=>s.id===owner.nativeShadowId);
 if(i>=0)list.splice(i,1);
 delete owner.nativeShadowId;
}
export function transferNativeShadow(from:ShadowOwner,to:ShadowOwner):void{
 if(from.nativeShadowId!==undefined){to.nativeShadowId=from.nativeShadowId;delete from.nativeShadowId;}
}
export function tickNativeShadow(s:NativeShadow,owner:ShadowOwner|undefined,paused=false):void{
 if(paused||!owner)return;
 const [x,y]=shadowWidgetPoint(owner);s.shade=tr((y-50)/2);s.x=x+(s.size===2?40:0);
 if(s.size===0||s.size===2)s.y=415-tr(Math.max(0,370-y)*30/370);
}
// Shadow::Draw. The ordinary accelerated Web renderer projects the
// original accelerated branch; asset dimensions come from the resource.
export function nativeShadowDraw(s:NativeShadow,owner:ShadowOwner,width:number,height:number,accelerated=true){
 const alpha=Math.max(0,Math.min(255,tr(s.size===2?s.shade*2*s.opacity:s.shade)));
 let dx=0,dy=0;
 if(s.size!==1&&accelerated){
  const v=Math.max(Math.fround(.9),Math.min(Math.fround(1.3),(s.y-shadowWidgetPoint(owner)[1])/100))+(s.size===2?.4:0);
  const t=Math.fround(v-1);dx=tr(Math.fround(width*t));dy=tr(Math.fround(height*t));
 }
 return {x:s.x-dx,y:s.y-dy,width:width+2*dx,height:height+2*dy,alpha};
}
export function nativeCorpseDraw(d:NativeDeadOwner&{mirror:boolean}){
 const n=d.nativeCorpse!,t=n.type,remaining=d.remaining!;
 let art='SMALLDIE',row=t>2?t-1:t,size=80,mirror=d.mirror;
 if(t===5)row=4;
 if(t===6){art='ULTRA';row=3;size=160;}
 if(t===7){art='GEKKO';row=5;}
 if(t===8){art='STARCATCHER';row=2;mirror=false;}
 if(t===9){art='GRUBBER';row=3;mirror=false;}
 if(t>=10){art='HUNGRYBREEDER';row=(t-10)*3+2;}
 const rgba:readonly [number,number,number,number]=(t===6||t===9)&&remaining>=90&&n.frame<5?
 [tr((n.frame*5+1250)/5),tr((n.frame*40+1075)/5),tr((n.frame*160+475)/5),255]:[255,255,255,tr(n.opacity*255)];
 return {art,size,row,frame:n.frame,x:tr(d.x),y:tr(d.y)+(remaining<90?tr((90-remaining)/2):0),mirror,rgba};
}
