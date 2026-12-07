#!/usr/bin/env python3
# Actual source drawing requests for ordinary fish/pets/aliens.
import argparse,hashlib,json,pathlib,subprocess,runpy,re,itertools
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/Breeder.cpp': '0efe1b7dfd276286dc88c283fd79938351f4b003639810eecef8cab3e8f737be', 'WinFish/Oscar.cpp': '9067279db3348c661e502d0f4d418390a5d410133c45db2a4959be06f0101a1d', 'WinFish/Ultra.cpp': 'af7f155fef10af11a3dab4d4677eec131aa5d104232e355f53766890178e5140', 'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/FishTypePet.cpp': 'febd8b4a18f909cfff3917e2676884a282acec3af50228fa1ef0fcf13635471f', 'WinFish/Alien.cpp': '8836bb59b248dd8993e62e08aa9822b2f2ff0fdbe111b3b4225c24c119b88062', 'WinFish/Res.h': 'e54f4a56b42b21e4dc018f7d45dff7792adf5bd8695676d9774c65a1510aa25b', 'WinFish/Alien.h': '941da23baa1a0e58dd54fa5de754aff0fce8e1377e52abd5d359ba1e4760a9b1', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de'}
SHAPES={'SMALLSWIM': [80, 80, 10, 5], 'HUNGRYSWIM': [80, 80, 10, 5], 'SMALLTURN': [80, 80, 10, 5], 'HUNGRYTURN': [80, 80, 10, 5], 'SMALLEAT': [80, 80, 10, 5], 'HUNGRYEAT': [80, 80, 10, 5], 'BREEDER': [80, 80, 10, 9], 'HUNGRYBREEDER': [80, 80, 10, 12], 'ULTRA': [160, 160, 10, 4], 'SMALLDIE': [80, 80, 10, 5], 'PREGO': [80, 80, 10, 4], 'BLIP': [80, 80, 10, 2], 'AMP': [160, 60, 10, 2], 'AMPCHARGE': [160, 60, 10, 2], 'GASH': [80, 80, 10, 3], 'GUS': [160, 160, 10, 3], 'BALROG': [160, 160, 10, 2], 'PSYCHOSQUID': [160, 160, 10, 5], 'DESTRUCTOR': [160, 160, 10, 2], 'ULYSSES': [160, 160, 10, 3], 'SYLV': [160, 160, 10, 2], 'MINISYLV': [80, 80, 10, 2], 'BOSS': [160, 160, 10, 2], 'HEALTHBAR': [100, 10, 1, 1], 'HEALTHBARTUBE': [104, 14, 1, 1], 'CROSSHAIR': [80, 80, 5, 1], 'MISCITEMS': [50, 50, 3, 1], 'ZZZ': [20, 20, 1, 1], 'SIMCARNIVORE': [80, 80, 10, 16], 'SIMSWIM1': [80, 80, 10, 5], 'SIMSWIM2': [80, 80, 10, 5], 'SIMSWIM3': [80, 80, 10, 5], 'SIMEAT1': [80, 80, 10, 5], 'SIMEAT2': [80, 80, 10, 5], 'SIMEAT3': [80, 80, 10, 5], 'SIMTURN1': [80, 80, 10, 5], 'SIMTURN2': [80, 80, 10, 5], 'SIMTURN3': [80, 80, 10, 5]}
PRE='\n#include <iostream>\n#include <vector>\n#include <string>\n#include <cmath>\n#include <cstdlib>\n#include <cassert>\n#include <array>\n#include <map>\nusing std::abs;\nstruct Rect{int mX=0,mY=0,mWidth=0,mHeight=0;Rect(){}Rect(int x,int y,int w,int h):mX(x),mY(y),mWidth(w),mHeight(h){}};\nstruct Color{int mRed,mGreen,mBlue,mAlpha;Color(int r=255,int g=255,int b=255,int a=255):mRed(r),mGreen(g),mBlue(b),mAlpha(a){}static Color White;};\nColor Color::White(255,255,255);\nstruct Image{std::string name;int cw,ch,cols,rows,mWidth,mHeight;Image(const char*n,int w,int h,int c,int r):name(n),cw(w),ch(h),cols(c),rows(r),mWidth(w*c),mHeight(h*r){}};\nstd::map<int,Image*> images;\nImage* GetImageById(int id){return images.at(id);}\nstruct Graphics{\n enum{DRAWMODE_NORMAL=0,DRAWMODE_ADDITIVE=1};bool colorize=false,fast=false;Color c;int mode=0;\n struct Command{std::string art;std::array<int,14> fields;};std::vector<Command> commands;\n void SetColor(const Color& x){c=x;}void SetColorizeImages(bool v){colorize=v;}void SetDrawMode(int v){mode=v;}void SetFastStretch(bool v){fast=v;}\n void emit(Image*i,Rect d,Rect s,bool mirror){Color k=colorize?c:Color::White;commands.push_back({i->name,{s.mX,s.mY,s.mWidth,s.mHeight,d.mX,d.mY,d.mWidth,d.mHeight,int(mirror),mode,k.mRed,k.mGreen,k.mBlue,k.mAlpha}});}\n void DrawImageMirror(Image*i,Rect d,Rect s,bool m){emit(i,d,s,m);}\n void DrawImageMirror(Image*i,int x,int y,Rect s,bool m){emit(i,Rect(x,y,s.mWidth,s.mHeight),s,m);}\n void DrawImage(Image*i,int x,int y,Rect s){emit(i,Rect(x,y,s.mWidth,s.mHeight),s,false);}\n void DrawImage(Image*i,int x,int y){DrawImage(i,x,y,Rect(0,0,i->mWidth,i->mHeight));}\n void DrawImageCel(Image*i,int x,int y,int cel){DrawImageCel(i,x,y,cel%i->cols,cel/i->cols);}\n void DrawImageCel(Image*i,int x,int y,int col,int row){DrawImage(i,x,y,Rect(col*i->cw,row*i->ch,i->cw,i->ch));}\n};\nstruct Board{int mPetsInTank[24]={};bool mAlwaysShowWhenHungry=false;int mTank=4;void*mCyraxPtr=nullptr;bool battle=false;bool AliensInTank(){return battle;}};\nstruct App{Board*mBoard;bool Is3DAccelerated(){return true;}bool IsScreenSaver(){return false;}};App*mApp;\nint gWadsworthTimer=0,gWadsworthX=0,gWadsworthY=0,gUnkInt02=0,gUnkInt05=0,gUnkInt06=0;bool gZombieMode=false;\nenum{SIZE_SMALL=0,SIZE_MEDIUM=1,SIZE_LARGE=2,SIZE_STAR=3,TYPE_STAR_GUPPY=3,KILGORE=999,PET_BLIP=13};\nstruct Shadow{double m0x168=1;};\nstruct GameObject{\n int mHunger=500,mHungerAnimationTimer=0,mTimesFedToday=0,mInvisibleTimer=0,mCrosshairAnimationTimer=0;\n bool mInvisible=false;void*mMisslePtr=nullptr;int mPreNamedTypeId=-1;\n void UpdateFishSongMgr(){}bool DrawInvisibleEffect(Graphics*,Image*,Rect,bool){assert(false);return false;}\n bool IsHungryVisible();bool IsHungryBlipPointer(int);void SetColorHelper(Graphics*,const Color&);void DrawCrosshair(Graphics*,int,int);\n};\nstruct Fish:GameObject{\n double mXD=0,mYD=0,mVX=0,mPrevVX=0;bool mForwardlyChallenged=false,mIsGuppy=true,mHasSpecialColors=false;\n int mSize=0,mTurnAnimationTimer=0,mAnimationFrameIndexFish=0,mGrowthAnimationTimer=0,mEatingAnimationTimer=0,mVoraciousScreamCounter=0;\n Shadow*mShadowPtr=nullptr;std::string mName;Color mColors[3];\n void Draw(Graphics*);virtual void DrawFish(Graphics*,bool);Image* GetImageToDraw(bool);void DrawName(Graphics*,bool){assert(false);}\n};\nstruct Breeder:Fish{int mAnimationIndex=0;void Draw(Graphics*);void DrawBreeder(Graphics*,bool);int GetRowToDraw(bool);};\nstruct Oscar:Fish{void DrawFish(Graphics*,bool)override;};\nstruct Ultra:Fish{void DrawFish(Graphics*,bool)override;};\nstruct FishTypePet:Fish{\n int mCoinDropT=1000,mCoinDropTimer=0,m0x260=0;double m0x258=0;bool m0x245=false;\n int kind=0;\n void DrawFish(Graphics*g,bool mirror)override{if(kind==4)DrawPrego(g,mirror);else if(kind==5)DrawCommonPet(g,GetImageById(IMAGE_BLIP_ID),mirror);else if(kind==6)DrawAmp(g,mirror);else DrawGash(g,mirror);}\n void DrawPrego(Graphics*,bool);void DrawCommonPet(Graphics*,Image*,bool);void DrawAmp(Graphics*,bool);void DrawGash(Graphics*,bool);\n};\nstruct Alien:GameObject{\n int mAlienType=4,mAnimIndex=0,mSpecialAnimTimer=0,mTurnAnimTimer=0,mHitFlashTimer=0,mSpawnAnimationTimer=0,mHeight=160;double mVX=0,mHealth=100,mMaxHealth=100;bool mIsPsychosquidHealing=false;\n void Draw(Graphics*);void DrawAlien(Graphics*,bool);\n};\n'
DRIVER='\nint main(){\n int cid,kind,size,growth,frame,turn,eat,hunger,fade,blip,timer,interval,clicks,battle,spawn,hit,special,healing,mark;\n double vx,prev,pulse,health;\n while(std::cin>>cid>>kind>>size>>growth>>frame>>turn>>eat>>hunger>>fade>>blip>>vx>>prev>>timer>>interval>>clicks>>battle>>pulse>>spawn>>hit>>special>>healing>>health>>mark){\n  Board b;App app{&b};mApp=&app;b.mPetsInTank[13]=blip;b.battle=battle;Graphics g;\n  Fish fish;Breeder breeder;Oscar oscar;Ultra ultra;FishTypePet pet;Alien alien;\n  if(kind<8){\n   Fish* f=kind==0?&fish:kind==1?static_cast<Fish*>(&breeder):kind==2?static_cast<Fish*>(&oscar):kind==3?static_cast<Fish*>(&ultra):static_cast<Fish*>(&pet);\n   f->mSize=size;f->mGrowthAnimationTimer=growth;f->mAnimationFrameIndexFish=frame;f->mTurnAnimationTimer=turn;f->mEatingAnimationTimer=eat;\n   f->mHunger=hunger;f->mHungerAnimationTimer=fade;f->mVX=vx;f->mPrevVX=prev;\n   if(mark>=0&&kind<4){f->mMisslePtr=f;f->mCrosshairAnimationTimer=mark%20;}\n   if(kind==1){breeder.mAnimationIndex=frame;breeder.Draw(&g);}\n   else{if(kind>=4){pet.kind=kind;pet.mCoinDropTimer=timer;pet.mCoinDropT=interval;pet.m0x260=clicks;pet.m0x258=pulse;}f->Draw(&g);}\n  }else{\n   const int types[]={ALIEN_GUS,ALIEN_BALROG,ALIEN_PSYCHOSQUID,ALIEN_DESTRUCTOR,ALIEN_ULYSEES};\n   const int max[]={100,130,260,150,220};\n   alien.mAlienType=types[kind-8];alien.mAnimIndex=frame;alien.mTurnAnimTimer=turn;alien.mVX=vx;alien.mSpawnAnimationTimer=spawn;alien.mHitFlashTimer=hit;alien.mSpecialAnimTimer=special;alien.mIsPsychosquidHealing=healing;alien.mHealth=health;alien.mMaxHealth=max[kind-8];\n   alien.Draw(&g);\n  }\n  std::cout<<"{\\"case\\":"<<cid<<",\\"commands\\":[";\n  bool first=true;for(auto &q:g.commands){\n   // Zero-width healthbar request cannot emit a raster operation in\n   // either renderer; compare nonempty image requests.\n   if(q.fields[2]<=0||q.fields[3]<=0||q.fields[6]<=0||q.fields[7]<=0)continue;\n   if(!first)std::cout<<\',\';first=false;std::cout<<"[\\""<<q.art<<"\\"";for(auto v:q.fields)std::cout<<\',\'<<v;std::cout<<\']\';\n  }std::cout<<"]}\\n";\n }\n}\n'
def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(a.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,rel
  texts[rel]=norm.decode('utf-8-sig');hashes.append(dict(file=rel,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()))
 enum='enum ResourceId '+extract(texts['WinFish/Res.h'],'enum ResourceId')+';\n'
 enum+='enum AlienTypes '+extract(texts['WinFish/Alien.h'],'enum AlienTypes')+';\n'
 defs='\n'.join(f'Image im_{name}("{name}",{",".join(map(str,shape))});Image* IMAGE_{name}=&im_{name};' for name,shape in SHAPES.items())
 # Image IDs are the actual Res.h enum, not assumed adjacent numbers.
 defs+='\nstruct Init{Init(){' + ''.join(f'images[IMAGE_{name}_ID]=IMAGE_{name};' for name in SHAPES)+'}} init;\n'
 pre=PRE.replace('struct Board{',defs+'\nstruct Board{')
 bodies=[]
 def add(file,sig):
  name=sig.replace('Sexy::','')
  # Native source binds temporary Color to non-const reference. The
  # fixture makes the parameter const, leaving exact body unchanged.
  name=name.replace('Color& theColor','const Color& theColor')
  bodies.append(name+extract(texts['WinFish/'+file],sig))
 for file,sig in [
  ('Fish.cpp','void Fish::Draw(Graphics* g)'),
  ('Fish.cpp','void Sexy::Fish::DrawFish(Graphics* g, bool mirror)'),
  ('Fish.cpp','Image* Sexy::Fish::GetImageToDraw(bool theFlag)'),
  ('Breeder.cpp','void Sexy::Breeder::Draw(Graphics* g)'),
  ('Breeder.cpp','void Sexy::Breeder::DrawBreeder(Graphics* g, bool mirror)'),
  ('Breeder.cpp','int Sexy::Breeder::GetRowToDraw(bool hungry)'),
  ('Oscar.cpp','void Sexy::Oscar::DrawFish(Graphics* g, bool mirror)'),
  ('Ultra.cpp','void Sexy::Ultra::DrawFish(Graphics* g, bool mirror)'),
  ('GameObject.cpp','void Sexy::GameObject::SetColorHelper(Graphics* g, Color& theColor)'),
  ('GameObject.cpp','void Sexy::GameObject::DrawCrosshair(Graphics* g, int theX, int theY)'),
  ('GameObject.cpp','bool Sexy::GameObject::IsHungryVisible()'),
  ('GameObject.cpp','bool Sexy::GameObject::IsHungryBlipPointer(int theTreshold)'),
  ('FishTypePet.cpp','void Sexy::FishTypePet::DrawPrego(Graphics* g, bool mirror)'),
  ('FishTypePet.cpp','void Sexy::FishTypePet::DrawCommonPet(Graphics* g, Image* theImage, bool mirror)'),
  ('FishTypePet.cpp','void Sexy::FishTypePet::DrawAmp(Graphics* g, bool mirror)'),
  ('FishTypePet.cpp','void Sexy::FishTypePet::DrawGash(Graphics* g, bool mirror)'),
  ('Alien.cpp','void Sexy::Alien::Draw(Graphics* g)'),
  ('Alien.cpp','void Sexy::Alien::DrawAlien(Graphics* g, bool mirror)')]:add(file,sig)
 (out/'oracle.cpp').write_text('#include <cstdint>\n'+enum+pre+'\n'+'\n'.join(bodies)+'\n'+DRIVER)
 r=subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','oracle.cpp','-o','oracle'],cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)
 cs=[]
 defaults=dict(kind=0,size=0,growth=0,frame=4,turn=0,eat=0,hunger=500,fade=0,blip=1,vx=0.2,prev=-1,timer=0,interval=1000,clicks=0,battle=0,pulse=0,spawn=0,hit=0,special=0,healing=0,health=100,mark=-1)
 def add(**kw):cs.append(dict(defaults,**kw))
 for k in range(4):
  sizes=range(5) if k==0 else range(3) if k==1 else [0]
  for size,growth,turn,eat,hunger,fade,vx,prev in itertools.product(sizes,[0,1,3,4,7,10] if k<2 else [0],[-3,0,3],[0,4],[299,300,301,499,500],[0,1,5],[-1.2,-.2,0,.2,1.2],[-1,1]):
   # All source rows are ordinary fish; frame varies deterministically.
   add(kind=k,size=size,growth=growth,turn=turn,eat=eat,hunger=hunger,fade=fade,vx=vx,prev=prev,blip=len(cs)%2,mark=[-1,0,7,19][len(cs)%4],frame=len(cs)%10)
 for k in range(4,8):
  times=[-20,-1,0,799,800,801,809,810,811,994,995,996,999,1000,1001] if k in [4,6] else [0]
  for timer,turn,vx,prev,eat,clicks,pulse,battle in itertools.product(times,[-3,0,3],[-.2,0,.2,1.2],[-1,1],[0,4] if k==7 else [0],[0,1,2] if k==6 else [0],[-.6,-.1,0,.49] if k==6 else [0],[0,1] if k==6 else [0]):
   add(kind=k,timer=timer,turn=turn,vx=vx,prev=prev,eat=eat,clicks=clicks,pulse=pulse,battle=battle,frame=len(cs)%10)
 for k in range(8,13):
  for turn,vx,spawn,hit,special,healing,health,blip in itertools.product([-3,0,3],[-1,0,1],[0,1,5,9,10,15],[0,1,5,9],[0,1,5,9,10,20] if k>=10 else [0],[0,1] if k==10 else [0],[0,37,500],[0,1]):
   add(kind=k,turn=turn,vx=vx,spawn=spawn,hit=hit,special=special,healing=healing,health=health,blip=blip,frame=len(cs)%10)
 # Moderate deterministic coverage from the full Cartesian product;
 # keep every boundary via regular stride plus all pet cases.
 cs=[c for i,c in enumerate(cs) if (c['kind'] in [4,5,7] or i%7==0) and not (c['kind']==4 and c['timer']>=c['interval'])]
 # Prego::DropCoin resets timer to zero at >= interval, before Draw.
 # Retain initial raw invalid-frame mismatch report in the evidence;
 # do not treat impossible timer states as ordinary atlas parity.
 (out/'cases.json').write_text(json.dumps(cs));(out/'shapes.json').write_text(json.dumps(SHAPES))
 keys=list(defaults);(out/'inputs.txt').write_text(''.join(' '.join(map(str,[i]+[c[k] for k in keys]))+'\n' for i,c in enumerate(cs)))
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle')],input=(out/'inputs.txt').read_text(),text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-ordinary-draw-web.mjs')),str(out/'cases.json'),str(out/'shapes.json')],stdout=f,check=True)
 matched=commands=0;diffs=[]
 from itertools import zip_longest
 for x,y in zip_longest((out/'native.jsonl').open(),(out/'web.jsonl').open()):
  assert x is not None and y is not None
  x,y=json.loads(x),json.loads(y);commands+=len(x['commands'])
  if x==y:matched+=1
  elif len(diffs)<8:diffs.append({'input':cs[x['case']],'native':x,'web':y})
 rep=dict(status='matched-scoped' if matched==len(cs) else 'mismatch',cases=len(cs),matched=matched,imageRequests=commands,compiler=a.compiler,hashes=hashes,diffs=diffs,scope='Actual Fish/Breeder Draw, Fish/Oscar/Ultra DrawFish, GameObject hunger/color/crosshair, selected FishTypePet Draw methods and Alien Draw/DrawAlien. Ordinary visible unnamed non-special-color fish and pets, synthetic image geometry. Isolated source graphics requests, not raster or full native Board. Gus invalid frame10 excluded; missile marker phase supplied as test input.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps({k:v for k,v in rep.items() if k not in ('hashes','diffs')},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
