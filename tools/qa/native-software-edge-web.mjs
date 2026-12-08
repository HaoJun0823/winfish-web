// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Color,Rect,Image,Graphics,NativeSoftwareSurface,nativeSlowStretchTemporary} from 'poplib-web';
import {syntheticPixels} from './native-software-scene.mjs';
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8')),lines=[];
const bits=p=>Array.from({length:p.width*p.height},(_,i)=>((p.data[4*i+3]<<24)|(p.data[4*i]<<16)|(p.data[4*i+1]<<8)|p.data[4*i+2])>>>0);
for(const [id,c] of cases.entries()){
 const p=syntheticPixels('IMAGE_SHADOW',c.W,c.H);
 if(c.variant===1)for(let i=3;i<p.data.length;i+=4)p.data[i]=255;
 if(c.variant===2)for(let i=3;i<p.data.length;i+=4)p.data[i]=i%7===0?255:128;
 lines.push([id,c.fmt,c.W,c.H,c.DW,c.DH,...c.src,...c.dest,...c.clip,...c.color,c.mode,...bits(p)].join(' '));
 const src=new Rect(...c.src),dest=new Rect(...c.dest),clip=new Rect(...c.clip),g=new Graphics(c.DW,c.DH);
 g.SetClipRect(clip);g.SetColorizeImages(true);g.SetColor(new Color(...c.color));g.SetDrawMode(c.mode);
 g.DrawImage(new Image(c.W,c.H,p),dest,src);
 const s=new NativeSoftwareSurface(c.DW,c.DH,['rgb565','rgb555','xrgb8888'][c.fmt]);s.render(g.commands);
 const t=nativeSlowStretchTemporary(p,src,dest,clip);
 console.log(JSON.stringify({case:id,temp:t?bits(t.pixels):null,bits:Array.from(s.target.data)}));
}
writeFileSync(join(process.argv[2],'inputs.txt'),lines.join('\n')+'\n');
