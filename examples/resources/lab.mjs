import * as PIXI from '/vendor/pixi.mjs';
import {PixiRenderer,DirectoryAssetSource,createBrowserImageLoader,ResourceManager,Graphics,Color,Rect} from '/framework/index.js';
import {WinFishApp} from '/dist/index.js';
const $=id=>document.getElementById(id);
const folder=$('folder'),group=$('group'),resource=$('resource'),button=$('load'),frame=$('frame'),sample=$('sample');
const status=$('status'),meta=$('meta');
let renderer,rm,app,image,font,working=false;
function setBusy(v){
 working=v;folder.disabled=v||!renderer;
 group.disabled=resource.disabled=button.disabled=v||!rm||group.options.length===0;
 frame.disabled=v||!image;sample.disabled=v||!font;
}
function render(){
 if(!renderer)return;
 const g=new Graphics(640,480);
 g.SetColor(new Color(0x102730));g.FillRect(0,0,640,480);
 // Checkerboard makes the composed alpha easy to inspect.
 for(let y=0;y<480;y+=24)for(let x=0;x<640;x+=24){
   g.SetColor(new Color(((x+y)/24)%2?0x213e47:0x18333c));g.FillRect(x,y,24,24);
 }
 if(image){
  const n=Number(frame.value),src=image.GetCelRect(n);
  const scale=Math.min(560/src.mWidth,400/src.mHeight,4);
  const w=Math.max(1,Math.round(src.mWidth*scale)),h=Math.max(1,Math.round(src.mHeight*scale));
  g.DrawImage(image,new Rect(Math.round((640-w)/2),Math.round((480-h)/2),w,h),src);
  $('frameValue').textContent=String(n);
 }else if(font){
  g.SetFont(font);g.SetColor(new Color(0xffffff));g.DrawString(sample.value,24,100);
  g.SetColor(new Color(0xffc76d));g.DrawString(sample.value,24,190);
  g.SetColor(new Color(0x83e0d2));g.DrawString(sample.value,24,280);
 }
 renderer.render(g.commands);
}
function populate(){
 resource.replaceChildren();
 for(const r of rm.GetResources(group.value)){
  const opt=new Option(`${r.kind} · ${r.id}`,r.kind+':'+r.id);
  resource.add(opt);
 }
 button.disabled=working||!resource.options.length;
}
async function initialize(){
 try{
  renderer=await PixiRenderer.create(PIXI,640,480,{backgroundColor:0x102730});
  $('canvas').appendChild(renderer.canvas);render();setBusy(false);
  status.textContent='请选择本地游戏安装目录。';
 }catch(e){status.textContent='PixiJS 初始化失败: '+e.message;}
}
folder.addEventListener('change',async()=>{
 if(working||!folder.files.length)return;
 setBusy(true);image=font=undefined;
 renderer.render([]);
 try{
  rm?.Dispose();rm=undefined;group.replaceChildren();resource.replaceChildren();meta.textContent='';
  const source=new DirectoryAssetSource(folder.files);
  rm=new ResourceManager(createBrowserImageLoader(source,renderer));
  app=new WinFishApp(renderer,rm);
  if(!await app.LoadResourceManifest())throw new Error(rm.GetErrorText());
  for(const name of rm.GetGroups())group.add(new Option(name,name));
  populate();render();
  status.textContent=`已索引 ${source.size} 个本地文件；${rm.GetGroups().length} 个资源组，${rm.GetResources().length} 条定义。`;
 }catch(e){status.textContent='目录读取失败: '+e.message;}
 finally{setBusy(false);if(rm&&group.options.length)populate();}
});
group.addEventListener('change',populate);
button.addEventListener('click',async()=>{
 if(working||!rm)return;
 const r=rm.GetResources(group.value).find(r=>r.kind+':'+r.id===resource.value);
 if(!r)return;setBusy(true);image=font=undefined;frame.value='0';render();meta.textContent='';
 try{
  if(r.kind==='Sound')throw new Error('音频适配器尚未实现');
  if(r.path==='!program')throw new Error('此资源需要游戏逻辑生成');
  if(r.kind==='Image'){
   image=await rm.LoadImage(r.id);if(!image)throw new Error(rm.GetErrorText());
   frame.max=String(image.mNumRows*image.mNumCols-1);
   meta.textContent=`${r.path}\n${image.mWidth} × ${image.mHeight}\n${image.mNumCols} cols × ${image.mNumRows} rows`;
  }else{
   font=await rm.LoadFont(r.id);if(!font)throw new Error(rm.GetErrorText());
   meta.textContent=`${r.path}\nAscent: ${font.GetAscent()}\nHeight: ${font.GetHeight()}\nLine spacing: ${font.GetLineSpacing()}`;
  }
  status.textContent='已加载 '+r.id;render();
 }catch(e){status.textContent='加载失败: '+e.message;}
 finally{setBusy(false);}
});
frame.addEventListener('input',render);sample.addEventListener('input',render);
window.addEventListener('pagehide',()=>{if(!working&&renderer){renderer.render([]);rm?.Dispose();renderer.destroy();}},{once:true});
initialize();
