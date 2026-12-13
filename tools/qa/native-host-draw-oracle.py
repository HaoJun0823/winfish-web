#!/usr/bin/env python3
# Exact source draw-side-effect and selected command requests. The real
# Web Board.DrawFrame executes with synthetic geometry-only resources.
import argparse,hashlib,json,pathlib,subprocess,runpy
from itertools import zip_longest
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/BilaterusHead.cpp': '00edffca894f8521a70f61317738b8a11ea8495c8f647942821c58d1a14df564', 'WinFish/Bilaterus.cpp': '93db59b157e9bbb75d21e009a7b23805d418f19a4b05dd1c9d430b9390ca54e9', 'WinFish/WinFishApp.cpp': '82021d1712dede5199b3724ce487157380361f5de47223c99a3c1d89114781b0', 'SexyAppFramework/WidgetManager.cpp': 'b289748110548875bf9562d1a743c216d886e0f0655052bdf960692fec4131b4'}
PRE='\n#include <iostream>\n#include <vector>\n#include <array>\n#include <cmath>\nstruct Rect{int mX,mY,mWidth,mHeight;Rect(int x,int y,int w,int h):mX(x),mY(y),mWidth(w),mHeight(h){}};\nstruct Color{int a;Color(int,int,int,int aa):a(aa){}};\nstruct Image{};Image crosshair,bilImage;Image* IMAGE_CROSSHAIR=&crosshair,*IMAGE_BILATERUS=&bilImage;\nenum{GAMEMODE_VIRTUAL_TANK=1,SOUND_SONAR_ID=1};\nstruct App{int mGameMode=0;bool Is3DAccelerated(){return true;}} app,*mApp=&app;\nusing Paint=std::array<int,11>;\nstd::vector<Paint> paints;int sonars=0;\nstruct Graphics{\n enum{DRAWMODE_NORMAL=0,DRAWMODE_ADDITIVE=1};int mode=0,alpha=255;bool colorize=false;\n void SetDrawMode(int m){mode=m;}void SetColorizeImages(bool v){colorize=v;}void SetColor(Color c){alpha=c.a;}void SetFastStretch(bool){}\n void DrawImageCel(Image*,int x,int y,int frame){paints.push_back({0,x,y,frame,0,0,0,0,0,mode,255});}\n void DrawImageMirror(Image* im,Rect dest,Rect src,bool mirror){paints.push_back({1,dest.mX,dest.mY,src.mX,src.mY,dest.mWidth,dest.mHeight,src.mWidth,src.mHeight,mode,(colorize?alpha:255)+(mirror?1000:0)});}\n void DrawImageMirror(Image* im,int x,int y,Rect src,bool mirror){DrawImageMirror(im,Rect(x,y,src.mWidth,src.mHeight),src,mirror);}\n};\nstruct Board{\n int mAlienTimer=225,mPetsInTank[24]={},mTank=4,mCrosshair1X=120,mCrosshair1Y=110,mCrosshair2X=360,mCrosshair2Y=155,mGameUpdateCnt=0,mAlienExpect=4,mUpdateCnt=0,sonarAt=-1000;\n bool mPause=false;App* mApp=&app;void Draw(Graphics*);\n void PlaySample(int,int gap,double){if(mUpdateCnt-sonarAt>=gap){sonarAt=mUpdateCnt;sonars++;}}\n};\nstruct Bone{double mXD=200;};\nstruct Bilaterus{int m0x16c=0;std::vector<Bone*> bones;std::vector<Bone*>*mBoneList=&bones;};\nstruct BilaterusHead{\n int m0x160=0,m0x1cc=0,m0x1c8=0,m0x1d0=0;\n double mXD=200;bool mHeadActive=false,m0x15c=false;Bilaterus* mBilaterus=nullptr;\n void DrawHead(Graphics*,bool);void DrawHeadHelper(Graphics*,Image*,Rect&,bool);\n};\n'
DRIVER='\nint main(){\n int cid,timer,expect,blip,pause,tick,base,spawn,delta,kind,left,flash,draw;\n while(std::cin>>cid>>timer>>expect>>blip>>pause>>tick>>base>>spawn>>delta>>kind>>left>>flash>>draw){\n  Board b;Bone bone;Bilaterus bil;BilaterusHead h;bil.bones.push_back(&bone);bil.m0x16c=spawn;h.mBilaterus=&bil;h.mXD=200+delta;h.m0x160=kind;h.m0x15c=bool(left);h.m0x1d0=flash;\n  b.mAlienTimer=timer;b.mAlienExpect=expect;b.mPetsInTank[13]=blip;b.mPause=pause;b.mGameUpdateCnt=tick;b.mUpdateCnt=base;\n  for(int step=0;step<4;step++){\n   paints.clear();sonars=0;Graphics g;b.mUpdateCnt=base+(step==3?3:0);\n   if(draw){b.Draw(&g);Graphics hG;h.DrawHead(&hG,false);}\n   std::cout<<"{\\"case\\":"<<cid<<",\\"step\\":"<<step<<",\\"y\\":["<<b.mCrosshair1Y<<\',\'<<b.mCrosshair2Y<<"],\\"sonar\\":"<<sonars<<",\\"sonarAt\\":"<<b.sonarAt<<",\\"left\\":"<<int(h.m0x15c)<<",\\"paint\\":[";\n   for(size_t i=0;i<paints.size();i++){if(i)std::cout<<\',\';std::cout<<\'[\';for(int j=0;j<11;j++){if(j)std::cout<<\',\';std::cout<<paints[i][j];}std::cout<<\']\';}std::cout<<"]}\\n";\n  }\n }\n}\n'
def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(a.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,rel
  texts[rel]=norm.decode('utf-8-sig');hashes.append(dict(file=rel,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()))
 b=extract(texts['WinFish/Board.cpp'],'void Board::Draw(Graphics* g)')
 tail=b[b.index('if (mAlienTimer < 1 || mAlienTimer > 225'):]
 bodies=['void Board::Draw(Graphics* g){'+tail]
 for sig in ['void Sexy::BilaterusHead::DrawHead(Graphics* g, bool mirror)','void Sexy::BilaterusHead::DrawHeadHelper(Graphics* g, Image* theImage, Rect& theSrcRect, bool mirror)']:
  bodies.append(sig.replace('Sexy::','')+extract(texts['WinFish/BilaterusHead.cpp'],sig))
 (out/'oracle.cpp').write_text(PRE+'\n'+'\n'.join(bodies)+'\n'+DRIVER)
 r=subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','oracle.cpp','-o','oracle'],cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)
 cs=[]
 for timer in [0,1,224,225,226]:
  for expect in [4,8,10,11]:
   for blip in [0,1]:
    for pause in [0,1]:
     for draw in [0,1]:
      cs.append(dict(timer=timer,expect=expect,blip=blip,pause=pause,tick=27,base=31,spawn=15,delta=-10,kind=1,left=0,flash=0,draw=draw))
 for delta in [-36,-30,-29,-6,-1,0,1,6,35,36,42]:
  for spawn in [0,1,6,7,15]:
   for kind in [0,1]:
    for left in [0,1]:
     for flash in [0,3]:
      cs.append(dict(timer=225,expect=11,blip=1,pause=1,tick=19,base=40,spawn=spawn,delta=delta,kind=kind,left=left,flash=flash,draw=1))
 (out/'cases.json').write_text(json.dumps(cs))
 keys=['timer','expect','blip','pause','tick','base','spawn','delta','kind','left','flash','draw']
 inputs=''.join(' '.join(map(str,[i]+[c[k] for k in keys]))+'\n' for i,c in enumerate(cs));(out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-host-draw-web.mjs')),str(out/'cases.json')],stdout=f,check=True)
 rows=matched=paint=0;diffs=[]
 with (out/'native.jsonl').open() as f,(out/'web.jsonl').open() as h:
  for x,y in zip_longest(f,h):
   assert x is not None and y is not None;x,y=json.loads(x),json.loads(y);rows+=1;paint+=len(x['paint'])
   if x==y:matched+=1
   elif len(diffs)<8:diffs.append(dict(fields=[k for k in x if x[k]!=y.get(k)],native=x,web=y))
 report=dict(status='matched-scoped' if rows==matched else 'mismatch',cases=len(cs),rows=rows,matched=matched,paintRequests=paint,hashes=hashes,compiler=a.compiler,diffs=diffs,scope='Actual Board::Draw crosshair tail and BilaterusHead::DrawHead/DrawHeadHelper, selected mapped draw requests and state latches. Real Web Board.DrawFrame via WidgetManager and Graphics, synthetic art geometry; controlled frames/no-draw and base clock. No actual raster or full native Board.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
