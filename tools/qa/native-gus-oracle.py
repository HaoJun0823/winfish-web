#!/usr/bin/env python3
"""Actual native Alien::Update for ordinary Gus, plus native collision,
animation, removal and particle functions. Fixed stationary target fixtures;
native pointer-set order is deliberately fixed by contiguous allocation.
The Shot ctor's initial mShotType is explicitly zero (source reads it
before assignment). OS services and Board object ownership are mapped."""
import argparse,hashlib,json,pathlib,random,subprocess,math
from itertools import zip_longest
P=pathlib.Path
PINS={'WinFish/Alien.cpp': '8836bb59b248dd8993e62e08aa9822b2f2ff0fdbe111b3b4225c24c119b88062', 'WinFish/Alien.h': '941da23baa1a0e58dd54fa5de754aff0fce8e1377e52abd5d359ba1e4760a9b1', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'WinFish/WinFishApp.cpp': '82021d1712dede5199b3724ce487157380361f5de47223c99a3c1d89114781b0', 'WinFish/Shot.cpp': '9ef7024ba9565ff2e35bdb621c86fef7df39bf27918671075989c5629223e06d', 'WinFish/Food.cpp': '713caeb88e24d70bfec5a0a342a204093f717578ea6c2e1aa9507d0b917ec11e', 'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/BubbleMgr.cpp': '991e9ab30716908204591f5b8dc2353479a2ebcc42c642c43a269b86f2994366', 'WinFish/Res.h': 'e54f4a56b42b21e4dc018f7d45dff7792adf5bd8695676d9774c65a1510aa25b', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206'}
def extract(text,signature):
 start=text.index('{',text.index(signature));depth=1;end=start+1
 while depth:
  depth+=(text[end]=='{')-(text[end]=='}');end+=1
 return text[start:end]

KEYS=['x','y','vx','vy','prev','health','age','spawn','hitFlash','turn','frame','swim','worldX','worldY','chaseDelay','movementState','movementChange','steerCounter','targetVX','targetVY','special','foundFood']
def cases():
 r=random.Random(261205);cs=[]
 def add(frames,foods=(),fish=(),cap=0,other=0,paused=False,**kw):
  state=dict(x=200.25,y=200.75,vx=3,vy=0,prev=1,health=100,age=0,spawn=0,hitFlash=0,turn=0,frame=1,swim=0,worldX=200,worldY=200,chaseDelay=0,movementState=0,movementChange=20,steerCounter=40,targetVX=0,targetVY=0,special=0,foundFood=0)
  state.update(kw);cs.append(dict(seed=r.getrandbits(32),globalSeed=r.getrandbits(32),frames=frames,state=state,foods=list(foods),fish=list(fish),cap=cap,other=other,paused=paused))
 # Spawn, idle, direction changes, all 10 initial motion states and walls.
 for i in range(80):
  x=r.choice([-10.25,0,200.25,490.75]);y=r.choice([84.75,200.75,291.5])
  add(96,x=x,y=y,worldX=int(x),worldY=int(y),vx=r.choice([-3,-1.6,0,1.6,3]),vy=r.choice([-3,0,3]),prev=r.choice([-1,1]),
   spawn=i%16,chaseDelay=i%101,movementState=i%10,swim=i%51,hitFlash=i%11,turn=i%19-9,movementChange=i%21,paused=i%9==0)
 # Foods include precise strict edges, delayed, snot, multiple eligible
 # foods, and ordinary fish/Ultra at the same or competing distances.
 for i in range(240):
  fx=200+[-25,15,16,55,64,65,80,105,106,130][i%10]
  fy=200+[-25,15,16,65,105,106,130][i%7]
  fs=[(fx,fy,i%4,i%3,int(i%11==0)),(255,255,(i//4)%4,0,0)]
  prey=[(240,240,0),(320,220,10),(201,200,6)] if i%3 else []
  add(40,fs,prey,cap=[0,27,29,30][i%4],other=[0,17,19,20][i%4],
      health=[1,4,8,15,20,30,100][i%7],chaseDelay=[0,1,2,50,100][i%5],
      hitFlash=i%11,vx=r.choice([-3,-1,0,1,3]),vy=r.choice([-3,0,3]),prev=r.choice([-1,1]),swim=i%51)
 # Death on update, including source's pre-death movement and animation.
 for i in range(80):
  add(48,cap=[0,27,29,30,50][i%5],other=[0,17,19,20][i%4],health=0,
      vx=r.choice([-3,0,3]),vy=r.choice([-2,0,2]),swim=i%51,hitFlash=i%11,movementState=i%10)
 # Fish-only contacts and Ultra-specific centre / strict boundary.
 for kind in [0,5,6,10]:
  for dx in [-71,-70,-69,-45,-44,0,44,45,69,70,71]:
   for dy in [-86,-85,-84,-65,-64,0,64,65,84,85,86]:
    half=80 if kind==6 else 40
    add(3,fish=[(280-dx-half,280-dy-half,kind)],health=100,vx=0,vy=0)
 return cs

PRE=r"""
#include "MTRand.h"
#include <algorithm>
#include <array>
#include <cassert>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <iostream>
#include <memory>
#include <set>
#include <vector>
using namespace Sexy;using std::abs;
enum{GAMEMODE_VIRTUAL_TANK=1,COIN_DIAMOND=4,EXO_FOOD_PIZZA=3,EXO_FOOD_ICE_CREAM=4,EXO_FOOD_CHICKEN=5};
std::vector<int> sounds;std::vector<uint32_t> seedDraws,globalDraws;
using Event=std::array<int,4>;std::vector<Event> events;
struct TraceRand{MTRand rng;bool global;TraceRand(uint32_t seed,bool g=false):rng(seed),global(g){}uint32_t Next(){auto n=rng.Next();(global?globalDraws:seedDraws).push_back(n);return n;}};
TraceRand* globalRand=nullptr;int Rand(){return globalRand->Next();}
int gUnkInt03=0,gUnkInt07=0;
struct SoundInstance{int id;void SetVolume(double){}void AdjustPitch(double){}void Play(bool,bool){sounds.push_back(id);}};
struct SoundManager{SoundInstance obj{0};SoundInstance* GetSoundInstance(int id){obj.id=id;return &obj;}};
int GetSoundById(int id){return id;}
struct Board;struct GameObject;struct Alien;struct Shot;struct Food;struct Fish;
struct WM{void AddWidget(GameObject*){}void BringToFront(GameObject*){}void RemoveWidget(GameObject*){}};
struct App{TraceRand* mSeed;Board* mBoard;int mGameMode=0,mUpdateCount=0;bool mRelaxMode=false,m0x882=true;
 SoundManager snd;SoundManager* mSoundManager=&snd;WM wm;WM* mWidgetManager=&wm;
 void SafeDeleteWidget(GameObject*);bool CanAlienChaseAnyFish();bool IsScreenSaver(){return false;}void SomeMusicPlayFunc(bool){}
};App* mApp;
struct Widget{int mX=0,mY=0,mWidth=80,mHeight=80,mUpdateCnt=0;bool mMouseVisible=false;void Update(){mUpdateCnt++;}void Resize(int x,int y,int w,int h){mX=x;mY=y;mWidth=w;mHeight=h;}void Move(int,int);};
struct Missle{enum{MISSLE_CLASSIC,MISSLE_ENERGYBALL};void Remove(){assert(false);}};
struct Shadow{void Remove(){assert(false);}};
struct GameObject:Widget{
 int mType=-1,mVirtualTankId=-1,mCanBeEatenDelay=0,mVoraciousScreamCounter=0,m0x10c=0,mSpeedySpeedState=0,m0x114=0,mSongId=-1,mPreNamedTypeId=-1,id=0;
 bool mRemoved=false;Missle* mMisslePtr=nullptr;Shadow* mShadowPtr=nullptr;
 virtual void Remove(){assert(false);}virtual ~GameObject()=default;
 void UpdateCounters();bool CanDropCoin();void ShowInvisibility(){assert(false);}
 void UpdateCrosshairAnimation(){assert(false);}void RemoveHelper02(bool){assert(false);}
};
using GameObjectSet=std::set<GameObject*>;
struct Food:GameObject{int mCantEatTimer=0,mExoticFoodType=0,mFoodType=0;void Remove() override;};
struct Fish:GameObject{bool WadsworthActive(){return false;}void Remove() override;void RemoveFromGame(bool);};
struct Alien:GameObject{
 double mXD=0,mYD=0,mVX=3,mVY=0,mPrevVX=1,mSpeedMod=1.6,mHealth=100,mTargetVX=0,mTargetVY=0;
 int mAlienType=4,mAnimIndex=1,mSpawnAnimationTimer=0,mHitFlashTimer=0,mTurnAnimTimer=0,mSwimAnimTimer=0,mSpecialAnimTimer=0,mChaseTargetDelay=100,mMovementState=0,mMovementChangeTimer=20,m0x1d4=40,
 mPsychosquidSwitchTimer=0,mPsychosquidSwitchThreshold=0,mMissleLaunchTimer=0,mMissleReloadTime=75,mCyraxSpawnAlienTimer=0,mCyraxSpawnAlienThreshold=300,mCyraxSpawnMiniTimer=0,mCyraxSpawnMiniThreshold=75;
 bool mGusFoundFood=false,mIsPsychosquidHealing=false,mWasPsychosquidHealing=false;
 void Update();bool AlienUnk01();bool TankHasFish();GameObject* FindNearestFood();void ChaseBehavior();void CheckCollision();void OnFoodAte(GameObject*);void UpdateAnimations();void Remove(bool);void Remove()override{Remove(true);}
 GameObject* FindObjectToShoot(){assert(false);return nullptr;}void CyraxDieCleanup(){assert(mAlienType==4);}
};
struct Shot:GameObject{
 // Read-before-assignment in source: this explicit fixture starts at zero.
 int mShotType=0,m0x158=0,m0x15c=0,m0x164=0,m0x168=0;
 Shot(int,int,int);void Update();void Remove()override;
};
const float gBubbleParticleSpeed1=2,gBubbleParticleSpeed2=2.5,gBubbleParticleSpeed3=3,gBubbleParticleSpeed4=3.2f,gBubbleParticleSpeed5=2.3f,gBubbleParticleSpeed6=2.8f;
struct Bubble{int mType=0,mShakeOffset=0;float mX=0,mY=0,mVY=0;Bubble();};
struct BubbleMgr{std::vector<Bubble*> mBubbleList;void SpawnBubble(int,int);~BubbleMgr(){for(auto b:mBubbleList)delete b;}};
struct Board:Widget{
 bool mPause=false,m0x4ed=false,m0x4ec=false;int m0x500=0,m0x400=0,mAlienExpect=4,mDropFoodDelay=0,mGuppiesDeadCount=0;
 Alien* mCyraxPtr=nullptr;int mSoundPlayedTimerArray[64];
 GameObjectSet mGameObjectSet;std::vector<Food*> foods;std::vector<Food*>* mFoodList=&foods;
 std::vector<Fish*> fish;std::vector<Fish*> *mFishList=&fish,*mOscarList=&fish,*mPentaList=&fish,*mUltraList=&fish,*mGrubberList=&fish,*mGekkoList=&fish,*mBreederList=&fish;
 std::vector<Alien*> aliens;std::vector<Alien*>* mAlienList=&aliens;
 std::vector<int> empty;std::vector<int> *mBilaterusList=&empty,*mMissleList1=&empty;
 std::vector<Shot*> shots;std::vector<Shot*>* mShotList=&shots;std::vector<Shot*> ownedShots;
 BubbleMgr bm;BubbleMgr* mBubbleMgr=&bm;WM wm;WM* mWidgetManager=&wm;
 Board(){std::fill_n(mSoundPlayedTimerArray,64,-1000);}
 ~Board(){for(auto p:ownedShots)delete p;}
 void AddGameObject(GameObject* p){auto s=dynamic_cast<Shot*>(p);assert(s);shots.push_back(s);ownedShots.push_back(s);}
 void RemoveGameObjectFromLists(GameObject* p,bool){
  mGameObjectSet.erase(p);
  auto erase=[&](auto& xs){xs.erase(std::remove_if(xs.begin(),xs.end(),[&](auto x){return x==p;}),xs.end());};
  if(auto f=dynamic_cast<Food*>(p))events.push_back({1,f->id,0,0});
  else if(auto f=dynamic_cast<Fish*>(p))events.push_back({2,f->id,0,0});
  erase(foods);erase(fish);erase(aliens);erase(shots);
 }
 bool HasAnyFish();void Unk12();void Unk14(bool){}void SortGameObjects(){}
 void SpawnBubble(int,int);void SpawnShot(int,int,int);
 void DropCoin(int x,int y,int kind,void*,double,int){events.push_back({3,x,y,kind});}
 void SpawnMissle(int,int,GameObject*,int){assert(false);}
 void SpawnAlien(int,bool){assert(false);}void CyraxSpawnMiniAlien(int,int){assert(false);}
 void SpawnLaserShot(int,int){assert(false);}void SpawnDeadAlien(int,int,int,int,bool){assert(false);}
 void ResetMessageWidget(int){assert(false);}
 int PlayFishSong(int,int){assert(false);return -1;}bool IsSongPlaying(int){assert(false);return false;}void MakeNote(int,int,int,const char*){assert(false);}
 void PlaySample(int,int,double);bool CanPlaySound(int,int);void PlaySlurpSound(bool);void PlayChompSound(bool);
};
void App::SafeDeleteWidget(GameObject* p){p->mRemoved=true;}
"""
DRIVER=r"""
int main(){
 std::cout<<std::setprecision(17);
 int id,frames,cap,other,paused,fc,pc;uint32_t seed,global;
 while(std::cin>>id>>seed>>global>>frames>>cap>>other>>paused){
  TraceRand rng(seed),grng(global,true);globalRand=&grng;Board b;App app{&rng,&b};mApp=&app;
  Alien a;a.mType=TYPE_ALIEN;a.mWidth=a.mHeight=160;
  std::cin>>a.mXD>>a.mYD>>a.mVX>>a.mVY>>a.mPrevVX>>a.mHealth>>a.mUpdateCnt>>a.mSpawnAnimationTimer>>a.mHitFlashTimer>>a.mTurnAnimTimer>>a.mAnimIndex>>a.mSwimAnimTimer>>a.mX>>a.mY>>a.mChaseTargetDelay>>a.mMovementState>>a.mMovementChangeTimer>>a.m0x1d4>>a.mTargetVX>>a.mTargetVY>>a.mSpecialAnimTimer>>a.mGusFoundFood;
  b.aliens.push_back(&a);std::cin>>fc;std::vector<Food> foods(fc);
  for(int i=0;i<fc;i++){auto& f=foods[i];f.id=i;int snot;std::cin>>f.mX>>f.mY>>f.mFoodType>>f.mCantEatTimer>>snot;f.mExoticFoodType=snot?2:0;f.mWidth=f.mHeight=40;f.mType=TYPE_FOOD;b.foods.push_back(&f);}
  std::cin>>pc;std::vector<Fish> fish(pc);
  for(int i=0;i<pc;i++){auto& f=fish[i];f.id=i;std::cin>>f.mX>>f.mY>>f.mType;f.mWidth=f.mHeight=f.mType==TYPE_ULTRA?160:80;b.fish.push_back(&f);b.mGameObjectSet.insert(&f);}
  for(int i=0;i<cap;i++){auto p=new Bubble();p->mX=p->mY=0;p->mType=0;p->mVY=2;b.bm.mBubbleList.push_back(p);}
  for(int i=0;i<other;i++){auto p=new Shot(0,0,1);b.AddGameObject(p);}
  rng.rng=MTRand(seed);grng.rng=MTRand(global);
  for(int t=0;t<frames;t++){
   seedDraws.clear();globalDraws.clear();sounds.clear();events.clear();app.mUpdateCount=b.mUpdateCnt=t+1;b.mPause=paused;
   if(!a.mRemoved)a.Update();
   // Projected other shots occupy cap but are not advanced in this fixture.
   auto ss=b.shots;
   for(size_t i=other;i<ss.size();i++)ss[i]->Update();
   std::cout<<"{\"case\":"<<id<<",\"tick\":"<<t+1<<",\"state\":["<<a.mXD<<','<<a.mYD<<','<<a.mVX<<','<<a.mVY<<','<<a.mPrevVX<<','<<a.mHealth<<','<<a.mUpdateCnt<<','<<a.mSpawnAnimationTimer<<','<<a.mHitFlashTimer<<','<<a.mTurnAnimTimer<<','<<a.mAnimIndex<<','<<a.mSwimAnimTimer<<','<<a.mX<<','<<a.mY<<','<<a.mChaseTargetDelay<<','<<a.mMovementState<<','<<a.mMovementChangeTimer<<','<<a.m0x1d4<<','<<a.mTargetVX<<','<<a.mTargetVY<<','<<a.mSpecialAnimTimer<<','<<a.mGusFoundFood<<"],\"removed\":"<<a.mRemoved<<",\"feedDelay\":"<<b.mDropFoodDelay<<",\"events\":[";
   for(size_t i=0;i<events.size();i++){if(i)std::cout<<',';auto e=events[i];std::cout<<'['<<e[0]<<','<<e[1]<<','<<e[2]<<','<<e[3]<<']';}
   std::cout<<"],\"shots\":[";
   for(size_t i=other;i<b.shots.size();i++){if(i>size_t(other))std::cout<<',';auto s=b.shots[i];std::cout<<'['<<s->mX<<','<<s->mY<<','<<s->m0x158<<','<<s->m0x168<<','<<s->mShotType<<']';}
   std::cout<<"],\"bubbles\":[";
   for(size_t i=cap;i<b.bm.mBubbleList.size();i++){if(i>size_t(cap))std::cout<<',';auto s=b.bm.mBubbleList[i];std::cout<<'['<<s->mType<<','<<s->mX<<','<<s->mY<<','<<s->mVY<<','<<s->mShakeOffset<<']';}
   auto arr=[](const auto& v){for(size_t i=0;i<v.size();i++){if(i)std::cout<<',';std::cout<<v[i];}};
   std::cout<<"],\"seed\":[";arr(seedDraws);std::cout<<"],\"global\":[";arr(globalDraws);std::cout<<"],\"sounds\":[";arr(sounds);std::cout<<"]}\n";
  }
 }
}
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(a.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,rel
  texts[rel]=norm.decode('utf-8-sig');hashes.append(dict(file=rel,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()))
 for name in ['MTRand.cpp','MTRand.h']:
  s='#include <cstdint>\n#include <cstring>\n'+texts['SexyAppFramework/'+name].replace('unsigned long','uint32_t')
  s=s.replace('#include <windows.h>','').replace('#include "Debug.h"','#include <cassert>\n#define DBG_ASSERT(x) assert(x)')
  (out/name).write_text(s)
 res=texts['WinFish/Res.h'];chunk=res[res.index('SOUND_AWOOGA_ID,'):res.index('RESOURCE_ID_MAX',res.index('SOUND_AWOOGA_ID,'))]
 enum='enum {'+chunk.replace('SOUND_AWOOGA_ID,','SOUND_AWOOGA_ID=262,',1)+'\n};\n'
 names=[line.strip().rstrip(',').removesuffix('_ID') for line in chunk.splitlines() if line.strip().endswith('_ID,') and '=' not in line]
 enum+='enum {'+','.join(f'{k}={k}_ID' for k in names)+'};\n'
 enum+='enum '+extract(texts['WinFish/Alien.h'],'enum AlienTypes')+';\n'
 enum+='enum '+extract(texts['WinFish/GameObject.h'],'enum GameObjectTypes')+';\n'
 bodies=[]
 def add(file,sig,replace=None):
  name=sig.replace('Sexy::','')
  if replace:name=name.replace(*replace)
  bodies.append(name+extract(texts[file],sig))
 for sig in ['void Sexy::Alien::Update()','bool Sexy::Alien::TankHasFish()','bool Sexy::Alien::AlienUnk01()','Sexy::GameObject* Sexy::Alien::FindNearestFood()','void Sexy::Alien::ChaseBehavior()','void Sexy::Alien::CheckCollision()','void Sexy::Alien::OnFoodAte(GameObject* obj)','void Sexy::Alien::UpdateAnimations()','void Sexy::Alien::Remove(bool removeShadow)']:add('WinFish/Alien.cpp',sig)
 for sig in ['bool Sexy::Board::HasAnyFish()','void Sexy::Board::Unk12()','void Sexy::Board::SpawnShot(int theX, int theY, int theType)','void Board::SpawnBubble(int theX, int theY)','void Sexy::Board::PlayChompSound(bool flag)','void Sexy::Board::PlaySlurpSound(bool isVoracious)','bool Sexy::Board::CanPlaySound(int theSoundId, int theTimePassed)','void Sexy::Board::PlaySample(int theSoundId, int theUpdatesBeforePlayingAgain, double theVolume)']:add('WinFish/Board.cpp',sig)
 for file,sig in [('Shot.cpp','Sexy::Shot::Shot(int theX, int theY, int theType)'),('Shot.cpp','void Sexy::Shot::Update()'),('Shot.cpp','void Sexy::Shot::Remove()'),('BubbleMgr.cpp','Bubble::Bubble()'),('BubbleMgr.cpp','void BubbleMgr::SpawnBubble(int theX, int theY)'),('Food.cpp','void Sexy::Food::Remove()'),('Fish.cpp','void Sexy::Fish::Remove()'),('Fish.cpp','void Fish::RemoveFromGame(bool aRemoveShadow)'),('GameObject.cpp','void GameObject::UpdateCounters()'),('GameObject.cpp','bool Sexy::GameObject::CanDropCoin()')]:add('WinFish/'+file,sig)
 add('SexyAppFramework/Widget.cpp','void Widget::Move(int theNewX, int theNewY)')
 # Only non-Relax branch is in scope. Keep exact return from source and
 # explicitly fail if reference fixture tries entering Relax.
 chase=extract(texts['WinFish/WinFishApp.cpp'],'bool Sexy::WinFishApp::CanAlienChaseAnyFish()')
 assert chase.rstrip().endswith('return true;\\n}') or chase.rstrip().endswith('return true;\n}')
 bodies.append('bool App::CanAlienChaseAnyFish(){assert(!mRelaxMode);'+chase[chase.rfind('return true;'):])
 (out/'oracle.cpp').write_text(PRE+enum+'\n'.join(bodies)+DRIVER)
 cc=subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','oracle.cpp','MTRand.cpp','-o','oracle'],cwd=out,capture_output=True,text=True)
 (out/'compile.log').write_text(cc.stdout+cc.stderr)
 if cc.returncode:raise RuntimeError(cc.stderr)
 cs=cases();(out/'cases.json').write_text(json.dumps(cs))
 idmap={};cur=261
 for line in chunk.splitlines():
  item=line.strip().rstrip(',')
  if '=' in item:continue
  if item.endswith('_ID'):cur+=1;idmap[item[6:-3]]=cur
 (out/'sound-map.json').write_text(json.dumps(idmap))
 # Determine actual compiler evaluation order using a separate probe.
 (out/'order.cpp').write_text('#include <cstdio>\nint n=0;int f(){return ++n;}void g(int a,int b,int c){std::printf("%d%d%d",a,b,c);}int main(){g(f(),f(),f());}\n')
 subprocess.run([a.compiler,'-std=c++17','order.cpp','-o','order'],cwd=out,check=True)
 order={'321':'rtl','123':'ltr'}[subprocess.check_output([str(out/'order')],text=True)]
 with (out/'inputs.txt').open('w') as f:
  for i,c in enumerate(cs):f.write(' '.join(map(str,[i,c['seed'],c['globalSeed'],c['frames'],c['cap'],c['other'],int(c['paused']),*[c['state'][k] for k in KEYS],len(c['foods']),*[v for f in c['foods'] for v in f],len(c['fish']),*[v for f in c['fish'] for v in f]]))+'\n')
 with (out/'inputs.txt').open() as f,(out/'native.jsonl').open('w') as h:subprocess.run([str(out/'oracle')],stdin=f,stdout=h,check=True,timeout=120)
 with (out/'web.jsonl').open('w') as h:subprocess.run(['node',str(P(__file__).with_name('native-gus-model-web.mjs')),str(out/'cases.json'),str(out/'sound-map.json'),order],stdout=h,check=True,timeout=120)
 count=matched=seedN=globalN=eventsN=0;err=0;diffs=[]
 with (out/'native.jsonl').open() as f,(out/'web.jsonl').open() as h:
  for x,y in zip_longest(f,h):
   assert x is not None and y is not None,'row count'
   x,y=json.loads(x),json.loads(y);count+=1;seedN+=len(x['seed']);globalN+=len(x['global']);eventsN+=len(x['events']);bad=[]
   for k in x:
    if k=='state':
     for i,(v,w) in enumerate(zip(x[k],y[k])):
      if i in [0,1,2,3,4,5,18,19]:
       err=max(err,abs(v-w))
       if abs(v-w)>1e-9:bad.append(k+str(i))
      elif v!=w:bad.append(k+str(i))
    elif x[k]!=y.get(k):bad.append(k)
   if not bad:matched+=1
   elif len(diffs)<20:diffs.append(dict(fields=bad,native=x,web=y))
 report=dict(status='matched-scoped' if count==matched else 'mismatch',cases=len(cs),rows=count,matched=matched,seedDraws=seedN,globalDraws=globalN,events=eventsN,maxAbsoluteFloatError=err,compiler=a.compiler,argumentOrder=order,hashes=hashes,diffs=diffs,scope='Actual extracted Alien::Update and Gus targeting/collision/animation/removal, Board bubble/shot/sound/Unk12 functions, Food/Fish removal, Shot ctor/update, Bubble ctor and Widget Move vs actual Web model. Fixed stationary targets, fixed pointer order, non-Relax, projected other shot occupancy, mapped coin/OS callbacks; explicit zero-storage Shot mShotType. Not full native Board.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
