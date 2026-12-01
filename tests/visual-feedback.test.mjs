import test from 'node:test';
import assert from 'node:assert/strict';
import {Graphics,Color,Rect,Image,ResourceManager,ImageLoader,Font} from 'poplib-web';
import {prepareTitleMask,prepareTankMasks} from '../dist/screens/BackgroundMasks.js';
import {drawFloorLighting} from '../dist/screens/TankAtmosphere.js';
import {drawHelpArt} from '../dist/screens/HelpArt.js';

test('title and all six tank masks are replaced with the correct positioned background pixels',async()=>{
 const specs=[['TITLEPAGEMASK','TITLEPAGE',384,388,202,67],...Array.from({length:6},(_,i)=>['TANKMASK'+(i+1),'AQUARIUM'+(i+1),0,365,640,80])];
 const images=new Map(),defs=[];
 for(const [mask,bg,x,y,w,h] of specs){
  defs.push(`<Image id="IMAGE_${bg}" path="${bg}"/><Image id="IMAGE_${mask}" path="${mask}"/>`);
  const rgba=new Uint8ClampedArray(640*480*4);
  for(let j=0;j<480;j++)for(let i=0;i<640;i++)rgba.set([i%180,j%150,52+specs.findIndex(s=>s[0]===mask),255],(j*640+i)*4);
  images.set(bg+'.png',{width:640,height:480,data:rgba});
  images.set('_'+mask+'.png',{width:w,height:h,data:new Uint8ClampedArray(w*h*4).map((_,i)=>i%4===3?255:i%4===2?192:0)});
 }
 const res=new ResourceManager(new ImageLoader({async readPixels(name){return images.get(name)??null;},async readText(){return null;}},pixels=>new Image(pixels.width,pixels.height,pixels)));
 assert.equal(res.ParseResources(`<ResourceManifest><Resources id="All">${defs.join('')}</Resources></ResourceManifest>`),true);
 assert.equal(await res.LoadResources('All'),true);
 for(const [id] of specs)assert.deepEqual([...res.GetImageThrow('IMAGE_'+id).source.data.slice(0,4)],[255,255,255,192]);
 await prepareTitleMask(res);await prepareTankMasks(res);
 for(const [id,bg,x,y,w,h] of specs){
  const image=res.GetImageThrow('IMAGE_'+id),base=res.GetImageThrow('IMAGE_'+bg).source;
  assert.deepEqual([image.mWidth,image.mHeight],[w,h]);
  assert.deepEqual([...image.source.data.slice(0,4)],[...base.data.slice((y*640+x)*4,(y*640+x)*4+3),192]);
 }
 res.Dispose();
});
function helpResources(){
 const dimensions={
  HUNGRYSWIM:[800,400,10,5],SMALLSWIM:[800,400,10,5],MONEY:[720,432,10,6],HELPALIEN:[35,35,1,1],
  EGGPIECES:[138,39,3,1],FOOD:[400,200,10,5],LASERUPGRADES:[460,39,10,1],
  SCL_ITCHY:[600,60,10,1],SCL_STINKY:[600,60,10,1],HELPPETCHOOSE:[40,35,1,1],
  TROPHYBUTTONS:[282,40,6,1],HELPSHELL:[20,18,1,1],BALLS:[500,200,10,4],
  SIMSWIM1:[800,240,1,1],SIMSWIM2:[800,240,1,1],SIMSWIM3:[800,240,1,1],
  SIMEAT1:[800,240,1,1],SIMEAT2:[800,240,1,1],SIMEAT3:[800,240,1,1],
  SMALLDIE:[800,400,1,1],HELPSCREENSAVER:[40,41,1,1]
 };
 const images=new Map(),text=[];
 for(const [id,[w,h,cols,rows]] of Object.entries(dimensions)){
  const image=new Image(w,h);image.mNumCols=cols;image.mNumRows=rows;image.mFilePath=id;images.set('IMAGE_'+id,image);
 }
 class TextProbe extends Font{StringWidth(t){return t.length*8;}DrawString(g,x,y,t,color){text.push({t,x,y,color:color.rgb});}}
 return {images,text,res:{GetImageThrow:id=>{assert.ok(images.has(id),id);return images.get(id);},GetFontThrow:id=>{assert.equal(id,'FONT_CONTINUUMBOLD14OUTLINE');return new TextProbe();}}};
}
const spriteCommands=g=>g.commands.filter(c=>c.kind==='image');
const tuple=c=>[c.image.mFilePath,c.src.mX,c.src.mY,c.src.mWidth,c.src.mHeight,c.mode,c.color.rgb];
test('daily stock uses the three original 80x80 masks and native colors',()=>{
 const {res}=helpResources(),g=new Graphics(640,480);
 drawHelpArt(g,res,5,2,14,88,286);
 assert.deepEqual(spriteCommands(g).map(tuple),[
  ['SIMSWIM1',560,0,80,80,Graphics.DRAWMODE_NORMAL,0xffffff],
  ['SIMSWIM2',560,0,80,80,Graphics.DRAWMODE_ADDITIVE,0x3264c8],
  ['SIMSWIM3',560,0,80,80,Graphics.DRAWMODE_ADDITIVE,0xfff541]]);
 assert.equal(g.GetDrawMode(),Graphics.DRAWMODE_NORMAL);assert.equal(g.GetColorizeImages(),false);
});
test('daily feeding switches eat/swim sheets and growth uses the second size row',()=>{
 const {res}=helpResources(),g=new Graphics(640,480);
 drawHelpArt(g,res,6,0,8,88,130);
 assert.deepEqual(spriteCommands(g).map(tuple),[
  ['SIMEAT1',320,0,80,80,Graphics.DRAWMODE_NORMAL,0xffffff],
  ['SIMEAT2',320,0,80,80,Graphics.DRAWMODE_ADDITIVE,0x235582],
  ['SIMEAT3',320,0,80,80,Graphics.DRAWMODE_ADDITIVE,0xb4f5b4]]);
 g.commands.length=0;drawHelpArt(g,res,6,0,20,88,130);
 assert.equal(g.commands[0].image.mFilePath,'SIMSWIM1');assert.equal(g.commands[0].src.mX,240);
 g.commands.length=0;drawHelpArt(g,res,6,1,8,88,208);
 assert.ok(spriteCommands(g).every(c=>c.src.mY===80&&c.src.mWidth===80&&c.src.mHeight===80));
});
test('safe fish shows the last death cel and question mark, not the entire atlas',()=>{
 const {res,text}=helpResources(),g=new Graphics(640,480);
 drawHelpArt(g,res,6,3,120,88,364);
 assert.deepEqual(spriteCommands(g).map(tuple),[['SMALLDIE',720,0,80,80,Graphics.DRAWMODE_NORMAL,0xffffff]]);
 assert.equal(text.length,1);assert.equal(text[0].t,'?');assert.equal(text[0].color,0xffff00);
});
test('all illustrated help rows emit in-bounds images and use the intended food/store buttons',()=>{
 const {res}=helpResources(),g=new Graphics(640,480);
 for(let page=0;page<8;page++)for(let row=0;row<4;row++)for(const tick of [0,19,20,53,54,149]){
  g.commands.length=0;drawHelpArt(g,res,page,row,tick,88,130);
  assert.ok(spriteCommands(g).length>=1,`help ${page}/${row}/${tick}`);
  for(const c of spriteCommands(g)){
   assert.ok(c.src.mX>=0&&c.src.mY>=0&&c.src.mX+c.src.mWidth<=c.image.mWidth&&c.src.mY+c.src.mHeight<=c.image.mHeight);
   assert.ok(c.dest.mWidth<=100&&c.dest.mHeight<=62);
  }
 }
 g.commands.length=0;drawHelpArt(g,res,5,0,0,88,130);assert.equal(g.commands[0].src.mX,2*47);
 g.commands.length=0;drawHelpArt(g,res,6,2,0,88,130);assert.equal(g.commands[0].src.mX,47);
});
