// SPDX-License-Identifier: AGPL-3.0-only
// Invoke the actual compiled Web helpers and Food.tick, not copied rules.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const repo=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(repo,'dist',f)).href);
const {advanceClassicGroundPose,advanceClassicHungerPose,fadeClassicHungerAfterMeal,classicBreederRow}=await load('gameplay/ClassicFishPose.js');
const {Food,Fish}=await load('gameplay/Tank1Model.js');
const {drawClassicGroundFish}=await load('screens/ClassicEffectDrawing.js');
const {Graphics,Image}=await import(pathToFileURL(resolve(repo,'node_modules/poplib-web/dist/index.js')).href);
const atlas=new Image(800,400),resources={GetImageThrow:()=>atlas};
for(const line of readFileSync(0,'utf8').trim().split(/\r?\n/)){
 const [id,kind,...raw]=line.split(' '),a=raw.map(Number),r=[Number(id)];
 if(kind==='penta'||kind==='grubber'){
  const [vx,swim,frame,eat,hungry]=a,f={vx,swim,frame,eat};
  advanceClassicGroundPose(f,kind==='grubber');
  const graphics=new Graphics(640,480);
  drawClassicGroundFish(graphics,resources,{...f,x:0,y:0,hungryVisible:!!hungry,hungerFade:0},kind==='grubber');
  if(graphics.commands.length!==1)throw Error('Unexpected ground pose command count');
  const row=graphics.commands[0].src.mY/80;
  r.push(f.swim,f.frame,f.eat,row);
 }else if(kind==='hunger'||kind==='meal'){
  const [hunger,hungerFade,shown,extra]=a,f=new Fish(0,0,()=>0);
  Object.assign(f,{hunger,hungerFade,hungerWasVisible:!!shown});
  const visible=()=>f.hungryVisible;
  if(kind==='hunger'){advanceClassicHungerPose(f,!!extra);if(extra)f.hunger--;}
  else{const was=visible();f.hunger=extra;fadeClassicHungerAfterMeal(f,was);}
  r.push(f.hunger,f.hungerFade,+f.hungerWasVisible,+visible());
 }else if(kind==='breeder-row'){
  r.push(classicBreederRow(a[0],a[1],a[2],!!a[3]));
 }else if(kind==='food'){
  const [x,y,delay,frameDelay,type,age,fade,snot,pick,rise]=a;
  const f=new Food(x,y,delay,frameDelay,type);
  Object.assign(f,{age,fade,snot:!!snot,pickedUp:!!pick,bounced:!!rise,bounceRise:!!rise});
  const event=f.tick();
  r.push(f.x,f.y,f.delay,f.fade,+f.removed,+f.bounceRise,f.frame,+(event==='potion-explosion'),+(f.snot&&f.pickedUp&&f.removed));
 }else throw Error('Unknown vector family '+kind);
 console.log(JSON.stringify(r));
}
