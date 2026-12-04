// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {NativeMTRand,makeNativeRunRandom} from '../../dist/gameplay/NativeRandom.js';
import {nativeTank4Prelude} from '../../dist/gameplay/NativeTank4Start.js';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
const hex=r=>Buffer.from(r.nativeBytes()).toString('hex');
const speeds=[2,2.5,3,Math.fround(3.2),Math.fround(2.3),Math.fround(2.8)];
for(const c of JSON.parse(readFileSync(process.argv[2],'utf8'))){
 if(c.mode===0){
  const a=new NativeMTRand(c.seed),values=[];
  for(let i=0;i<c.n;i++)values.push(i%4===1?a.pick(1+i%997):i%4===2?a.nextFloat((i%37-18)*.125):a.next());
  console.log(JSON.stringify({values,bytes:hex(a)}));
 }else{
  const order=c.rtl?'rtl':'ltr';
  const ref=makeNativeRunRandom(c.seed,c.globalSeed,order);
  const start=nativeTank4Prelude(ref.native,c.pets);
  const actual=makeNativeRunRandom(c.seed,c.globalSeed,order);
  const model=new Tank1Model(actual,c.pets.includes(17)?4:3,c.pets,4);
  const b=model.breeders[0];
  // Verify the actual adapter consumes the same prefix as the projection.
  assert.equal(b.x,start.x);assert.equal(b.y,start.y);
  for(const p of start.pets){
   const a=model[p.id===3?'prego':p.id===13?'blip':p.id===16?'amp':'gash'];
   assert.deepEqual([a.x,a.y,a.speedMod,a.prev,a.vx],[p.x,p.y,p.speedMod,p.prev,p.vx]);
  }
  for(const n of [2,3,200,2,10,400])ref.native.seed.pick(n);
  const shadow=ref.native.seed.pick(5)+410;
  assert.deepEqual(actual.snapshotState(),ref.snapshotState());
  const {seed,global}=actual.native;
  const row={lighting:start.lighting,bubbles:start.bubbles.map(p=>[p.type,p.x,p.y,speeds[p.speed]]),
    pets:start.pets.map(p=>[p.id,p.x,p.y,p.speedMod,p.prev,p.vx,p.state,p.shadowY]),
    breeder:[b.x,b.y,b.vx,b.vy,b.prevVX,b.speedMod,b.hunger,b.foodNeeded,b.state,b.birthInterval,b.foodAte],
    shadow,seedBytes:hex(seed),globalBytes:hex(global),tail:[]};
  for(let i=0;i<20;i++)row.tail.push(seed.next(),global.next());
  console.log(JSON.stringify(row));
 }
}
