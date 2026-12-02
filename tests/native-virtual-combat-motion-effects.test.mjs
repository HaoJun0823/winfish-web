import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Image} from 'poplib-web';
import {newProfile,VirtualTankModel,validateVirtualTank,spawnVirtualAlien,saveProfile,loadProfile,exportBackup,importBackup} from '../dist/index.js';
import {advanceFollower,newFollower,newLeader,leaderCel,advanceLeaderAnimation} from '../dist/gameplay/VirtualBilaterusMotion.js';
import {tickVirtualCombat,tickStanleyBall,validateVirtualCombat} from '../dist/gameplay/VirtualCombat.js';
import {combatEffects,debrisPose,burstPose,spawnEscapeFlash,spawnVirtualDeath,interceptBallPosition} from '../dist/gameplay/VirtualCombatEffects.js';
import {drawVirtualCombatEffects} from '../dist/screens/VirtualCombatEffectsDrawing.js';
import {activeEffects} from '../dist/gameplay/ClassicEffects.js';
import {drawVirtualAlien} from '../dist/screens/VirtualAlienDrawing.js';
const now=()=>new Date(2026,0,15,12).getTime();
function fixture(kind='sylv'){
 const p={...newProfile('MotionBattle'),shells:900000,finishedGame:true,cyraxWins:1,unlockedPets:Array.from({length:24},(_,i)=>i),bonusItemId:6};
 const sounds=[],m=new VirtualTankModel(p,()=>{},()=>.5,now,s=>sounds.push(s)),d=m.data;
 d.attractor=true;d.attractorOn=true;
 const a=d.combat.alien=spawnVirtualAlien(kind,1);a.x=220;a.y=180;a.age=200;a.vx=0;a.vy=0;
 const h={random:()=>.5,sound:s=>sounds.push(s),reward:()=>{},changed:()=>{}};
 return {p,m,d,a,h,sounds};
}
function backup(p){
 const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
 const a=store(),b=store();saveProfile(p,a);const raw=exportBackup(p.name,a);
 importBackup(JSON.stringify(raw),b);assert.deepEqual(exportBackup(p.name,b),raw);return loadProfile(p.name,b);
}
const ball=(x=270,y=230)=>({x,y,vx:1,vy:-1,age:0,variant:2,spin:0});
test('Bilaterus followers sample predecessor velocity on the first and every twelfth tick, then accelerate by .02',()=>{
 const f=newFollower(0,0),p={x:200,y:180},q={x:240,y:180,vx:1,vy:1};
 advanceFollower(p,f,q,40);
 assert.deepEqual(f,{vx:.02,vy:.02,targetVX:1,targetVY:1,sample:0});
 assert.ok(Math.abs(p.x-200.025)<1e-9);
 q.vx=-1;q.vy=-1;
 for(let i=0;i<11;i++)advanceFollower(p,f,q,40);
 assert.equal(f.sample,11);assert.equal(f.targetVX,1);
 const before=f.vx;advanceFollower(p,f,q,40);
 assert.equal(f.sample,0);assert.equal(f.targetVX,-1);assert.ok(Math.abs(f.vx-before+.02)<1e-9);
});
test('Follower constraints are rectangular rather than radial, and boundary integration cannot create invalid positions',()=>{
 const p={x:400,y:300},q={x:200,y:150,vx:0,vy:0},f=newFollower(0,0);
 advanceFollower(p,f,q,30);assert.deepEqual(p,{x:230,y:170});
 p.x=550;p.y=390;f.vx=4;f.vy=4;advanceFollower(p,f,{x:540,y:370,vx:4,vy:4},40);
 assert.deepEqual(p,{x:540,y:370});
});
test('Six segment motion records and passive head survive native save/restore and reverse together on a head change',()=>{
 const {m,d,a,p,h}=fixture('bilaterus');
 for(let i=0;i<80;i++)tickVirtualCombat(d,h,[]);
 const b=a.body;assert.equal(b.followers.length,6);assert.ok(b.tailMotion);assert.ok(b.leader);
 const tail=b.bones[5],follower=b.followers[5];b.switchTicks=999;
 const other=b.passive.health;tickVirtualCombat(d,h,[]);
 assert.equal(a.head,1);assert.equal(a.health,other);assert.equal(b.bones[0],tail);assert.equal(b.followers[0],follower);
 const restored=new VirtualTankModel(backup(p),()=>{},()=>.5,now);
 assert.deepEqual(restored.data.combat,d.combat);
 for(let i=0;i<75;i++){m.tick();restored.tick();}
 assert.deepEqual(restored.data.combat,d.combat);
});
test('Bilaterus leader selects the two native turn rows and remembers direction at zero velocity',()=>{
 const l=newLeader(1),a={x:200,y:180,vx:-1,vy:0};
 advanceLeaderAnimation(a,l);assert.equal(l.turn,19);
 assert.deepEqual(leaderCel(l,0),{row:4,frame:0,mirror:true});
 assert.deepEqual(leaderCel(l,1),{row:1,frame:0,mirror:true});
 a.vx=0;for(let i=0;i<19;i++)advanceLeaderAnimation(a,l);
 assert.equal(l.turn,0);assert.equal(l.right,false);assert.equal(leaderCel(l,0).row,5);
});
test('Legacy Bilaterus point-only checkpoints migrate lazily; new motion fields validate strictly',()=>{
 const {p,d,a,h}=fixture('bilaterus');
 assert.equal(a.body.followers,undefined);
 assert.deepEqual(validateVirtualCombat(d.combat),d.combat);
 tickVirtualCombat(d,h,[]);
 for(const change of [b=>b.followers.pop(),b=>b.followers[0].sample=13,b=>b.followers[1].targetVY=Infinity,b=>b.leader.turn=21,b=>b.leader.right=1]){
  const v=structuredClone(d);change(v.combat.alien.body);assert.throws(()=>validateVirtualTank(v,p));
 }
});
test('A Stanley hit reverses velocity, switches to slower gravity motion, rotates, and cannot hit twice',()=>{
 const {d,a,h}=fixture();const b=d.combat.stanleyBall=ball();
 const hp=a.health;tickStanleyBall(d,h);
 assert.equal(a.health,hp-15);assert.equal(b.bounced,true);assert.ok(b.vx<0&&b.vy>0);assert.equal(b.spin,1);
 const vy=b.vy,y=b.y;tickStanleyBall(d,h);assert.ok(Math.abs(b.vy-vy-.2)<1e-9);assert.ok(Math.abs(b.y-y-b.vy/1.5)<1e-9);
 assert.equal(a.health,hp-15);
 for(let i=0;i<200&&d.combat.stanleyBall;i++)tickStanleyBall(d,h);
 assert.equal(d.combat.stanleyBall,undefined);assert.equal(a.health,hp-15);
});
test('A fatal Stanley hit leaves a serializable ball in an otherwise empty encounter, even when the attractor is off',()=>{
 const {m,d,a,p}=fixture();a.health=10;d.combat.stanleyBall=ball();
 m.tick();assert.equal(d.combat.alien,null);assert.equal(d.combat.wins,1);assert.ok(d.combat.stanleyBall?.bounced);
 m.setAttractor(false);const copy=new VirtualTankModel(backup(p),()=>{},()=>.5,now);
 assert.deepEqual(copy.data.combat,d.combat);
 for(let i=0;i<200&&d.combat.stanleyBall;i++){m.tick();copy.tick();assert.deepEqual(copy.data.combat,d.combat);}
 assert.equal(d.combat.stanleyBall,undefined);
});
test('Healing Psychosquid rebounds a ball without taking damage; invalid orphan homing balls are rejected',()=>{
 const {d,a,h}=fixture('psychosquid');a.healing=true;d.combat.stanleyBall=ball();
 const hp=a.health;tickStanleyBall(d,h);assert.equal(a.health,hp);assert.ok(d.combat.stanleyBall.bounced);
 const bad=structuredClone(d.combat);bad.alien=null;delete bad.stanleyBall.bounced;
 assert.throws(()=>validateVirtualCombat(bad));
 bad.stanleyBall.bounced=true;bad.stanleyBall.spin=20;assert.throws(()=>validateVirtualCombat(bad));
});
test('Interception projection advances by up to fifty pixels toward the missile without overshooting its center',()=>{
 const t={x:100,y:200,age:0,duration:10,variant:0};
 assert.deepEqual(interceptBallPosition(t,300,200),{x:150,y:200});
 t.age=5;assert.deepEqual(interceptBallPosition(t,300,200),{x:250,y:200});
 t.age=9;assert.deepEqual(interceptBallPosition(t,300,200),{x:300,y:200});
 assert.deepEqual(interceptBallPosition(t,100,200),{x:100,y:200});
});
test('Bilaterus emits only its first dead head, then six bones and the remaining head on final defeat',()=>{
 const {m,d,a}=fixture('bilaterus');a.health=1;a.body.passive.x=380;a.body.passive.y=180;
 m.shoot(a.x+40,a.y+40);assert.equal(a.heads,1);assert.equal(d.combat.wins,0);
 let e=combatEffects(m,d.tick);assert.equal(e.debris.length,1);assert.equal(e.debris[0].row,4);assert.equal(e.bursts.length,0);
 assert.equal(activeEffects(m,d.tick).deaths.length,0);
 a.health=1;a.hit=0;m.shoot(a.x+40,a.y+40);
 e=combatEffects(m,d.tick);assert.equal(d.combat.alien,null);assert.equal(d.combat.wins,1);
 assert.equal(e.debris.length,8);assert.equal(e.debris.filter(p=>p.row===6).length,6);assert.equal(e.debris.at(-7).row,1);
 assert.ok(e.bursts.length>=8&&e.bursts.length<=12);
 assert.ok(e.bubbles.length>=4&&e.bubbles.length<=6);
});
test('Gus has native paired explosion and smoke bursts but no generic falling corpse; ordinary aliens keep their corpse',()=>{
 const owner={},a=spawnVirtualAlien('gus',1);spawnVirtualDeath(owner,100,a);
 const e=combatEffects(owner,100);
 assert.ok(e.bursts.filter(b=>b.kind<6).length>=8&&e.bursts.filter(b=>b.kind<6).length<=12);
 assert.ok(e.bursts.filter(b=>b.kind>=6).length>=4&&e.bursts.filter(b=>b.kind>=6).length<=6);
 assert.equal(activeEffects(owner,100).deaths.length,0);
 spawnVirtualDeath(owner,100,spawnVirtualAlien('sylv',1));assert.equal(activeEffects(owner,100).deaths.length,1);
 assert.equal(combatEffects(owner,142).bursts.length,0);
});
test('Timeout removal flashes both Bilaterus heads without rewarding victory, and all effects expire',()=>{
 const {m,d,a,sounds}=fixture('bilaterus');a.age=4320;a.body.passive.x=380;a.body.passive.y=180;
 m.tick();assert.equal(d.combat.alien,null);assert.equal(d.combat.escaped,1);assert.equal(d.combat.wins,0);
 assert.equal(d.shells.length,0);const e=combatEffects(m,d.tick);
 assert.equal(e.flashes.length,3);assert.equal(e.debris.length,0);assert.ok(sounds.includes('SFX'));
 assert.equal(combatEffects(m,d.tick+15).flashes.length,0);
});
test('Native special effects and turning head draw bounded atlas cells and restore graphics state',()=>{
 const sizes={LASERS:[800,480,10,6],BILATERUS:[800,640,10,8],EXPLOSION:[800,80,10,1],EXPLOSIONSMALL:[600,60,10,1],EXPLOSIONTINY:[400,40,10,1],SMOKESMALL:[1200,60,20,1],SMOKETINY:[800,40,20,1]};
 const images=new Map(),res={GetImageThrow(id){if(!images.has(id)){const [w,h,c,r]=sizes[id.slice(6)],im=new Image(w,h);im.mNumCols=c;im.mNumRows=r;images.set(id,im);}return images.get(id);}};
 const owner={},a=spawnVirtualAlien('bilaterus',1);a.age=200;a.heads=1;a.body.passive=null;
 a.body.leader={...newLeader(1),turn:12};spawnVirtualDeath(owner,100,a);spawnEscapeFlash(owner,100,a);
 const pose=new Graphics(640,480);drawVirtualAlien(pose,res,a,false);
 assert.equal(pose.commands.at(-1).src.mY,320);
 for(let t=100;t<=145;t++){
  const g=new Graphics(640,480);drawVirtualCombatEffects(g,res,owner,t);
  for(const c of g.commands.filter(c=>c.kind==='image'))assert.ok(c.src.mX>=0&&c.src.mY>=0&&c.src.mX+c.src.mWidth<=c.image.mWidth&&c.src.mY+c.src.mHeight<=c.image.mHeight);
  assert.equal(g.GetDrawMode(),Graphics.DRAWMODE_NORMAL);assert.equal(g.GetColorizeImages(),false);
 }
 assert.equal(combatEffects(owner,300).debris.length,0);
});
