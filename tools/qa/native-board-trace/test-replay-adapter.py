#!/usr/bin/env python3
"""Structural/one-shot replay hook test with MOCK Board/WidgetManager.
Output is marked fixture and cannot be accepted as native game evidence."""
import argparse,pathlib,shutil,subprocess,json
P=pathlib.Path;here=P(__file__).resolve().parent
ap=argparse.ArgumentParser();ap.add_argument('--patched',required=True,type=P);ap.add_argument('--out',required=True,type=P);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);lib=out/'SexyAppFramework';lib.mkdir()
for name in ['NativeBoardTrace.h','MTRand.h','MTRand.cpp']:
 s=(a.patched/'source/SexyAppFramework'/name).read_text()
 if name.startswith('MTRand'):
  s='#include <cstdint>\n#include <cstring>\n'+s.replace('unsigned long','uint32_t')
  s=s.replace('#include <windows.h>','').replace('#include "Debug.h"','#include <cassert>\n#define DBG_ASSERT(x) assert(x)')
 (lib/name).write_text(s)
shutil.copyfile(here/'NativeBoardReplay.inc',out/'NativeBoardReplay.inc')
for name in ['Breeder.h','Food.h','FishTypePet.h','BubbleMgr.h','Coin.h']:(out/name).write_text('#include "mock.h"\n')
# Mock field names/types follow the inspected declarations but deliberately
# implement no actual game behavior.
(out/'mock.h').write_text(r"""
#pragma once
#include <vector>
#include <list>
#include "SexyAppFramework/MTRand.h"
#include "SexyAppFramework/NativeBoardTrace.h"
namespace Sexy {
struct Widget{int mX=0,mY=0,mUpdateCnt=0;};
struct CommonFish:Widget{
 double mXD=0,mYD=0,mVX=0,mVY=0,mPrevVX=0,mSpeedMod=1.8;
 int mSize=0,mHunger=400,mMovementState=0,mXDirection=1,mSpecialMovementStateChangeTimer=40,mVXAbs=0,mTurnAnimationTimer=0,mEatingAnimationTimer=0,mGrowthAnimationTimer=0,mBoughtTimer=0,mSpeedySpeedState=0,mHungerAnimationTimer=0;
 bool mHungerShown=false;
};
struct Breeder:CommonFish{int m0x1a4=0,m0x1a8=4,m0x1b8=0,mSwimAnimationTimer=0,mAnimationIndex=0,m0x1d0=0,m0x1d4=1000;};
struct Fish:CommonFish{int mFoodAte=0,mFoodNeededToGrow=4,mMovementStateChangeTimer=0,mSwimFrameCounter=0,mAnimationFrameIndexFish=0,mCoinDropTimer=0,mCoinDropT=200;};
struct FishTypePet:Fish{int mFishTypePetType=3;};
struct Food:Widget{double mXD=0,mYD=0;int mFoodType=0,mCantEatTimer=0,m0x17c=3,m0x180=0;bool mPickedUp=false;};
struct Bubble{int mType=0,mShakeOffset=0;float mX=0,mY=0,mVY=2;};
struct BubbleMgr{std::list<Bubble*> mBubbleList;};
enum{SLOT_END=12,GAMEMODE_ADVENTURE=0};
int gFoodType=0,gFoodLimit=1;
struct Board:Widget{
 int mGameUpdateCnt=0,mMoney=200,mDropFoodDelay=0,mAlienTimer=3000;bool mPause=false,mSlotUnlocked[12]={};
 std::vector<Breeder*> breeders;std::vector<Fish*> fish;std::vector<FishTypePet*> pets;std::vector<Food*> food;
 std::vector<int> dead,coins,aliens,bils,oscars,ultras;
 std::vector<Breeder*>* mBreederList=&breeders;std::vector<Fish*>* mFishList=&fish;std::vector<FishTypePet*>* mFishTypePetList=&pets;std::vector<Food*>* mFoodList=&food;
 std::vector<int>* mDeadFishList=&dead,*mCoinList=&coins,*mAlienList=&aliens,*mBilaterusList=&bils,*mOscarList=&oscars,*mUltraList=&ultras;
 BubbleMgr bubbles;BubbleMgr* mBubbleMgr=&bubbles;
};
struct UserProfile{bool m0x5a[24]={};int mTank=4,mLevel=3,mNumOfUnlockedPets=17;bool mFinishedGame=false;unsigned mCheatCodeFlags=0;};
struct WidgetManager:Widget{
 std::list<Widget*> mWidgets;int hits=0,ups=0;
 void MouseDown(int x,int y,int click){++hits;WFTrace::Hit(this,x,y);WFTrace::InputCall("fixture",this,x,y,click);}
 void MouseUp(int,int,int){++ups;}
};
struct WinFishApp{
 UserProfile* mCurrentProfile=nullptr;Board* mBoard=nullptr;WidgetManager* mWidgetManager=nullptr;MTRand* mSeed=nullptr;int mGameMode=0;bool mRelaxMode=false;
 bool IsScreenSaver(){return false;}
};
MTRand gRandom;MTRand& TraceGlobalRandom(){return gRandom;}
}
""")
(out/'test.cpp').write_text(r"""
#include "mock.h"
#include "NativeBoardReplay.inc"
#include <cassert>
using namespace Sexy;
int main(int argc,char** argv){
 assert(argc==3);setenv("WINFISH_TRACE_INPUT",argv[1],1);setenv("WINFISH_TRACE_OUT",argv[2],1);
 WinFishApp app;UserProfile prof;Board b;WidgetManager wm;MTRand seed(9);
 app.mCurrentProfile=&prof;app.mWidgetManager=&wm;app.mSeed=&seed;
 prof.m0x5a[3]=prof.m0x5a[13]=prof.m0x5a[16]=true;
 TraceRequest();TracePrepare(&app);assert(WFTrace::On());
 app.mBoard=&b;wm.mWidgets.push_back(&b);
 Breeder f;Fish g;FishTypePet p;Food food;Bubble bubble;
 b.breeders.push_back(&f);b.fish.push_back(&g);b.pets.push_back(&p);b.food.push_back(&food);b.bubbles.mBubbleList.push_back(&bubble);
 TraceCreated(&app);TraceInit();TraceStarted();TraceReady();
 for(int i=0;i<3;i++){
  WFTrace::BeforeFrame();++b.mGameUpdateCnt;++b.mUpdateCnt;++wm.mUpdateCnt;
  seed.Next();gRandom.Next();WFTrace::AfterFrame();
 }
 assert(wm.hits==2&&wm.ups==2);assert(!WFTrace::On());
 TraceRequest();TracePrepare(&app);assert(!WFTrace::On());
}
""")
(out/'fixture.txt').write_text('WFBTRACE1 adapter-fixture 17 17 3 3 73736 2\n0 400 300\n2 500 350\n')
r=subprocess.run([a.compiler,'-std=c++14','-O2','-pthread','-DWF_TRACE_TEST_FIXTURE','-I.', 'test.cpp','SexyAppFramework/MTRand.cpp','-o','test'],cwd=out,text=True,capture_output=True)
(out/'compile.log').write_text(r.stdout+r.stderr)
if r.returncode:raise RuntimeError(r.stdout+r.stderr)
subprocess.run([str(out/'test'),str(out/'fixture.txt'),str(out/'fixture.jsonl')],cwd=out,check=True)
rows=[json.loads(x) for x in (out/'fixture.jsonl').open()]
assert rows[0]['source']=='fixture' and rows[-1]['reason']=='limit' and rows[-1]['actionsApplied']==2
assert [x['step'] for x in rows if x['type']=='state' and x['name']=='frame']==[1,2,3]
report={'status':'passed-mock-adapter','compiler':a.compiler,'steps':3,'actions':2,'rows':len(rows),'scope':'Mock structural replay adapter only; not actual native Board or MSVC.'}
(out/'report.json').write_text(json.dumps(report,indent=2));print(report)
