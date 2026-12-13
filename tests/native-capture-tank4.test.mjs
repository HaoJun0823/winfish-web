// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Tank1Model} from '../dist/gameplay/Tank1Model.js';
import {makeNativeCaptureRandom,makeNativeVisibilityRandom} from '../dist/gameplay/NativeRandom.js';
import {captureRun,restoreRun} from '../dist/gameplay/RunSnapshot.js';
import {Board} from '../dist/gameplay/Board.js';
import {NativeTooltip} from '../dist/gameplay/NativeTooltip.js';
import {bindLocale} from '../dist/i18n/Localizer.js';
import {Widget,WidgetManager,AppBase,ResourceManager,Font,Image,Graphics} from 'poplib-web';
const make=(pets=[],old=false)=>new Tank1Model((old?makeNativeVisibilityRandom:makeNativeCaptureRandom)(101,101),4,pets,4);
const pos=(f,x,y)=>Object.assign(f,{x,y});
const birth=(m,x=200,y=200)=>{const f=m.spawnOrdinaryGuppy(x,y);m.fish.push(f);return f;};
const coin=(m,x=100,y=100)=>{const c=m.createBoardCoin(x,y,'diamond');m.coins.push(c);return c;};
const p=m=>m.capturePointer();
const battle=m=>{m.spawnNativeInvader('balrog',100,100);return m.aliens[0];};
const cash=(m,v)=>{m.money=v;m.nativeEconomy.label=String(v);};
test('real coin-forwarded laser is latched until active Board sees left released',()=>{
 const m=make();battle(m);const c=coin(m);m.weaponLevel=12;
 m.pointerDown(160,160);
 assert.equal(p(m).captured,c);assert.equal(c.collected,true);assert.equal(m.hold.laser,true);
 assert.deepEqual([m.nativeInput.lastLaserX,m.nativeInput.lastLaserY],[60,60]);
 m.pointerUp();assert.equal(p(m).actual,0);assert.equal(p(m).captured,null);assert.equal(m.hold.laser,true);
 const last=[m.nativeInput.lastLaserX,m.nativeInput.lastLaserY];
 m.tick();assert.equal(m.hold,null);assert.deepEqual([m.nativeInput.lastLaserX,m.nativeInput.lastLaserY],last);
});
test('ordinary Board and fish receiver MouseUp clear latches immediately',()=>{
 const m=make();pos(m.breeders[0],200,200);
 m.pointerDown(220,220);assert.equal(p(m).captured,m.breeders[0]);assert.ok(m.hold.feed);m.pointerUp();assert.equal(m.hold,null);
 m.food=[];m.pointerDown(400,200);assert.equal(p(m).captured,m);assert.ok(m.hold.feed);m.pointerUp();assert.equal(m.hold,null);
});
test('captured Board retains ownership on second button and uses new hit local coords',()=>{
 const m=make();pos(m.breeders[0],400,300);const c=coin(m,180,180);
 m.pointerDown(90,90);assert.equal(p(m).captured,m);assert.equal(m.hold.feed,true);
 m.drainEvents();m.pointerDown(200,200,-1);
 assert.equal(p(m).captured,m);assert.equal(p(m).actual,3);
 // Source Board receives the coin's local (20,20), not (200,200).
 assert.ok(!m.drainEvents().some(e=>e.name==='TAPGLASS'));assert.equal(c.collected,false);
 m.pointerUp(200,200,-1);assert.equal(p(m).actual,1);assert.equal(p(m).captured,m);assert.equal(m.hold,null);
 m.pointerUp(200,200,1);assert.equal(p(m).captured,null);
});
test('capture continues through pointer drag and visibility change',()=>{
 const m=make(),c=coin(m);battle(m);
 m.pointerDown(160,160);assert.equal(c.collected,true);m.pointerMove(430,220);
 assert.equal(p(m).captured,c);assert.notEqual(p(m).over,c);assert.deepEqual([m.hold.x,m.hold.y],[430,220]);
});
test('coin removal sends synthetic release without falsifying physical left state',()=>{
 const m=make(),c=coin(m);battle(m);m.weaponLevel=12;
 m.pointerDown(160,160);assert.ok(m.hold.laser);
 c.y=39;c.nativeMotion.iy=39;m.tickBoardCoin(c);
 assert.ok(c.removed);assert.equal(p(m).captured,null);assert.equal(p(m).buttons,0);assert.equal(p(m).actual,1);assert.ok(m.hold.laser);
 m.pointerMove(420,230);m.tickCount=10;m.updateHeldInput(); // previous tick 9: no shot
 m.tickCount=11;m.updateHeldInput();assert.deepEqual([m.nativeInput.lastLaserX,m.nativeInput.lastLaserY],[420,230]);
 m.pointerUp();m.updateHeldInput();assert.equal(m.hold,null);
});
test('fish removal releases capture and clears Board latch but physical left remains',()=>{
 const m=make(),f=birth(m);m.pointerDown(220,220);
 assert.equal(p(m).captured,f);assert.ok(m.hold.feed);
 m.nativeRemoveFish(f,true,false);assert.equal(p(m).captured,null);assert.equal(p(m).actual,1);assert.equal(m.hold,null);
 m.pointerUp();assert.equal(p(m).actual,0);
});
test('middle button may arm source latch but cannot sustain it without left',()=>{
 const m=make();m.pointerDown(400,200,3);assert.equal(p(m).actual,4);assert.equal(m.hold.feed,true);
 m.tick();assert.equal(m.hold,null);assert.equal(p(m).captured,m);m.pointerUp(400,200,3);assert.equal(p(m).actual,0);
});
test('no-hit captured second button fallback is defined; no phantom repeat after cancel',()=>{
 const m=make();m.pointerDown(400,200);m.pointerDown(-10,-10,-1);
 assert.equal(p(m).captured,m);assert.equal(p(m).actual,3);
 m.cancelPointer();assert.equal(p(m).actual,0);assert.equal(p(m).buttons,0);assert.equal(p(m).captured,null);assert.equal(m.hold,null);
});
test('checkpoint restores deterministic game state but not physical capture/held flags',()=>{
 const m=make();m.pointerDown(400,200);assert.ok(m.hold.feed);
 const s=captureRun(m),r=restoreRun(JSON.parse(JSON.stringify(s)));assert.deepEqual(captureRun(r),s);
 assert.equal(r.nativeCaptureEnabled,true);assert.equal(r.hold,null);assert.equal(p(r).captured,null);assert.equal(p(r).actual,0);
 m.pointerUp();for(let i=0;i<25;i++){m.tick();r.tick();assert.deepEqual(captureRun(r),captureRun(m));}
 const old=make([],true);assert.equal(old.nativeCaptureEnabled,false);old.pointerDown(400,200);old.pointerUp();assert.equal(old.hold,null);
});
function ui(locale='en'){
 const m=make([16]);m.revealBlip();cash(m,100000);
 const res=new ResourceManager(null),font=new Font();font.mHeight=12;font.mAscent=9;font.StringWidth=s=>s.length*6;
 for(const name of ['BLANK','OPTIONSBUTTON','OPTIONSBUTTOND','MENUBTNU','MENUBTNO','MENUBTND2'])res.loaded.set('Image:IMAGE_'+name,new Image(100,60));
 res.loaded.set('Font:FONT_TINYBOLD',font);bindLocale(res,locale);
 const events=[],b=new Board(res,e=>events.push(e),()=>{},undefined,4,[16],4,0,false,[],3,undefined,'adventure',m);
 const wm=new WidgetManager(640,480);wm.EnableNativeCapture(true);wm.AddWidget(b);
 return {m,b,wm,events,font};
}
const tips=b=>b.mWidgets.filter(x=>x instanceof NativeTooltip);
test('actual ShopButton shows one persistent tooltip, with source placement and font metrics',()=>{
 const {b,wm}=ui(),slot=b.slots.get(1);
 wm.MouseMove(slot.mX+10,13);const tip=tips(b)[0];
 assert.equal(tips(b).length,1);assert.equal(tip.text,'buy breeder');assert.equal(tip.mMouseVisible,false);
 assert.deepEqual([tip.mX,tip.mY,tip.mWidth,tip.mHeight],[slot.mX+15,63,76,24]);
 wm.MouseMove(10,300);assert.equal(tips(b).length,0);
 wm.MouseMove(slot.mX+10,13);assert.equal(tips(b)[0],tip);
});
test('actual tooltip drawing uses native color and border/text geometry',()=>{
 const {b,wm,font}=ui();wm.MouseMove(28,13);const tip=tips(b)[0],g=new Graphics(640,480),text=[];
 font.DrawString=(_g,x,y,t,c)=>text.push([x,y,t,c.mRed,c.mGreen,c.mBlue]);
 tip.Draw(g);assert.deepEqual(text,[[5,15,'buy breeder',0,0,0]]);
 assert.equal(g.commands.length,5);
 assert.equal(g.commands[0].kind,'rect');
 assert.deepEqual([g.commands[0].color.mRed,g.commands[0].color.mGreen,g.commands[0].color.mBlue],[255,255,200]);
});
test('actual menu press hides tooltip and does not re-open until leave/re-enter',()=>{
 const {m,b,wm}=ui(),slot=b.slots.get(1);wm.MouseMove(slot.mX+10,13);
 const tip=tips(b)[0],count=m.breeders.length;wm.MouseDown(slot.mX+10,13,1);
 assert.equal(m.breeders.length,count+1);assert.equal(tips(b).length,0);
 wm.MouseUp(slot.mX+10,13,1);assert.equal(tips(b).length,0);
 wm.MouseMove(10,300);wm.MouseMove(slot.mX+10,13);assert.equal(tips(b)[0],tip);
});
test('actual tooltip promotes to front each Update and is removed with owner',()=>{
 const {b,wm}=ui(),slot=b.slots.get(1);wm.MouseMove(slot.mX+10,13);
 const tip=tips(b)[0],extra=new Widget();extra.mMouseVisible=false;b.AddWidget(extra);
 assert.equal(b.mWidgets.at(-1),extra);tip.UpdateAll();assert.equal(b.mWidgets.at(-1),tip);
 b.RemoveWidget(slot);assert.equal(tip.mParent,null);assert.equal(tips(b).length,0);assert.notEqual(wm.mNativeCapture.over,slot);
});
test('actual MAX upgrade stops tooltip hit, no duplicate tooltip on refresh',()=>{
 const {m,b,wm}=ui(),slot=b.slots.get(2);m.foodType=1;b.syncSlots();
 wm.MouseMove(slot.mX+10,13);assert.equal(tips(b).length,1);
 wm.MouseDown(slot.mX+10,13,1);wm.MouseUp(slot.mX+10,13,1);
 assert.equal(m.foodType,2);assert.equal(slot.mMouseVisible,false);assert.equal(tips(b).length,0);
 wm.MouseMove(10,300);wm.MouseMove(slot.mX+10,13);assert.equal(tips(b).length,0);
});
test('actual seven tooltip labels use existing locale lookup and localized font width',()=>{
 for(const [lang,expected] of [['zh-CN','购买繁殖鱼'],['zh-TW','購買繁殖魚']]){
  const {b,wm}=ui(lang);wm.MouseMove(28,13);assert.equal(tips(b)[0].text,expected);
  assert.equal(tips(b)[0].mWidth,expected.length*6+10);
 }
});
test('actual Board and host manager coordinate captured coin release',()=>{
 const {m,b,wm}=ui();battle(m);const c=coin(m);m.weaponLevel=12;
 wm.MouseDown(160,160,1);assert.equal(wm.mNativeCapture.captured,b);assert.equal(p(m).captured,c);assert.ok(m.hold.laser);
 wm.MouseUp(160,160,1);assert.equal(wm.mNativeCapture.actual,0);assert.ok(m.hold.laser);
 b.Update();assert.equal(m.hold,null);
});
test('actual Board keeps global pointer but uses new shop-local second-down coordinates',()=>{
 const {m,b,wm}=ui();wm.MouseDown(400,200,1);assert.equal(p(m).captured,m);
 const slot=b.slots.get(1);m.drainEvents();wm.MouseDown(slot.mX+10,42,-1);
 assert.deepEqual([p(m).x,p(m).y],[slot.mX+10,42]);assert.equal(p(m).captured,m);
 assert.ok(!m.drainEvents().some(e=>e.name==='TAPGLASS'));
 wm.MouseUp(slot.mX+10,42,-1);assert.equal(m.hold,null);wm.MouseUp(slot.mX+10,42,1);
});
test('actual Board releases outer proxy after captured coin is removed during Update',()=>{
 const {m,b,wm}=ui();battle(m);const c=coin(m);m.weaponLevel=12;
 wm.MouseDown(160,160,1);assert.equal(p(m).captured,c);assert.equal(wm.mNativeCapture.captured,b);
 c.y=39;c.nativeMotion.iy=39;b.Update();
 assert.equal(c.removed,true);assert.equal(p(m).captured,null);assert.equal(wm.mNativeCapture.captured,null);
 assert.equal(wm.mNativeCapture.actual,1);assert.equal(wm.mNativeCapture.buttons,0);assert.equal(m.hold.laser,true);
 wm.MouseUp(160,160,1);b.Update();assert.equal(m.hold,null);
});
test('real PopLib manager disabled front blocks underlying; old mode unchanged',()=>{
 const wm=new WidgetManager(640,480),b=new Widget(),top=new Widget();
 b.Resize(0,0,640,480);top.Resize(100,100,80,80);top.mDisabled=true;wm.AddWidget(b);wm.AddWidget(top);
 assert.equal(wm.GetWidgetAt(120,120),b);wm.EnableNativeCapture(true);assert.equal(wm.GetWidgetAt(120,120),null);
 wm.EnableNativeCapture(false);assert.equal(wm.GetWidgetAt(120,120),b);
});
test('actual browser binding sees chord transitions in pointermove and cancels capture',()=>{
 const app=new AppBase({width:640,height:480,render(){}}),wm=app.mWidgetManager,events=[];
 const b=new class extends Widget{
  MouseDown(x,y,c){events.push(['down',x,y,c]);}
  MouseUp(x,y,c){events.push(['up',x,y,c]);}
 }();b.Resize(0,0,640,480);wm.AddWidget(b);wm.EnableNativeCapture(true);
 const handlers=new Map(),canvas={style:{},getBoundingClientRect:()=>({left:0,top:0,width:640,height:480}),setPointerCapture(){},
   addEventListener:(k,f)=>handlers.set(k,f),removeEventListener:k=>handlers.delete(k)};
 app.BindInput(canvas);
 const send=(k,buttons,button=0)=>handlers.get(k)({pointerId:1,buttons,button,clientX:110,clientY:120});
 send('pointerdown',1);send('pointermove',3,2);send('pointermove',1,2);send('pointerup',0);
 assert.deepEqual(events,[['down',110,120,1],['down',110,120,-1],['up',110,120,-1],['up',110,120,1]]);
 assert.equal(wm.mNativeCapture.actual,0);
 send('pointerdown',1);send('pointercancel',0);
 assert.equal(wm.mNativeCapture.actual,0);assert.equal(wm.mNativeCapture.captured,null);assert.deepEqual(events.at(-1),['up',110,120,1]);
 app.Shutdown();
});
