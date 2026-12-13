// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Color,Rect,Image,Graphics,NativeDDImageResource,NativeSoftwareSurface} from 'poplib-web';
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
const raw=d=>d?Array.from({length:d.length/4},(_,i)=>((d[i*4+3]<<24)|(d[i*4]<<16)|(d[i*4+1]<<8)|d[i*4+2])>>>0):null;
const arr=d=>d?Array.from(d):null;
for(const [id,c] of cases.entries()){
 const format=['rgb565','rgb555','xrgb8888'][c.fmt],data=new Uint8ClampedArray(c.W*c.H*4),pad=c.fmt===2?0x5aa55aa5:0x5aa5;
 for(let i=0;i<c.bits.length;i++){const q=c.bits[i];data.set([(q>>>16)&255,(q>>>8)&255,q&255,q>>>24],i*4);}
 const r=new NativeDDImageResource({width:c.W,height:c.H,data},format,{firstPixelTrans:!!c.first,pitchPadding:3,initialWord:pad});
 r.loadResource(!!c.dd,!!c.purge,true);
 const im=new Image(c.W,c.H,r),surface=new NativeSoftwareSurface(12,10,format),steps=[];
 for(const [op,mode,fast,x,y,dw,dh,cx,cy,cw,ch,red,green,blue,alpha] of c.ops){
  const s=new Rect(0,0,c.W,c.H),d=new Rect(x,y,dw,dh),clip=new Rect(cx,cy,cw,ch),color=new Color(red,green,blue,alpha);
  // Exercise the real Graphics command producer, then one command
  // at a time on the persistent packed target (render resets frames).
  const g=new Graphics(12,10);g.SetClipRect(clip);g.SetColorizeImages(true);g.SetColor(color);g.SetDrawMode(mode);g.SetFastStretch(!!fast);
  if(op===0)g.DrawImage(im,x,y,s);
  if(op===1)g.DrawImageMirror(im,x,y,s,true);
  if(op===2)g.DrawImage(im,d,s);
  if(op===3)g.DrawImageMirror(im,d,s,true);
  if(op<4){
   const before=surface.target.data.slice();
   // For QA, execute the same stateful source API used by the actual
   // renderer against an uncleared target. No replaying older draws.
   const q=g.commands[0];
   if(q.softwareOperation==='integer')r.blitTo(surface.target,q.dest.mX,q.dest.mY,q.src,q.color,q.mode,q.clip,q.mirror);
   else r.stretchTo(surface.target,q.src,q.dest,q.clip,q.color,q.mode,q.mirror);
  }else if(op===4)r.purgeBits();
  else if(op===5)r.setVideoMemory(true);
  else if(op===6)r.reinit();
  else if(op===7)r.deleteDDSurface();
  else if(op===8)r.setVideoMemory(false);
  else if(op===9)r.palletize();
  else if(op===10)r.tryGetBits();
  const q=r.snapshot(),t=q.state,k=q.counts,target=[];
  for(let y=0;y<10;y++)target.push(...surface.target.data.subarray(y*12,(y+1)*12),pad,pad,pad);
  steps.push({op,state:[+t.flags.hasTrans,+t.flags.hasAlpha,+t.hasBits,+(t.nativeFormat!==null),+t.alpha,+t.additive,+t.surface,+t.wantSurface,+t.videoMemory,+t.wantPal,+t.indexed],key:t.colorKey,
   raw:raw(q.raw),native:arr(q.native),alpha:arr(q.alpha),additive:arr(q.additive),surface:arr(q.surfaceWords),indices:arr(q.indices),colors:arr(q.colors),copies:[k.copyRequests,k.copyFailures],target});
 }
 r.dispose();console.log(JSON.stringify({case:id,steps}));
}
