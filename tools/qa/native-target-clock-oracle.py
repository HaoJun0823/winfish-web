#!/usr/bin/env python3
# Native target-owned animation clock and ordinary projectile Draw requests.
import argparse,hashlib,json,pathlib,subprocess,runpy,re,itertools
from itertools import zip_longest
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/Breeder.cpp': '0efe1b7dfd276286dc88c283fd79938351f4b003639810eecef8cab3e8f737be', 'WinFish/Ultra.cpp': 'af7f155fef10af11a3dab4d4677eec131aa5d104232e355f53766890178e5140', 'WinFish/Oscar.cpp': '9067279db3348c661e502d0f4d418390a5d410133c45db2a4959be06f0101a1d', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/Missle.cpp': '7a6430df8fe3a8dced496031841542f34455acfd84c027ffbe7e55bf9fd7d208', 'WinFish/Missle.h': 'a833d8d21668ccc716d41af9ed2c873730e2d6ef06b1a0b1dadca171078ff75e'}
PRE='\n#include <iostream>\n#include <vector>\n#include <string>\n#include <cmath>\n#include <cstdlib>\n#include <cassert>\n#include <array>\n#include <map>\nusing std::abs;\nstruct Rect{int mX=0,mY=0,mWidth=0,mHeight=0;Rect(){}Rect(int x,int y,int w,int h):mX(x),mY(y),mWidth(w),mHeight(h){}};\nstruct Color{int mRed,mGreen,mBlue,mAlpha;Color(int r=255,int g=255,int b=255,int a=255):mRed(r),mGreen(g),mBlue(b),mAlpha(a){}static Color White;};\nColor Color::White(255,255,255);\nstruct Image{std::string name;int cw,ch,cols,rows,mWidth,mHeight;Image(const char*n,int w,int h,int c,int r):name(n),cw(w),ch(h),cols(c),rows(r),mWidth(w*c),mHeight(h*r){}};\nstd::map<int,Image*> images;\nImage* GetImageById(int id){return images.at(id);}\nstruct Graphics{\n enum{DRAWMODE_NORMAL=0,DRAWMODE_ADDITIVE=1};int mTransX=0,mTransY=0;bool colorize=false,fast=false;Color c;int mode=0;\n struct Command{std::string art;std::array<int,14> fields;};std::vector<Command> commands;\n void SetColor(const Color& x){c=x;}void SetColorizeImages(bool v){colorize=v;}void SetDrawMode(int v){mode=v;}void SetFastStretch(bool v){fast=v;}\n void emit(Image*i,Rect d,Rect s,bool mirror){d.mX+=mTransX;d.mY+=mTransY;Color k=colorize?c:Color::White;commands.push_back({i->name,{s.mX,s.mY,s.mWidth,s.mHeight,d.mX,d.mY,d.mWidth,d.mHeight,int(mirror),mode,k.mRed,k.mGreen,k.mBlue,k.mAlpha}});}\n void DrawImageMirror(Image*i,Rect d,Rect s,bool m){emit(i,d,s,m);}\n void DrawImageMirror(Image*i,int x,int y,Rect s,bool m){emit(i,Rect(x,y,s.mWidth,s.mHeight),s,m);}\n void DrawImage(Image*i,int x,int y,Rect s){emit(i,Rect(x,y,s.mWidth,s.mHeight),s,false);}\n void DrawImage(Image*i,int x,int y){DrawImage(i,x,y,Rect(0,0,i->mWidth,i->mHeight));}\n void DrawImageCel(Image*i,int x,int y,int cel){DrawImageCel(i,x,y,cel%i->cols,cel/i->cols);}\n void DrawImageCel(Image*i,int x,int y,int col,int row){DrawImage(i,x,y,Rect(col*i->cw,row*i->ch,i->cw,i->ch));}\n};\n\nImage im_CROSSHAIR("CROSSHAIR",80,80,5,1),im_MISSILE("MISSILE",1280,80,1,1),\n im_ENERGYBALL("ENERGYBALL",80,80,6,1),im_BILATERUS("BILATERUS",80,80,10,8),im_BALLS("BALLS",50,50,10,4);\nImage *IMAGE_CROSSHAIR=&im_CROSSHAIR,*IMAGE_MISSILE=&im_MISSILE,*IMAGE_ENERGYBALL=&im_ENERGYBALL,*IMAGE_BILATERUS=&im_BILATERUS,*IMAGE_BALLS=&im_BALLS;\nstruct Missle;\nstruct GameObject{\n int mCrosshairAnimationTimer=0;Missle*mMisslePtr=nullptr;\n void UpdateCrosshairAnimation();void DrawCrosshair(Graphics*,int,int);\n void UpdateFishSongMgr(){}\n virtual ~GameObject()=default;\n};\nstruct Fish:GameObject{\n bool mRainbowFish=false,mInvisible=false;double mPrevVX=1,mVX=1;\n int mTurnAnimationTimer=0,mEatingAnimationTimer=0,mAnimationFrameIndexFish=0,mVXAbs=1,mSwimFrameCounter=0,mGrowthAnimationTimer=0,mVoraciousScreamCounter=0;\n void UpdateRainbow(){assert(false);}void UpdateInvisible(){assert(false);}\n virtual void FishUpdateAnimation();\n};\nstruct Oscar:Fish{};\nstruct Ultra:Fish{void FishUpdateAnimation()override;};\nstruct Breeder:Fish{int mAnimationIndex=0,mSwimAnimationTimer=0;void UpdateAnimations();};\nenum {TYPE_MISSLE=30,SOUND_EXPLOSION4_ID=1,SOUND_EXPLODE_ID=2};\nstruct Seed{int Next(){return 0;}};\nint Rand(){return 0;}\nstruct Manager{\n void AddWidget(GameObject*){}void BringToFront(GameObject*){}void RemoveWidget(GameObject*){}\n};\nstruct Board;\nstruct App{Board*mBoard;Seed*mSeed;void SafeDeleteWidget(GameObject*){}};App*mApp;\nint InterpolateInt(int,int,int,int,bool){assert(false);return 0;}\nvoid NormalizeVector3(float*){assert(false);}\nstruct Missle:GameObject{\n double mXD=0,mYD=0,mVX=0,mVY=0,mSpeedMod=0;int mX=0,mY=0,mWidth=80,mHeight=80,mType=TYPE_MISSLE,mMissleType=0;\n bool mClip=false,mMouseVisible=false,m0x190=false;GameObject*mTarget=nullptr;\n int m0x194=1,m0x198=1,m0x1a8=0,m0x1ac=10,m0x17c=15,m0x180=0,m0x1a0=0,m0x1b0=0,m0x1b4=0;\n Missle(int,int,GameObject*,int);Missle()=default;void Remove();bool IsTargetless();bool Shot(int,int);\n void Draw(Graphics*);void DrawHelper(Graphics*,bool);\n};\nstruct Board{\n Manager manager;Manager*mWidgetManager=&manager;GameObject overlay;GameObject*mBoardOverlay2=&overlay;\n std::vector<Missle*> allocated;Missle*last=nullptr;\n void SpawnMissle(int,int,GameObject*,int);void AddGameObject(Missle*q){allocated.push_back(q);last=q;}\n void RemoveGameObjectFromLists(GameObject*,bool){}void Unk12(){}void PlaySample(int,int,double){}void SpawnShot(int,int,int){}\n ~Board(){for(auto q:allocated)delete q;}\n};\nvoid outputCommands(const Graphics&g){\n std::cout<<"[";bool first=true;\n for(const auto&q:g.commands){if(!first)std::cout<<\',\';first=false;std::cout<<"[\\""<<q.art<<"\\"";for(auto v:q.fields)std::cout<<\',\'<<v;std::cout<<\']\';}\n std::cout<<"]";\n}\n'
DRIVER='\nint main(){\n int type,caseId,step,kind,initial,op,post,pause,draws;\n while(std::cin>>type){\n  if(type==0){\n   std::cin>>caseId>>kind>>initial;\n   Board b;Seed seed;App app{&b,&seed};mApp=&app;\n   Fish f;Breeder breeder;Oscar oscar;Ultra ultra;\n   Fish*t=kind==0?&f:kind==1?static_cast<Fish*>(&breeder):kind==2?static_cast<Fish*>(&oscar):static_cast<Fish*>(&ultra);\n   t->mCrosshairAnimationTimer=initial;\n   int rows;std::cin>>rows;\n   for(int i=0;i<rows;i++){\n    std::cin>>step>>op>>post>>pause>>draws;\n    int accepted=-1;\n    auto action=[&](){\n     if(op==1||op==2){assert(!t->mMisslePtr);b.SpawnMissle(400,250,t,op==1?MISSLE_CLASSIC:MISSLE_ENERGYBALL);}\n     else if(op==3){assert(t->mMisslePtr);t->mMisslePtr->Remove();}\n     else if(op==4||op==5){assert(t->mMisslePtr);t->mMisslePtr->m0x17c=op==4?1:0;accepted=t->mMisslePtr->Shot(440,290);}\n     else if(op==6){assert(!t->mMisslePtr);b.SpawnMissle(400,250,t,MISSLE_BONE);}\n    };\n    if(!post)action();\n    // The real outer Update checks mPause before reaching animation.\n    if(!pause){if(kind==1)breeder.UpdateAnimations();else t->FishUpdateAnimation();}\n    if(post)action();\n    std::cout<<"{\\"case\\":"<<caseId<<",\\"step\\":"<<step<<",\\"timer\\":"<<t->mCrosshairAnimationTimer\n     <<",\\"attached\\":"<<int(t->mMisslePtr!=nullptr)<<",\\"reflected\\":"<<int(t->mMisslePtr&&t->mMisslePtr->m0x190)\n     <<",\\"accepted\\":"<<accepted<<",\\"paint\\":[";\n    for(int d=0;d<draws;d++){if(d)std::cout<<\',\';Graphics g;if(t->mMisslePtr)t->DrawCrosshair(&g,kind==3?40:0,kind==3?40:0);outputCommands(g);}\n    std::cout<<"]}\\n";\n   }\n  }else{\n   int id,frame,reflected,cycle,x,y;std::cin>>id>>kind>>frame>>reflected>>cycle>>x>>y;\n   Missle m;const int kinds[]={MISSLE_CLASSIC,MISSLE_ENERGYBALL,MISSLE_BONE,MISSLE_HEAD1,MISSLE_HEAD2};\n   m.mMissleType=kinds[kind];m.m0x194=frame;m.m0x190=reflected;m.m0x198=cycle;\n   Graphics g;g.mTransX=x;g.mTransY=y;m.Draw(&g);\n   std::cout<<"{\\"case\\":"<<id<<",\\"commands\\":";outputCommands(g);std::cout<<"}\\n";\n  }\n }\n}\n'
def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(a.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,rel
  texts[rel]=norm.decode('utf-8-sig');hashes.append(dict(file=rel,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()))
 board=texts['WinFish/Board.cpp'];obj=texts['WinFish/GameObject.cpp']
 assert 'mCrosshairAnimationTimer = 0;' in extract(obj,'GameObject::GameObject()')
 assert 'theSync->SyncLong(mCrosshairAnimationTimer);' in extract(obj,'void Sexy::GameObject::Sync(DataSync* theSync)')
 bonus=extract(board,'bool Sexy::Board::Unk09(Coin* theCoin)')
 assert re.match(r'\{\s*if \(!mIsBonusRound\)\s*return false;',bonus)
 # Audit assignments and source scope without changing ordinary coin order.
 assignments=[dict(line=i,text=l.strip()) for i,l in enumerate(board.splitlines(),1) if re.search(r'mLastCoinTypeClicked\s*=(?!=)',l)]
 (out/'coin-scope-audit.json').write_text(json.dumps(dict(bonusGuard=bonus[:110],assignments=assignments,ordinaryChange=False),indent=2))
 enum='enum MissleTypes '+extract(texts['WinFish/Missle.h'],'enum MissleTypes')+';\n'
 bodies=[]
 def add(file,sig):bodies.append(sig.replace('Sexy::','')+extract(texts['WinFish/'+file],sig))
 for file,sig in [
 ('GameObject.cpp','void Sexy::GameObject::UpdateCrosshairAnimation()'),
 ('GameObject.cpp','void Sexy::GameObject::DrawCrosshair(Graphics* g, int theX, int theY)'),
 ('Fish.cpp','void Fish::FishUpdateAnimation()'),
 ('Breeder.cpp','void Sexy::Breeder::UpdateAnimations()'),
 ('Ultra.cpp','void Sexy::Ultra::FishUpdateAnimation()'),
 ('Board.cpp','void Sexy::Board::SpawnMissle(int theX, int theY, GameObject* theTarget, int theType)'),
 ('Missle.cpp','Sexy::Missle::Missle(int x, int y, GameObject* theTarget, int theType)'),
 ('Missle.cpp','bool Sexy::Missle::IsTargetless()'),
 ('Missle.cpp','void Sexy::Missle::Remove()'),
 ('Missle.cpp','bool Sexy::Missle::Shot(int x, int y)'),
 ('Missle.cpp','void Sexy::Missle::Draw(Graphics* g)'),
 ('Missle.cpp','void Sexy::Missle::DrawHelper(Graphics* g, bool flag)')]:add(file,sig)
 (out/'oracle.cpp').write_text(enum+PRE+'\n'+'\n'.join(bodies)+'\n'+DRIVER)
 r=subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','-Wno-narrowing','oracle.cpp','-o','oracle'],cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)
 cs=[]
 ops={1:1,7:3,10:1,12:4,16:3,17:2,18:4,22:5,30:3,31:6,33:1,40:4,45:5,50:2,60:3,61:1,85:3}
 for kind,initial,post,variant in itertools.product(range(4),[0,1,3,19],[0,1],[0,1]):
  rows=[]
  for step in range(90):
   rows.append(dict(step=step,op=ops.get(step,0),post=post,pause=int(variant==1 and (12<=step<=15 or 64<=step<=70)),draws=(step+variant)%4))
  cs.append(dict(kind=kind,initial=initial,rows=rows))
 projectiles=[dict(kind=k,frame=f,reflected=r,cycle=c,x=x,y=y) for k in range(5) for f in range(16 if k==0 else 5 if k==1 else 10) for r in [0,1] for c in [1,2,3] for x,y in [(-17,46),(202,275),(579,379)]]
 (out/'cases.json').write_text(json.dumps(dict(clock=cs,projectiles=projectiles)))
 inputs=''
 for i,c in enumerate(cs):
  inputs+=f"0 {i} {c['kind']} {c['initial']} {len(c['rows'])}\n"
  inputs+=''.join(' '.join(str(row[k]) for k in ['step','op','post','pause','draws'])+'\n' for row in c['rows'])
 for i,c in enumerate(projectiles):inputs+='1 '+' '.join(map(str,[i]+[c[k] for k in ['kind','frame','reflected','cycle','x','y']]))+'\n'
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle')],input=inputs,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-target-clock-web.mjs')),str(out/'cases.json')],stdout=f,check=True)
 rows=matched=clockRows=clockMatched=projRows=projMatched=markers=projectileCommands=0;diffs=[]
 for x,y in zip_longest((out/'native.jsonl').open(),(out/'web.jsonl').open()):
  assert x is not None and y is not None
  x,y=json.loads(x),json.loads(y);rows+=1;matched+=x==y
  if 'step'in x:
   clockRows+=1;clockMatched+=x==y;markers+=sum(map(len,x['paint']))
  else:projRows+=1;projMatched+=x==y;projectileCommands+=len(x['commands'])
  if x!=y and len(diffs)<8:diffs.append(dict(native=x,web=y))
 rep=dict(status='matched-scoped' if rows==matched else 'mismatch',scenarios=len(cs),clockRows=clockRows,clockMatched=clockMatched,markerCommands=markers,projectileCases=projRows,projectileMatched=projMatched,projectileCommands=projectileCommands,rows=rows,matched=matched,compiler=a.compiler,hashes=hashes,diffs=diffs,scope='Source-pinned animation functions, GameObject phase/draw, actual SpawnMissle, Missle constructor/Remove/Shot/Draw/DrawHelper/IsTargetless. Stub manager, sounds, RNG and unrelated effects. Scripted target animation stage (not full native Update); actual Web model updateFish/spawn/remove/input shot and Board Draw. Projectile helper actual Graphics with controlled synthetic geometry; not native raster or full native Board. Ordinary visible Fish/Breeder/Oscar/Ultra, targeted classic/energy, Bilaterus fragments. Bonus coin guard audited only.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps({k:v for k,v in rep.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
