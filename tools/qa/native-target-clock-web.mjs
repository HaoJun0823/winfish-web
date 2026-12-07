// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Graphics,Image} from 'poplib-web';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeHeldDrawRandom} from '../../dist/gameplay/NativeRandom.js';
import {drawNativeProjectile} from '../../dist/gameplay/NativeProjectileDraw.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeCommandResources} from './native-command-resources.mjs';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8'));
const command=(q,x=0,y=0)=>[q.image.mFilePath.replace(/^IMAGE_/,''),q.src.mX,q.src.mY,q.src.mWidth,q.src.mHeight,q.dest.mX-x,q.dest.mY-y,q.dest.mWidth,q.dest.mHeight,+q.mirror,q.mode,q.color.mRed,q.color.mGreen,q.color.mBlue,q.color.mAlpha];
for(const [id,c] of cases.clock.entries()){
 const m=new Tank1Model(makeNativeHeldDrawRandom(101,101),4,[],4);
 let f=m.breeders[0];
 if(c.kind===0){f=m.spawnOrdinaryGuppy(180,200);m.fish.push(f);}
 if(c.kind===2){f=m.createNativeOscar(180,200);m.oscars.push(f);}
 if(c.kind===3){f=m.createNativeUltra(180,200);m.ultras.push(f);}
 Object.assign(f,{x:180,y:200,hunger:1300,bought:0,turn:0,eat:0,growth:0,vx:1,prevVX:1});
 if(c.initial)f.nativeCrosshairTimer=c.initial;
 m.alienTimer=10000;
 let commands=[];
 const host=makePhysicalHost(m,{resources:makeCommandResources(),renderer:{width:640,height:480,render(q){commands=q;}}});
 for(const r of c.rows){
  let accepted=-1;
  const action=()=>{
   if(r.op===1||r.op===2){assert.equal(m.nativeTargetPhase(f),undefined);m.spawnNativeMissile(400,250,f,r.op===2);}
   else if(r.op===3){assert.equal(m.missiles.length,1);m.removeNativeMissile(m.missiles[0]);}
   else if(r.op===4||r.op===5){assert.equal(m.missiles.length,1);m.missiles[0].shield=r.op===4?1:0;accepted=+m.nativeInputWorld().missiles()[0].shot(440,290).accepted;}
   else if(r.op===6){m.spawnNativeBilFragment(400,250,3);}
  };
  m.setPaused(!!r.pause);
  m.nativeBoardClock.updateTick++;
  if(!r.post)action();
  m.updateFish(f);
  if(r.post)action();
  const paint=[];
  for(let d=0;d<r.draws;d++){
   host.game.DrawFrame();
   paint.push(commands.filter(q=>q.kind==='image'&&q.image.mFilePath==='IMAGE_CROSSHAIR').map(q=>command(q,Math.trunc(f.x),Math.trunc(f.y))));
  }
  console.log(JSON.stringify({case:id,step:r.step,timer:f.nativeCrosshairTimer??0,attached:+(m.nativeTargetPhase(f)!==undefined),reflected:+!!m.missiles[0]?.reflected,accepted,paint}));
  m.drainEvents();host.events.splice(0);
 }
 host.close();
}
const shapes={MISSILE:[1280,80,1,1],ENERGYBALL:[480,80,6,1],BILATERUS:[800,640,10,8]},images={};
for(const [name,[w,h,cols,rows]] of Object.entries(shapes)){
 const im=new Image(w,h);im.mNumCols=cols;im.mNumRows=rows;im.mFilePath=name;images['IMAGE_'+name]=im;
}
const res={GetImageThrow:id=>{assert.ok(images[id],id);return images[id];}};
for(const [id,c] of cases.projectiles.entries()){
 const g=new Graphics(640,480);
 drawNativeProjectile(g,res,['missile','energy','bone','head1','head2'][c.kind],c.x,c.y,c.frame,!!c.reflected,c.cycle);
 console.log(JSON.stringify({case:id,commands:g.commands.map(q=>command(q))}));
}
