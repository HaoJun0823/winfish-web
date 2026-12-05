// SPDX-License-Identifier: AGPL-3.0-only
// Fish.cpp ordinary non-VT, non-cheat Adventure Tank 4 guppy projection.
// x/y retain mXD/mYD; the integer Widget position at callback entry is
// used for coin/bubble/death effects. No exotic diet, snot, star potion,
// Wadsworth/Gumbo, special fish or named-fish behavior in this scope.
import {advanceClassicHungerPose,fadeClassicHungerAfterMeal} from './ClassicFishPose.js';
export type GuppySize=0|1|2|3|4;
type Pick=(n:number,site:string)=>number;
export function nativeGuppyInitialFields(r:Pick){
 const negative=r(2,'Fish::Init/direction')!==0;
 return {vx:negative?-.1:0,prevVX:negative?-1:1,speedMod:[2,1.8,1.6][r(3,'Fish::Init/speed')],
  hunger:r(200,'Fish::Init/hunger')+400,foodNeeded:r(3,'Fish::Init/growth')+4,
  state:r(10,'Fish::Init/state'),coinInterval:r(200,'Fish::Init/coin')+150,nativeGuppyRate:0};
}
export interface NativeGuppyState{
 x:number;y:number;vx:number;vy:number;prevVX:number;speedMod:number;size:GuppySize;
 hunger:number;foodNeeded:number;foodAte:number;coinInterval:number;coinTicks:number;
 state:number;direction:number;specialTimer:number;stateTimer:number;swim:number;frame:number;turn:number;eat:number;growth:number;
 bought:number;age:number;speedyTimer:number;hungerFade:number;hungerWasVisible:boolean;nativeGuppyRate?:number;
}
export interface NativeGuppyFood<T>{
 ref:T;x:number;y:number;type:number;delay:number;removed:boolean;pickedUp:boolean;snot:boolean;
}
export interface NativeGuppyWorld<T>{
 paused:boolean;invasion:boolean;firstAlien:'none'|'gus'|'other';
 order:'rtl'|'ltr';global:Pick;foods:()=>NativeGuppyFood<T>[];
 slurp:()=>void;removeFood:(f:T)=>void;grow:()=>void;crowned:()=>void;
 coin:(x:number,y:number,size:GuppySize)=>void;bubble:(x:number,y:number)=>void;
 die:(x:number,y:number)=>void;
}
const tr=Math.trunc;
const towards=(a:number,b:number)=>a<b?a+1:a>b?a-1:a;
function ordinary<T>(f:NativeGuppyState,w:NativeGuppyWorld<T>,left=10,right=540){
 const s=f.state;
 if(s===123){
  f.nativeGuppyRate=tr(Math.abs(f.vx));f.stateTimer=0;
  if(f.specialTimer>30){if(Math.abs(f.vx)>2)f.vx*=.95;if(Math.abs(f.vy)>2)f.vy*=.95;}
  if(f.specialTimer>50){
   f.specialTimer=0;f.state=w.global(9,'Fish::Update/recoverState')+1;
   if(f.x>right-20||f.x<left+20||w.global(3,'Fish::Update/recoverDirection')===0)f.vx*=-1;
  }
 }else if(s===0||s===1||s===2){
  if(f.bought===0)f.vy=s===0?.5:-.5;
  if(f.specialTimer>39){
   f.specialTimer=0;
   if(s===0){if(f.vx<-.5)f.vx+=.5;else if(f.vx>.5)f.vx-=.5;}
   else f.vx=towards(f.vx,s===1?1:-1);
   f.nativeGuppyRate=tr(Math.abs(f.vx));
  }
  f.y-=(s===0?.25:.5)/f.speedMod;
 }else if(s===3||s===4){
  if(f.specialTimer>39){
   f.specialTimer=0;f.vx=towards(f.vx,s===3?-1:1);f.vy=towards(f.vy,3);
   if(f.nativeGuppyRate!<5){if(f.vy<4)f.nativeGuppyRate!++;}
   else f.nativeGuppyRate!--;
  }
  if(f.y>240)f.state=0;
 }else if(s>=5){
  if(f.bought===0)f.vy=f.y>=115?-.5:-.1;
  if(f.specialTimer>39){
   f.specialTimer=0;
   if(f.direction===1){f.vx+=f.vx<0?2:1;f.nativeGuppyRate=tr(Math.abs(f.vx));if(f.x>250){f.direction=-1;f.vx-=2;}}
   else if(f.direction===-1){f.vx-=f.vx>0?2:1;f.nativeGuppyRate=tr(Math.abs(f.vx));if(f.x<175){f.direction=1;f.vx+=2;}}
  }
 }
}
function eligible<T>(p:NativeGuppyFood<T>){
 return !p.removed&&!p.pickedUp&&!p.snot&&p.delay===0&&p.type>=0&&p.type<=2;
}
export function nativeGuppyMeal<T>(f:NativeGuppyState,p:NativeGuppyFood<T>,w:NativeGuppyWorld<T>){
 const wasHungry=f.hunger<301&&f.hungerFade===0;
 w.slurp();f.speedyTimer=0;f.hunger=Math.max(300,f.hunger);
 f.hunger=Math.min([800,1000,1400][p.type],f.hunger+[500,700,1100][p.type]);
 f.foodAte+=p.type+1;
 if(f.foodAte>=f.foodNeeded){
  if(f.size<2){f.size=(f.size+1) as GuppySize;f.foodAte=0;f.growth=10;w.grow();}
  if(f.foodAte>=f.foodNeeded*15&&f.size>1&&f.size!==4){f.size=4;w.crowned();}
 }
 fadeClassicHungerAfterMeal(f,wasHungry);
}
function hunt<T>(f:NativeGuppyState,w:NativeGuppyWorld<T>):boolean{
 if(f.hunger>=500||w.invasion&&w.firstAlien!=='other')return false;
 const cx=tr(f.x+40),cy=tr(f.y+40);
 const food=w.foods();let nearest:NativeGuppyFood<T>|undefined,best=100000000;
 for(const p of food)if(eligible(p)){
  const dx=cx-(tr(p.x)+20),dy=cy-(tr(p.y)+20),dist=dx*dx+dy*dy;
  if(dist<best){best=dist;nearest=p;}
 }
 if(!nearest)return false;
 if(best<10000)f.speedyTimer=100;
 if(f.specialTimer>2){
  f.specialTimer=0;
  const px=tr(nearest.x)+20,py=tr(nearest.y)+20,very=f.hunger<301;
  const limit=very?4:3,large=very?1.3:1,small=very?.2:.1;
  if(cx>px+8){if(f.vx>-limit)f.vx-=large;}
  else if(cx<px-8){if(f.vx<limit)f.vx+=large;}
  else if(cx>px+4){if(f.vx>-limit)f.vx-=small;}
  else if(cx<px-4){if(f.vx<limit)f.vx+=small;}
  else if(cx>px){if(f.vx>-limit)f.vx-=.05;}
  else if(cx<px){if(f.vx<limit)f.vx+=.05;}
  if(cy>py+6){if(f.vy>-(very?3:2))f.vy-=very?1:.6;}
  else if(cy<py-6){if(f.vy<(very?4:3))f.vy+=very?1.3:1;}
  else if(cy>py){if(f.vy>-(very?3:2))f.vy-=very?.5:.3;}
  else if(cy<py){if(f.vy<(very?4:3))f.vy+=very?.7:.5;}
  if(f.nativeGuppyRate!<5)f.nativeGuppyRate!++;
 }
 // Native CollideWithFood scans the active list, not just nearest.
 // Strict interior and one meal; outer contact may start animation first.
 for(const p of food)if(eligible(p)){
  const x=tr(p.x),y=tr(p.y);
  if(cx>x+5&&cx<x+35&&cy>y&&cy<y+35){
   nativeGuppyMeal(f,p,w);w.removeFood(p.ref);if(f.eat===0)f.eat=8;return true;
  }
  if(f.eat===0&&cx>x-10&&cx<x+50&&cy>y-5&&cy<y+40)f.eat=20;
 }
 return true;
}
function animation(f:NativeGuppyState){
 if(f.prevVX<0&&f.vx>0)f.turn=-20;else if(f.prevVX>0&&f.vx<0)f.turn=20;
 if(f.turn>0)f.turn--;else if(f.turn<0)f.turn++;
 if(f.eat!==0)f.eat--;
 if(f.turn!==0)f.frame=9-tr(Math.abs(f.turn)/2);
 else if(f.eat>0)f.frame=9-tr(f.eat/2);
 else{f.swim+=f.nativeGuppyRate!<2?1:2;if(f.swim>=20)f.swim=0;f.frame=tr(f.swim/2);}
 if(f.growth>0)f.growth--;
 if(f.prevVX!==f.vx&&f.prevVX!==0&&f.vx!==0)f.prevVX=f.vx;
}
// Ordinary carnivores inherit Fish::Update. The optional projection maps
// virtual methods, bounds and type-dependent purchased-fish bubbles.
export interface NativeFishOverrides {
 hunt:()=>boolean;coin:(x:number,y:number)=>void;bottom:number;adultBubbles:boolean;
 left?:number;right?:number;top?:number;ultra?:boolean;animate?:()=>void;
}
export function tickNativeGuppy<T>(f:NativeGuppyState,w:NativeGuppyWorld<T>,variant?:NativeFishOverrides){
 if(w.paused)return;
 const mx=tr(f.x),my=tr(f.y);
 f.age++;if(f.speedyTimer!==0)f.speedyTimer--;
 advanceClassicHungerPose(f,!w.invasion);
 if(!w.invasion)f.hunger=Math.max(-1000,f.hunger-1);
 // Native SafeDelete defers disposal: the rest of Fish::Update still
 // executes after Hungry() calls Die(true). The callback removes membership.
 let hungry=false;
 if(f.hunger<1)w.die(mx,my);else hungry=variant?variant.hunt():hunt(f,w);
 if(!hungry)ordinary(f,w,variant?.left,variant?.right);
 f.specialTimer++;if(++f.stateTimer>20){
  f.stateTimer=0;if(w.global(10,'Fish::Update/stateChance')===0)f.state=w.global(9,'Fish::Update/state')+1;
 }
 if(!w.invasion&&(variant||f.size>=1)&&++f.coinTicks>=f.coinInterval){f.coinTicks=0;if(variant)variant.coin(mx+(variant.ultra?40:5),my+(variant.ultra?90:10));else w.coin(mx+5,my+10,f.size);}
 if(f.bought>0){f.bought--;f.vy*=.9;}
 if(f.vx===0)f.y+=1/f.speedMod;
 if(f.vx===1)f.y+=.75/f.speedMod;
 if(f.vx===2)f.y+=.5/f.speedMod;
 if(f.vx===3)f.y+=.25/f.speedMod;
 const left=variant?.left??10,right=variant?.right??540,bottom=variant?.bottom??370,top=variant?.top??95;
 if(bottom<321)f.y-=.25;
 f.x=Math.max(left,Math.min(right,f.x));f.y=Math.min(bottom,f.y);
 if(f.bought<1||f.vy<=0)f.y=Math.max(top,f.y);
 else if(f.bought>=31&&w.global(f.bought>40?1:2,'Fish::Update/boughtBubbleChance')===0){
  if(f.size===0&&!variant?.adultBubbles){
   if(w.global(2,'Fish::Update/smallBubbleChance')){
    const x=mx+40-w.global(30,'Fish::Update/smallBubbleX'),y=my+40-w.global(30,'Fish::Update/smallBubbleY');
    w.bubble(x,y);
   }
  }else if(variant?.ultra){
   // Each pair of arguments follows the selected native compiler order.
   for(const [offset,range] of [[125,120],[105,80]]){
    let x:number,y:number;
    if(w.order==='rtl'){y=my+offset-w.global(range,'Fish::Update/ultraBubbleY');x=mx+offset-w.global(range,'Fish::Update/ultraBubbleX');}
    else{x=mx+offset-w.global(range,'Fish::Update/ultraBubbleX');y=my+offset-w.global(range,'Fish::Update/ultraBubbleY');}
    w.bubble(x,y);
   }
   const x=mx+105-w.global(80,'Fish::Update/ultraThirdBubbleX'),y=my+105-w.global(80,'Fish::Update/ultraThirdBubbleY');w.bubble(x,y);
  }else{
   // First pair is a native two-argument expression (compiler order).
   let x:number,y:number;
   if(w.order==='rtl'){y=my+55-w.global(60,'Fish::Update/bubbleY');x=mx+55-w.global(60,'Fish::Update/bubbleX');}
   else{x=mx+55-w.global(60,'Fish::Update/bubbleX');y=my+55-w.global(60,'Fish::Update/bubbleY');}
   w.bubble(x,y);
   x=mx+45-w.global(40,'Fish::Update/secondBubbleX');y=my+45-w.global(40,'Fish::Update/secondBubbleY');w.bubble(x,y);
  }
 }
 if(f.x>right-5&&f.vx>.1)f.vx-=.1;if(f.x<15&&f.vx<-.1)f.vx+=.1;
 if(variant?.animate)variant.animate();else animation(f);
 f.x+=f.vx/f.speedMod;f.y+=f.vy/f.speedMod;
}
