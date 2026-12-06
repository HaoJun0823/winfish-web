// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Adventure Board::MouseDown, Coin::MouseDown and Board::Update
// held-input blocks. Widget discovery is owned by the model. Cyrax, VT,
// challenge/bonus and platform event dispatch are outside this experiment.
export interface NativeInputState{
 lastLaserX:number;lastLaserY:number;foodAt:number;laserAt:number;dropSoundAt:number;
}
export function initialNativeInput():NativeInputState{
 // Source does not initialize m0x3d0/m0x3d4 before first laser.
 // Explicit zero-storage convention for this Web experiment.
 return {lastLaserX:0,lastLaserY:0,foodAt:0,laserAt:0,dropSoundAt:-1000};
}
export interface NativeHeldInput{x:number;y:number;since:number;feed?:boolean;laser?:boolean}
export interface InputTarget{
 ix:number;iy:number;width:number;height:number;
 gus?:boolean;shot:(x:number,y:number)=>{accepted:boolean;stop:boolean};
}
export interface NativeInputWorld{
 state:NativeInputState;tick:number;foodLimit:number;weapon:number;
 getDelay:()=>number;setDelay:(n:number)=>void;
 ordinary:()=>InputTarget[];bilaterus:()=>InputTarget[];missiles:()=>InputTarget[];
 buyFood:(buzzer:boolean)=>boolean;potion:()=>boolean;
 drop:(x:number,y:number,delay:number)=>boolean;
 laser:(x:number,y:number,hit:boolean)=>void;zap:()=>void;
 arm:(kind:'feed'|'laser')=>void;right:(x:number,y:number)=>void;
}
export function containsInputTarget(t:InputTarget,x:number,y:number){
 return x>=t.ix&&x<t.ix+t.width&&y>=t.iy&&y<t.iy+t.height;
}
export function nativeCoinOverlaps(w:NativeInputWorld,x:number,y:number){
 return [...w.missiles(),...w.ordinary(),...w.bilaterus()].some(t=>containsInputTarget(t,x,y));
}
export function nativeGusDropDelay(t:InputTarget,x:number,y:number){
 const cx=t.ix+t.width/2,cy=t.iy+t.height/2;
 return cx<x+75&&cx>x-35&&cy<y+75&&cy>y-35?20:0;
}
type TargetList=()=>InputTarget[];
function scan(list:TargetList,x:number,y:number){
 let hit=false;
 // The source loops over the live list and stops on the native return
 // value, not on a nonlethal hit. Re-read after each callback.
 for(let i=0;i<list().length;i++){
  const r=list()[i].shot(x,y);hit=hit||r.accepted;if(r.stop)break;
 }
 return hit;
}
function laser(w:NativeInputWorld,x:number,y:number,hit:boolean){
 w.laser(x-40,y-40,hit);w.state.lastLaserX=x;w.state.lastLaserY=y;
}
export interface InputResult{hit:boolean;dropped:boolean}
export function nativeBoardMouseDown(w:NativeInputWorld,x:number,y:number,count=1):InputResult{
 x=Math.trunc(x);y=Math.trunc(y);
 let hit=false,dropped=false;
 if(count<0){if(y>40)w.right(x,y);return {hit,dropped};}
 const dx=w.state.lastLaserX-x,dy=w.state.lastLaserY-y;
 if(w.getDelay()>0&&dx*dx+dy*dy>2500)w.setDelay(0);
 const aliens=w.ordinary().length>0,bils=w.bilaterus().length>0,missiles=w.missiles().length>0;
 let zap=false;
 if(aliens||bils){
  if(bils&&y>40){
   const bh=scan(w.bilaterus,x,y);hit=hit||bh;zap=true;laser(w,x,y,bh);
   w.arm('laser');w.state.laserAt=w.tick;
  }
  if(aliens){
   // Source reads the first ordinary Alien, not the combined Web list.
   const a=w.ordinary()[0];
   if(a?.gus){
    if(x>=31&&x<=586&&y>=61&&y<=379){
     dropped=w.drop(x-10,y-10,nativeGusDropDelay(a,x,y));
     w.arm('feed');w.state.foodAt=w.tick;
    }
   }else if(y>40){
    const ah=scan(w.ordinary,x,y),mh=scan(w.missiles,x,y);hit=hit||ah||mh;
    laser(w,x,y,ah||mh);w.arm('laser');w.state.laserAt=w.tick;w.zap();
    return {hit,dropped};
   }
  }
 }else if(missiles&&y>40){
  hit=scan(w.missiles,x,y);laser(w,x,y,hit);w.arm('laser');w.state.laserAt=w.tick;zap=true;
 }else if(x>30&&x<587&&y>60&&y<400&&w.getDelay()<=0&&!w.bilaterus().length&&!w.missiles().length){
  if(w.potion()||w.buyFood(true)){
   dropped=w.drop(x-10,y-10,0);w.arm('feed');w.state.foodAt=w.tick;
  }
 }
 if(zap)w.zap();return {hit,dropped};
}
// Fish/Breeder::MouseDown is a different receiver: no Board delay check,
// local offset plus continuous fish position, and Buy even with potion.
export function nativeFishMouseDown(w:NativeInputWorld,x:number,y:number,fx:number,fy:number,count=1):boolean{
 if(count<0){w.right(Math.trunc(x),Math.trunc(y));return false;}
 if(w.ordinary().length||w.bilaterus().length||w.missiles().length)return false;
 const lx=Math.trunc(x)-Math.trunc(fx),ly=Math.trunc(y)-Math.trunc(fy),wx=lx+fx,wy=ly+fy;
 if(wx<=30||wx>=587||wy<=60||wy>=400||!w.buyFood(true))return false;
 const delay=lx>=10&&lx<=70&&ly>=10&&ly<=70?Math.trunc((70-ly)/2):0;
 const dropped=w.drop(Math.trunc(wx),Math.trunc(wy-10),delay);
 w.arm('feed');w.state.foodAt=w.tick;return dropped;
}
// Source executes these two independent branches using mGameUpdateCnt
// BEFORE its increment at the end of Board::Update. FrameTime=28ms.
export function nativeHeldInput(w:NativeInputWorld,h:NativeHeldInput){
 const x=Math.trunc(h.x),y=Math.trunc(h.y);
 if(h.feed&&w.tick%(16-w.foodLimit)===0&&(w.tick-w.state.foodAt)*28>200&&x>=31&&x<=586&&y>=61&&y<=399&&w.buyFood(false))
  w.drop(x-10,y-10,20);
 if(h.laser&&w.weapon>11&&w.tick%(11-Math.trunc(w.weapon/2))===0&&(w.tick-w.state.laserAt)*28>100&&y>40){
  const b=scan(w.bilaterus,x,y),m=scan(w.missiles,x,y),a=scan(w.ordinary,x,y);
  laser(w,x,y,b||m||a);w.zap();
 }
}
