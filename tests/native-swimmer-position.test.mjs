// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {Sylv,Fish,Ultra,Tank1Model,makeRunRandom,captureRun,restoreRun} from '../dist/index.js';
import {integrateSwimmerPosition,correctSwimmerPosition,swimmerContact} from '../dist/gameplay/AlienMotion.js';
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const actor=(strong=true,balrog=false)=>Object.assign(new Sylv(160,120,1,strong,balrog),{spawn:0,age:200,vx:2,vy:.8,prev:1,swim:0});
test('Native float integration publishes the widget before the after-Move correction',()=>{
 const a=actor();
 a.tick([]);assert.deepEqual([a.x,a.y,a.frame,a.swim],[161,120,0,1]);
 close(a.worldX,160.9375);close(a.worldY,120.375);
 a.tick([]);assert.deepEqual([a.x,a.y,a.frame,a.swim],[162,120,1,2]);
 close(a.worldX,161.875);close(a.worldY,120.75);
 for(let i=2;i<6;i++)a.tick([]);
 close(a.worldX,165.625);close(a.worldY,122.25);assert.equal(a.swim,6);
 a.tick([]);assert.deepEqual([a.x,a.y,a.frame,a.swim],[166,122,3,7]);
 close(a.worldX,167.8125);close(a.worldY,123.125);
});
test('All 51 high-speed swim ticks agree with an independent source-order trajectory for weak/strong Sylv and Balrog',()=>{
 for(const a of [actor(false),actor(true),actor(false,true)]){
  let xd=160,yd=120;
  for(let i=1;i<=51;i++){
   xd+=2/a.speedMod;yd+=.8/a.speedMod;
   const x=Math.trunc(xd),y=Math.trunc(yd);
   const correction=i<=6?-.25:i<=10?.75:i<=50?.5:0;
   xd+=2/a.speedMod*correction;yd+=.8/a.speedMod*correction;
   a.tick([]);assert.equal(a.x,x);assert.equal(a.y,y);close(a.worldX,xd);close(a.worldY,yd);
   assert.equal(a.swim,i%51);
  }
 }
});
test('Position clamps before Move, not after: retain native bounded overshoot and truncate negative coordinates toward zero',()=>{
 const p={x:490,y:290,worldX:493,worldY:292};
 integrateSwimmerPosition(p,4,4,1.6);assert.deepEqual([p.x,p.y],[492,292]);
 correctSwimmerPosition(p,4,4,1.6,1.5);close(p.worldX,493.75);close(p.worldY,293.75);
 integrateSwimmerPosition(p,-2,-2,1.6);assert.deepEqual([p.x,p.y],[488,288]);
 const left={x:-10,y:85};integrateSwimmerPosition(left,-2,0,1.6);assert.equal(left.x,-11);close(left.worldX,-11.25);
});
test('Spawn push is determined before pursuit; hidden ticks preserve health flash, and first visible movement starts on tick seven',()=>{
 const a=new Sylv(200,150,1,true);a.hitFlash=10;a.vx=2;
 for(let i=0;i<6;i++){a.tick([]);assert.equal(a.x,200);assert.equal(a.hitFlash,10);assert.equal(a.worldX,undefined);}
 a.tick([]);assert.equal(a.spawn,8);assert.equal(a.x,204);assert.equal(a.hitFlash,9);
 close(a.worldX,203.9375);
});
test('Native contact tests the old displayed position before integrating, with strict boundaries and large-fish collision dimensions',()=>{
 const a=Object.assign(actor(),{x:160,y:120,vx:4,vy:0});
 const f=new Fish(245,160,()=>0);
 assert.equal(swimmerContact(a,f),false);assert.equal(a.tick([f]),undefined);
 assert.equal(swimmerContact(a,f),true);assert.equal(a.tick([f]),f);
 assert.equal(swimmerContact({x:160,y:120},{x:230,y:120,halfSize:80}),false);
 assert.equal(swimmerContact({x:160,y:120},{x:229,y:204,halfSize:80}),true);
});
test('Ultra is ranked by its actual center but pursued at the original 40-pixel chase offset',()=>{
 const a=Object.assign(actor(),{x:200,y:150,vx:0,vy:0});
 const f=new Ultra(170,120,()=>0);
 // Ultra center lies left/up of the alien center; both axes must turn.
 a.tick([f]);close(a.vx,-.1);close(a.vy,-.1);
 // More discriminating target: actual center is right/down, but the
 // source's fixed +40 steering point is still left/up.
 const b=Object.assign(actor(),{x:200,y:150,vx:0,vy:0});
 const u=new Ultra(230,180,()=>0);
 b.tick([u]);close(b.vx,-.1);close(b.vy,-.1);
});
test('Laser tests the floating world hit box and applies strict original edges',()=>{
 const a=Object.assign(actor(),{x:160,y:120,worldX:160.75,worldY:120.25});
 assert.equal(a.shot(160.5,200),false);
 assert.equal(a.shot(240,120.25),false);
 assert.equal(a.shot(240,200),true);assert.equal(a.health,54);
});
test('Save and restore preserve both position spaces and reject partial or implausible positions',()=>{
 const m=new Tank1Model(makeRunRandom(2026),5,[],3);
 const a=actor();m.aliens=[a];for(let i=0;i<17;i++)a.tick([]);
 const snap=captureRun(m),copy=restoreRun(JSON.parse(JSON.stringify(snap)));
 assert.deepEqual(captureRun(copy),snap);
 for(let i=0;i<70;i++){a.tick([]);copy.aliens[0].tick([]);assert.deepEqual(captureRun(copy),captureRun(m));}
 for(const mutate of [s=>delete s.worldY,s=>{s.worldX=s.x+100;},s=>{s.worldY=500;},s=>{s.worldX=Infinity;}]){
  const bad=structuredClone(snap);mutate(bad.entities.find(e=>e.tag==='Sylv').state);
  assert.throws(()=>restoreRun(bad));
 }
 const old=structuredClone(snap),node=old.entities.find(e=>e.tag==='Sylv');delete node.state.worldX;delete node.state.worldY;
 const restored=restoreRun(old).aliens[0];assert.equal(restored.worldX,undefined);
 restored.tick([]);assert.ok(Number.isFinite(restored.worldX));assert.equal(restored.x,Math.trunc(restored.x));
});
