// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Widget,WidgetManager,Font} from 'poplib-web';
import {NativeTooltip} from '../../dist/gameplay/NativeTooltip.js';
for(const [id,c] of JSON.parse(readFileSync(process.argv[2],'utf8')).entries()){
 let events=[],paint=[];
 const event=(kind,id,...args)=>events.push([kind,id,...args].join('|'));
 const ids=new Map();
 class Receiver extends Widget{
  constructor(id,x,y,w,h){super();ids.set(this,id);this.id=id;this.Resize(x,y,w,h);}
  MouseEnter(){event('enter',this.id);}
  MouseLeave(){event('leave',this.id);}
  MouseMove(x,y){event('move',this.id,x,y);}
  MouseDown(x,y,k){event('down',this.id,x,y,k);}
  MouseUp(x,y,k){event('up',this.id,x,y,k);}
  MouseDrag(x,y){event('drag',this.id,x,y);}
 }
 const manager=new WidgetManager(640,480);manager.EnableNativeCapture(true);
 const s=c.shift,b=new Receiver(0,0,0,640,480),f=new Receiver(1,100+s,150,80,80),coin=new Receiver(2,260+s,170,72,72),
   block=new Receiver(3,380+s,190,50,50),front=new Receiver(4,500,250,40,40);
 block.mDisabled=true;front.mMouseVisible=false;
 const font=new Font();font.mAscent=9;font.mHeight=12;font.StringWidth=s=>s.length*6;
 const tip=new NativeTooltip(c.text,font);ids.set(tip,6);
 const menu=new class extends Receiver{
  MouseEnter(){super.MouseEnter();tip.show(this);}
  MouseLeave(){super.MouseLeave();tip.hide();}
  MouseDown(x,y,k){super.MouseDown(x,y,k);tip.hide();}
  RemovedFromManager(){tip.hide();}
 }(5,18+s,3,58,60);
 for(const w of [b,f,coin,block,menu])manager.AddWidget(w);
 const p=manager.mNativeCapture;
 for(const [step,[op,x,y,k]] of c.ops.entries()){
  events=[];paint=[];
  if(op===0)manager.MouseMove(x,y);
  if(op===1)manager.MouseDown(x,y,k);
  if(op===2)manager.MouseUp(x,y,k);
  if(op===3)manager.RehupNativeMouse();
  if(op===4){coin.mMouseVisible=!!k;manager.RehupNativeMouse();}
  if(op===5){f.mDisabled=!!k;if(k)p.disable(f);else manager.RehupNativeMouse();}
  if(op===6)manager.RemoveWidget(coin);
  if(op===7){coin.mMouseVisible=true;manager.AddWidget(coin);}
  if(op===8)p.releaseAll();
  if(op===9)manager.MouseExit();
  if(op===10){manager.AddWidget(front);if(tip.mParent)tip.Update();}
  if(op===11)menu.mMouseVisible=false;
  if(op===12)manager.RemoveWidget(menu);
  if(op===13){menu.mMouseVisible=true;manager.AddWidget(menu);}
  if(tip.mParent){
   let color=0;
   tip.Draw({SetColor:c=>color=c.mRed*65536+c.mGreen*256+c.mBlue,FillRect:(...a)=>paint.push(['fill',color,...a].join('|')),DrawRect:(...a)=>paint.push(['rect',color,...a].join('|')),SetFont:()=>{},DrawString:(t,x,y)=>paint.push(['text',color,x,y,t].join('|'))});
  }
  console.log(JSON.stringify({case:id,step,actual:p.actual,buttons:p.buttons,lastButton:p.lastButton,left:+!!(p.actual&1),captured:ids.get(p.captured)??-1,over:ids.get(p.over)??-1,x:p.x,y:p.y,inside:+p.inside,order:manager.mWidgets.map(w=>ids.get(w)),down:[b,f,coin,menu].map(w=>+w.mIsDown),tooltip:[+!!tip.mParent,tip.mX,tip.mY,tip.mWidth,tip.mHeight],events,paint}));
 }
}
