// SPDX-License-Identifier: AGPL-3.0-only
// Board::ShowText / ResetMessageWidget / MessageWidget and
// ordinary Adventure 4-3/4-4 MenuButtonWidget. Text and timer use
// the Board's existing public mapped fields, not a duplicate timer.
export interface NativeMessage {
 id:number;blinking:boolean;foreground:number;background:number;seen:number[];
}
export interface MessageBoard {
 message:string;messageTicks:number;nativeMessage:NativeMessage;
}
const green=0xb4fa5a,outline=0x004b00;
export function initialNativeMessage():NativeMessage{
 return {id:-1,blinking:false,foreground:green,background:outline,seen:[]};
}
export function showNativeMessage(b:MessageBoard,text:string,blinking:boolean,id=-1):boolean{
 const m=b.nativeMessage;
 let changed=false;
 if(id===-1||!m.seen.includes(id)){
  m.id=id;m.blinking=blinking;b.message=text;
  b.messageTicks=id===-1?(blinking?500:100):185;
  if(id!==-1)m.seen.push(id);
  changed=true;
 }
 // Source resets colors even if a one-time message was already shown.
 m.foreground=green;m.background=outline;
 return changed;
}
export function resetNativeMessage(b:MessageBoard,id:number){if(b.nativeMessage.id===id)b.messageTicks=0;}
export function nativeInvasionMessage(b:MessageBoard,text:string){
 b.message=text;b.messageTicks=274;b.nativeMessage.blinking=false;
 b.nativeMessage.foreground=0xff3232;b.nativeMessage.background=0x641414;
 // Direct invasion write deliberately retains mMessageId.
}
export function tickNativeMessage(b:MessageBoard,paused:boolean){
 if(!paused&&b.messageTicks>0)b.messageTicks--;
}
export function nativeMessagePose(b:MessageBoard,width:number,ascent:number,fontHeight:number){
 const m=b.nativeMessage,t=b.messageTicks;
 if(t<=0||m.blinking&&t%32>=27)return undefined;
 return {text:b.message,x:92+Math.trunc((460-width)/2),y:445+ascent+Math.trunc(((fontHeight+6)-fontHeight)/2),
  foreground:m.foreground,background:m.background};
}
export const nativeMenuIds=[1,2,3,4,9,10,11] as const;
export type NativeMenuId=typeof nativeMenuIds[number];
export interface NativeMenuSlot{
 id:NativeMenuId;hatch:number;activeUpdates:number;widgetUpdates:number;drawRank?:number;
}
export interface NativeMenuWorld{
 foodType:number;foodLimit:number;weaponLevel:number;eggPieces:number;tickCount:number;
 slotPrice(id:number):number;
}
export function unlockNativeMenuSlot(list:NativeMenuSlot[],id:NativeMenuId,animate=true){
 if(!nativeMenuIds.includes(id))return undefined;
 const old=list.find(s=>s.id===id);if(old)return old;
 const s:NativeMenuSlot={id,hatch:animate?8:0,activeUpdates:0,widgetUpdates:0};
 list.push(s);return s;
}
export function configureNativeMenuSlot(s:NativeMenuSlot|undefined,animate=true){
 if(s&&animate)s.hatch=8;
}
export function tickNativeMenuSlot(s:NativeMenuSlot,paused:boolean){
 s.widgetUpdates++;
 if(!paused){s.activeUpdates++;if(s.hatch>0)s.hatch--;}
}
export function nativeMenuMaxed(id:number,b:NativeMenuWorld){
 return id===2&&b.foodType>=2||id===3&&b.foodLimit>=9||id===10&&b.weaponLevel>=12;
}
export function nativeMenuPose(s:NativeMenuSlot,b:NativeMenuWorld,cols:number){
 const id=s.id,maxed=nativeMenuMaxed(id,b),body=!maxed&&s.hatch<7;
 let art='',x=0,y=0,row=0,col=0,label='';
 switch(id){
 case 1:art='SCL_BREEDER';x=8;y=2;col=-1;break;
 case 2:art='FOOD';x=9;y=3;row=b.foodType+1;break;
 case 3:label=String(b.foodLimit+1);break;
 case 4:art='SCL_OSCAR';x=8;y=3;col=-1;break;
 case 9:art='SCL_ULTRA';x=10;y=2;col=-1;break;
 case 10:art='LASERUPGRADES';x=7;y=3;col=b.weaponLevel-2;break;
 case 11:art='EGGPIECES';x=7;y=3;col=b.eggPieces;break;
 }
 if(col<0)col=Math.trunc(b.tickCount/2)%Math.max(1,cols);
 return {body,mouseVisible:!maxed,price:maxed?'MAX':b.slotPrice(id)>0?'$'+b.slotPrice(id):'',
  art,x,y,row,col,label:body?label:'',hatchFrame:s.hatch>0&&s.hatch<7?Math.trunc((6-s.hatch)/2):-1,
  reflectionClip:!body};
}

interface UIImg{mNumCols:number}
interface UIFont{GetHeight():number;GetAscent():number;StringWidth(s:string):number}
interface UIPainter<I,F,C>{
 PushState():void;PopState():void;ClipRect(x:number,y:number,w:number,h:number):void;
 SetFont(f:F):void;SetColor(c:C):void;DrawString(s:string,x:number,y:number):void;
 DrawImageCel(i:I,x:number,y:number,col:number,row?:number):void;DrawImage(i:I,x:number,y:number):void;
}
export function drawNativeMessage<I extends UIImg,F extends UIFont,C>(
 g:Pick<UIPainter<I,NoInfer<F>,NoInfer<C>>,'SetFont'|'SetColor'|'DrawString'>,b:MessageBoard,font:(name:string)=>F,color:(rgb:number)=>C,localize=(s:string)=>s):void{
 const f=font('CONTINUUMBOLD14OUTLINE'),text=localize(b.message);
 const pose=nativeMessagePose({...b,message:text},f.StringWidth(text),f.GetAscent(),f.GetHeight());
 if(!pose)return;
 g.SetFont(f);g.SetColor(color(pose.background));g.DrawString(text,pose.x,pose.y);
 g.SetFont(font('CONTINUUMBOLD14'));g.SetColor(color(pose.foreground));g.DrawString(text,pose.x,pose.y);
}
export function drawNativeMenuSlot<I extends UIImg,F extends UIFont,C>(
 g:UIPainter<NoInfer<I>,NoInfer<F>,NoInfer<C>>,s:NativeMenuSlot,b:NativeMenuWorld,im:(name:string)=>I,font:(name:string)=>F,
 color:(rgb:number)=>C,drawBody:()=>void,localize=(s:string)=>s):void{
 const base=nativeMenuPose(s,b,1),p=nativeMenuPose(s,b,base.art?im(base.art).mNumCols:1);
 if(p.body){
  drawBody();
  if(p.art)g.DrawImageCel(im(p.art),p.x,p.y,p.col,p.row);
  const f=font('CONTINUUMBOLD12OUTLINE');g.SetFont(f);g.SetColor(color(0x6efa6e));
  g.DrawString(p.label,Math.trunc((58-f.StringWidth(p.label))/2),f.GetAscent()+9);
 }
 const f=font('TINY'),label=localize(p.price);
 g.SetFont(f);g.SetColor(color(0x6efa6e));g.DrawString(label,Math.trunc((58-f.StringWidth(label))/2),f.GetAscent()+45);
 if(p.hatchFrame>=0)g.DrawImageCel(im('HATCHANIMATION'),0,0,p.hatchFrame);
 g.PushState();
 try{if(p.reflectionClip)g.ClipRect(0,40,58,20);g.DrawImage(im('MENUBUTTONREFLECTION'),0,0);}
 finally{g.PopState();}
}
