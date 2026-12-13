// SPDX-License-Identifier: AGPL-3.0-only
// Diagnostic opening of the archived Tank4 player, with selectable aim policies.
// Stops at the original initial starvation boundary. Not a native oracle.
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {feedingPolicies,diagnosticFeedingPoint} from './bonus-adventure-replay.mjs';
const trunc=Math.trunc;
export function nativeWidgetFoodPlacement(x,y,fish){
 // Board::MouseDown versus Fish/Breeder::MouseDown: incoming board
 // coordinates and local widget coordinates are integer. The fish's
 // world position remains double and is converted at DropFood.
 x=trunc(x);y=trunc(y);
 if(!fish)return {x:x-10,y:y-10,delay:0,allowed:x>30&&x<587&&y>60&&y<400};
 const lx=x-trunc(fish.x),ly=y-trunc(fish.y),wx=lx+fish.x,wy=ly+fish.y;
 return {x:trunc(wx),y:trunc(wy-10),delay:lx>=10&&lx<=70&&ly>=10&&ly<=70?trunc((70-ly)/2):0,allowed:wx>30&&wx<587&&wy>60&&wy<400};
}
// Single-breeder pre-invasion projection; not a general WidgetManager hit test.
export function singleBreederFoodPlacement(x,y,breeder){
 const wx=trunc(x),wy=trunc(y),fx=trunc(breeder.x),fy=trunc(breeder.y);
 const hit=wx>=fx&&wx<fx+80&&wy>=fy&&wy<fy+80;
 return {widget:hit?'breeder':'board',...nativeWidgetFoodPlacement(x,y,hit?breeder:undefined)};
}
function rng(seed=2026){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
export async function traceFirstMeal(directory,limit=408,{seed=2026,feedingPolicy='legacy'}={}){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Expected a uint32 seed');
 if(!Number.isInteger(limit)||limit<0||limit>10000)throw Error('Expected a tick limit in 0..10000');
 if(!Object.hasOwn(feedingPolicies,feedingPolicy))throw Error('Unknown feeding policy');
 const {Tank1Model}=await import(pathToFileURL(resolve(directory,'dist/index.js')).href);
 const m=new Tank1Model(rng(seed),3,[3,13,16],4);
 const rows=[],drops=[];
 let firstMealTick=null;
 for(let i=0;i<=limit;i++){
  const a=m.breeders[0];
  rows.push({i,tick:m.tickCount,money:m.money,foodLimit:m.foodLimit,food:m.food.map(p=>({x:p.x,y:p.y,delay:p.delay,age:p.age,removed:p.removed})),breeders:m.breeders.map(f=>({x:f.x,y:f.y,vx:f.vx,vy:f.vy,hunger:f.hunger,eat:f.eat,bought:f.bought,timesFed:f.timesFed,size:f.size})),fish:m.fish.length,aliens:m.aliens.map(a=>a.constructor.name)});
  if(firstMealTick===null&&a?.timesFed)firstMealTick=m.tickCount;
  if(i===limit||!a||m.paused||m.won||m.alien||m.missiles.length)break;
  // Only the pre-invasion, pre-breeding prefix is reproduced. Stop
  // rather than pretending this simplified player handles later play.
  m.drainEvents();
  if(m.fish.length||m.breeders.length!==1||m.breederUnlocked||m.oscarUnlocked)break;
  if(m.food.length<m.foodLimit&&a.hunger<feedingPolicies[feedingPolicy].threshold){
   const {x,y}=diagnosticFeedingPoint(a,feedingPolicy);
   const {widget,...reference}=singleBreederFoodPlacement(x,y,a);
   const actual=m.dropFood(x,y);
   if(actual){const p=m.food.at(-1);drops.push({tick:m.tickCount,click:{x,y},nativeReference:reference,referenceWidget:widget,actual:{x:p.x,y:p.y,delay:p.delay}});}
  }
  m.tick();
 }
 return {firstMealTick,lastTick:m.tickCount,survivingBreeders:m.breeders.length,drops,rows};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),dirs=[];
 let seed=2026,feedingPolicy='legacy';
 for(let i=0;i<args.length;i++){
  if(args[i]==='--seed')seed=Number(args[++i]);
  else if(args[i]==='--feeding-policy')feedingPolicy=args[++i];
  else if(args[i].startsWith('--'))throw Error('Unknown argument '+args[i]);
  else dirs.push(args[i]);
 }
 if(!dirs.length)dirs.push(fileURLToPath(new URL('..',import.meta.url)));
 const runs=[];for(const dir of dirs)runs.push({directory:resolve(dir),...await traceFirstMeal(dir,408,{seed,feedingPolicy})});
 console.log(JSON.stringify({schema:1,seed,feedingPolicy,runs},null,2));
}
