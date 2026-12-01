// SPDX-License-Identifier: AGPL-3.0-only
// WinFish/HelpScreen.cpp: native cel selection and virtual-fish mask colors.
// Keep the Web help layout, but do not infer an atlas from absent XML cols/rows.
import {Graphics,Color,Rect,type ResourceManager} from 'poplib-web';

export function drawHelpArt(g:Graphics,res:ResourceManager,page:number,row:number,tick:number,cx:number,cy:number):void{
 const im=(id:string)=>res.GetImageThrow('IMAGE_'+id);
 const draw=(id:string,src:Rect,dx=cx,dy=cy,maxW=100,maxH=62)=>{
  const scale=Math.min(1,maxW/src.mWidth,maxH/src.mHeight);
  const w=Math.max(1,Math.round(src.mWidth*scale)),h=Math.max(1,Math.round(src.mHeight*scale));
  g.DrawImage(im(id),new Rect(Math.trunc(dx-w/2),Math.trunc(dy-h/2),w,h),src);
 };
 const whole=(id:string)=>{const a=im(id);draw(id,new Rect(0,0,a.mWidth,a.mHeight));};
 const cel=(id:string,frame:number,r=0)=>draw(id,im(id).GetCelRect(frame,r));
 const swim=(prefix:'SIMSWIM'|'SIMEAT',frame:number,r:number,body:number,fins:number)=>{
  const src=new Rect(frame*80,r*80,80,80);
  g.SetDrawMode(Graphics.DRAWMODE_NORMAL);g.SetColorizeImages(false);draw(prefix+'1',src);
  g.SetDrawMode(Graphics.DRAWMODE_ADDITIVE);g.SetColorizeImages(true);
  g.SetColor(new Color(body));draw(prefix+'2',src);
  g.SetColor(new Color(fins));draw(prefix+'3',src);
  g.SetDrawMode(Graphics.DRAWMODE_NORMAL);g.SetColorizeImages(false);
 };
 const f3=Math.floor(tick/3)%10,f4=Math.floor(tick/4)%10;
 g.PushState();g.SetDrawMode(Graphics.DRAWMODE_NORMAL);g.SetColorizeImages(false);
 try{
  if(page===0||page===1){
   if(row===0)cel('HUNGRYSWIM',f3);
   else if(row===1)cel('MONEY',Math.floor(tick/2)%10,1);
   else if(row===2)whole('HELPALIEN');
   else if(page===0)whole('EGGPIECES');
   else cel('EGGPIECES',Math.floor(tick/36)%3);
  }else if(page===2){
   if(row===0)cel('SMALLSWIM',f3);
   else if(row===1||row===2){
    for(let i=0;i<3;i++)draw('FOOD',im('FOOD').GetCelRect((f3+i*3)%10,row===1?i:0),cx+(i-1)*24,cy,36,40);
   }else cel('LASERUPGRADES',Math.floor(tick/36)%3);
  }else if(page===3){
   if(row===0)cel('EGGPIECES',2);
   else if(row===1)cel('SCL_ITCHY',f4);
   else if(row===2)cel('SCL_STINKY',f4);
   else whole('HELPPETCHOOSE');
  }else if(page===4){
   // The compact Web mode overview retains its illustrative icons.
   if(row===0)cel('SMALLSWIM',f3);
   else if(row===1)cel('MONEY',Math.floor(tick/2)%10,1);
   else if(row===2)whole('HELPALIEN');
   else cel('SCL_STINKY',f4);
  }else if(page===5){
   if(row===0)cel('TROPHYBUTTONS',2);
   else if(row===1)whole('HELPSHELL');
   else if(row===2)swim('SIMSWIM',Math.floor(tick/2)%10,0,0x3264c8,0xfff541);
   else draw('BALLS',new Rect(f4*50,0,50,50));
  }else if(page===6){
   if(row===0){
    const frame=Math.floor(tick/2)%27;
    swim(frame<10?'SIMEAT':'SIMSWIM',(frame<10?frame:frame+3)%10,0,0x235582,0xb4f5b4);
   }else if(row===1)swim('SIMSWIM',Math.floor(tick/2)%10,1,0x235582,0xb4f5b4);
   else if(row===2)cel('TROPHYBUTTONS',1);
   else{
    // Native uses the final death cel, not the full 800x400 atlas.
    draw('SMALLDIE',new Rect(720,0,80,80));
    const font=res.GetFontThrow('FONT_CONTINUUMBOLD14OUTLINE');
    g.SetFont(font);g.SetColor(new Color(0xffff00));
    g.DrawString('?',cx-Math.floor(font.StringWidth('?')/2),cy-10);
   }
  }else if(page===7){
   if(row<3)cel('TROPHYBUTTONS',3+row);
   else whole('HELPSCREENSAVER');
  }
 }finally{g.PopState();}
}
