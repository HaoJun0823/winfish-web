// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Widget,WidgetManager,WidgetFlags as F,ModalFlags,getModFlags,Graphics,ResourceManager,Font,Image,ButtonWidget} from 'poplib-web';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {makeNativeModalRandom,makeNativeCaptureRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {nativeBilParts} from '../dist/gameplay/NativeBilaterus.js';
import {Board} from '../dist/gameplay/Board.js';
import {ClassicGame} from '../dist/ClassicGame.js';
import {NativeTooltip} from '../dist/gameplay/NativeTooltip.js';
const mod=(mAddFlags=0,mRemoveFlags=0)=>({mAddFlags,mRemoveFlags});
const make=(old=false,pets=[16])=>new Tank1Model((old?makeNativeCaptureRandom:makeNativeModalRandom)(101,101),4,pets,4);
const node=(x=0,y=0,width=640,height=480)=>{const w=new Widget();w.Resize(x,y,width,height);return w;};
const manager=()=>{const wm=new WidgetManager(640,480);wm.EnableNativeModal(true);return wm;};
function ui(old=false){
 const m=make(old);m.revealBlip();m.money=100000;m.nativeEconomy.label=String(m.money);
 const res=new ResourceManager(null),font=new Font();font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
 for(const name of ['BLANK','OPTIONSBUTTON','OPTIONSBUTTOND','MENUBTNU','MENUBTNO','MENUBTND2','DIALOGBUTTON','DIALOG'])
  res.loaded.set('Image:IMAGE_'+name,new Image(name==='DIALOGBUTTON'?330:100,40));
 for(const name of ['TINYBOLD','JUNGLEFEVER12OUTLINE','JUNGLEFEVER15OUTLINE','JUNGLEFEVER17OUTLINE','JUNGLEFEVER10OUTLINE'])
  res.loaded.set('Font:FONT_'+name,font);
 const game=new ClassicGame({width:640,height:480,render(){}},res);
 const b=new Board(res,e=>game.tankEvent(e),()=>game.showTankMenu(),undefined,4,[16],4,0,false,[],3,undefined,'adventure',m);
 game.board=b;game.setScreen(b);
 return {m,b,game,wm:game.mWidgetManager};
}
const click=(wm,x,y)=>{wm.MouseMove(x,y);wm.MouseDown(x,y,1);wm.MouseUp(x,y,1);};
test('Flags.h exact flag algebra remove wins and scoped bits restore while boundary latches',()=>{
 assert.equal(getModFlags(61,mod(F.MARK_DIRTY|F.UPDATE,F.UPDATE)),62);
 const f=new ModalFlags(61,13,false);f.scope(mod(F.ALLOW_MOUSE,F.DRAW),()=>{
  assert.equal(f.GetFlags(),25);f.mIsOver=true;assert.equal(f.GetFlags(),57);
 });assert.deepEqual([f.mOverFlags,f.mUnderFlags,f.mIsOver,f.GetFlags()],[61,13,true,61]);
});
test('default modal only blocks mouse/focus, not update/draw/clip',()=>{
 const wm=manager(),b=node(),m=node(100,100,100,100);wm.AddWidget(b);wm.AddWidget(m);wm.SetFocus(b);
 wm.AddBaseModal(m);assert.equal(wm.mFocusWidget,null);
 assert.deepEqual([wm.InitModalFlags().mOverFlags,wm.InitModalFlags().mUnderFlags],[61,13]);
 assert.equal(wm.GetWidgetAt(20,20),null);assert.equal(wm.GetWidgetAt(110,110),m);
 wm.UpdateFrame();assert.equal(b.mUpdateCnt,1);assert.equal(m.mUpdateCnt,1);
});
test('UPDATE masked parent still traverses child that adds UPDATE',()=>{
 const wm=manager(),b=node(),c=node(20,20,50,50),d=node(300,300,50,50);
 c.mWidgetFlagsMod=mod(F.UPDATE);b.AddWidget(c);wm.AddWidget(b);wm.AddWidget(d);
 wm.AddBaseModal(d,mod(0,F.UPDATE|F.ALLOW_MOUSE|F.ALLOW_FOCUS));wm.UpdateFrame();
 assert.deepEqual([b.mUpdateCnt,c.mUpdateCnt,d.mUpdateCnt],[0,1,1]);
});
test('DRAW and CLIP independently masked; actual Graphics commands reflect draw permission',()=>{
 const wm=manager(),b=node(0,0,100,100),c=node(20,20,30,30),d=node(200,200,40,40);
 const seen=[];b.Draw=()=>seen.push('board');c.Draw=()=>seen.push('child');d.Draw=()=>seen.push('modal');
 c.mWidgetFlagsMod=mod(F.DRAW);b.AddWidget(c);wm.AddWidget(b);wm.AddWidget(d);
 wm.AddBaseModal(d,mod(0,F.DRAW|F.CLIP));const g=new Graphics(640,480),clips=[];
 const clip=g.ClipRect.bind(g);g.ClipRect=(...a)=>{clips.push(a);return clip(...a);};
 wm.DrawWidgetsTo(g);assert.deepEqual(seen,['child','modal']);assert.deepEqual(clips,[[0,0,40,40]]);
});
test('MARK_DIRTY and invisible widgets are independent of UPDATE',()=>{
 const wm=manager(),b=node(),d=node(200,200,40,40);wm.AddWidget(b);wm.AddWidget(d);
 b.mVisible=false;b.mDirty=false;wm.AddBaseModal(d,mod(F.MARK_DIRTY,F.UPDATE));wm.UpdateFrame();
 assert.equal(b.mUpdateCnt,0);assert.equal(b.mDirty,true);wm.RemoveBaseModal(d);wm.UpdateFrame();assert.equal(b.mUpdateCnt,1);
});
test('nested modal boundary latch traverses into later ancestor siblings',()=>{
 const wm=manager(),b=node(),first=node(0,0,50,50),modal=node(100,100,50,50),after=node(200,200,50,50),front=node(500,300,50,50);
 b.AddWidget(first);b.AddWidget(modal);b.AddWidget(after);wm.AddWidget(b);wm.AddWidget(front);
 wm.AddBaseModal(modal,mod(0,F.UPDATE));wm.UpdateFrame();
 assert.deepEqual([b.mUpdateCnt,first.mUpdateCnt,modal.mUpdateCnt,after.mUpdateCnt,front.mUpdateCnt],[0,0,1,1,1]);
});
test('modal fractional update observes independent UPDATE flags',()=>{
 const wm=manager(),b=node(),d=node(200,200,40,40),events=[];b.UpdateF=f=>events.push(['b',f]);d.UpdateF=f=>events.push(['d',f]);wm.AddWidget(b);wm.AddWidget(d);wm.AddBaseModal(d,mod(0,F.UPDATE));wm.UpdateFrameF(.5);
 assert.deepEqual(events,[['d',.5]]);assert.equal(wm.mUpdateCnt,0);
});
test('live reorder retains one update per Widget per manager frame',()=>{
 const wm=manager(),a=node(),b=node(),c=node();wm.AddWidget(a);wm.AddWidget(b);wm.AddWidget(c);const seq=[];
 a.Update=()=>{seq.push('a');wm.BringToFront(a);};b.Update=()=>seq.push('b');c.Update=()=>seq.push('c');
 wm.UpdateFrame();assert.deepEqual(seq,['a','b','c']);assert.deepEqual([a.mUpdateCnt,b.mUpdateCnt,c.mUpdateCnt],[1,1,1]);
});
test('SetBaseModal releases below-modal captured buttons in source order, keeps actual hardware',()=>{
 const wm=manager(),b=node(),d=node(300,300,50,50),events=[];
 b.MouseUp=(x,y,c)=>events.push([c,wm.mNativeCapture.buttons,wm.mNativeCapture.actual]);
 wm.AddWidget(b);wm.MouseDown(20,20,1);wm.MouseDown(20,20,-1);wm.AddWidget(d);wm.AddBaseModal(d);
 assert.deepEqual(events,[[1,0,3],[-1,0,3]]);assert.equal(wm.mNativeCapture.captured,null);assert.equal(wm.mNativeCapture.actual,3);
 wm.MouseUp(20,20,-1);wm.MouseUp(20,20,1);assert.equal(wm.mNativeCapture.actual,0);
});
test('nested modal removal restores previous focus; out-of-order removal skips invalid references',()=>{
 const wm=manager(),b=node(),a=node(100,100,50,50),d=node(200,200,50,50);wm.AddWidget(b);wm.SetFocus(b);
 wm.AddWidget(a);wm.AddBaseModal(a);wm.SetFocus(a);wm.AddWidget(d);wm.AddBaseModal(d);wm.SetFocus(d);
 wm.RemoveWidget(a);wm.RemoveBaseModal(a);assert.equal(wm.mBaseModalWidget,d);assert.equal(wm.mPreModalInfoList.length,2);
 wm.RemoveWidget(d);wm.RemoveBaseModal(d);assert.equal(wm.mBaseModalWidget,null);assert.equal(wm.mFocusWidget,b);assert.equal(b.mHasFocus,true);assert.equal(wm.mPreModalInfoList.length,0);
});
test('focus-loss modifier and key release dispatch do not synthesize mouse-up',()=>{
 const wm=manager(),b=node(),events=[];b.KeyUp=k=>events.push(k);wm.AddWidget(b);wm.SetFocus(b);wm.MouseDown(20,20,1);wm.KeyDown(17);wm.KeyDown(65);
 wm.mLostFocusFlagsMod=mod(0,F.ALLOW_MOUSE|F.UPDATE);wm.LostFocus();
 assert.deepEqual(events,[17,65]);assert.equal(b.mHasFocus,false);assert.equal(wm.mFocusWidget,b);assert.equal(wm.mNativeCapture.actual,0);assert.equal(wm.mNativeCapture.captured,b);
 assert.equal(wm.GetWidgetAt(20,20),null);wm.UpdateFrame();assert.equal(b.mUpdateCnt,0);
 wm.GotFocus();assert.equal(b.mHasFocus,true);assert.equal(wm.GetWidgetAt(20,20),b);wm.CancelPointer();
});
test('source Ctrl+Tab goes to default tab widget; old focus restored when top removed',()=>{
 const wm=manager(),a=node(),b=node(),events=[];wm.AddWidget(a);wm.AddWidget(b);wm.SetFocus(a);wm.mDefaultTab=b;
 a.KeyChar=k=>events.push(['a',k]);b.KeyChar=k=>events.push(['b',k]);
 wm.KeyDown(17);wm.KeyChar('\t');wm.KeyChar('A');wm.KeyUp(17);wm.KeyChar('\t');
 assert.deepEqual(events,[['b','\t'],['a','A'],['a','\t']]);
});
test('actual pause transition preserves held latch until resume, no repeated pause side effect',()=>{
 const m=make();m.pointerDown(400,200);assert.equal(m.hold.feed,true);
 m.setPaused(true);assert.equal(m.hold.feed,true);assert.equal(m.nativePointer.actual,1);m.setPaused(true);assert.equal(m.hold.feed,true);
 m.tick();assert.equal(m.hold.feed,true);m.setPaused(false);assert.equal(m.hold,null);assert.equal(m.nativePointer.actual,1);
 m.pointerUp();assert.equal(m.nativePointer.actual,0);
 const old=make(true);old.pointerDown(400,200);old.setPaused(true);assert.equal(old.hold,null);
});
test('actual game pause menu blocks underlying Board input while advancing base and menu widget clocks',()=>{
 const {m,b,game,wm}=ui();m.feedDelay=36;
 const fish=m.breeders[0],beforeFish=[fish.x,fish.y,fish.hunger],tick=m.tickCount,base=m.nativeSoundTick,slot=m.nativeMenu[0],hatch=slot.hatch,wu=slot.widgetUpdates;
 game.showTankMenu();assert.equal(wm.mBaseModalWidget,game.modal);assert.equal(m.paused,true);assert.equal(wm.mFocusWidget,null);
 for(let i=0;i<12;i++)game.UpdateFrame();
 assert.equal(m.tickCount,tick);assert.equal(m.nativeSoundTick,base+12);assert.equal(m.feedDelay,24);
 assert.equal(slot.hatch,hatch);assert.equal(slot.widgetUpdates,wu+12);assert.deepEqual([fish.x,fish.y,fish.hunger],beforeFish);
 assert.equal(game.modal.mUpdateCnt,12);assert.equal(b.mUpdateCnt,12);
 click(wm,320,220);assert.equal(game.modal,null);assert.equal(wm.mBaseModalWidget,null);assert.equal(wm.mFocusWidget,b);assert.equal(m.paused,false);
 game.UpdateFrame();assert.equal(m.tickCount,tick+1);
});
test('actual pause menu opens Options, returns to pause menu, then resumes',()=>{
 const {m,b,game,wm}=ui();game.showTankMenu();click(wm,320,365);
 assert.equal(game.modal.constructor.name,'OptionsDialog');assert.equal(wm.mPreModalInfoList.length,1);assert.equal(m.paused,true);
 click(wm,320,365);assert.equal(game.modal.constructor.name,'TankMenu');assert.equal(wm.mBaseModalWidget,game.modal);assert.equal(m.paused,true);
 click(wm,320,220);assert.equal(m.paused,false);assert.equal(game.modal,null);assert.equal(wm.mPreModalInfoList.length,0);assert.equal(wm.mFocusWidget,b);
});
test('actual generic notice pauses active Board and resumes only its own pause',()=>{
 const {m,b,game,wm}=ui();let done=0;
 game.notice('Test','Notice',()=>done++);assert.equal(m.paused,true);assert.equal(wm.mBaseModalWidget,game.modal);
 click(wm,310,330);assert.equal(done,1);assert.equal(m.paused,false);assert.equal(wm.mFocusWidget,b);
 m.setPaused(true);game.notice('Test','Already paused');click(wm,310,330);assert.equal(m.paused,true);
});
test('actual tooltip is removed by modal hover restriction and no stale widget survives',()=>{
 const {m,b,game,wm}=ui();const slot=b.slots.get(1);wm.MouseMove(slot.mX+10,13);
 assert.ok(b.mWidgets.some(w=>w instanceof NativeTooltip));game.showTankMenu();
 assert.equal(b.mWidgets.some(w=>w instanceof NativeTooltip),false);assert.equal(wm.mBaseModalWidget,game.modal);assert.equal(m.paused,true);
});
test('actual modal release of captured fish keeps physical buttons until actual up',()=>{
 const {m,b,game,wm}=ui();m.breeders[0].x=200;m.breeders[0].y=200;
 wm.MouseDown(220,220,1);assert.equal(m.nativeHasCapturedReceiver,true);assert.equal(m.hold.feed,true);
 game.showTankMenu();assert.equal(m.nativeHasCapturedReceiver,false);assert.equal(wm.mNativeCapture.captured,null);assert.equal(wm.mNativeCapture.actual,1);assert.equal(m.nativePointer.actual,1);assert.equal(m.hold,null);
 wm.MouseUp(220,220,1);game.UpdateFrame();assert.equal(m.nativePointer.actual,0);
});
test('actual paused Bilaterus parts base clocks and message timer',()=>{
 const m=make();m.spawnNativeInvader('bilaterus',120,100);const parts=nativeBilParts(m.aliens[0]);assert.ok(parts.length>0);
 const ticks=parts.map(x=>x.widgetTicks);m.messageTicks=150;m.setPaused(true);for(let i=0;i<8;i++)m.tick();
 assert.deepEqual(parts.map(x=>x.widgetTicks),ticks.map(x=>x+8));assert.equal(m.messageTicks,150);
});
test('modal mode snapshot retains game state, drops transient input/modal context, old mode remains isolated',()=>{
 const m=make();m.pointerDown(400,200);const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(captureRun(r),s);assert.equal(r.nativeModalEnabled,true);assert.equal(r.hold,null);assert.equal(r.nativeHasCapturedReceiver,false);
 const {m:old,game,wm}=ui(true);assert.equal(old.nativeModalEnabled,false);assert.equal(wm.mNativeModal,false);game.showTankMenu();assert.equal(wm.mBaseModalWidget,null);assert.equal(old.paused,true);
});
test('actual screen switch disables new flags path and clears modal focus state',()=>{
 const {game,wm}=ui();game.showTankMenu();const modal=game.modal,screen=node();game.setScreen(screen);
 assert.equal(game.modal,null);assert.equal(modal.mParent,null);
 assert.equal(wm.mNativeModal,false);assert.equal(wm.mNativeCapture,null);assert.equal(wm.mBaseModalWidget,null);assert.equal(wm.mFocusWidget,null);assert.equal(wm.mNativeLiveOrder,false);
});
