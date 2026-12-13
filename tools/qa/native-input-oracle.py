#!/usr/bin/env python3
"""Native Board/Coin/Fish/Breeder input and held phase oracle. Real source
click, damage, removal, Food and Shot constructors and sound functions.
Fixed positioned targets; OS and widget dispatch/ownership are projected.
Not a full native Board replay."""
import argparse,hashlib,json,pathlib,random,subprocess,math
from itertools import zip_longest
P=pathlib.Path
PINS={'WinFish/Alien.cpp': '8836bb59b248dd8993e62e08aa9822b2f2ff0fdbe111b3b4225c24c119b88062', 'WinFish/Alien.h': '941da23baa1a0e58dd54fa5de754aff0fce8e1377e52abd5d359ba1e4760a9b1', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'WinFish/WinFishApp.cpp': '82021d1712dede5199b3724ce487157380361f5de47223c99a3c1d89114781b0', 'WinFish/Shot.cpp': '9ef7024ba9565ff2e35bdb621c86fef7df39bf27918671075989c5629223e06d', 'WinFish/Food.cpp': '713caeb88e24d70bfec5a0a342a204093f717578ea6c2e1aa9507d0b917ec11e', 'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/BubbleMgr.cpp': '991e9ab30716908204591f5b8dc2353479a2ebcc42c642c43a269b86f2994366', 'WinFish/Res.h': 'e54f4a56b42b21e4dc018f7d45dff7792adf5bd8695676d9774c65a1510aa25b', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206', 'WinFish/DeadAlien.cpp': '610448ce9b7c7cf6e283ff399f834a822c25179d83c3417a969b4fed756b1621', 'WinFish/DeadAlien.h': 'c7ad9ef9d1057ffdaa642b5b47ebbef535626f0ff0c2fb67d877023950be7d66', 'WinFish/WinFishCommon.cpp': 'd1c12e3b7fddd3d91e423391e273d47529e4ef693a700a11ba2cc8d9d9884696', 'WinFish/Missle.cpp': '7a6430df8fe3a8dced496031841542f34455acfd84c027ffbe7e55bf9fd7d208', 'WinFish/Missle.h': 'a833d8d21668ccc716d41af9ed2c873730e2d6ef06b1a0b1dadca171078ff75e', 'WinFish/Breeder.cpp': '0efe1b7dfd276286dc88c283fd79938351f4b003639810eecef8cab3e8f737be', 'WinFish/Bilaterus.cpp': '93db59b157e9bbb75d21e009a7b23805d418f19a4b05dd1c9d430b9390ca54e9', 'WinFish/Bilaterus.h': '2ef203b8c380eafd5ee25d051506ceaab7b1d5e12b2735a44e03773e9bece06f', 'WinFish/BilaterusHead.cpp': '00edffca894f8521a70f61317738b8a11ea8495c8f647942821c58d1a14df564', 'WinFish/BilaterusHead.h': 'e879196117b5dea7e827d8fae52a63cd356cc24d83ad2e5be8c59e94dc64e2ec', 'WinFish/BilaterusBone.cpp': '11992a15b2ece9250fe549b770f0eb0cb34436cb78cd6e2531af45871552fb23', 'WinFish/BilaterusBone.h': '01941bf1c4725452de3ca30bda13b2584942e59027f1c7cef18f98cffc0423b5', 'SexyAppFramework/WidgetContainer.cpp': 'e8fb85b5bc3c9fa87a74f94809ff113c6b71f647f719d228574c073ec1b297d5', 'WinFish/Oscar.cpp': '9067279db3348c661e502d0f4d418390a5d410133c45db2a4959be06f0101a1d', 'WinFish/Ultra.cpp': 'af7f155fef10af11a3dab4d4677eec131aa5d104232e355f53766890178e5140', 'WinFish/FishTypePet.cpp': 'febd8b4a18f909cfff3917e2676884a282acec3af50228fa1ef0fcf13635471f', 'WinFish/Fish.h': 'e7d1bc75385491425fb5bfe0659f16e767aaa5b247fe26eb337379e2e10df557', 'WinFish/Breeder.h': 'b62fb9516a7a218ec49e7ce65c54fb532088f576174413d1cd7171fe8480c444', 'WinFish/Oscar.h': 'b34003e9159701dcc76b3ba0bdc1326e1f9b021431d3e15b5a0ac3779fea2210', 'WinFish/Ultra.h': 'b35c9523dd75997539d796b81921ba67b472dc39a52672f84aa53507811d8391', 'WinFish/FishTypePet.h': '1301446cd179b1d87ea8404124f08b4ed270266b331349790edc2e3fe25ae637', 'WinFish/Coin.cpp': '64dddc3c856caa4a7072f66efedf2beedbef49badc00b2c24fd9074a340c4ff2', 'WinFish/Coin.h': 'e23924a719922e11636d86ff2a6223700e50f363f101a89a8cfb2aba3fec4c38', 'WinFish/Board.h': '77ab537aebe5e0a20d4fe1a82b1bee80deb2659fca438a28de46a83a9553c683', 'WinFish/Food.h': 'e043fc4b2ef51b27317324aa234884c1efafccd1b34edb2ed8d12a9bfb851632', 'WinFish/Shot.h': '564c4da9a03b826753eea1338de42e8087e1f7c3980dfbde7857943f3dd6925a', 'SexyAppFramework/Widget.h': '0c5a50eebcdf292d9ffc1bb074113dd987c8aa17acd72e826b04b4d39f1df7c2'}
def extract(text,signature):
 start=text.index('{',text.index(signature));depth=1;end=start+1
 while depth:
  depth+=(text[end]=='{')-(text[end]=='}');end+=1
 return text[start:end]

def cases():
 r=random.Random(261209);cs=[]
 def add(action=0,x=240,y=240,aliens=(),bils=(),missiles=(),coin=0,guard=0,delay=0,last=(240,240),money=200,limit=3,filled=0,weapon=2,cap=0,tick=20,feed=0,laser=0,left=1,foodAt=0,laserAt=0,potion=0,pending=0,repeat=1,fx=200.25,fy=200.75):
  cs.append(dict(seed=r.getrandbits(32),globalSeed=r.getrandbits(32),action=action,x=x,y=y,aliens=list(aliens),bils=list(bils),missiles=list(missiles),coin=coin,guard=guard,delay=delay,last=list(last),money=money,limit=limit,filled=filled,weapon=weapon,cap=cap,tick=tick,feed=feed,laser=laser,left=left,foodAt=foodAt,laserAt=laserAt,potion=potion,pending=pending,repeat=repeat,fx=fx,fy=fy))
 # Alien fixture [native type, x, y, health, flash, heal, special].
 # Bilaterus fixture [x,y,health,flash]; missile [energy,x,y,shield].
 for i in range(180):
  add(x=[30,31,586,587,200,250][i%6],y=[40,41,60,61,379,380,399,400,240][i%9],delay=[0,1,36][i%3],last=(200,240),money=[0,4,5,200,9999999][i%5],limit=1+i%4,filled=i%5,coin=0,pending=i%2,potion=int(i%11==0),repeat=1+i%3)
 # Exact distance boundary, including negative count and Fish receiver.
 for dx,dy in [(0,0),(30,40),(50,0),(51,0),(-50,0),(-51,0)]:
  for action in [0,2,3,5]:
   add(action=action,x=240+dx,y=240+dy,delay=36,last=(240,240),repeat=2)
 for i in range(100):
  add(action=i%2*1+2,x=200+[0,9,10,11,40,69,70,71,79,80][i%10],y=200+[0,9,10,11,40,69,70,71,79,80][(i//10)%10],delay=36,money=[4,5,200][i%3],filled=i%4,limit=2,potion=int(i%13==0))
 for i in range(240):
  t=[3,4,5,6,7][i%5];a=[t,200,200,[1,80,100,250][i%4],int(i%7==0)*5,int(t==7 and i%2==0),int(i%11==0)*3]
  second=[3,200,200,100,0,0,0]
  add(x=200+[-1,0,1,30,40,60,80,100,130,159,160,161][i%12],y=200+[0,1,20,40,60,80,100,150,159,160][(i//12)%10],aliens=[a]+([second] if i%3==0 else []),bils=[(200,200,100,0)] if i%4==0 else [],missiles=[(i%2,200,200,[0,1,15][i%3])] if i%4!=1 else [],weapon=[2,8,12][i%3],cap=[0,18,19,20][i%4],filled=i%4,limit=3,repeat=1+i%3)
 # Coin actual local receiver coordinates, arbitrary broad overlap
 # and strict right/bottom Contains boundaries, guard and repeated pickup.
 for i in range(260):
  cx=[0,20,160,200,490][i%5];cy=[0,40,100,200,280][(i//5)%5]
  lx=[0,1,35,40,41,60,70,71][i%8];ly=[0,1,35,40,41,60,70,71][(i//8)%8]
  # Coin world origin chosen from fixture x/y minus local offsets.
  a=[3,cx,cy,100,0,0,0];b=[cx,cy,100,0];m=[i%2,cx,cy,0]
  add(action=1,x=cx+lx,y=cy+ly,aliens=[a] if i%4 in [0,3] else [],bils=[b] if i%4==1 else [],missiles=[m] if i%4==2 else [],coin=1+i%7,guard=int(i%11==0),fx=cx+(1 if i%13==0 else 0)+.25,fy=cy+.75,cap=[0,19,20][i%3],repeat=2)
 for i in range(100):
  # Held feed and laser simultaneously, strict wall-clock thresholds,
  # no forced combat reclassification in held branch.
  add(action=4,x=[30,31,240,586,587][i%5],y=[40,41,61,240,399][(i//5)%5],aliens=[[3,200,200,100,0,0,0]] if i%3==0 else [],bils=[(200,200,100,0)] if i%4==0 else [],missiles=[(i%2,200,200,0)] if i%5==0 else [],feed=int(i%2==0),laser=int(i%3!=1),left=int(i%9!=0),weapon=12 if i%4 else 11,limit=1+i%9,tick=10+i%25,foodAt=2,laserAt=4,filled=i%4,money=[0,5,200][i%3],repeat=20)
 # Additional explicit Gus reach, Bilaterus-only missile priority,
 # lethal ordinary scan stopping, laser over-cap, negative click.
 for dx in [-76,-75,-74,34,35,36]:
  for dy in [-76,-75,-74,34,35,36]:
   add(x=280+dx,y=280+dy,aliens=[[4,200,200,100,0,0,0]],filled=0,limit=2)
 for i in range(60):
  add(action=0,x=240,y=240,bils=[(200,200,100,0)],missiles=[(i%2,200,200,0)],aliens=[[3,200,200,1 if i%2 else 100,0,0,0],[5,200,200,100,0,0,0]] if i%3 else [],cap=[0,18,19,20][i%4],repeat=2)
 # Negative Coin/Fish/Breeder receiver clicks forward the world point,
 # even when below Board's y>40 threshold, and do not arm/collect.
 for i in range(48):
  add(action=[6,7,8][i%3],x=40+i%12,y=[0,20,40,41][i%4],fx=20.25,fy=0.75,coin=4,guard=i%2,delay=36,aliens=[[3,20,0,100,0,0,0]] if i%2 else [],repeat=1)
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
enum{SIZE_SMALL=0,PET_PREGO=3,JOHNNYV=1000,KILGORE=1001,GAMEMODE_VIRTUAL_TANK=1,EXO_FOOD_PIZZA=3,EXO_FOOD_ICE_CREAM=4,EXO_FOOD_CHICKEN=5};
std::vector<int> sounds;std::vector<uint32_t> seedDraws,globalDraws;
using Event=std::array<int,4>;std::vector<Event> events;
struct TraceRand{MTRand rng;bool global;TraceRand(uint32_t seed,bool g=false):rng(seed),global(g){}uint32_t Next(){auto n=rng.Next();(global?globalDraws:seedDraws).push_back(n);return n;}};
TraceRand* globalRand=nullptr;int Rand(){return globalRand->Next();}
int gUnkInt03=0,gUnkInt07=0;
struct SoundInstance{int id;void SetVolume(double){}void AdjustPitch(double){}void Play(bool,bool){sounds.push_back(id);}};
struct SoundManager{SoundInstance obj{0};SoundInstance* GetSoundInstance(int id){obj.id=id;return &obj;}};
int GetSoundById(int id){return id;}
struct Coin;struct Board;struct GameObject;struct Alien;struct Shot;struct Food;struct Fish;struct DeadAlien;struct Bilaterus;struct BilaterusHead;struct BilaterusBone;
struct WM{int mLastMouseX=0,mLastMouseY=0;bool left=false;bool IsLeftButtonDown(){return left;}void AddWidget(GameObject*){}void BringToFront(GameObject*){}void RemoveWidget(GameObject*){}};
struct App{TraceRand* mSeed;Board* mBoard;int mGameMode=0,mUpdateCount=0,mFrameTime=28;bool mRelaxMode=false,m0x882=true;
 SoundManager snd;SoundManager* mSoundManager=&snd;WM wm;WM* mWidgetManager=&wm;
 void PlaySample(int id){sounds.push_back(id);}void DoDialogUnkF(int,bool,const char*,const char*,const char*,int){assert(false);}
 void SafeDeleteWidget(GameObject*);bool CanAlienChaseAnyFish();bool IsScreenSaver(){return false;}void SomeMusicPlayFunc(bool){}
};App* mApp;
struct Widget{int mX=0,mY=0,mWidth=80,mHeight=80,mUpdateCnt=0;bool mMouseVisible=false,mDoFinger=false;bool Contains(int,int);void MouseDown(int,int,int){}void MouseUp(int,int,int){}void Update(){mUpdateCnt++;}void Resize(int x,int y,int w,int h){mX=x;mY=y;mWidth=w;mHeight=h;}void Move(int,int);};
struct Missle;
struct Shadow{void Remove(){assert(false);}};
struct GameObject:Widget{
 WM* mWidgetManager=nullptr;GameObject(){mWidth=mHeight=0;mWidgetManager=mApp?mApp->mWidgetManager:nullptr;}
 int mExoticDietFoodType=0,mHunger=299,mHungerAnimationTimer=0,mTimesFedToday=0,m0x118=0;bool mInvisible=false,mSinging=false,mVoracious=false;
 int mType=-1,mVirtualTankId=-1,mCanBeEatenDelay=0,mVoraciousScreamCounter=0,m0x10c=0,mSpeedySpeedState=0,m0x114=0,mSongId=-1,mPreNamedTypeId=-1,id=0;
 bool mRemoved=false,mClip=false;Missle* mMisslePtr=nullptr;Shadow* mShadowPtr=nullptr;
 virtual void Remove(){assert(false);}virtual ~GameObject()=default;
 void MarkDirty(){}void UpdateCounters();void Unk02(bool);bool IsHungryVisible();void UpdateHungerStateIfWasHungry(bool);void UpdateHungerState(bool){mHungerAnimationTimer=6;}void VoraciousScream(int){assert(!mVoracious);}bool UpdateMentalState(){assert(false);return false;}bool CanDropCoin();void ShowInvisibility(){}
 void UpdateCrosshairAnimation(){assert(false);}void RemoveHelper02(bool){assert(false);}
};
using GameObjectSet=std::set<GameObject*>;
struct Food:GameObject{
 double mXD=0,mYD=0,mVX=0,mVY=0;
 int mCantEatTimer=0,mExoticFoodType=0,mFoodType=0,m0x178=0,m0x17c=0,m0x180=0,m0x18c=0;
 bool m0x190=false,m0x184=false,mPickedUp=false;
 Food(int,int,int,bool,int);void Remove() override;void PickUp(){mPickedUp=true;}
};
struct Fish:GameObject{double mXD=0,mYD=0,mVX=0,mVY=0,mSpeedMod=1.6;int mSize=0,m0x1d0=9,m0x1d4=10,mCoinDropTimer=9,mCoinDropT=10,mEatingAnimationTimer=0,mFishTypePetType=PET_PREGO;
 bool mIsGuppy=true,m0x1c0=false,m0x230=false,mIsPresto=false;void MouseDown(int,int,int){};void ClickedBehavior(int,int){assert(false);}void GuppyClick(int,int,int);void BreederClick(int,int,int);
 bool WadsworthActive(){return false;}bool RelaxModeCanDrop(){return true;}bool GiveBirth(){return false;}
 void Remove() override;void RemoveFromGame(bool);void RemoveGuppy(bool);void RemoveOscar(bool);void RemoveUltra(bool);void RemoveBreeder(bool);void Die(bool);void DieFish(bool);void DieBreeder(bool);
 void DropBreeder();void DropPrego();void GashContact();GameObject* FindOscarFood();GameObject* FindUltraFood();void CollideOscarFood();void CollideUltraFood();void OscarMeal(GameObject*);void UltraMeal(GameObject*);
 GameObject* FindNearestExoticFood(int,int){assert(false);return nullptr;}int ExoticFoodCollision(int,int){assert(false);return 0;}
 void OnFoodAte(GameObject* o){if(mType==5)OscarMeal(o);else UltraMeal(o);}};
using Penta=Fish;using Grubber=Fish;using Oscar=Fish;using Ultra=Fish;using Gekko=Fish;using Breeder=Fish;
using FishTypePet=Fish;using OtherTypePet=Fish;

struct Graphics{};struct Image{};Image* IMAGE_BILATERUS=nullptr;
struct Rect{int mX,mY,mWidth,mHeight;Rect(int x,int y,int w,int h):mX(x),mY(y),mWidth(w),mHeight(h){}};
namespace CoinTypes{
 enum{COIN_UNKNOWN,COIN_SILVER_C,COIN_GOLD_C,COIN_STAR,COIN_DIAMOND,COIN_DIAMOND_PENTA,COIN_PEARL,COIN_TREASURE,SHELL_SILVER,SHELL_GOLD,SHELL_STAR,SHELL_BLUE,SHELL_BLUE_PENTA,SHELL_SPIRAL,SHELL_SACK,COIN_NIKOPEARL,COIN_NOTE,COIN_SHRAPNEL_BOMB,COIN_PEANUT};
}
using namespace CoinTypes;
bool gUnkBool04=false,gUnkBool03=false;
int gFoodType=0,gFoodLimit=3;
enum{DIALOG_OUT_OF_MONEY_LOAN=1};struct Dialog{enum{BUTTONS_FOOTER=0};};
struct Coin:GameObject{
 double mXD=0,mYD=0,mVY=0;int m0x1a0=0,m0x17c=0,m0x180=0,m0x184=0,mComboCount=1,mCoinType=1,m0x19c=0,mAnimationTimer=0,m0x170=0,mDisappearTimer=0,mAnimationFrame=0;
 bool m0x198=false,m0x168=false,mPickedUp=false;OtherTypePet* m0x190=nullptr;
 Coin(int,int,int,OtherTypePet*,double);void MouseDown(int,int,int);int GetValue();bool IsShell();
};
using Larva=Coin;

struct BilaterusHead:GameObject{
 Bilaterus* mBilaterus=nullptr;bool m0x15c=false,m0x15d=false,mHeadActive=false;int m0x160=0;
 double mXD=0,mYD=0,mVX=0,mVY=0,m0x188=0,m0x190=0,m0x198=.8,m0x1a0=1;
 int m0x1a8=370,m0x1ac=10,m0x1b0=95,m0x1b4=540,m0x1b8=0,m0x1bc=40,m0x1c0=0,m0x1c4=0,m0x1c8=0,m0x1cc=0,m0x1d0=0,m0x1d4=100;
 double m0x1d8=100,m0x1e0=0,m0x1e8=0,m0x1f0=0,m0x1f8=0;int m0x200=12;
 BilaterusHead(Bilaterus*,int,int,bool);void UpdateHead();void UpdateAnimation();bool TakeHit(int,int);bool ShouldChaseTarget();GameObject* FindNearestTarget();void ChaseTarget();void Die(bool);void BHUnk01();void CheckCollision();void OnFoodAte(GameObject*);void Remove()override{Die(true);}
 void DrawHead(Graphics*,bool);void DrawHeadHelper(Graphics*,Image*,Rect&,bool){}
};
struct BilaterusBone:GameObject{
 Bilaterus* mBilaterus=nullptr;int mBoneId=0;
 double mXD=0,mYD=0,m0x170=0,m0x178=-.5,m0x180=0,m0x188=0,m0x190=.8,m0x198=1;
 int m0x1a0=370,m0x1a4=10,m0x1a8=95,m0x1ac=540,m0x1b0=0,m0x1b4=0,m0x1b8=0,m0x1bc=0,m0x1c0=100;
 double m0x1c8=0,m0x1d0=0,m0x1d8=0,m0x1e0=0;int m0x1e8=12;
 BilaterusBone(Bilaterus*,int,int,int);void UpdateBone();void UpdateFollowPosAndVel();void CheckCollision();void OnFoodAte(GameObject*);
};
using BoneList=std::vector<BilaterusBone*>;
struct Bilaterus:GameObject{
 BilaterusHead* mActiveHead=nullptr,*mPassiveHead=nullptr;BoneList* mBoneList=nullptr;
 bool m0x164=false;int m0x168=8,m0x16c=15,m0x170=0;
 Bilaterus(int,int);void Update();void ChangeHead();bool Shoot(int,int);void Remove(bool);void Remove()override{Remove(true);}
};

int gWadsworthTimer=0;enum{SIZE_LARGE=2};
struct Missle:GameObject{
 enum{MISSLE_CLASSIC,MISSLE_ENERGYBALL,MISSLE_BALL,MISSLE_BONE,MISSLE_HEAD1,MISSLE_HEAD2};
 double mXD=0,mYD=0,mVX=0,mVY=0,mSpeedMod=.8;int mMissleType=0,m0x194=1,m0x198=1,m0x1a8=0,m0x1ac=10,m0x17c=15,m0x180=0,m0x1a0=0;
 bool m0x190=false;GameObject* mTarget=nullptr;
 Missle(int,int,GameObject*,int);void Update();void Remove()override;void OnFoodAte(GameObject*);bool IsTargetless();void UpdateAnimations();bool ChaseTarget();bool CheckCollision();bool Shot(int,int);
};
struct Alien:GameObject{
 double mXD=0,mYD=0,mVX=3,mVY=0,mPrevVX=1,mSpeedMod=1.6,mHealth=100,mTargetVX=0,mTargetVY=0;
 int mAlienType=4,mAnimIndex=1,mSpawnAnimationTimer=0,mHitFlashTimer=0,mTurnAnimTimer=0,mSwimAnimTimer=0,mSpecialAnimTimer=0,mChaseTargetDelay=100,mMovementState=0,mMovementChangeTimer=20,m0x1d4=40,
 mPsychosquidSwitchTimer=0,mPsychosquidSwitchThreshold=0,mMissleLaunchTimer=0,mMissleReloadTime=75,mCyraxSpawnAlienTimer=0,mCyraxSpawnAlienThreshold=300,mCyraxSpawnMiniTimer=0,mCyraxSpawnMiniThreshold=75;
 bool mGusFoundFood=false,mIsPsychosquidHealing=false,mWasPsychosquidHealing=false;
 bool Shot(int,int);bool FoodDroppedAtAlien(int,int);void Update();bool AlienUnk01();bool TankHasFish();GameObject* FindNearestFood();void ChaseBehavior();void CheckCollision();void OnFoodAte(GameObject*);void UpdateAnimations();void Remove(bool);void Remove()override{Remove(true);}
 GameObject* FindObjectToShoot();void CyraxDieCleanup(){assert(mAlienType>=3&&mAlienType<=7);}
};
struct Shot:GameObject{
 // Read-before-assignment in source: this explicit fixture starts at zero.
 int mShotType=0,m0x158=0,m0x15c=0,m0x164=0,m0x168=0;
 Shot(int,int,int);Shot(int,int);void Update();void Remove()override;
};
const float gBubbleParticleSpeed1=2,gBubbleParticleSpeed2=2.5,gBubbleParticleSpeed3=3,gBubbleParticleSpeed4=3.2f,gBubbleParticleSpeed5=2.3f,gBubbleParticleSpeed6=2.8f;
struct Bubble{int mType=0,mShakeOffset=0;float mX=0,mY=0,mVY=0;Bubble();};
struct BubbleMgr{std::vector<Bubble*> mBubbleList;void SpawnBubble(int,int);~BubbleMgr(){for(auto b:mBubbleList)delete b;}};
struct Color{Color(int,int,int){}};
struct Message{int mMessageId=-1,mMessageTimer=0;std::string mMessage;bool mIsBlinking=false;Color mColor1{0,0,0},mColor2{0,0,0};};
struct DeadAlien:GameObject{
 int mAlienType=0,mTimer=0,m0x19c=0,mDeathAnimationIdx=0;double mXD=0,mYD=0,mVX=0,mVY=0,mOpacity=1;bool mFacingRight=false;
 DeadAlien(int,int,int,int,bool);void Update();void RemoveDeadAlien();bool DeadAlienUnk01();void Remove()override{RemoveDeadAlien();}
};
int InterpolateInt(int,int,int,int,bool);
struct Board:Widget{
 struct SongManager{void ClearSongs(){assert(false);}} song;SongManager* mFishSongMgr=&song;
 int mMoney=200,m0x4ac=5,m0x3d0=0,m0x3d4=0,m0x3c0=0,m0x3c4=0,mGameUpdateCnt=0,m0x450=0;
 bool mIsBonusRound=false,mBonusRoundStarted=false,m0x440=false;
 std::vector<Alien*> small;std::vector<Alien*>* mSmallAlienList=&small;
 std::vector<Coin*> coins,pearls,larvae,ownedCoins;
 std::vector<Coin*> *mCoinList=&coins,*mNikoPearlCoinList=&pearls;std::vector<Larva*>* mLarvaList=&larvae;
 std::vector<Food*> ownedFoods;
 void MouseDown(int,int,int);void MouseUp(int,int,int);void Held();int Unk01();void CheckMouseDown(int,int);bool Unk08(int,int);bool Unk11(int,int);int Unk10();
 bool Buy(int,bool);void DropFood(int,int,int,bool,int,int);void PlayZapSound();void PlayPointsSound();
 void Unk05(){assert(false);}bool Unk09(Coin*){assert(false);return false;}bool IsFirstLevel(){return false;}void UpdateMoneyLabelText(){}
 bool mSlotUnlocked[16]={};
 int mTank=4,m0x468=0,m0x474=0;bool mShouldSave=false,mAlwaysShowWhenHungry=false;
 bool mPause=false,m0x4ed=false,m0x4ec=false;int m0x500=0,m0x400=0,mAlienExpect=4,mDropFoodDelay=0,mGuppiesDeadCount=0;
 Alien* mCyraxPtr=nullptr;int mSoundPlayedTimerArray[64],m0x3e4=2;Message msg;Message* mMessageWidget=&msg;bool mMessageShown[128]={};
 GameObjectSet mGameObjectSet;std::vector<Food*> foods;std::vector<Food*>* mFoodList=&foods;
 std::vector<Fish*> fish,oscars,pentas,ultras,grubbers,gekkos,breeders,pets;
 std::vector<Fish*> *mFishList=&fish,*mOscarList=&oscars,*mPentaList=&pentas,*mUltraList=&ultras,*mGrubberList=&grubbers,*mGekkoList=&gekkos,*mBreederList=&breeders,*mFishTypePetList=&pets,*mOtherTypePetList=&pets;
 std::vector<Alien*> aliens;std::vector<Alien*>* mAlienList=&aliens;
 std::vector<Bilaterus*> bil;std::vector<Bilaterus*>* mBilaterusList=&bil;
 std::vector<Missle*> missiles,fragments,ownedMissiles;std::vector<Missle*>* mMissleList1=&missiles;GameObject* mBoardOverlay2=nullptr;
 bool AliensInTank();
 void PlayDieSound(int);void PlayPunchSound(int){assert(false);}
 void SpawnDeadFish(int x,int y,double,double,double,int,bool,Shadow*){events.push_back({4,x,y,0});}
 bool IsTankAndLevelNB(int,int){return false;}GameObject* GetGameObjectByVirtualId(int){assert(false);return nullptr;}
 Fish newborn;Fish* SpawnGuppy(int x,int y){newborn.mX=x;newborn.mY=y;newborn.mCanBeEatenDelay=0;fish.push_back(&newborn);return &newborn;}
 void GetExoticFoodsRequiredInTank(int* a){a[0]=0;}void GetExoticFoodsInTank(int* a){a[0]=0;}void PlayBirthSound(bool){}
 void StopFishSong(int){assert(false);}
 std::vector<Shot*> shots;std::vector<Shot*>* mShotList=&shots;std::vector<Shot*> ownedShots;
 BubbleMgr bm;BubbleMgr* mBubbleMgr=&bm;WM wm;WM* mWidgetManager=&wm;
 std::vector<DeadAlien*> bodies,ownedBodies;std::vector<DeadAlien*>* mDeadAlienList=&bodies;
 Board(){std::fill_n(mSoundPlayedTimerArray,64,-1000);}
 ~Board(){for(auto p:ownedShots)delete p;for(auto p:ownedBodies)delete p;for(auto p:ownedMissiles)delete p;for(auto p:ownedCoins)delete p;for(auto p:ownedFoods)delete p;}
 void AddGameObject(GameObject* p){if(auto s=dynamic_cast<Shot*>(p)){shots.push_back(s);ownedShots.push_back(s);}else if(auto f=dynamic_cast<Food*>(p)){foods.push_back(f);ownedFoods.push_back(f);}else if(auto d=dynamic_cast<DeadAlien*>(p)){bodies.push_back(d);ownedBodies.push_back(d);}else if(auto m=dynamic_cast<Missle*>(p)){(m->IsTargetless()?fragments:missiles).push_back(m);ownedMissiles.push_back(m);}else assert(false);}
 void RemoveGameObjectFromLists(GameObject* p,bool){
  mGameObjectSet.erase(p);
  auto erase=[&](auto& xs){xs.erase(std::remove_if(xs.begin(),xs.end(),[&](auto x){return x==p;}),xs.end());};
  if(auto f=dynamic_cast<Food*>(p))events.push_back({1,f->id,0,0});
  else if(auto f=dynamic_cast<Fish*>(p))events.push_back({2,f->id,0,0});
  else if(auto m=dynamic_cast<Missle*>(p))events.push_back({5,m->id,0,0});
  erase(foods);erase(fish);erase(oscars);erase(pentas);erase(ultras);erase(grubbers);erase(gekkos);erase(breeders);erase(aliens);erase(shots);erase(bodies);erase(missiles);erase(fragments);erase(bil);
 }
 bool HasAnyFish();void Unk12();void Unk14(bool){}void SortGameObjects(){}
 void SpawnBubble(int,int);void SpawnShot(int,int,int);
 void DropCoin(int x,int y,int kind,void*,double,int){events.push_back({3,x,y,kind});auto q=new Coin(x,y,kind,nullptr,-1);coins.push_back(q);ownedCoins.push_back(q);}
 void SpawnMissle(int,int,GameObject*,int);
 void SpawnAlien(int,bool){assert(false);}void CyraxSpawnMiniAlien(int,int){assert(false);}
 void SpawnLaserShot(int,int);void SpawnDeadAlien(int,int,int,int,bool);
 void ResetMessageWidget(int);void ShowText(std::string,bool,int);
 int PlayFishSong(int,int){assert(false);return -1;}bool IsSongPlaying(int){assert(false);return false;}void MakeNote(int,int,int,const char*){assert(false);}
 void PlaySample(int,int,double);bool CanPlaySound(int,int);void PlaySlurpSound(bool);void PlayChompSound(bool);
};
void App::SafeDeleteWidget(GameObject* p){p->mRemoved=true;}
void Fish::RemoveFromGame(bool flag){if(mType==5)RemoveOscar(flag);else if(mType==6)RemoveUltra(flag);else if(mType==10)RemoveBreeder(flag);else RemoveGuppy(flag);}
void Fish::Die(bool flag){if(mType==10)DieBreeder(flag);else DieFish(flag);}

"""
DRIVER=r"""
int main(){
 std::cout<<std::setprecision(17);
 int id,action,x,y,ct,guard,delay,lx,ly,money,limit,filled,weapon,cap,tick,feed,laser,left,foodAt,laserAt,potion,pending,repeat;
 double fx,fy;uint32_t seed,global;
 while(std::cin>>id>>seed>>global>>action>>x>>y>>ct>>guard>>delay>>lx>>ly>>money>>limit>>filled>>weapon>>cap>>tick>>feed>>laser>>left>>foodAt>>laserAt>>potion>>pending>>repeat>>fx>>fy){
  mApp=nullptr;TraceRand rng(seed),grng(global,true);globalRand=&grng;Board b;App app{&rng,&b};mApp=&app;
  gFoodLimit=limit;gFoodType=1;gUnkBool04=guard;gUnkBool03=false;
  b.mDropFoodDelay=delay;b.m0x3d0=lx;b.m0x3d4=ly;b.mMoney=money;b.m0x3e4=weapon;b.m0x440=potion;
  b.m0x4ec=feed;b.m0x4ed=laser;b.m0x3c0=foodAt*28;b.m0x3c4=laserAt*28;
  b.wm.mLastMouseX=x;b.wm.mLastMouseY=y;b.wm.left=left;
  Fish clickFish;clickFish.mXD=fx;clickFish.mYD=fy;clickFish.mX=fx;clickFish.mY=fy;clickFish.mWidth=clickFish.mHeight=80;
  int ac,bc,mc;std::cin>>ac;std::vector<Alien> aa(ac);
  for(auto& a:aa){
   int healing;std::cin>>a.mAlienType>>a.mXD>>a.mYD>>a.mHealth>>a.mHitFlashTimer>>healing>>a.mSpecialAnimTimer;
   a.mX=a.mXD;a.mY=a.mYD;a.mWidth=a.mHeight=160;a.mVX=3;a.mVY=-.5;a.mPrevVX=1;
   a.mIsPsychosquidHealing=a.mWasPsychosquidHealing=healing;
   a.mSpeedMod=a.mAlienType==ALIEN_PSYCHOSQUID?(healing?2:.5):a.mAlienType==ALIEN_DESTRUCTOR||a.mAlienType==ALIEN_ULYSEES?.8:1.6;
   b.aliens.push_back(&a);
  }
  std::cin>>bc;std::vector<Bilaterus*> bb;std::vector<BilaterusHead*> allHeads;
  for(int i=0;i<bc;i++){int bx,by,h,fl;std::cin>>bx>>by>>h>>fl;
   // Shared fixture seeds isolate ctor state from the click RNG.
   rng.rng=MTRand(seed+i);auto q=new Bilaterus(bx,by);q->mActiveHead->m0x1d8=h;q->mActiveHead->m0x1d0=fl;
   bb.push_back(q);allHeads.push_back(q->mActiveHead);allHeads.push_back(q->mPassiveHead);b.bil.push_back(q);
  }
  std::cin>>mc;std::vector<Fish> prey(mc);std::vector<Missle*> mm;
  for(int i=0;i<mc;i++){int e,mx,my,sh;std::cin>>e>>mx>>my>>sh;auto& f=prey[i];f.mType=TYPE_GUPPY;f.mX=f.mXD=500;f.mY=f.mYD=100;f.mWidth=f.mHeight=80;f.id=i;
   b.fish.push_back(&f);b.SpawnMissle(mx,my,&f,e?Missle::MISSLE_ENERGYBALL:Missle::MISSLE_CLASSIC);
   auto m=b.missiles.back();m->m0x17c=sh;m->id=i;mm.push_back(m);
  }
  Coin c(int(fx),int(fy),ct,nullptr,-1);c.mXD=fx;c.mYD=fy;
  if(ct)b.coins.push_back(&c);
  Coin reserve(500,300,COIN_SILVER_C,nullptr,-1);reserve.m0x198=true;if(pending)b.coins.push_back(&reserve);
  for(int i=0;i<filled;i++)b.AddGameObject(new Food(500,200,0,false,0));
  for(int i=0;i<cap;i++)b.AddGameObject(new Shot(0,0,1));
  rng.rng=MTRand(seed);grng.rng=MTRand(global);seedDraws.clear();globalDraws.clear();sounds.clear();events.clear();
  std::fill_n(b.mSoundPlayedTimerArray,64,-1000);
  for(int step=0;step<repeat;step++){
   b.mGameUpdateCnt=tick+step;b.mUpdateCnt=app.mUpdateCount=tick+step;
   if(step>0){seedDraws.clear();globalDraws.clear();sounds.clear();events.clear();}
   if(action==0)b.MouseDown(x,y,1);
   if(action==1)c.MouseDown(x-c.mX,y-c.mY,1);
   if(action==2)clickFish.GuppyClick(x-clickFish.mX,y-clickFish.mY,1);
   if(action==3)clickFish.BreederClick(x-clickFish.mX,y-clickFish.mY,1);
   if(action==4)b.Held();
   if(action==5)b.MouseDown(x,y,-1);
   if(action==6)c.MouseDown(x-c.mX,y-c.mY,-1);
   if(action==7)clickFish.GuppyClick(x-clickFish.mX,y-clickFish.mY,-1);
   if(action==8)clickFish.BreederClick(x-clickFish.mX,y-clickFish.mY,-1);
   std::cout<<"{\"case\":"<<id<<",\"step\":"<<step<<",\"board\":["<<b.mMoney<<','<<b.mDropFoodDelay<<','<<b.m0x3d0<<','<<b.m0x3d4<<','<<b.m0x3c0/28<<','<<b.m0x3c4/28<<','<<b.m0x4ec<<','<<b.m0x4ed<<','<<b.m0x440<<','<<b.mSoundPlayedTimerArray[SOUND_DROPFOOD_ID-262]<<"],\"coin\":["<<c.m0x198<<','<<c.m0x17c<<','<<c.m0x180<<','<<c.m0x184<<','<<gUnkBool04<<"],\"aliens\":[";
   for(int i=0;i<ac;i++){if(i)std::cout<<',';auto& a=aa[i];std::cout<<'['<<a.mHealth<<','<<a.mVX<<','<<a.mVY<<','<<a.mHitFlashTimer<<','<<a.mIsPsychosquidHealing<<','<<a.mWasPsychosquidHealing<<','<<a.mSpecialAnimTimer<<','<<a.mPsychosquidSwitchTimer<<','<<a.mRemoved<<']';}
   std::cout<<"],\"bilaterus\":[";
   for(int i=0;i<bc;i++){if(i)std::cout<<',';auto q=bb[i];auto h=q->mActiveHead;std::cout<<'['<<h->m0x1d8<<','<<h->mVX<<','<<h->mVY<<','<<h->m0x1d0<<','<<h->m0x160<<','<<q->m0x164<<','<<q->mRemoved<<']';}
   std::cout<<"],\"missiles\":[";
   for(int i=0;i<mc;i++){if(i)std::cout<<',';auto q=mm[i];std::cout<<'['<<q->mVX<<','<<q->mVY<<','<<q->m0x17c<<','<<q->m0x190<<','<<q->mRemoved<<']';}
   std::cout<<"],\"food\":[";
   for(size_t i=filled;i<b.foods.size();i++){if(i>size_t(filled))std::cout<<',';auto f=b.foods[i];std::cout<<'['<<f->mX<<','<<f->mY<<','<<f->mCantEatTimer<<','<<f->m0x17c<<','<<f->mFoodType<<']';}
   std::cout<<"],\"shots\":[";
   for(size_t i=cap;i<b.shots.size();i++){if(i>size_t(cap))std::cout<<',';auto q=b.shots[i];std::cout<<'['<<q->mX<<','<<q->mY<<','<<q->mShotType<<','<<q->m0x168<<']';}
   std::cout<<"],\"events\":[";
   for(size_t i=0;i<events.size();i++){if(i)std::cout<<',';auto e=events[i];std::cout<<'['<<e[0]<<','<<e[1]<<','<<e[2]<<','<<e[3]<<']';}
   auto arr=[](const auto& v){for(size_t i=0;i<v.size();i++){if(i)std::cout<<',';std::cout<<v[i];}};
   std::cout<<"],\"seed\":[";arr(seedDraws);std::cout<<"],\"global\":[";arr(globalDraws);std::cout<<"],\"sounds\":[";arr(sounds);std::cout<<"]}\n";
  }
  for(auto h:allHeads)delete h;
  for(auto q:bb){for(auto bone:*q->mBoneList)delete bone;delete q->mBoneList;delete q;}
 }
}
"""

def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');p.add_argument('--shot-queue',action='store_true');a=p.parse_args()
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
 for sig in ['void Sexy::Alien::Update()','bool Sexy::Alien::Shot(int x, int y)','Sexy::GameObject* Sexy::Alien::FindObjectToShoot()','bool Sexy::Alien::TankHasFish()','bool Sexy::Alien::AlienUnk01()','Sexy::GameObject* Sexy::Alien::FindNearestFood()','void Sexy::Alien::ChaseBehavior()','void Sexy::Alien::CheckCollision()','void Sexy::Alien::OnFoodAte(GameObject* obj)','void Sexy::Alien::UpdateAnimations()','void Sexy::Alien::Remove(bool removeShadow)']:add('WinFish/Alien.cpp',sig)
 for sig in ['void Sexy::Board::SpawnMissle(int theX, int theY, GameObject* theTarget, int theType)','void Sexy::Board::PlayDieSound(int theObjType)','void Board::ShowText(std::string aText, bool aFlag, int anID)','void Sexy::Board::ResetMessageWidget(int unk)','void Sexy::Board::SpawnDeadAlien(int theX, int theY, int theAnimationIndex, int theAlienType, bool facingRight)','bool Sexy::Board::HasAnyFish()','void Sexy::Board::Unk12()','void Sexy::Board::SpawnShot(int theX, int theY, int theType)','void Board::SpawnBubble(int theX, int theY)','void Sexy::Board::PlayChompSound(bool flag)','void Sexy::Board::PlaySlurpSound(bool isVoracious)','bool Sexy::Board::CanPlaySound(int theSoundId, int theTimePassed)','void Sexy::Board::PlaySample(int theSoundId, int theUpdatesBeforePlayingAgain, double theVolume)']:add('WinFish/Board.cpp',sig)
 for file,sig in [('Shot.cpp','Sexy::Shot::Shot(int theX, int theY, int theType)'),('Shot.cpp','void Sexy::Shot::Update()'),('Shot.cpp','void Sexy::Shot::Remove()'),('BubbleMgr.cpp','Bubble::Bubble()'),('BubbleMgr.cpp','void BubbleMgr::SpawnBubble(int theX, int theY)'),('Food.cpp','void Sexy::Food::Remove()'),('Fish.cpp','void Sexy::Fish::Remove()'),('GameObject.cpp','void GameObject::UpdateCounters()'),('GameObject.cpp','bool Sexy::GameObject::CanDropCoin()')]:add('WinFish/'+file,sig)
 for sig in ['Sexy::Missle::Missle(int x, int y, GameObject* theTarget, int theType)','void Sexy::Missle::Update()','void Sexy::Missle::Remove()','void Sexy::Missle::OnFoodAte(GameObject* obj)','bool Sexy::Missle::IsTargetless()','void Sexy::Missle::UpdateAnimations()','bool Sexy::Missle::ChaseTarget()','bool Sexy::Missle::CheckCollision()','bool Sexy::Missle::Shot(int x, int y)']:add('WinFish/Missle.cpp',sig)
 for sig in ['Sexy::DeadAlien::DeadAlien(int theX, int theY, int theAlienType, int theAnimIndex, bool facingRight)','void Sexy::DeadAlien::Update()','void Sexy::DeadAlien::RemoveDeadAlien()','bool Sexy::DeadAlien::DeadAlienUnk01()']:add('WinFish/DeadAlien.cpp',sig)
 for sig in ['Bilaterus::Bilaterus(int theX, int theY)','void Bilaterus::Update()','void Sexy::Bilaterus::ChangeHead()','bool Sexy::Bilaterus::Shoot(int theX, int theY)','void Sexy::Bilaterus::Remove(bool flag)']:add('WinFish/Bilaterus.cpp',sig)
 for sig in ['Sexy::BilaterusHead::BilaterusHead(Bilaterus* theBilaterus,int theX, int theY, bool active)','void Sexy::BilaterusHead::UpdateHead()','void Sexy::BilaterusHead::DrawHead(Graphics* g, bool mirror)','void Sexy::BilaterusHead::UpdateAnimation()','bool Sexy::BilaterusHead::TakeHit(int theX, int theY)','bool Sexy::BilaterusHead::ShouldChaseTarget()','Sexy::GameObject* Sexy::BilaterusHead::FindNearestTarget()','void Sexy::BilaterusHead::ChaseTarget()','void Sexy::BilaterusHead::Die(bool flag)','void Sexy::BilaterusHead::BHUnk01()','void Sexy::BilaterusHead::CheckCollision()','void Sexy::BilaterusHead::OnFoodAte(GameObject* obj)']:add('WinFish/BilaterusHead.cpp',sig)
 for sig in ['Sexy::BilaterusBone::BilaterusBone(Bilaterus* theBilaterus, int theX, int theY, int theBoneId)','void Sexy::BilaterusBone::UpdateBone()','void Sexy::BilaterusBone::UpdateFollowPosAndVel()','void Sexy::BilaterusBone::CheckCollision()','void Sexy::BilaterusBone::OnFoodAte(GameObject* obj)']:add('WinFish/BilaterusBone.cpp',sig)
 for file,sig,newname in [
  ('Fish.cpp','void Fish::RemoveFromGame(bool aRemoveShadow)','void Fish::RemoveGuppy(bool aRemoveShadow)'),
  ('Fish.cpp','void Fish::Die(bool flag)','void Fish::DieFish(bool flag)'),
  ('Oscar.cpp','void Sexy::Oscar::RemoveFromGame(bool aRemoveShadow)','void Fish::RemoveOscar(bool aRemoveShadow)'),
  ('Ultra.cpp','void Sexy::Ultra::RemoveFromGame(bool aRemoveShadow)','void Fish::RemoveUltra(bool aRemoveShadow)'),
  ('Breeder.cpp','void Sexy::Breeder::RemoveFromGame(bool removeShadow)','void Fish::RemoveBreeder(bool removeShadow)'),
  ('Breeder.cpp','void Sexy::Breeder::Die(bool playDieSound)','void Fish::DieBreeder(bool playDieSound)'),
  ('Breeder.cpp','void Sexy::Breeder::DropCoin()','void Fish::DropBreeder()'),
  ('Oscar.cpp','GameObject* Sexy::Oscar::FindNearestFood()','GameObject* Fish::FindOscarFood()'),
  ('Ultra.cpp','Sexy::GameObject* Sexy::Ultra::FindNearestFood()','GameObject* Fish::FindUltraFood()'),
  ('Oscar.cpp','void Sexy::Oscar::CollideWithFood()','void Fish::CollideOscarFood()'),
  ('Ultra.cpp','void Sexy::Ultra::CollideWithFood()','void Fish::CollideUltraFood()'),
  ('Oscar.cpp','void Sexy::Oscar::OnFoodAte(GameObject* obj)','void Fish::OscarMeal(GameObject* obj)'),
  ('Ultra.cpp','void Sexy::Ultra::OnFoodAte(GameObject* obj)','void Fish::UltraMeal(GameObject* obj)')]:
  bodies.append(newname+extract(texts['WinFish/'+file],sig))
 for sig in ['void Sexy::GameObject::Unk02(bool flag)','bool Sexy::GameObject::IsHungryVisible()','void Sexy::GameObject::UpdateHungerStateIfWasHungry(bool wasHungry)']:add('WinFish/GameObject.cpp',sig)
 # Prego and hungry Gash branches, exact source blocks, with the same
 # local declaration context; other pet types deliberately excluded.
 pet=texts['WinFish/FishTypePet.cpp'];drop=extract(pet,'void Sexy::FishTypePet::DropCoin()')
 prego=extract(drop,'if (mFishTypePetType == PET_PREGO)')
 bodies.append('void Fish::DropPrego(){int anExoticFoodReqsInTank[8],anExoticFoodInTank[8];if(mApp->mBoard->mTank==5||mApp->mBoard->mPause)return;'+prego+'}')
 contact=extract(pet,'else if(mCoinDropT < mCoinDropTimer && !mApp->mBoard->mFishList->empty())')
 bodies.append('void Fish::GashContact()'+contact)
 for sig in ['void Board::MouseDown(int x, int y, int theClickCount)','void Board::MouseUp(int x, int y, int theClickCount)','int Sexy::Board::Unk01()','bool Sexy::Board::AliensInTank()','bool Sexy::Board::Buy(int theCost, bool playBuzzer)','void Sexy::Board::DropFood(int theX, int theY, int unk1, bool unk2, int theFoodCantEatTimer, int theFoodTypeOverride)','void Sexy::Board::CheckMouseDown(int theX, int theY)','bool Sexy::Board::Unk08(int x, int y)','int Sexy::Board::Unk10()','bool Sexy::Board::Unk11(int x, int y)','void Sexy::Board::SpawnLaserShot(int theX, int theY)','void Sexy::Board::PlayZapSound()','void Sexy::Board::PlayPointsSound()']:add('WinFish/Board.cpp',sig)
 for sig in ['void Sexy::Coin::MouseDown(int x, int y, int theClickCount)','int Sexy::Coin::GetValue()','bool Sexy::Coin::IsShell()','Sexy::Coin::Coin(int theX, int theY, int theType, OtherTypePet* unk, double theVel)']:add('WinFish/Coin.cpp',sig)
 add('WinFish/Food.cpp','Sexy::Food::Food(int theX, int theY, int unk1, bool unk2, int theExoFoodType)')
 add('WinFish/Shot.cpp','Sexy::Shot::Shot(int theX, int theY)')
 add('WinFish/Alien.cpp','bool Sexy::Alien::FoodDroppedAtAlien(int theX, int theY)')
 add('SexyAppFramework/Widget.cpp','bool Widget::Contains(int theX, int theY)')
 for file,sig,name in [('Fish.cpp','void Sexy::Fish::MouseDown(int x, int y, int theClickCount)','void Fish::GuppyClick(int x,int y,int theClickCount)'),('Breeder.cpp','void Sexy::Breeder::MouseDown(int x, int y, int theClickCount)','void Fish::BreederClick(int x,int y,int theClickCount)')]:
  bodies.append(name+extract(texts['WinFish/'+file],sig))
 update=extract(texts['WinFish/Board.cpp'],'void Board::Update()')
 start=update.index('if (m0x4ec)');end=update.index('if (m0x450 > 0)',start)
 bodies.append('void Board::Held(){int aLastMX=mWidgetManager->mLastMouseX,aLastMY=mWidgetManager->mLastMouseY;'+update[start:end]+'}')
 add('WinFish/WinFishCommon.cpp','int Sexy::InterpolateInt(int startValue, int endValue, int currentProgress, int totalDuration, bool swap)')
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
  for i,c in enumerate(cs):
   data=[i,*[c[k] for k in ['seed','globalSeed','action','x','y','coin','guard','delay']],*c['last'],*[c[k] for k in ['money','limit','filled','weapon','cap','tick','feed','laser','left','foodAt','laserAt','potion','pending','repeat','fx','fy']]]
   for key in ['aliens','bils','missiles']:data.extend([len(c[key]),*[v for obj in c[key] for v in obj]])
   f.write(' '.join(map(str,data))+'\n')
 with (out/'inputs.txt').open() as f,(out/'native.jsonl').open('w') as h:subprocess.run([str(out/'oracle')],stdin=f,stdout=h,check=True,timeout=120)
 with (out/'web.jsonl').open('w') as h:subprocess.run(['node',str(P(__file__).with_name('native-input-model-web.mjs')),str(out/'cases.json'),str(out/'sound-map.json'),order,*(['--shot-queue'] if a.shot_queue else [])],stdout=h,check=True,timeout=120)
 count=matched=seedN=globalN=eventsN=0;err=0;diffs=[]
 with (out/'native.jsonl').open() as f,(out/'web.jsonl').open() as h:
  for x,y in zip_longest(f,h):
   assert x is not None and y is not None,'row count'
   x,y=json.loads(x),json.loads(y);count+=1;seedN+=len(x.get('seed',[]));globalN+=len(x.get('global',[]));eventsN+=len(x.get('events',[]));bad=[]
   def cmp(v,w,path):
    nonlocal err
    if isinstance(v,list):
     if not isinstance(w,list) or len(v)!=len(w):bad.append(path+' length');return
     for j,(a,b) in enumerate(zip(v,w)):cmp(a,b,path+':'+str(j))
    elif isinstance(v,(int,float)) and isinstance(w,(int,float)):
     if isinstance(v,int) and isinstance(w,int):
      if v!=w:bad.append(path)
     else:
      delta=abs(v-w);err=max(err,delta)
      if delta>1e-9:bad.append(path)
    elif v!=w:bad.append(path)
   for k in x:cmp(x[k],y.get(k),k)
   if not bad:matched+=1
   elif len(diffs)<20:diffs.append(dict(fields=bad,native=x,web=y))
 report=dict(status='matched-scoped' if count==matched else 'mismatch',cases=len(cs),rows=count,matched=matched,seedDraws=seedN,globalDraws=globalN,events=eventsN,maxAbsoluteFloatError=err,compiler=a.compiler,argumentOrder=order,hashes=hashes,diffs=diffs,scope='Actual Board/Coin/Fish/Breeder clicks, held Board input blocks, Food/Shot constructors, actual Alien/Bilaterus/Missle hit and death functions, mapped UI/ownership. Fixed positioned targets and explicit input receiver; not full WidgetManager or native Board.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
