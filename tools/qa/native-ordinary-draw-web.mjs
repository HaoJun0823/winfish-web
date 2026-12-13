// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {Graphics,Image} from 'poplib-web';
import {drawNativeOrdinaryFish,drawNativeOrdinaryPet,drawNativeOrdinaryAlien} from '../../dist/gameplay/NativeTank4Draw.js';
const cases=JSON.parse(readFileSync(process.argv[2],'utf8')),shapes=JSON.parse(readFileSync(process.argv[3],'utf8'));
const images=new Map();
for(const [name,[w,h,cols,rows]] of Object.entries(shapes)){
 const im=new Image(w*cols,h*rows);im.mNumCols=cols;im.mNumRows=rows;im.mFilePath=name;images.set('IMAGE_'+name,im);
}
const res={GetImageThrow:id=>{if(!images.has(id))throw Error(id);return images.get(id);}};
for(const [id,c] of cases.entries()){
 const g=new Graphics(640,480),f={...c,x:0,y:0,prevVX:c.prev,hungerFade:c.fade,hitFlash:c.hit,healing:!!c.healing};
 if(c.kind<4)drawNativeOrdinaryFish(g,res,['guppy','breeder','oscar','ultra'][c.kind],f,!!c.blip,c.mark<0?undefined:c.mark);
 else if(c.kind<8)drawNativeOrdinaryPet(g,res,['PREGO','BLIP','AMP','GASH'][c.kind-4],{...f,birthTicks:c.timer,birthInterval:c.interval,chargeTicks:c.timer,chargeInterval:c.interval,eatTicks:c.eat},!!c.battle);
 else drawNativeOrdinaryAlien(g,res,['GUS','BALROG','PSYCHOSQUID','DESTRUCTOR','ULYSSES'][c.kind-8],f,!!c.blip);
 const commands=g.commands.map(q=>[q.image.mFilePath,q.src.mX,q.src.mY,q.src.mWidth,q.src.mHeight,q.dest.mX,q.dest.mY,q.dest.mWidth,q.dest.mHeight,+q.mirror,q.mode,q.color.mRed,q.color.mGreen,q.color.mBlue,q.color.mAlpha]);
 console.log(JSON.stringify({case:id,commands}));
}
