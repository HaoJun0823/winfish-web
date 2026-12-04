#!/usr/bin/env python3
"""Pinned native FishTypePet ordinary Adventure projection.
Compiles the real Init, constructor, Update and FishUpdateAnimation bodies,
plus exact in-scope branches of DropCoin, Hungry, HungryBehavior,
FindNearestFood and CollideWithFood. World/renderer/audio side effects are
stubbed; one live pet, supplied target positions, no full Board claim.
"""
import argparse,hashlib,json,pathlib,random,subprocess,math
P=pathlib.Path
PINS={'WinFish/FishTypePet.cpp': 'febd8b4a18f909cfff3917e2676884a282acec3af50228fa1ef0fcf13635471f', 'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206', 'SexyAppFramework/Common.cpp': 'bc66e681830c8fb9e8db6330f801a5c4063c98bb8328d321225add56cf15408e'}
def extract(s,signature):
 a=s.index('{',s.index(signature));b=a+1;depth=1
 while depth:
  depth+=(s[b]=='{')-(s[b]=='}');b+=1
 return s[a:b]
def make_cases():
 rng=random.Random(0xdec2026)
 cases=[]
 for id in [3,13,16,17]:
  for seed in [0,1,17,101,2026,65537,0x7fffffff,0xffffffff]:
   for variant in range(3):
    # constructor trajectory; only initial board position and seed supplied.
    x=[20,275,620][variant];y=[100,240,539][variant]
    cases.append(dict(id=id,seed=seed,globalSeed=(seed^0x13572468)&0xffffffff,
      x=x,y=y,frames=180,override=None,targets=[],battleUntil=0,paused=False))
 # Motion boundary/state/timer/turn matrix. Deliberately overrides native
 # constructor fields as explicit controlled test input, not natural spawn.
 for id in [3,13,16,17]:
  for state in [-1,0,1,2,3,4,5,6,7,8,9]:
   for variant in range(4):
    x=[10.1,174.875,250.125,540.25][variant]
    y=[94.75,115.25,240.25,370.875][variant]
    ov=dict(xd=x,yd=y,vx=[-3.1,0,1.5,4.2][variant],
      vy=[-4,.5,2.75,4.5][variant],prev=[1,-1,-1,1][variant],
      state=state,direction=1 if variant%2==0 else -1,
      specialTimer=[0,39,40,41][variant],stateTimer=[0,19,20,20][variant],
      vxAbs=[0,1,4,5][variant],swim=[0,18,19,11][variant],
      turn=[0,1,-1,19][variant],frame=2,coinTimer=([710,729,929,1230][variant] if id==3 else [2998,2999,3000,3100][variant] if id==16 else [-1550,1570,1571,2000][variant] if id==17 else 0),
      coinInterval=930 if id==3 else 3000 if id==16 else 1570 if id==17 else 0,
      eating=([0,1,9,10][variant] if id==17 else 0),pulse=([-.9,.95,0,.5][variant] if id==16 else 0))
    cases.append(dict(id=id,seed=rng.getrandbits(32),globalSeed=rng.getrandbits(32),x=200,y=200,
      frames=96,override=ov,targets=[],battleUntil=25 if variant%2 else 0,paused=variant==3))
 # Prego post-birth population thresholds, with stationary fish and
 # constructor-independent input positions at the birth boundary.
 for count in [0,1,4,5,9,10,11]:
  for variant in range(4):
   ov=dict(xd=200.95,yd=200.8,vx=1.6,vy=-.5,prev=1,state=1,direction=1,
     specialTimer=39+variant,stateTimer=20,vxAbs=2,swim=19,turn=0,frame=9,
     coinTimer=929,coinInterval=930,eating=0,pulse=0)
   targets=[dict(kind=0,x=350+i,y=250,hp=100,healing=False) for i in range(count)]
   cases.append(dict(id=3,seed=rng.getrandbits(32),globalSeed=rng.getrandbits(32),x=200,y=200,
     frames=48,override=ov,targets=targets,battleUntil=0,paused=False))
 # Gash target ordering, integer-distance ties, healing-only, collisions
 # at strict 20/30 edges, head/alien kills, nearest vs first-contact.
 for i in range(160):
  mode=i%8
  ov=dict(xd=220.25 if i%2 else 220,yd=220.75 if i%3 else 220,vx=rng.choice([-9,-1,0,1,8,9]),
     vy=rng.choice([-4,-.5,0,.5,4]),prev=rng.choice([-1,1]),state=rng.randrange(10),
     direction=rng.choice([-1,1]),specialTimer=i%7,stateTimer=i%21,vxAbs=i%6,swim=i%20,
     turn=rng.choice([-1,0,1]),frame=0,coinTimer=1571 if mode<3 else -1550,
     coinInterval=1570,eating=i%11,pulse=0)
  if mode==0:targets=[dict(kind=0,x=235,y=220,hp=100,healing=False),dict(kind=0,x=220,y=220,hp=100,healing=False)]
  elif mode==1:targets=[dict(kind=0,x=220+i%3*10,y=220,hp=100,healing=False)]
  elif mode==2:targets=[dict(kind=0,x=300,y=100,hp=100,healing=False)]
  elif mode==3:targets=[dict(kind=1,x=180,y=180,hp=100,healing=True)]
  elif mode==4:targets=[dict(kind=2,x=220,y=220,hp=3,healing=False),dict(kind=1,x=180,y=180,hp=3,healing=False)]
  elif mode==5:targets=[dict(kind=1,x=200+(i%3),y=180,hp=1,healing=False),dict(kind=1,x=180,y=180,hp=100,healing=False)]
  elif mode==6:targets=[dict(kind=2,x=250,y=220,hp=100,healing=False),dict(kind=2,x=220,y=220,hp=100,healing=False),dict(kind=1,x=180,y=180,hp=100,healing=False)]
  else:targets=[dict(kind=1,x=rng.randrange(10,470),y=rng.randrange(95,330),hp=rng.choice([2,20,100]),healing=False),dict(kind=0,x=220,y=220,hp=100,healing=False)]
  cases.append(dict(id=17,seed=rng.getrandbits(32),globalSeed=rng.getrandbits(32),x=220,y=220,
    frames=120,override=ov,targets=targets,battleUntil=0,paused=i%9==0))
 return cases

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--native-source',required=True,type=P);ap.add_argument('--out',required=True,type=P);ap.add_argument('--compiler',default='g++');ap.add_argument('--actual-model',action='store_true');args=ap.parse_args()
 out=args.out.resolve();out.mkdir(parents=True,exist_ok=False)
 texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(args.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n')
  if hashlib.sha256(norm).hexdigest()!=pin:raise ValueError('Unpinned '+rel)
  hashes.append(dict(file=rel,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()));texts[rel]=norm.decode('utf-8-sig')
 for name in ['MTRand.cpp','MTRand.h']:
  text='#include <cstdint>\n#include <cstring>\n'+texts['SexyAppFramework/'+name].replace('unsigned long','uint32_t')
  text=text.replace('#include <windows.h>','').replace('#include "Debug.h"','#include <cassert>\n#define DBG_ASSERT(x) assert(x)')
  (out/name).write_text(text)
 pet=texts['WinFish/FishTypePet.cpp'];fish=texts['WinFish/Fish.cpp'];go=texts['WinFish/GameObject.cpp'];board=texts['WinFish/Board.cpp'];widget=texts['SexyAppFramework/Widget.cpp']
 enums=extract(texts['WinFish/GameObject.h'],'enum PetTypes')
 pre=r"""
#include "MTRand.h"
#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <vector>
#include <memory>
#include <string>
#include <array>
using namespace Sexy;
using std::abs;
enum PetTypes __PET_ENUM__;
enum {GAMEMODE_VIRTUAL_TANK=1,TYPE_GUPPY=2,TYPE_FISH_TYPE_PET=3,TYPE_BILATERUS=4,SIZE_SMALL=0,
 ALIEN_DESTRUCTOR=10,ALIEN_GUS=11,SOUND_SONAR_ID=1,SOUND_EEL2_ID=3};
namespace SlotTypes{enum{SLOT_END=1};}
bool gUnkBool06=false;
std::vector<uint32_t> seedDraws,globalDraws;
struct TraceRand {MTRand rng;std::vector<uint32_t>& trace;TraceRand(uint32_t s,std::vector<uint32_t>& t):rng(s),trace(t){}uint32_t Next(){auto raw=rng.Next();trace.push_back(raw);return raw;}};
TraceRand* globalRand;
int Rand(){return globalRand->Next();}int Rand(int n){return globalRand->Next()%n;}
struct Board;struct App{TraceRand* mSeed;Board* mBoard;int mGameMode=0;};App* mApp;
struct Widget{
 int mX=0,mY=0,mWidth=0,mHeight=0,mUpdateCnt=0;
 void Update(){mUpdateCnt++;}
 void Resize(int x,int y,int w,int h){mX=x;mY=y;mWidth=w;mHeight=h;}
 void Move(int,int);
};
struct GameObject:Widget{
 int id=0,mType=0,mVirtualTankId=-1;
 bool removed=false,mClip=false,mMouseVisible=false,mDoFinger=false;
 void* mMisslePtr=nullptr;
 int mVoraciousScreamCounter=0,m0x10c=0,mSpeedySpeedState=0,m0x114=0,mSongId=-1,mPreNamedTypeId=-1,mCanBeEatenDelay=0,mHunger=0;
 void ShowInvisibility(){}void UpdateCrosshairAnimation(){}
 void UpdateCounters();int DetermineCoinDropT(int);
 struct Insets{int mTop=0,mBottom=0;}mMouseInsets;
};
struct Fish:GameObject{
 // Native Fish::Init does not assign mVX on the positive-facing branch.
 // Deliberately use zero-initialized storage, matching the startup oracle.
 double mXD=0,mYD=0,mVX=0,mVY=0,mPrevVX=0,mSpeedMod=0,mUnusedVXWadsworthAddon=0;
 int mXDirection=0,m0x17c=0,mYMax=0,mYMin=0,mXMin=0,mXMax=0,mFoodAte=0,mFoodNeededToGrow=0,mSpecialMovementStateChangeTimer=0,mMovementStateChangeTimer=0,mSwimFrameCounter=0,mVXAbs=0,mAnimationFrameIndexFish=0,mTurnAnimationTimer=0,mEatingAnimationTimer=0,mGrowthAnimationTimer=0,mRainbowFishDeterminant=0,mCoinDropTimer=0,mMovementState=0,mCoinDropT=0,mBoughtTimer=0,mWadsworthVXModCounter=0,mUnusedTimer=0,mSize=0;
 bool mVirtualFish=false,mHasSpecialColors=false,mRainbowFish=false,mBeginner=false,mIsGuppy=false;
 void Init(int,int);Fish()=default;Fish(int x,int y){Init(x,y);mSize=SIZE_SMALL;}
 void RemoveFromGame(bool);
};
struct Alien:GameObject{
 int mAlienType=0;bool mIsPsychosquidHealing=false;double mHealth=100;
 void Remove(bool);
};
struct Bilaterus;
struct Head{double m0x1d8=100;Bilaterus* owner=nullptr;void Die(bool);};
struct Bilaterus:GameObject{
 Head head;Head* mActiveHead=&head;
 Bilaterus(){mType=TYPE_BILATERUS;head.owner=this;}
};
struct Glove{int m0x15c=0;void Update(){}};
struct FishTypePet:Fish{
 int mFishTypePetType=0,m0x248=0,m0x238=0,m0x23c=0,m0x240=0,m0x264=0,m0x260=0;
 double m0x258=0;bool m0x245=false,m0x230=false,m0x250=false,m0x244=true;
 Glove* m0x24c=nullptr;
 FishTypePet(int theX,int theY,int thePetType,bool flag);
 void Update();bool Hungry();bool HungryBehavior();GameObject* FindNearestFood();void CollideWithFood();void DamageAlien(Alien*);
 void FishUpdateAnimation();void DropCoin();void PrestoMorph(int){assert(false);}
};
using Event=std::array<int,3>;
std::vector<Event> events;
struct Board {
 int mTank=4,mGameUpdateCnt=0,m0x2e0=0,m0x2dc=1;bool mPause=false,forcedBattle=false;
 std::vector<Fish*> fish;std::vector<Alien*> aliens;std::vector<Bilaterus*> bil;
 std::vector<Fish*>* mFishList=&fish;std::vector<Alien*>* mAlienList=&aliens;std::vector<Bilaterus*>* mBilaterusList=&bil;
 std::vector<std::unique_ptr<GameObject>> owned;int nextId=0;
 bool AliensInTank();bool IsFirstLevel(){return false;}
 void PlaySample(int sound,int,double){events.push_back({sound,0,0});}
 void MakeAndUnlockMenuButton(int,bool){m0x2e0=m0x2dc;}
 void PlayBirthSound(bool){/* birth location logged by SpawnGuppy */}
 void PlayPunchSound(int){events.push_back({4,0,0});}
 void PlayChompSound(bool){events.push_back({5,0,0});}
 Fish* SpawnGuppy(int x,int y){
  auto f=std::make_unique<Fish>();f->id=nextId++;f->mX=x;f->mY=y;auto raw=f.get();
  fish.push_back(raw);owned.push_back(std::move(f));events.push_back({2,x,y});return raw;
 }
 void GetExoticFoodsRequiredInTank(int*){assert(false);}void GetExoticFoodsInTank(int*){assert(false);}
 int PlayFishSong(int,int){assert(false);return -1;}bool IsSongPlaying(int){assert(false);return false;}void MakeNote(int,int,int,const char*){assert(false);}
};
void Fish::RemoveFromGame(bool){removed=true;auto& xs=mApp->mBoard->fish;xs.erase(std::remove(xs.begin(),xs.end(),this),xs.end());}
void Alien::Remove(bool){removed=true;auto& xs=mApp->mBoard->aliens;xs.erase(std::remove(xs.begin(),xs.end(),this),xs.end());}
void Head::Die(bool){owner->removed=true;auto& xs=mApp->mBoard->bil;xs.erase(std::remove(xs.begin(),xs.end(),owner),xs.end());}
"""
 # virtual destructor required for the owned test-world objects
 pre=pre.replace('struct GameObject:Widget{','struct GameObject:Widget{\n virtual ~GameObject()=default;')
 pre=pre.replace('__PET_ENUM__',enums)
 # Exact bodies, except the Board forcedBattle flag supplies a synthetic
 # invasion in cases without target entities (source equivalent to an
 # alien existing outside this projection); implemented by overriding
 # the harness world's list-presence query, not changing pet source.
 body='\n'.join([
  'void Widget::Move(int theNewX,int theNewY)'+extract(widget,'void Widget::Move(int theNewX, int theNewY)'),
  'void GameObject::UpdateCounters()'+extract(go,'void GameObject::UpdateCounters()'),
  'int GameObject::DetermineCoinDropT(int supposedTime)'+extract(go,'int Sexy::GameObject::DetermineCoinDropT(int supposedTime)'),
  'void Fish::Init(int theX,int theY)'+extract(fish,'void Fish::Init(int theX, int theY)'),
  'FishTypePet::FishTypePet(int theX,int theY,int thePetType,bool flag):Fish(theX,theY)'+extract(pet,'Sexy::FishTypePet::FishTypePet(int theX, int theY, int thePetType, bool flag)'),
  'void FishTypePet::Update()'+extract(pet,'void Sexy::FishTypePet::Update()'),
  'void FishTypePet::FishUpdateAnimation()'+extract(pet,'void Sexy::FishTypePet::FishUpdateAnimation()'),
  'void FishTypePet::DamageAlien(Alien* theAlien)'+extract(pet,'void Sexy::FishTypePet::DamageAlien(Alien* theAlien)'),
 ])
 # The below branches are verbatim selections of the native functions;
 # only unsupported branches are omitted. Validate source hash above.
 drop=extract(pet,'void Sexy::FishTypePet::DropCoin()')
 body+='\nvoid FishTypePet::DropCoin(){\n'+drop[1:drop.index('if (mFishTypePetType == PET_PREGO)')]
 for i,name in enumerate(['PET_PREGO','PET_GASH','PET_AMP']):
  cond='if (mFishTypePetType == '+name+')'
  body+=('' if i==0 else 'else ')+cond+extract(drop,cond)+'\n'
 body+='}\n'
 hungry=extract(pet,'bool Sexy::FishTypePet::Hungry()')
 cond='if (mFishTypePetType == PET_GASH)'
 body+='bool FishTypePet::Hungry(){'+cond+extract(hungry,cond)+'return false;}\n'
 h=extract(pet,'bool Sexy::FishTypePet::HungryBehavior()')
 body+='bool FishTypePet::HungryBehavior(){GameObject* aFood=FindNearestFood();if(mSpecialMovementStateChangeTimer>=5&&aFood!=nullptr){mSpecialMovementStateChangeTimer=0;'+extract(h,'else if (mFishTypePetType == PET_GASH)')[1:-1]+'}if(aFood)CollideWithFood();return false;}\n'
 nearest=extract(pet,'Sexy::GameObject* Sexy::FishTypePet::FindNearestFood()')
 body+='GameObject* FishTypePet::FindNearestFood(){int aDist=10000;GameObject* aRet=nullptr;'+extract(nearest,'else if (mFishTypePetType == PET_GASH)')[1:-1]+'return aRet;}\n'
 collide=extract(pet,'void Sexy::FishTypePet::CollideWithFood()')
 body+='void FishTypePet::CollideWithFood()'+extract(collide,'else if (mFishTypePetType == PET_GASH)')+'\n'
 body+='bool Board::AliensInTank(){if(forcedBattle)return true;'+extract(board,'bool Sexy::Board::AliensInTank()')[1:-1]+'}\n'
 driver=r"""
void nums(const std::vector<uint32_t>& v){std::cout<<'[';for(size_t i=0;i<v.size();i++){if(i)std::cout<<',';std::cout<<v[i];}std::cout<<']';}
void output(int caseId,int frame,FishTypePet& p,Board& b){
 std::cout<<"{\"case\":"<<caseId<<",\"tick\":"<<frame<<",\"state\":["<<p.mX<<','<<p.mY<<','<<p.mXD<<','<<p.mYD<<','<<p.mVX<<','<<p.mVY<<','<<p.mPrevVX<<','<<p.mTurnAnimationTimer<<','<<p.mAnimationFrameIndexFish<<','<<p.mUpdateCnt<<','<<p.mSpeedMod<<','<<p.mMovementState<<','<<p.mXDirection<<','<<p.mSpecialMovementStateChangeTimer<<','<<p.mMovementStateChangeTimer<<','<<p.mVXAbs<<','<<p.mSwimFrameCounter<<','<<p.mCoinDropTimer<<','<<(p.mFishTypePetType==PET_BLIP?0:p.mCoinDropT)<<','<<p.mEatingAnimationTimer<<','<<p.m0x258<<"],\"seed\":";nums(seedDraws);std::cout<<",\"global\":";nums(globalDraws);
 std::cout<<",\"events\":[";for(size_t i=0;i<events.size();i++){if(i)std::cout<<',';std::cout<<'['<<events[i][0]<<','<<events[i][1]<<','<<events[i][2]<<']';}
 std::cout<<"],\"targets\":[";for(size_t i=0;i<b.owned.size();i++){
  if(i)std::cout<<',';auto o=b.owned[i].get();double hp=100;if(auto a=dynamic_cast<Alien*>(o))hp=a->mHealth;else if(auto h=dynamic_cast<Bilaterus*>(o))hp=h->head.m0x1d8;
  std::cout<<'['<<o->id<<','<<o->mX<<','<<o->mY<<','<<hp<<','<<(o->removed?1:0)<<']';
 }
 std::cout<<"]}\n";
}
int main(){
 std::cout<<std::setprecision(17);
 int caseId,id,x,y,frames,over,nt,battleUntil,paused;uint32_t seed,globalSeed;
 while(std::cin>>caseId>>id>>seed>>globalSeed>>x>>y>>frames>>over>>nt>>battleUntil>>paused){
  seedDraws.clear();globalDraws.clear();events.clear();
  TraceRand rng(seed,seedDraws),global(globalSeed,globalDraws);globalRand=&global;Board b;App a{&rng,&b,0};mApp=&a;
  FishTypePet p(x,y,id,false);
  if(over){
   std::cin>>p.mXD>>p.mYD>>p.mVX>>p.mVY>>p.mPrevVX>>p.mMovementState>>p.mXDirection
    >>p.mSpecialMovementStateChangeTimer>>p.mMovementStateChangeTimer>>p.mVXAbs>>p.mSwimFrameCounter
    >>p.mTurnAnimationTimer>>p.mAnimationFrameIndexFish>>p.mCoinDropTimer>>p.mCoinDropT>>p.mEatingAnimationTimer>>p.m0x258;
   p.Move(p.mXD,p.mYD);
  }
  for(int i=0;i<nt;i++){
   int kind,tx,ty,healing;double hp;std::cin>>kind>>tx>>ty>>hp>>healing;
   std::unique_ptr<GameObject> obj;
   if(kind==0){auto t=std::make_unique<Fish>();b.fish.push_back(t.get());obj=std::move(t);}
   else if(kind==1){auto t=std::make_unique<Alien>();t->mHealth=hp;t->mIsPsychosquidHealing=healing;b.aliens.push_back(t.get());obj=std::move(t);}
   else{auto t=std::make_unique<Bilaterus>();t->head.m0x1d8=hp;b.bil.push_back(t.get());obj=std::move(t);}
   obj->id=b.nextId++;obj->mX=tx;obj->mY=ty;b.owned.push_back(std::move(obj));
  }
  output(caseId,0,p,b);
  for(int f=1;f<=frames;f++){
   seedDraws.clear();globalDraws.clear();events.clear();
   b.mGameUpdateCnt=200+f;b.mPause=paused&&f%11==0;b.forcedBattle=f<=battleUntil;
   p.Update();output(caseId,f,p,b);
  }
 }
}
"""
 (out/'oracle.cpp').write_text(pre+body+driver)
 msvc=P(args.compiler).name.lower() in ['cl','cl.exe']
 cmd=[args.compiler,'/nologo','/std:c++17','/EHsc','/O2','oracle.cpp','MTRand.cpp','/Fe:oracle.exe'] if msvc else [args.compiler,'-std=c++17','-O2','-ffp-contract=off','oracle.cpp','MTRand.cpp','-o','oracle']
 r=subprocess.run(cmd,cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)
 cases=make_cases();(out/'cases.json').write_text(json.dumps(cases))
 keys=['xd','yd','vx','vy','prev','state','direction','specialTimer','stateTimer','vxAbs','swim','turn','frame','coinTimer','coinInterval','eating','pulse']
 with (out/'inputs.txt').open('w') as f:
  for i,c in enumerate(cases):
   f.write(' '.join(map(str,[i,c['id'],c['seed'],c['globalSeed'],c['x'],c['y'],c['frames'],int(c['override'] is not None),len(c['targets']),c['battleUntil'],int(c['paused'])]))+'\n')
   if c['override'] is not None:f.write(' '.join(str(c['override'][k]) for k in keys)+'\n')
   for t in c['targets']:f.write(' '.join(map(str,[t['kind'],t['x'],t['y'],t['hp'],int(t['healing'])]))+'\n')
 exe=out/('oracle.exe' if msvc else 'oracle')
 with (out/'inputs.txt').open() as i,(out/'native.jsonl').open('w') as o:subprocess.run([str(exe)],stdin=i,stdout=o,check=True,timeout=90)
 with (out/'web.jsonl').open('w') as o:subprocess.run(['node',str(P(__file__).with_name('native-pet-web.mjs')),str(out/'cases.json')],stdout=o,check=True,timeout=90)
 rows=matched=draws=0;diff=[];maxError=0;families={};ctor=ctorMatched=0
 from itertools import zip_longest
 with (out/'native.jsonl').open() as aa,(out/'web.jsonl').open() as bb:
  for a,b in zip_longest(aa,bb):
   if a is None or b is None:raise ValueError('Row count mismatch')
   a,b=json.loads(a),json.loads(b);rows+=1;draws+=len(a['seed'])+len(a['global'])
   family=str(cases[a['case']]['id']);stat=families.setdefault(family,{'rows':0,'matched':0});stat['rows']+=1
   fields=[]
   for k in a:
    if k=='state':
     if len(a[k])!=len(b[k]):fields.append(k);continue
     for i,(x,y) in enumerate(zip(a[k],b[k])):
      if i in [2,3,4,5,6,10,20]:
       err=abs(x-y);maxError=max(maxError,err)
       if err>1e-9:fields.append('state:'+str(i))
      elif x!=y:fields.append('state:'+str(i))
    elif a[k]!=b[k]:fields.append(k)
   if a['tick']==0:ctor+=1;ctorMatched+=not fields
   if not fields:matched+=1;stat['matched']+=1
   elif len(diff)<25:diff.append(dict(case=a['case'],tick=a['tick'],fields=fields,native=a,web=b))
 report=dict(status='matched-scoped' if matched==rows else 'mismatch',cases=len(cases),rows=rows,matched=matched,initRows=ctor,initMatched=ctorMatched,draws=draws,maxAbsoluteFloatError=maxError,families=families,diffs=diff,compiler=args.compiler,hashes=hashes,
  scope='Actual extracted constructor, Fish::Init, GameObject::UpdateCounters, ordinary FishTypePet::Update and FishUpdateAnimation, selected pet branches; zero initialized Fish::mVX, integer Widget::Move; supplied world targets, symbolic callbacks, no full native Board.')
 if args.actual_model:
  with (out/'actual-model.jsonl').open('w') as o:subprocess.run(['node',str(P(__file__).with_name('native-pet-model-web.mjs')),str(out/'cases.json')],stdout=o,check=True,timeout=90)
  chosen={i for i,c in enumerate(cases) if c['override'] is None and not c['targets'] and not c['battleUntil'] and not c['paused']}
  with (out/'native.jsonl').open() as aa,(out/'actual-model.jsonl').open() as bb:
   selected=(a for a in map(json.loads,aa) if a['case'] in chosen)
   actual=list(map(json.loads,bb));expected=list(selected)
   same=len(actual)==len(expected) and all(x==y for x,y in zip(actual,expected))
  report['actualModel']=dict(cases=len(chosen),rows=len(actual),expected=len(expected),matched=same,scope='Actual Tank1Model pet callbacks, isolated post-Board constructor RNG inputs, no targets')
  if not same:report['status']='mismatch'
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diff:print(json.dumps(diff[0],indent=2))
 if report['status']!='matched-scoped':raise SystemExit(1)
if __name__=='__main__':main()
