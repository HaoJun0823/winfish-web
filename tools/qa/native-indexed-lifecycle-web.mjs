// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {NativeDDImageResource} from 'poplib-web';
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
const raw=d=>d?Array.from({length:d.length/4},(_,i)=>((d[i*4+3]<<24)|(d[i*4]<<16)|(d[i*4+1]<<8)|d[i*4+2])>>>0):null;
const arr=d=>d?Array.from(d):null;
for(const [id,c] of cases.entries()){
 const format=['rgb565','rgb555','xrgb8888'][c.fmt],data=new Uint8ClampedArray(c.W*c.H*4);
 for(let i=0;i<c.bits.length;i++){const q=c.bits[i];data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
 const im=new NativeDDImageResource({width:c.W,height:c.H,data},format,{firstPixelTrans:!!c.first,wantSurface:!!c.want,purgeBits:!!c.purge,
  forced:c.forced<0?undefined:{hasTrans:!!(c.forced&1),hasAlpha:!!(c.forced&2)},pitchPadding:3,initialWord:c.fmt===2?0x5aa55aa5:0x5aa5});
 const steps=[];
 let externalCreates=0,externalReleases=0;
 for(const op of [-1,...c.ops]){
  let result=-1;
  switch(op){
   case 0:result=+im.generateDDSurface();break;
   case 1:im.purgeBits();break;
   case 2:result=+(im.tryGetBits()!==null);break;
   case 3:im.deleteDDSurface();break;
   case 4:im.deleteNativeData();break;
   case 5:im.deleteSoftwareBuffers();break;
   case 6:im.deleteExtraBuffers();break;
   case 7:im.reinit();break;
   case 8:im.setVideoMemory(true);break;
   case 9:im.setVideoMemory(false);break;
   case 10:result=+im.lockSurface();break;
   case 11:im.unlockSurface();result=1;break;
   case 12:im.lockedSurface().data[0]=c.fmt===2?0x12345678:0x6bcd;break;
   case 13:im.rehupFirstPixelTrans();break;
   case 14:im.nativeWords(format);break;
   case 15:im.rlAlpha();break;
   case 16:im.rlAdditive(format);break;
   case 17:{const p=im.getPixels();for(let i=0;i<p.data.length;i+=4)p.data.set([171,205,239,255],i);im.replacePixels(p);break;}
   case 18:im.commit();break;
   case 19:im.failNextCreate();break;
   case 20:im.failNextLock();break;
   case 21:im.setNoLock(true);break;
   case 22:im.setNoLock(false);break;
   case 23:im.deleteAllNonSurfaceData();break;
   case 24:{const pitch=c.W+3,data=c.fmt===2?new Uint32Array(pitch*c.H):new Uint16Array(pitch*c.H);data.fill(c.fmt===2?0x5aa55aa5:0x5aa5);
    im.attachSurface({width:c.W,height:c.H,pitch,format,data});
    // The actual native external owner creates and drops one COM ref.
    // The Web attach accepts a copied CPU snapshot instead.
    externalCreates++;externalReleases++;break;}
   case 25:case 26:case 27:case 28:im.loadResource(!!((op-25)&1),!!((op-25)&2));break;
   case 29:result=+im.palletize();break;
   case 30:case 31:case 32:case 33:im.loadResource(!!((op-30)&1),!!((op-30)&2),true);break;
  }
  const q=im.snapshot(),s=q.state,k=q.counts;
  steps.push({op,result,state:[+s.dirty,+s.flags.hasTrans,+s.flags.hasAlpha,+s.hasBits,+(s.nativeFormat!==null),+s.alpha,+s.additive,+s.purgeRequested,+s.surface,+s.wantSurface,+s.videoMemory,+s.firstPixelTrans,+s.noLock,+s.surfaceSet,s.lockCount,+s.wantPal,+s.indexed],key:s.colorKey,
   counts:[k.creates+externalCreates,k.locks,k.unlocks,k.releases+externalReleases,k.keys,k.remove3D],raw:raw(q.raw),native:arr(q.native),alpha:arr(q.alpha),additive:arr(q.additive),surface:arr(q.surfaceWords),indices:arr(q.indices),colors:arr(q.colors)});
 }
 im.dispose();console.log(JSON.stringify({case:id,steps}));
}
