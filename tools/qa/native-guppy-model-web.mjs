// SPDX-License-Identifier: AGPL-3.0-only
// Exercise actual Tank1Model construction and updateFish against isolated
// native inputs. No Board.tick; outer world fixtures are fixed on purpose.
import {readFileSync} from 'node:fs';
import {Tank1Model,Food} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeGuppyRandom} from '../../dist/gameplay/NativeRandom.js';
import {Gus,Sylv} from '../../dist/gameplay/Level2Entities.js';
import {Bilaterus} from '../../dist/gameplay/Bilaterus.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),order=process.argv[3];
for(const [id,c] of cases.entries()){
 const m=new Tank1Model(makeNativeGuppyRandom(1,1,order),4,[],4),rng=makeNativeGuppyRandom(1,c.seed,order);
 m.random=rng;
 let draws=[],events=[];
 rng.native.global.trace=d=>draws.push(d.raw);
 const f=m.createOrdinaryGuppy(c.x,c.y);
 m.fish=[f];
 if(c.override)Object.assign(f,c.override);
 const food=c.food.map(q=>{const p=new Food(q.x,q.y,q.delay,3,q.type);p.pickedUp=!!q.pickedUp;return p;});
 m.food.push(...food);
 m.aliens=c.battle===1?[new Gus(100,100,1)]:c.battle===2?[new Bilaterus(100,100,1)]:c.battle===3?[new Sylv(100,100,1)]:[];
 m.nativeRuntime.bubbles=Array.from({length:c.cap},()=>({type:0,x:0,y:0,vy:2,shake:0}));
 // Log real callback invocations, keep actual model side effects.
 // Symbolic slurp event is before the separate Board audio RNG adapter.
 const sound=m.sound;
 m.sound=function(name,...args){if(name==='GROW')events.push([3,f.size,0,0],[4,0,0,0]);else if(name==='CROWNED')events.push([7,0,0,0]);return sound.call(this,name,...args);};
 const rs=m.runtimeSound;
 m.runtimeSound=function(kind,...args){if(kind==='slurp')events.push([1,0,0,0]);return rs.call(this,kind,...args);};
 const die=m.die;
 m.die=function(v){events.push([6,Math.trunc(v.x),Math.trunc(v.y),0]);return die.call(this,v);};
 const splice=m.food.splice;
 m.food.splice=function(i,n,...args){if(n===1)events.push([2,food.indexOf(this[i]),0,0]);return splice.call(this,i,n,...args);};
 const push=m.coins.push;
 m.coins.push=function(...coins){for(const c of coins)events.push([5,c.x,c.y,{silver:1,gold:2,star:3,diamond:4}[c.kind]]);return push.apply(this,coins);};
 const output=(tick,before)=>console.log(JSON.stringify({case:id,tick,state:[Math.trunc(f.x),Math.trunc(f.y),f.x,f.y,f.vx,f.vy,f.prevVX,f.speedMod,f.hunger,f.size,f.foodAte,f.foodNeeded,f.coinTicks,f.coinInterval,f.state,f.direction,f.specialTimer,f.stateTimer,f.nativeGuppyRate,f.swim,f.frame,f.turn,f.eat,f.growth,f.bought,f.age,f.speedyTimer,f.hungerFade,+f.hungerWasVisible,+f.dead],draws,events,foods:food.map(p=>+p.removed),bubbles:m.nativeRuntime.bubbles.slice(before).map(b=>[b.type,b.x,b.y,b.vy])}));
 output(0,c.cap);
 for(let tick=1;tick<=c.frames&&!f.dead;tick++){
  draws=[];events=[];m.tickCount=tick;m.paused=c.paused&&tick%11===0;const before=m.nativeRuntime.bubbles.length;
  m.updateFish(f);output(tick,before);
 }
}
