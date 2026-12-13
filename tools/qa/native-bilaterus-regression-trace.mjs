// SPDX-License-Identifier: AGPL-3.0-only
// Read-only diagnostic of the regressed 4-4 legacy seed101 (LTR).
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,openSync,writeSync,closeSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runLevelMatrix} from '../compare-level-matrix.mjs';
import {breederCases} from '../compare-breeder-feeding.mjs';
const root=resolve(process.argv[2]??'.'),out=resolve(process.argv[3]);
mkdirSync(out,{recursive:true});
const tmp=mkdtempSync(join(tmpdir(),'winfish-bilaterus-diag-'));
const barrel=pathToFileURL(join(root,'dist','index.js')).href;
const results={};
try{
 for(const [mode,factory] of [['ground','makeNativeGroundRandom'],['bilaterus','makeNativeBilaterusRandom']]){
  const dir=join(tmp,mode);mkdirSync(join(dir,'dist'),{recursive:true});
  writeFileSync(join(dir,'package.json'),'{"type":"module"}');
  writeFileSync(join(dir,'dist/index.js'),`export * from ${JSON.stringify(barrel)};import {${factory}} from ${JSON.stringify(barrel)};export const makeRunRandom=s=>${factory}(s,s,'ltr');`);
  const fd=openSync(join(out,mode+'.jsonl'),'w');
  try{
   results[mode]=await runLevelMatrix(dir,[breederCases.find(c=>c.id==='4-4-ground')],[101],{
    feedingPolicy:'legacy',observe:({model})=>{
     let draws=[],global=[];
     model.random.native.seed.trace=d=>draws.push(d.raw);model.random.native.global.trace=d=>global.push(d.raw);
     return {after:m=>{
      // Projection only; not a complete canonical run snapshot.
      const fish=m.livestock.map(f=>[f.constructor.name,f.x,f.y,f.vx,f.vy,f.hunger,f.size]);
      const aliens=m.aliens.map(a=>[a.constructor.name,a.balrog,a.x,a.y,a.vx,a.vy,a.health,a.spawn,a.hitFlash,a.frame,a.healing??null,a.switchTicks??null,a.transition??null,a.active?{head:[a.active.kind,a.active.x,a.active.y,a.active.vx,a.active.vy,a.active.health,a.active.hitFlash,a.active.frame],tail:a.passive?[a.passive.kind,a.passive.x,a.passive.y,a.passive.vx,a.passive.vy,a.passive.health,a.passive.frame]:null,bones:a.bones.map(q=>[q.x,q.y])}:null]);
      const row={tick:m.tickCount,money:m.money,eggs:m.eggPieces,alienTimer:m.alienTimer,nextInvader:m.nextInvader,waves:m.nativeInvasion.waves,fish,aliens,food:m.food.map(f=>[f.x,f.y,f.delay,f.type]),coins:m.coins.map(c=>[c.kind,c.x,c.y,c.collected]),missiles:m.missiles.map(q=>[q.constructor.name,q.x,q.y,q.vx,q.vy,q.age,q.shield,q.frame,q.reflected??null]),draws,global};
      writeSync(fd,JSON.stringify(row)+'\n');draws=[];global=[];
     }};
    }
   });
  }finally{closeSync(fd);}
 }
 writeFileSync(join(out,'results.json'),JSON.stringify(results,null,2));
}finally{rmSync(tmp,{recursive:true,force:true});}
