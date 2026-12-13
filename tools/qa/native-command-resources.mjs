// SPDX-License-Identifier: AGPL-3.0-only
import {Image,Font} from 'poplib-web';
import {makeResources} from './native-physical-driver.mjs';
export function makeCommandResources(){
 const res=makeResources(),get=res.GetImageThrow.bind(res),font=res.GetFontThrow.bind(res);
 const shape={
  CROSSHAIR:[80,80,5,1],BILATERUS:[80,80,10,8],LASERS:[80,80,15,6],FOOD:[40,40,10,4],
  WAVE:[160,48,10,1],WAVESIDE:[160,48,10,1],TANKLIGHTING:[640,115,1,1],
  MENUBAR:[640,80,1,1],MONEYFLASH:[80,30,1,1],BUBBLES:[32,32,8,1],
  HEALTHBAR:[100,10,1,1],SHADOW:[80,24,1,1],WARPHOLE:[100,220,18,1],WARPGLOW:[100,220,18,1]
 };
 res.GetImageThrow=id=>{
  let im=res.GetImage(id);
  if(!im){
   const name=id.replace(/^IMAGE_/,''),[cw,ch,cols,rows]=shape[name]??(/^AQUARIUM/.test(name)?[640,480,1,1]:/^TANKMASK/.test(name)?[640,115,1,1]:[160,160,16,16]);
   im=new Image(cw*cols,ch*rows);im.mNumCols=cols;im.mNumRows=rows;res.loaded.set('Image:'+id,im);
  }
  im.mFilePath=id;return im;
 };
 res.GetFontThrow=id=>{
  let f=res.GetFont(id);
  if(!f){f=new Font();f.mHeight=12;f.mAscent=9;f.StringWidth=s=>s.length*6;res.loaded.set('Font:'+id,f);}
  return f;
 };
 return res;
}
