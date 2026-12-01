import test from 'node:test';
import assert from 'node:assert/strict';
import {ResourceManager,ImageLoader,Image,RecordingRenderer} from 'poplib-web';
import {WinFishApp} from '../dist/index.js';
test('WinFish manifest path and Init group use the framework resource manager',async()=>{
 const source={
  async readText(path){assert.equal(path,'properties/resources.xml');
   return '<ResourceManifest><Resources id="Init"><SetDefaults path="images" idprefix="IMAGE_"/><Image id="TEST" path="test" cols="2" noalpha=""/></Resources></ResourceManifest>';},
  async readPixels(path){return path==='images/test.png'?{width:4,height:2,data:new Uint8ClampedArray(32).fill(255)}:null;}
 };
 const rm=new ResourceManager(new ImageLoader(source,p=>new Image(p.width,p.height,p)));
 const app=new WinFishApp(new RecordingRenderer(640,480),rm);
 assert.equal(await app.LoadResourceManifest(),true);
 const progress=[];assert.equal(await app.LoadInitResources({onProgress:p=>progress.push(p.loaded)}),true);
 assert.equal(rm.GetImageThrow('IMAGE_TEST').GetCelWidth(),2);
 assert.deepEqual(progress,[1]);
 rm.Dispose();
});
