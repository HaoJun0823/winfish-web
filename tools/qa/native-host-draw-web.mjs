// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeHeldDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeCommandResources} from './native-command-resources.mjs';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8'));
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeHeldDrawRandom(101,101),4,c.blip?[13]:[],4);
 m.tickCount=c.tick;m.nativeBoardClock.updateTick=c.base;m.alienTimer=c.timer;
 m.nextInvader={4:'gus',8:'bilaterus',10:'psycho-balrog',11:'destructor-ulysees'}[c.expect];
 Object.assign(m,{alienSpawnX:120,alienSpawnY:110,alienSpawnX2:360,alienSpawnY2:155});
 m.nativeInvasion.sonarAt=-1000;
 m.spawnNativeInvader('bilaterus',200,210);
 const a=m.aliens[0],h=a.passive;a.spawn=c.spawn;h.kind=c.kind;h.x=200+c.delta;h.y=210;h.native.ix=h.x;h.native.iy=h.y;h.native.left=!!c.left;h.hitFlash=c.flash;
 a.active.kind=1-c.kind;a.active.x=480;a.active.y=100;a.active.native.ix=480;a.active.native.iy=100;
 for(const [i,b] of a.bones.entries()){b.x=200+i*20;b.y=300;b.native.ix=b.x;b.native.iy=b.y;}
 // Keep the rest of Board.Draw real, including Graphics and child slots.
 let commands=[];const res=makeCommandResources();
 const host=makePhysicalHost(m,{resources:res,renderer:{width:640,height:480,render(c){commands=c;}}});
 m.setPaused(!!c.pause);
 if(!c.draw)host.board.mWidgetFlagsMod.mRemoveFlags=4;
 m.drainEvents();host.events.splice(0);
 for(let step=0;step<4;step++){
  commands=[];m.nativeBoardClock.updateTick=c.base+(step===3?3:0);
  host.game.DrawFrame();
  const paint=[];
  for(const q of commands)if(q.kind==='image'){
   if(q.image.mFilePath==='IMAGE_CROSSHAIR')paint.push([0,q.dest.mX,q.dest.mY,q.src.mX/80,0,0,0,0,0,q.mode,255]);
   if(q.image.mFilePath==='IMAGE_BILATERUS'&&q.dest.mY>=210&&q.dest.mY<250){
    paint.push([1,q.dest.mX-h.native.ix,q.dest.mY-h.native.iy,q.src.mX,q.src.mY,q.dest.mWidth,q.dest.mHeight,q.src.mWidth,q.src.mHeight,q.mode,q.color.mAlpha+(q.mirror?1000:0)]);
   }
  }
  const sonar=host.events.splice(0).filter(e=>e.kind==='sound'&&e.name==='SONAR').length;
  console.log(JSON.stringify({case:id,step,y:[m.alienSpawnY,m.alienSpawnY2],sonar,sonarAt:m.nativeInvasion.sonarAt,left:+h.native.left,paint}));
 }
 host.close();
}
