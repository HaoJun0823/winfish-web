import test from 'node:test';
import assert from 'node:assert/strict';
import {RecordingRenderer,Widget,Color} from 'poplib-web';
import {WinFishApp,WINFISH_WIDTH,WINFISH_HEIGHT,WINFISH_FRAME_TIME} from '../dist/index.js';

test('WinFish layer uses the original 28ms tick without changing framework defaults',()=>{
 const r=new RecordingRenderer(WINFISH_WIDTH,WINFISH_HEIGHT);
 const app=new WinFishApp(r);
 assert.equal(app.mFrameTime,WINFISH_FRAME_TIME);
 assert.equal(app.mFrameTime,28);
 let n=0;
 class Probe extends Widget {
   Update(){n++;}
   Draw(g){g.SetColor(new Color(0x267584));g.FillRect(0,0,640,480);}
 }
 const probe=new Probe();probe.Resize(0,0,640,480);
 app.mWidgetManager.AddWidget(probe);
 assert.equal(app.Step(27),0);assert.equal(n,0);
 assert.equal(app.Step(1),1);assert.equal(n,1);
 assert.equal(r.commands.length,1);
 assert.equal(app.Step(56),2);assert.equal(n,3);
});
