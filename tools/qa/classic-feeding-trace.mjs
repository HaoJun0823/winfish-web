// SPDX-License-Identifier: AGPL-3.0-only
// Load via node --import. Observe the actual, unmodified original test driver.
// This is a bounded Web trace, not a native Board oracle.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
const repo=process.env.WINFISH_TRACE_REPO,out=process.env.WINFISH_TRACE_OUT;
const limit=Number(process.env.WINFISH_TRACE_LIMIT??1200);
const motion=process.env.WINFISH_TRACE_MOTION==='1';
if(!repo||!out||!Number.isSafeInteger(limit)||limit<1||limit>10000)throw Error('Invalid trace environment');
const {Tank1Model}=await import(pathToFileURL(resolve(repo,'dist/gameplay/Tank1Model.js')).href);
const proto=Tank1Model.prototype;
const ids=new WeakMap();let nextId=1,model=null,last=null;
const rows=[],events=[];
function id(o){if(!ids.has(o))ids.set(o,nextId++);return ids.get(o);}
const fish=f=>({id:id(f),type:f.constructor.name,x:f.x,y:f.y,vx:f.vx,vy:f.vy,hunger:f.hunger,
 size:f.size,age:f.age,foodAte:f.foodAte,foodNeeded:f.foodNeeded,timesFed:f.timesFed,
 speedyTimer:f.speedyTimer,specialTimer:f.specialTimer,dead:f.dead,
 ...(motion?{state:f.state,stateTimer:f.stateTimer,direction:f.direction,speedMod:f.speedMod,bought:f.bought,prevVX:f.prevVX}: {})});
const pellet=p=>({id:id(p),x:p.x,y:p.y,ix:Math.trunc(p.x),iy:Math.trunc(p.y),
 delay:p.delay,age:p.age,fade:p.fade,type:p.type,snot:p.snot,removed:p.removed});
const alien=a=>({id:id(a),type:a.constructor.name,x:a.x,y:a.y,health:a.health,age:a.age,
 vx:a.vx,vy:a.vy,spawn:a.spawn,hitFlash:a.hitFlash});
function state(m){return {tick:m.tickCount,money:m.money,foodType:m.foodType,foodLimit:m.foodLimit,
 fish:m.fish.map(fish),breeders:m.breeders.map(fish),food:m.food.map(pellet),
 aliens:m.aliens.map(a=>a.constructor.name),paused:m.paused,won:m.won,
 ...(motion?{alienDetails:m.aliens.map(alien),pentas:m.pentas.map(fish),alienTimer:m.alienTimer}: {})};}
function wrap(name,fn){
 const original=proto[name];
 if(typeof original!=='function')throw Error('Missing trace method '+name);
 proto[name]=function(...args){return fn.call(this,original,args);};
}
wrap('dropFood',function(fn,args){
 const record=this.tickCount<limit,before=record?this.food.slice():[];
 const result=fn.apply(this,args);
 if(record)events.push({kind:'drop',tick:this.tickCount,args,result,
  added:this.food.filter(p=>!before.includes(p)).map(pellet)});
 return result;
});
wrap('ate',function(fn,args){
 const [f,p]=args,record=this.tickCount<=limit,before=record?{fish:fish(f),food:pellet(p)}:null;
 const result=fn.apply(this,args);
 if(record)events.push({kind:'meal',tick:this.tickCount,before,after:fish(f),removed:p.removed});
 return result;
});
wrap('die',function(fn,args){
 const [f]=args,record=this.tickCount<=limit,before=record?fish(f):null;
 const result=fn.apply(this,args);
 if(record)events.push({kind:'death',tick:this.tickCount,before});
 return result;
});
if(motion){
 wrap('rand',function(fn,args){
  const value=fn.apply(this,args);
  if(this.tickCount<=limit)events.push({kind:'bounded-rng',tick:this.tickCount,n:args[0],value});
  return value;
 });
 wrap('wander',function(fn,args){
  const [f]=args,record=this.tickCount<=limit&&(f.specialTimer>=39||f.state===123);
  const before=record?fish(f):null,result=fn.apply(this,args);
  if(record)events.push({kind:'wander',tick:this.tickCount,before,after:fish(f)});
  return result;
 });
 const {Gus}=await import(pathToFileURL(resolve(repo,'dist/gameplay/Level2Entities.js')).href);
 const original=Gus.prototype.tickWithFood;
 Gus.prototype.tickWithFood=function(...args){
  const record=model!==null&&model.tickCount<=limit,before=record?alien(this):null;
  const food=record?args[1].filter(p=>!p.removed):[];
  const result=original.apply(this,args);
  if(record&&(before.health!==this.health||result||food.some(p=>p.removed))){
   events.push({kind:'gus-contact',tick:model.tickCount,before,after:alien(this),
    removedFood:food.filter(p=>p.removed).map(pellet),victim:result?fish(result):null});
  }
  return result;
 };
}
wrap('tick',function(fn,args){
 if(model!==null&&model!==this)throw Error('Expected exactly one selected normal-action test model');
 model=this;const record=this.tickCount<limit,before=record?state(this):null;
 const result=fn.apply(this,args);
 if(record)rows.push({before,after:state(this)});
 last={tick:this.tickCount,won:this.won,paused:this.paused,fish:this.fish.length,breeders:this.breeders.length};
 return result;
});
process.on('exit',()=>{
 if(rows.length)writeFileSync(out,gzipSync(JSON.stringify({scope:'actual unchanged Web test, bounded trace',
  limit,tank:model.tank,level:model.level,rows,events,last})+'\n'),{flag:'wx'});
});
