// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {loadNativeLayeredImageFont,ImageLoader,Image,Color,Rect,Graphics,nativeFontLayout,nativeFontCharWidth,nativeFontDrawPlan} from 'poplib-web';
const dir=process.argv[2],cases=JSON.parse(readFileSync(join(dir,'cases.json'),'utf8'));
const source={readText:async()=>null,readPixels:async path=>path.endsWith('.png')?{width:32,height:24,data:new Uint8ClampedArray(32*24*4)}:null};
const loader=new ImageLoader(source,(p,path)=>new Image(p.width,p.height,{name:path.toUpperCase()}));
const rect=r=>[r.mX,r.mY,r.mWidth,r.mHeight],tint=c=>[c.mRed,c.mGreen,c.mBlue,c.mAlpha];
let actualDrawCases=0;
for(const [id,c] of cases.entries()){
 const font=await loadNativeLayeredImageFont(readFileSync(join(dir,'assets',c.path),'utf8'),c.path,loader);
 font.SetPointSize(c.point);font.SetScale(c.scale);
 const tagResults=c.tags.map(([op,t])=>op==='+'?font.AddTag(t):op==='-'?font.RemoveTag(t):font.HasTag(t));
 const l=nativeFontLayout(font.data,c.point,c.scale,font.Tags),names=new Map();
 const active=l.active.map(a=>{
  if(a.layer.image)names.set(a.index,a.scaled?'scaled:'+a.index:a.layer.image.source.name);
  return {index:a.index,scaled:a.scaled,width:a.width,height:a.height,rects:a.rects.map(rect),stretchRequests:a.scaled&&a.layer.image?256:0};
 });
 const text=c.text==='EMPTY'?'':c.text.replaceAll('_',' '),color=new Color(...c.color);
 const charWidths=Array.from(text,(ch,i)=>nativeFontCharWidth(font.data,l,c.point,c.scale,ch,i?text[i-1]:''));
 const plan=nativeFontDrawPlan(font.data,l,c.point,c.scale,c.x,c.y,text,color);
 const row={case:id,tagResults,tags:font.Tags,metrics:[l.ascent,l.padding,l.height,l.lineSpacing],active,width:charWidths.reduce((a,b)=>a+b,0),charWidths,
 drawWidth:plan.width,areas:plan.areas.map(rect),paints:plan.paints.filter(a=>names.has(a.layer)).map(a=>({image:names.get(a.layer),x:a.destX,y:a.destY,src:rect(a.src),mode:a.mode===-1?c.mode:a.mode,color:tint(a.color)})),restored:[[9,8,7,6],c.mode,false]};
 if(l.active.every(a=>!a.scaled)){
  font.Prepare();assert.equal(font.StringWidth(text),row.width);
  const g=new Graphics(640,480);g.SetColor(new Color(9,8,7,6));g.SetDrawMode(c.mode);
  const result=font.DrawStringEx(g,c.x,c.y,text,color,new Rect(3,5,12,7));assert.equal(result.width,row.drawWidth);
  assert.deepEqual(g.commands.map(q=>({image:q.image.source.name,x:q.dest.mX,y:q.dest.mY,src:rect(q.src),mode:q.mode,color:tint(q.color)})),
   row.paints.filter(q=>q.src[2]>0&&q.src[3]>0));
  assert.deepEqual([tint(g.GetColor()),g.GetDrawMode(),g.GetColorizeImages()],row.restored);actualDrawCases++;
 }
 console.log(JSON.stringify(row));
}
console.error('Actual unscaled production draw cases:',actualDrawCases);
