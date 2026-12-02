// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {snapshotDigest} from './campaign-random-trace.mjs';
export const feedingPolicies=Object.freeze({
 legacy:{dx:25,dy:18,threshold:490},
 above:{dx:30,dy:-5,threshold:490},
 forward:{dx:30,dy:-20,threshold:490},
 earlyAbove:{dx:30,dy:-5,threshold:560}
});
export function diagnosticFeedingPoint(f,policy='legacy'){
 if(!Object.hasOwn(feedingPolicies,policy))throw Error('Unknown feeding policy');
 const p=feedingPolicies[policy];
 return {x:Math.max(31,Math.min(586,f.x+p.dx)),y:Math.max(61,Math.min(399,f.y+p.dy))};
}
// Keep stable entity identity even when dead fish are removed from arrays.
// This trace is diagnostic-only and never mutates model objects.
export function makeFeedingObserver(m){
 const fishIds=new Map(),foodIds=new Map(),events=[];
 const id=(map,obj)=>{if(!map.has(obj))map.set(obj,map.size+1);return map.get(obj);};
 const fish=f=>({id:id(fishIds,f),x:f.x,y:f.y,hunger:f.hunger,fed:f.timesFed,size:f.size,dead:f.dead,vx:f.vx,vy:f.vy});
 const food=p=>({id:id(foodIds,p),x:p.x,y:p.y,delay:p.delay,fade:p.fade,age:p.age});
 const start=m.fish.map(fish);
 let beforeFish=[],beforeFood=[],drops=0,meals=0,expired=0,deaths=0;
 return {
  drop(target,x,y,added){
   for(const p of added){drops++;events.push({kind:'drop',tick:m.tickCount,target:fish(target),click:{x,y},food:food(p)});}
  },
  before(){beforeFish=m.fish.map(f=>[f,fish(f)]);beforeFood=m.food.map(p=>[p,food(p)]);},
  after(){
   const eaten=[];
   for(const [f,prev] of beforeFish){
    if(f.timesFed>prev.fed){meals+=f.timesFed-prev.fed;eaten.push(prev.id);events.push({kind:'meal',tick:m.tickCount,before:prev,after:fish(f)});}
    if(!prev.dead&&(f.dead||!m.fish.includes(f))){deaths++;events.push({kind:'death',tick:m.tickCount,before:prev,after:fish(f)});}
   }
   for(const [p,prev] of beforeFood)if(p.removed||!m.food.includes(p)){
    // For this simple pellet-only scenario, record possible association
    // with meals rather than claiming a precise food-to-fish identity.
    if(!eaten.length)expired++;
    events.push({kind:'food-removed',tick:m.tickCount,before:prev,possibleEaters:eaten});
   }
  },
  result(){return {start,drops,meals,removedWithoutMeal:expired,deaths,events};}
 };
}
// Caller supplies classes from the currently tested compiled revision.
export function playPostgameEntry({game,manager,renderer,Board,PetsScreen,PrestoDialog,captureRun,click,mark,beforeStart=()=>{},diagnostic=false,feedingPolicy='legacy',observeFeeding=false}){
 if(!diagnostic&&(feedingPolicy!=='legacy'||observeFeeding))throw Error('Alternate feeding is diagnostic only');
 if(!Object.hasOwn(feedingPolicies,feedingPolicy))throw Error('Unknown feeding policy');
 const policy=feedingPolicies[feedingPolicy];
 const wm=game.mWidgetManager;
 mark?.('bonus.selector-entry');
 click(465,80);game.Step(28);
 assert.ok(wm.mWidgets[0] instanceof PetsScreen);
 assert.equal(game.profile.tank,1);assert.equal(game.profile.level,1);assert.ok(game.profile.finishedGame);
 // Niko, Vert, Presto. Same coordinates and tick boundaries as the
 // historical resource audit, including the actual Presto dialog.
 click(70,163);click(164,163);click(564,412);
 beforeStart();
 mark?.('bonus.before-board');
 click(318,264);game.Step(28);
 const secondBoard=wm.mWidgets[0];assert.ok(secondBoard instanceof Board);
 const m=secondBoard.model;assert.ok(m.bonusAdventure&&m.presto&&m.vert);
 assert.ok(renderer.commands.some(c=>c.kind==='image'&&c.image===manager.GetImage('IMAGE_PRESTO')));
 mark?.('bonus.board-created',{snapshot:snapshotDigest(captureRun(m)),fish:m.fish.map(f=>({x:f.x,y:f.y,hunger:f.hunger,vx:f.vx,vy:f.vy}))});
 game.RightClick(m.presto.x+40,m.presto.y+40);game.Step(28);
 assert.ok(wm.mWidgets.at(-1) instanceof PrestoDialog);
 click(35,445);game.Step(28);
 assert.equal(m.prestoId,6);assert.equal(m.petCopies('vert').length,2);
 assert.equal(wm.mWidgets.length,1);
 mark?.('bonus.after-morph',{snapshot:snapshotDigest(captureRun(m))});
 const observer=observeFeeding?makeFeedingObserver(m):null;
 let secondDrops=0;
 for(let i=0;i<30000&&!m.won;i++){
  if(m.paused){
   mark?.('bonus.outcome',{outcome:'gameover-or-pause',ticks:m.tickCount,drops:secondDrops,fish:m.fish.length,money:m.money});
   if(diagnostic)return {m,secondDrops,outcome:'gameover-or-pause',feeding:observer?.result()};
  }
  assert.ok(!m.paused,'Bonus Adventure 1-1 game over');
  for(const c of [...m.coins])if(!c.collected&&!c.removed)click(c.x+36,c.y+36);
  const f=m.fish.filter(f=>f.hunger<policy.threshold).sort((a,b)=>a.hunger-b.hunger)[0];
  if(f&&m.food.length<m.foodLimit){
   const count=m.food.length,prior=observer?[...m.food]:null,{x,y}=diagnosticFeedingPoint(f,feedingPolicy);
   click(x,y);
   if(m.food.length>count)secondDrops++;
   if(observer)observer.drop(f,x,y,m.food.filter(p=>!prior.includes(p)));
  }
  if(m.eggUnlocked&&m.money>=m.eggPrice+10)click(465,32);
  observer?.before();game.Step(28);observer?.after();
  if(i%600===599&&!m.won&&!m.paused)mark?.('bonus.progress',{ticks:m.tickCount,fish:m.fish.length,money:m.money,drops:secondDrops});
 }
 const outcome=m.won?'win':'timeout';
 mark?.('bonus.outcome',{outcome,ticks:m.tickCount,drops:secondDrops,fish:m.fish.length,money:m.money});
 if(!diagnostic)assert.ok(m.won&&secondDrops);
 return {m,secondDrops,outcome,feeding:observer?.result()};
}
