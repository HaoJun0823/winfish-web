// SPDX-License-Identifier: AGPL-3.0-only
import {DirectoryAssetSource,createBrowserImageLoader} from '../../../poplib-web/dist/resources/browser.js';
import {ImageLoader} from '../../../poplib-web/dist/resources/pixels.js';
import {ResourceManager} from '../../../poplib-web/dist/resources/manager.js';
import {NativePixelReferenceRenderer} from '../../../poplib-web/dist/native-pixel-reference.js';
import {native64PaletteTextureCaps} from '../../../poplib-web/dist/native-texture.js';
import {Image} from '../../../poplib-web/dist/image.js';
import {Graphics} from '../../../poplib-web/dist/graphics.js';
import {Color} from '../../../poplib-web/dist/math.js';
function source(files,policy='native-straight'){
 const pairs=Object.entries(files).map(([path,b64])=>[new File([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],path.split('/').pop()),'root/'+path]);
 return new DirectoryAssetSource(pairs.map(p=>p[0]),new Map(pairs),policy);
}
function collect(rows,payload,id,p){
 const row={case:id,found:!!p};
 if(p){
  const offset=payload.reduce((n,p)=>n+p.length,0);
  Object.assign(row,{width:p.width,height:p.height,offset,end:offset+p.data.length});
  payload.push(p.data.slice());
 }
 rows.push(row);
}
function flatten(parts){
 const a=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;
 for(const p of parts){a.set(p,at);at+=p.length;}return a;
}
export async function runDecodeBrowser(input){
 const d=source(input.decode.files),l=new ImageLoader(d,p=>new Image(p.width,p.height,p)),rows=[],payload=[];
 for(const [id,c] of input.decode.cases.entries()){
  const p=c.auto?await l.resolvePixels(c.path,{alphaColor:c.color}).catch(e=>{if(e.message.startsWith('Image not found:'))return null;throw e;}):await l.find(c.path);
  collect(rows,payload,id,p);
 }
 const raw=new NativePixelReferenceRenderer(8,4),maskSource=source(input.mask.files),maskRows=[],maskPayload=[];
 for(const [id,c] of input.mask.cases.entries()){
  const m=new ResourceManager(createBrowserImageLoader(maskSource,raw));
  const attr=[`path="${c.path}"`,`rows="${c.rows}"`,`cols="${c.cols}"`,`alphacolor="${c.alphaColor.toString(16)}"`];
  if(c.alphaImage)attr.push(`alphaimage="${c.alphaImage}"`);
  if(c.alphaGrid)attr.push(`alphagrid="${c.alphaGrid}"`);
  if(!c.autoAlpha)attr.push('noalpha');
  if(!m.ParseResources('<ResourceManifest><Resources id="T"><Image id="A" '+attr.join(' ')+'/></Resources></ResourceManifest>'))throw Error(m.GetErrorText());
  const ok=await m.LoadResources('T');
  if(!ok&&!/Missing image|size mismatch|Image not found/.test(m.GetErrorText()))throw Error(m.GetErrorText());
  collect(maskRows,maskPayload,id,ok?m.GetImageThrow('A').source:null);m.Dispose();
 }
 raw.destroy();
 // Negative control on the same valid encoded PNG: the existing
 // browser image decoding and Canvas storage discard hidden RGB.
 const path='p-6-8-5-7-0.png',straight=await d.readPixels(path);
 const old=await source({[path]:input.decode.files[path]},'browser').readPixels(path);
 let hidden=0,lost=0,changed=0;
 for(let i=0;i<straight.data.length;i+=4){
  const diff=[0,1,2,3].some(j=>straight.data[i+j]!==old.data[i+j]);
  if(diff)changed++;
  if(straight.data[i+3]===0&&[0,1,2].some(j=>straight.data[i+j]!==0)){hidden++;if(diff)lost++;}
 }
 // Font atlas encoded as a real TGA. The descriptor loader requests
 // lossless native indexing only for newly owned layer image.
 const r=new NativePixelReferenceRenderer(8,4,native64PaletteTextureCaps,true);
 const fontSource=source(input.font.files),m=new ResourceManager(createBrowserImageLoader(fontSource,r));
 if(!m.ParseResources('<ResourceManifest><Resources id="T"><Font id="F" path="fonts/tiny.txt"/></Resources></ResourceManifest>')||!await m.LoadResources('T'))throw Error(m.GetErrorText());
 const font=m.GetFontThrow('F'),atlas=font.image.source,g=new Graphics(8,4);
 g.SetFont(font);g.SetColor(new Color(100,150,200));g.DrawString('AA',1,2);r.render(g.commands);
 const fontReadback=Array.from(r.canvas.getContext('2d').getImageData(0,0,8,4).data);
 const fontReport={format:atlas.format,palletization:atlas.palletization,definedEntries:atlas.definedPaletteEntries,width:font.StringWidth('AA'),commands:g.commands.length,pixel:fontReadback.slice((8+1)*4,(8+3)*4)};
 m.Dispose();r.destroy();
 return {decodeRows:rows,maskRows,decodeBytes:flatten(payload),maskBytes:flatten(maskPayload),negativeControl:{path,hidden,lost,changed,total:straight.width*straight.height},fontReport,fontReadback,userAgent:navigator.userAgent};
}
