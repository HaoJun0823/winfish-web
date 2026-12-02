// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {snapshotDigest} from './campaign-random-trace.mjs';
// Caller supplies classes from the currently tested compiled revision.
export function playPostgameEntry({game,manager,renderer,Board,PetsScreen,PrestoDialog,captureRun,click,mark,beforeStart=()=>{},diagnostic=false}){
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
 let secondDrops=0;
 for(let i=0;i<30000&&!m.won;i++){
  if(m.paused){
   mark?.('bonus.outcome',{outcome:'gameover-or-pause',ticks:m.tickCount,drops:secondDrops,fish:m.fish.length,money:m.money});
   if(diagnostic)return {m,secondDrops,outcome:'gameover-or-pause'};
  }
  assert.ok(!m.paused,'Bonus Adventure 1-1 game over');
  for(const c of [...m.coins])if(!c.collected&&!c.removed)click(c.x+36,c.y+36);
  const f=m.fish.filter(f=>f.hunger<490).sort((a,b)=>a.hunger-b.hunger)[0];
  if(f&&m.food.length<m.foodLimit){const count=m.food.length;click(Math.max(31,Math.min(586,f.x+25)),Math.max(61,Math.min(399,f.y+18)));if(m.food.length>count)secondDrops++;}
  if(m.eggUnlocked&&m.money>=m.eggPrice+10)click(465,32);
  game.Step(28);
  if(i%600===599&&!m.won&&!m.paused)mark?.('bonus.progress',{ticks:m.tickCount,fish:m.fish.length,money:m.money,drops:secondDrops});
 }
 const outcome=m.won?'win':'timeout';
 mark?.('bonus.outcome',{outcome,ticks:m.tickCount,drops:secondDrops,fish:m.fish.length,money:m.money});
 if(!diagnostic)assert.ok(m.won&&secondDrops);
 return {m,secondDrops,outcome};
}
