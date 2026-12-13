// SPDX-License-Identifier: AGPL-3.0-only
import {NativePixelSurface} from 'poplib-web';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Tank1Model} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeCrownOrderRandom} from '../../dist/gameplay/NativeRandom.js';
import {captureRun} from '../../dist/gameplay/RunSnapshot.js';
import {makePhysicalHost} from './native-physical-driver.mjs';
import {makeCommandResources} from './native-command-resources.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const m=new Tank1Model(makeNativeCrownOrderRandom(101,101),4,[16],4);
m.alienTimer=10000;
const res=makeCommandResources(),surface=new NativePixelSurface(640,480),before=[];
let frames=0,images=0,commands=0,maxMs=0,totalMs=0;
const renderer={width:640,height:480,render(cs){
 for(const c of cs)if(c.kind==='image'&&!c.image.source){
  // Synthetic constant alpha/color varies by resource, but no claim
  // of original artwork. Allocate only resources actually requested.
  const im=c.image,width=im.mWidth,height=im.mHeight,data=new Uint8ClampedArray(width*height*4);
  const n=Array.from(im.mFilePath).reduce((a,c)=>a+c.charCodeAt(0),0);
  const color=(n%156)+100,alpha=/AQUARIUM/.test(im.mFilePath)?255:160;
  new Uint32Array(data.buffer).fill((alpha<<24)|((color>>1)<<16)|(color<<8)|((color+30)%256));
  im.source={width,height,data};images++;
 }
 const start=performance.now();surface.render(cs);const ms=performance.now()-start;
 maxMs=Math.max(maxMs,ms);totalMs+=ms;frames++;commands+=cs.length;
 before.push(hash(surface.data));
}};
const h=makePhysicalHost(m,{resources:res,renderer});
try{
 h.game.DrawFrame();h.tick();h.game.DrawFrame();
 h.click(300,130);
 for(let i=0;i<4;i++){h.tick();h.game.DrawFrame();}
 const s=JSON.stringify(captureRun(m));
 h.game.DrawFrame();h.game.DrawFrame();
 assert.equal(before.at(-1),before.at(-2));assert.equal(JSON.stringify(captureRun(m)),s);
 assert.ok(frames===8&&images>0&&commands>0);
 console.log(JSON.stringify({scope:'actual 640x480 Board command stream; synthetic art, inert fonts; CPU surface only',frames,images,commands,hashes:before,repeatDrawExact:true,repeatStateExact:true,totalMs,maxMs},null,2));
}finally{h.close();res.Dispose();}
