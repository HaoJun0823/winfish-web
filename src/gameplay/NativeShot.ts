// SPDX-License-Identifier: AGPL-3.0-only
// Shot.cpp, Board::SpawnShot / SpawnLaserShot. Ordinary Adventure,
// explicit zero-storage convention for ctor's uninitialized mShotType.
// All types share the same insertion-ordered list.
export interface NativeShot{
 x:number;y:number;type:number;age:number;frame:number;delay:number;alpha:number;
}
export function nativeShotSize(type:number):readonly [number,number]{
 return type===1?[50,30]:type===4||type===7?[60,60]:type===6||type===8?[40,40]:[80,80];
}
export function nativeShotLimit(type:number):number{
 return type===0?14:type===1?10:type===2?29:type===6||type===7?39:19;
}
type Pick=(n:number,site:string)=>number;
// No draw at the capacity gate. Caller evaluates coordinate/type
// expressions before invoking this method, as in the native call.
export function spawnNativeShot(list:NativeShot[],x:number,y:number,type:number,pick:Pick,laser=false):NativeShot|undefined{
 if(!laser&&list.length>=20)return undefined;
 const s:NativeShot={x:Math.trunc(x)||0,y:Math.trunc(y)||0,type:laser?0:type,age:0,frame:0,delay:0,
  alpha:laser?255:pick(200,'Shot::Shot/alpha')+50};
 list.push(s);return s;
}
// Native Remove happens before the final frame assignment. The detached
// record completes that assignment, but must not be scheduled again.
export function tickNativeShot(s:NativeShot,paused=false,remove:()=>void=()=>{}):boolean{
 if(paused)return false;
 if(s.delay!==0){s.delay--;return false;}
 s.age++;
 if(s.type===6||s.type===7)s.y-=2;
 else if(s.type!==0&&s.type!==1&&s.type!==2&&s.alpha>150)s.age++;
 const expired=s.age>nativeShotLimit(s.type);
 if(expired)remove();
 s.frame=(s.type===0?s.age:Math.trunc(s.age/2))-1;
 return expired;
}
export function validNativeShot(s:NativeShot):boolean{
 if(![s.x,s.y,s.type,s.age,s.frame,s.delay,s.alpha].every(Number.isSafeInteger)||
 Math.abs(s.x)>1000000||Math.abs(s.y)>1000000||s.type<0||s.type>8||s.delay<0||s.delay>2||
 s.age<0||s.age>nativeShotLimit(s.type))return false;
 if(s.type===0?(s.alpha!==255||s.delay!==0):s.alpha<50||s.alpha>249)return false;
 return s.frame===(s.age===0?0:(s.type===0?s.age:Math.trunc(s.age/2))-1);
}
export interface NativeShotDraw{
 image:string;frame:number;row:number|null;x:number;y:number;rgba:readonly [number,number,number,number];additive:boolean;
}
// Native Shot::Draw and SetRespectiveColor, projected draw requests.
// Graphics::DrawImageCel rejects negative/out-of-range cells. Keep
// constructor frame 0 distinct from frame -1 on the first particle update.
// Resource bounds are applied by the renderer, not this descriptor.
export function nativeShotDraw(s:NativeShot,weapon:number):NativeShotDraw[]{
 if(s.delay!==0||s.type===2||s.frame<0)return [];
 const out:NativeShotDraw[]=[];
 const add=(image:string,row:number|null,rgba:NativeShotDraw['rgba'],additive=false)=>out.push({image,frame:s.frame,row,x:s.x,y:s.y,rgba,additive});
 if(s.type===0){
  const row=weapon>=10?4:weapon>6?2:0;
  const rgb:readonly [number,number,number]=([
   [50,180,200],[255,0,0],[255,55,0],[255,200,0],[125,255,90],[10,200,35],
   [5,150,250],[160,0,255],[255,0,0],[50,180,200],[235,0,215]
  ] as const)[weapon-2]??[255,255,255];
  const core:readonly [number,number,number]=weapon===4||weapon===7?[255,255,100]:weapon===6?[255,255,0]:
   weapon===10?[100,255,255]:weapon===11?[180,225,70]:weapon===12?[0,255,0]:[255,255,255];
  add('LASERS',row,[...rgb,100]);add('LASERS',row,[...rgb,s.alpha],true);add('LASERS',row+1,[...core,s.alpha],true);
 }else{
  const image=['','CHOMP','','EXPLOSION','EXPLOSIONSMALL','EXPLOSIONTINY','SMOKETINY','SMOKESMALL','SMOKEMISSILE'][s.type];
  if(image)add(image,null,[255,255,255,s.alpha],s.type===3||s.type===4);
 }
 return out;
}

interface ShotPainter<I,C,M>{
 PushState():void;PopState():void;SetColorizeImages(v:boolean):void;ClipRect(x:number,y:number,w:number,h:number):void;
 SetColor(c:C):void;SetDrawMode(mode:M):void;
 DrawImageCel(image:I,x:number,y:number,frame:number,row?:number):void;
}
export function drawNativeShotQueue<I,C,M>(g:ShotPainter<I,C,M>,list:readonly NativeShot[],weapon:number,
 image:(name:string)=>I,color:(rgba:NativeShotDraw['rgba'])=>C,normal:M,additive:M,widgetClip=false):void{
 for(const shot of list)for(const d of nativeShotDraw(shot,weapon)){
  g.PushState();
  try{
   if(widgetClip){const [w,h]=nativeShotSize(shot.type);g.ClipRect(shot.x,shot.y,w,h);}
   g.SetColorizeImages(true);g.SetColor(color(d.rgba));g.SetDrawMode(d.additive?additive:normal);
   if(d.row===null)g.DrawImageCel(image(d.image),d.x,d.y,d.frame);
   else g.DrawImageCel(image(d.image),d.x,d.y,d.frame,d.row);
  }finally{g.PopState();}
 }
}
