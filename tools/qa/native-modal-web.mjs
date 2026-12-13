// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Widget,WidgetManager,Graphics} from 'poplib-web';
for(const [id,c] of JSON.parse(readFileSync(process.argv[2],'utf8')).entries()){
 let events=[],draws=[];
 const event=(kind,id,...a)=>events.push([kind,id,...a].join('|'));
 class Node extends Widget{
  constructor(id,x,y,w,h){super();this.id=id;this.Resize(x,y,w,h);this.mWantsFocus=true;this.mDirty=false;}
  Update(){event('update',this.id);this.action?.();}
  UpdateF(f){event('frac',this.id,f*4,0);}
  Draw(g){draws.push(['draw',this.id,g.offsetX,g.offsetY].join('|'));}
  GotFocus(){super.GotFocus();event('got',this.id);}
  LostFocus(){super.LostFocus();event('lost',this.id);}
  MouseEnter(){event('enter',this.id);}
  MouseLeave(){event('leave',this.id);}
  MouseMove(x,y){event('move',this.id,x,y);}
  MouseDown(x,y,k){event('down',this.id,x,y,k);}
  MouseUp(x,y,k){event('up',this.id,x,y,k);}
  MouseDrag(x,y){event('drag',this.id,x,y);}
  KeyDown(k){event('kd',this.id,k,0);}
  KeyUp(k){event('ku',this.id,k,0);}
  KeyChar(k){event('kc',this.id,k.charCodeAt(0),0);}
 }
 const manager=new WidgetManager(640,480);manager.EnableNativeModal(true);
 const board=new Node(1,0,0,640,480),child=new Node(2,60,60,40,40),modal1=new Node(3,220,120,150,140),child1=new Node(4,10,10,30,30),modal2=new Node(5,410,100,140,140),front=new Node(6,500,300,80,80),nodes=[board,child,modal1,child1,modal2,front];
 const mod=(a,r)=>({mAddFlags:a,mRemoveFlags:r}),idOf=w=>w?.id??-1;
 child.mWidgetFlagsMod=mod(c.localAdd,c.localRemove);
 board.AddWidget(child);modal1.AddWidget(child1);manager.AddWidget(board);manager.AddWidget(front);manager.SetFocus(board);manager.mDefaultTab=front;
 const p=manager.mNativeCapture;
 // Geometry/clip requests from actual traversal; no raster backend.
 class Recorder{
  offsetX=0;offsetY=0;stack=[];
  Translate(x,y){this.offsetX+=x;this.offsetY+=y;}
  PushState(){this.stack.push([this.offsetX,this.offsetY]);}
  PopState(){[this.offsetX,this.offsetY]=this.stack.pop();}
  ClipRect(x,y,w,h){draws.push(['clip',this.offsetX+x,this.offsetY+y,w,h].join('|'));}
 }
 for(const [step,[op,x,y,k]] of c.ops.entries()){
  events=[];draws=[];
  if(op===0)manager.MouseMove(x,y);
  if(op===1)manager.MouseDown(x,y,k);
  if(op===2)manager.MouseUp(x,y,k);
  if(op===3){manager.AddWidget(modal1);manager.AddBaseModal(modal1,mod(c.add,c.remove));}
  if(op===4){manager.AddWidget(modal2);manager.AddBaseModal(modal2);}
  if(op===5){manager.RemoveWidget(modal1);manager.RemoveBaseModal(modal1);}
  if(op===6){manager.RemoveWidget(modal2);manager.RemoveBaseModal(modal2);}
  // Native UpdateFrame has no RehupMouse call. Web does Rehup in its
  // host path, so compare the core frame without that extra host action.
  if(op===7)manager.UpdateFrame();
  if(op===8)manager.UpdateFrameF(.5);
  if(op===9)manager.DrawWidgetsTo(new Recorder());
  if(op===10)manager.SetFocus(k?nodes[k-1]:null);
  if(op===11)manager.LostFocus();
  if(op===12)manager.GotFocus();
  if(op===13)manager.KeyDown(k);
  if(op===14)manager.KeyUp(k);
  if(op===15)manager.KeyChar(String.fromCharCode(k));
  if(op===16)manager.mLostFocusFlagsMod=mod(x,y);
  if(op===17)manager.SetBaseModal(k?nodes[k-1]:null,mod(x,y));
  if(op===18)nodes[k-1].mVisible=!!x;
  if(op===19)nodes[k-1].mWidgetFlagsMod=mod(x,y);
  if(op===20){manager.AddWidget(modal1);manager.BringToFront(modal1);}
  if(op===21){manager.AddWidget(modal2);manager.BringToFront(modal2);}
  if(op===22)manager.RehupNativeMouse();
  if(op===23)manager.DisableWidget(nodes[k-1]);
  if(op===24)board.action=()=>manager.BringToFront(front);
  if(op===25)board.action=undefined;
  const f=manager.InitModalFlags();
  console.log(JSON.stringify({case:id,step,actual:p.actual,buttons:p.buttons,captured:idOf(p.captured),over:idOf(p.over),base:idOf(manager.mBaseModalWidget),focus:idOf(manager.mFocusWidget),hasFocus:+manager.mHasFocus,flags:[f.mOverFlags,f.mUnderFlags,+f.mIsOver],stack:manager.mPreModalInfoList.map(q=>[idOf(q.base),idOf(q.prevBase),idOf(q.prevFocus),q.prevMod.mAddFlags,q.prevMod.mRemoveFlags]),order:manager.mWidgets.map(idOf),widgets:nodes.map(q=>[q.mUpdateCnt,+q.mHasFocus,+q.mIsDown,+q.mIsOver]),hits:[[20,200],[65,65],[225,125],[235,135],[450,130],[520,320],[641,480]].map(a=>idOf(manager.GetWidgetAt(...a))),managerTick:manager.mUpdateCnt,keys:manager.mKeyDown.flatMap((v,i)=>v?[i]:[]),events,draws}));
 }
}
