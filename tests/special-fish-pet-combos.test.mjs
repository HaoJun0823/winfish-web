// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,VirtualTankModel,VirtualTankScreen,virtualFishPrice,validateVirtualTank,saveProfile,loadProfile,exportBackup,importBackup,
 Nimbus,Food,makeRunRandom,EXTRA,setClassicExtras,FishSongLibrary,parseFishSong} from '../dist/index.js';
import {drawZombieFish} from '../dist/screens/ClassicExtrasDrawing.js';
import {Graphics,Image} from 'poplib-web';
const now=()=>new Date(2026,0,15,12).getTime();
const fixture=(pets=[],audio)=>{const p={...newProfile('ComboQA'),shells:200000,tank:5,level:2,finishedGame:true,unlockedPets:Array.from({length:24},(_,i)=>i),bonusItemId:6};
 const m=new VirtualTankModel(p,()=>{},undefined,now,()=>{},audio);assert.ok(m.setPets(pets));return {p,m};};
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
function restore(p){
 const a=storage(),b=storage();saveProfile(p,a);const backup=exportBackup(p.name,a);importBackup(JSON.stringify(backup),b);
 assert.deepEqual(exportBackup(p.name,b),backup);return loadProfile(p.name,b);
}
const ticks=(m,n)=>{for(let i=0;i<n;i++)m.tick();};
test('Zorf auto-feeding bypasses manual pellet quota, but not total 32-food safety cap',()=>{
 const {p,m}=fixture([4,20]);m.purchase(0,'Hungry');m.data.fish[0].hunger=100;
 for(let i=0;i<m.foodLimit;i++)assert.ok(m.dropFood(40+i*20,100));
 assert.equal(m.dropFood(500,100),false);
 const before=p.shells;m.data.petTimers[4]=64;m.tick();
 const pellet=m.data.food.at(-1);
 assert.equal(m.data.food.length,6);assert.ok(Math.abs(pellet.spitVX)===3);
 assert.equal(p.shells,before);assert.equal(m.petRuntime(4).spit,10);
 m.data.food=Array.from({length:32},(_,i)=>({x:100+i,y:100,diet:'pellet',age:0}));
 m.data.petRuntime[4].spit=0;m.data.petTimers[4]=64;m.tick();
 assert.equal(m.data.food.length,32);assert.equal(m.petRuntime(4).spit,0);
});
test('Zorf spits in current facing direction; projectile motion resumes identically and is bounded',()=>{
 const {p,m}=fixture([4,19,20]);assert.ok(m.morphPresto(4));assert.ok(m.purchase(0,'Nemo'));
 m.data.fish[0].hunger=100; m.tick();
 for(const [slot,right] of [[4,false],[19,true]]){
  Object.assign(m.petRuntime(slot),{x:right?400:100,y:150,right});m.data.petTimers[slot]=64;
 }
 m.tick();assert.deepEqual(m.data.food.map(f=>f.spitVX),[-3,3]);
 const copy=new VirtualTankModel(restore(p),()=>{},undefined,now);
 const x=m.data.food.map(f=>f.x);m.tick();copy.tick();
 assert.ok(m.data.food[0].x<x[0]&&m.data.food[1].x>x[1]);
 assert.deepEqual(copy.data,m.data);
 for(const n of [4,-4,NaN,'3',null]){
  const bad=structuredClone(m.data);bad.food[0].spitVX=n;
  assert.throws(()=>validateVirtualTank(bad,p),/Invalid Virtual Tank checkpoint/);
 }
 const bad=structuredClone(m.data);bad.food[0].diet='guppy';assert.throws(()=>validateVirtualTank(bad,p));
 ticks(m,180);ticks(copy,180);assert.deepEqual(copy.data,m.data);
});
test('Zorf and Presto respect independent Brinkley four-check cadence without hungry fish',()=>{
 const {m}=fixture([4,19,20]);assert.ok(m.morphPresto(4));
 for(let i=1;i<=4;i++){
  m.data.petTimers[4]=64;m.data.petTimers[19]=i===1?0:64;
  m.tick();assert.equal(m.petRuntime(4).zorfDrops,i);assert.equal(m.petRuntime(19).zorfDrops,i-1);
  assert.equal(m.data.food.length,i===4?1:0);
 }
 m.data.petTimers[19]=64;m.tick();assert.equal(m.petRuntime(19).zorfDrops,4);
 assert.equal(m.data.food.length,2);
});
test('Nimbus never redirects a Nostradamus reward already picked up in Adventure',()=>{
 const p=new Nimbus(200,320);p.vx=0;
 const reward=new Food(220,340,0,3);reward.snot=true;reward.pickedUp=true;
 const normal=new Food(220,340,0,3);const before=[reward.x,reward.y];
 p.tick([], [reward,normal],false,false,()=>0);
 assert.deepEqual([reward.x,reward.y],before);assert.equal(reward.bounced,false);assert.equal(normal.bounced,true);
});
test('Virtual Nimbus respects active starcatchers, bomb/pearl ownership and pickup flight; raises ordinary shells without paying',()=>{
 const {p,m}=fixture([15]);m.data.offers[5]={kind:'fish',species:'penta',color:'normal',tint:0xffffff,price:virtualFishPrice('penta','normal')};
 assert.ok(m.purchase(5,'Stars'));m.tick();Object.assign(m.petRuntime(15),{x:200,y:320,right:true});
 const star={x:240,y:360,value:3,age:10,bottom:0},bomb={x:240,y:360,value:5,age:0,bottom:0,bomb:true},c={x:240,y:360,value:2,age:10,bottom:0};
 m.data.shells.push(star,bomb,c);const balance=p.shells;
 m.tick();assert.ok(c.rising);assert.equal(c.value,2);assert.equal(c.age,11);assert.equal(star.rising,undefined);assert.equal(bomb.rising,undefined);assert.equal(p.shells,balance);
 m.setFishShown(0,false);m.tick();assert.ok(star.rising);assert.equal(p.shells,balance);
 assert.ok(m.collect(c.x,c.y));ticks(m,50);assert.equal(p.shells,balance+2);
});
test('Zombie effect retains special invisibility instead of making invisible fish opaque',()=>{
 const owner={};setClassicExtras(owner,EXTRA.zombie);
 const image=new Image(800,400),res={GetImageThrow:()=>image};
 const f={x:100,y:120,size:1,mirror:true,hungryVisible:false,alpha:0};
 let g=new Graphics(640,480);assert.ok(drawZombieFish(g,res,owner,'guppy',f));assert.equal(g.commands.length,0);
 g=new Graphics(640,480);assert.ok(drawZombieFish(g,res,owner,'guppy',{...f,alpha:85}));
 assert.equal(g.commands.length,1);assert.equal(g.commands[0].color.GetAlpha(),85);assert.equal(g.GetColorizeImages(),false);
});
test('Clicking a singing fish stops its current song, persists cleared cursor and does not create food',()=>{
 const stops=[],audio={library:new FishSongLibrary([parseFishSong('c4 w','song.txt')]),note(){},stop:id=>stops.push(id)};
 const {p,m}=fixture([],audio);assert.ok(m.purchase(0,'1SingingFish'));
 const f=m.data.fish[0];m.feedFish(f);assert.ok(f.songFile);
 assert.equal(m.tapSingingFish(0,0),false);assert.ok(f.songFile);
 assert.equal(m.tapSingingFish(f.x+40,f.y+40),true);assert.deepEqual(stops,[f.id]);
 assert.equal(f.songTicks,0);assert.equal(f.songFile,undefined);assert.equal(f.songElapsed,undefined);assert.equal(m.data.food.length,0);
 assert.equal(m.tapSingingFish(f.x+40,f.y+40),false);
 assert.equal(restore(p).virtualTank.fish[0].songTicks,0);
});
