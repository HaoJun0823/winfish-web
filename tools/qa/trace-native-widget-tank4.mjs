// SPDX-License-Identifier: AGPL-3.0-only
import {makeNativeRuntimeRandom,makeNativeWidgetRandom} from '../../dist/gameplay/NativeRandom.js';
import {Tank1Model,Food} from '../../dist/gameplay/Tank1Model.js';
import {captureRun} from '../../dist/gameplay/RunSnapshot.js';
const results=[];
for(const order of ['rtl','ltr'])for(const scenario of ['normal-first-tick','breeder-birth','prego-birth'])for(const mode of ['runtime','widget']){
 const seed=2026,r=(mode==='runtime'?makeNativeRuntimeRandom:makeNativeWidgetRandom)(seed,seed,order);
 const m=new Tank1Model(r,3,[3,13,16],4);
 if(scenario==='breeder-birth'){const b=m.breeders[0];b.size=1;b.hunger=800;b.birthTicks=99;b.birthInterval=100;}
 if(scenario==='prego-birth')m.prego.birthTicks=m.prego.birthInterval-1;
 const updates=[],draws=[];
 for(const stream of ['seed','global'])r.native[stream].trace=d=>draws.push({stream,...d});
 const bind=(name)=>{const fn=m[name];m[name]=function(obj,...args){
  updates.push({name,entity:obj.constructor.name,age:obj.age,drawIndex:draws.length});
  return fn.call(this,obj,...args);
 };};
 for(const n of ['updateFish','tickBoardFood','tickBlip','tickPrego','tickBoardCoin','tickBoardAlien','tickBoardMissile'])bind(n);
 const amp=m.amp.tick;m.amp.tick=function(...args){updates.push({name:'tickAmp',entity:'Amp',age:this.age,drawIndex:draws.length});return amp.apply(this,args);};
 const before=captureRun(m);m.tick();const after=captureRun(m);
 results.push({scenario,mode,order,seed,before:{seed:before.rng.seed.index,global:before.rng.global.index},
  updates,draws,after:{seed:after.rng.seed.index,global:after.rng.global.index,
   fish:m.fish.map(f=>({age:f.age,x:f.x,y:f.y,hunger:f.hunger})),breeders:m.breeders.map(f=>({age:f.age,x:f.x,y:f.y,hunger:f.hunger}))}});
}
console.log(JSON.stringify({scope:'Actual Web model, scripted QA birth conditions; not a full native runtime trace',results},null,2));
