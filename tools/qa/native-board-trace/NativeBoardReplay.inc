// SPDX-License-Identifier: MIT
// Included only in the original WinFishApp.cpp. Opt-in, one case/process.
// Do not invoke StartGame or WidgetManager updates recursively.
#include <SexyAppFramework/NativeBoardTrace.h>
#include <SexyAppFramework/MTRand.h>
#include "Breeder.h"
#include "Food.h"
#include "FishTypePet.h"
#include "BubbleMgr.h"
#include "Coin.h"

namespace {
using namespace Sexy;
WinFishApp* traceApp=nullptr;
Board* traceBoard=nullptr;
void TraceRng(std::ostream& o){
 auto& seed=*traceApp->mSeed;auto& global=TraceGlobalRandom();
 o<<",\"rng\":{\"seed\":{\"index\":"<<seed.TraceCursor()<<",\"hash\":"<<seed.TraceHash()
  <<"},\"global\":{\"index\":"<<global.TraceCursor()<<",\"hash\":"<<global.TraceHash()<<"}}";
}
void TraceStage(const char* name){
 if(!WFTrace::On())return;
 auto& o=WFTrace::Row("stage");o<<",\"name\":\""<<name<<"\"";TraceRng(o);WFTrace::CloseRow();WFTrace::S().out.flush();
}
void TraceSnapshot(const char* name){
 if(!WFTrace::On()||!traceBoard||traceApp->mBoard!=traceBoard)return;
 Board* b=traceBoard;
 auto& o=WFTrace::Row("state");
 o<<",\"name\":\""<<name<<"\",\"tick\":"<<b->mGameUpdateCnt<<",\"widgetTick\":"<<b->mUpdateCnt<<",\"managerTick\":"<<traceApp->mWidgetManager->mUpdateCnt
  <<",\"board\":{\"money\":"<<b->mMoney<<",\"foodType\":"<<gFoodType<<",\"foodLimit\":"<<gFoodLimit<<",\"feedDelay\":"<<b->mDropFoodDelay
  <<",\"alienTimer\":"<<b->mAlienTimer<<",\"paused\":"<<b->mPause<<"}";
 TraceRng(o);
 o<<",\"breeders\":[";bool first=true;
 for(auto f:*b->mBreederList){if(!first)o<<',';first=false;o<<"{\"id\":";WFTrace::Id(o,f);o<<",\"x\":"<<WFTrace::Number{f->mXD}<<",\"y\":"<<WFTrace::Number{f->mYD}<<",\"ix\":"<<f->mX<<",\"iy\":"<<f->mY<<",\"vx\":"<<WFTrace::Number{f->mVX}<<",\"vy\":"<<WFTrace::Number{f->mVY}<<",\"prev\":"<<WFTrace::Number{f->mPrevVX}<<",\"speed\":"<<WFTrace::Number{f->mSpeedMod}<<",\"size\":"<<f->mSize<<",\"hunger\":"<<f->mHunger<<",\"foodAte\":"<<f->m0x1a4<<",\"foodNeeded\":"<<f->m0x1a8<<",\"state\":"<<f->mMovementState<<",\"direction\":"<<f->mXDirection<<",\"specialTimer\":"<<f->mSpecialMovementStateChangeTimer<<",\"stateTimer\":"<<f->m0x1b8<<",\"swim\":"<<f->mSwimAnimationTimer<<",\"rate\":"<<f->mVXAbs<<",\"frame\":"<<f->mAnimationIndex<<",\"turn\":"<<f->mTurnAnimationTimer<<",\"eat\":"<<f->mEatingAnimationTimer<<",\"growth\":"<<f->mGrowthAnimationTimer<<",\"birthTicks\":"<<f->m0x1d0<<",\"birthInterval\":"<<f->m0x1d4<<",\"bought\":"<<f->mBoughtTimer<<",\"age\":"<<f->mUpdateCnt<<",\"speedy\":"<<f->mSpeedySpeedState<<",\"hungerFade\":"<<f->mHungerAnimationTimer<<",\"hungerShown\":"<<f->mHungerShown<<"}";}
 o<<"],\"fish\":[";first=true;
 for(auto f:*b->mFishList){if(!first)o<<',';first=false;o<<"{\"id\":";WFTrace::Id(o,f);o<<",\"x\":"<<WFTrace::Number{f->mXD}<<",\"y\":"<<WFTrace::Number{f->mYD}<<",\"ix\":"<<f->mX<<",\"iy\":"<<f->mY<<",\"vx\":"<<WFTrace::Number{f->mVX}<<",\"vy\":"<<WFTrace::Number{f->mVY}<<",\"prev\":"<<WFTrace::Number{f->mPrevVX}<<",\"speed\":"<<WFTrace::Number{f->mSpeedMod}<<",\"size\":"<<f->mSize<<",\"hunger\":"<<f->mHunger<<",\"foodAte\":"<<f->mFoodAte<<",\"foodNeeded\":"<<f->mFoodNeededToGrow<<",\"state\":"<<f->mMovementState<<",\"direction\":"<<f->mXDirection<<",\"specialTimer\":"<<f->mSpecialMovementStateChangeTimer<<",\"stateTimer\":"<<f->mMovementStateChangeTimer<<",\"swim\":"<<f->mSwimFrameCounter<<",\"rate\":"<<f->mVXAbs<<",\"frame\":"<<f->mAnimationFrameIndexFish<<",\"turn\":"<<f->mTurnAnimationTimer<<",\"eat\":"<<f->mEatingAnimationTimer<<",\"growth\":"<<f->mGrowthAnimationTimer<<",\"coinTicks\":"<<f->mCoinDropTimer<<",\"coinInterval\":"<<f->mCoinDropT<<",\"bought\":"<<f->mBoughtTimer<<",\"age\":"<<f->mUpdateCnt<<",\"speedy\":"<<f->mSpeedySpeedState<<",\"hungerFade\":"<<f->mHungerAnimationTimer<<",\"hungerShown\":"<<f->mHungerShown<<"}";}
 o<<"],\"pets\":[";first=true;
 for(auto f:*b->mFishTypePetList){if(!first)o<<',';first=false;o<<"{\"id\":";WFTrace::Id(o,f);o<<",\"pet\":"<<f->mFishTypePetType<<",\"x\":"<<WFTrace::Number{f->mXD}<<",\"y\":"<<WFTrace::Number{f->mYD}<<",\"ix\":"<<f->mX<<",\"iy\":"<<f->mY<<",\"vx\":"<<WFTrace::Number{f->mVX}<<",\"vy\":"<<WFTrace::Number{f->mVY}<<",\"prev\":"<<WFTrace::Number{f->mPrevVX}<<",\"speed\":"<<WFTrace::Number{f->mSpeedMod}<<",\"state\":"<<f->mMovementState<<",\"direction\":"<<f->mXDirection<<",\"specialTimer\":"<<f->mSpecialMovementStateChangeTimer<<",\"stateTimer\":"<<f->mMovementStateChangeTimer<<",\"swim\":"<<f->mSwimFrameCounter<<",\"rate\":"<<f->mVXAbs<<",\"frame\":"<<f->mAnimationFrameIndexFish<<",\"turn\":"<<f->mTurnAnimationTimer<<",\"age\":"<<f->mUpdateCnt<<",\"coinTimer\":"<<f->mCoinDropTimer<<"}";}
 o<<"],\"food\":[";first=true;
 for(auto f:*b->mFoodList){if(!first)o<<',';first=false;o<<"{\"id\":";WFTrace::Id(o,f);o<<",\"x\":"<<WFTrace::Number{f->mXD}<<",\"y\":"<<WFTrace::Number{f->mYD}<<",\"ix\":"<<f->mX<<",\"iy\":"<<f->mY<<",\"type\":"<<f->mFoodType<<",\"delay\":"<<f->mCantEatTimer<<",\"frameDelay\":"<<f->m0x17c<<",\"fade\":"<<f->m0x180<<",\"age\":"<<f->mUpdateCnt<<",\"pickedUp\":"<<f->mPickedUp<<"}";}
 o<<"],\"bubbles\":[";first=true;
 for(auto f:b->mBubbleMgr->mBubbleList){if(!first)o<<',';first=false;o<<"{\"type\":"<<f->mType<<",\"x\":"<<f->mX<<",\"y\":"<<f->mY<<",\"vy\":"<<WFTrace::Number{f->mVY}<<",\"shake\":"<<f->mShakeOffset<<"}";}
 o<<"],\"counts\":{\"deadFish\":"<<b->mDeadFishList->size()<<",\"coins\":"<<b->mCoinList->size()<<",\"aliens\":"<<b->mAlienList->size()+b->mBilaterusList->size()<<",\"oscars\":"<<b->mOscarList->size()<<",\"ultras\":"<<b->mUltraList->size()<<"},\"slots\":[";
 for(int i=0;i<SLOT_END;++i){if(i)o<<',';o<<int(b->mSlotUnlocked[i]);}
 o<<"],\"widgetOrder\":[";first=true;for(auto item:traceApp->mWidgetManager->mWidgets){if(!first)o<<',';first=false;WFTrace::Id(o,item);}o<<']';
 WFTrace::CloseRow();WFTrace::S().out.flush();
}
void TraceBefore(){
 auto& s=WFTrace::S();
 if(!traceBoard||traceApp->mBoard!=traceBoard){WFTrace::Stop("board-changed");return;}
 if(traceBoard->mPause){WFTrace::Stop("paused-before-frame");return;}
 int tick=traceBoard->mGameUpdateCnt;
 if(tick!=s.step){WFTrace::Stop("active-clock-mismatch");return;}
 if(tick>=s.config.limit){WFTrace::Stop("limit");return;}
 s.phase="input";
 while(s.nextAction<int(s.config.actions.size())&&s.config.actions[s.nextAction].tick==tick){
  const auto a=s.config.actions[s.nextAction];s.ordinal=s.nextAction;
  TraceSnapshot("before-action");
  auto& o=WFTrace::Row("action");o<<",\"tick\":"<<tick<<",\"x\":"<<a.x<<",\"y\":"<<a.y;WFTrace::CloseRow();
  // Same physical point as the fixed Web log, via actual native hit testing.
  // Never force the Web's reported return value, food delay or destination.
  traceApp->mWidgetManager->MouseDown(a.x,a.y,1);
  if(!WFTrace::On()||traceApp->mBoard!=traceBoard)return;
  traceApp->mWidgetManager->MouseUp(a.x,a.y,1);
  if(!WFTrace::On()||traceApp->mBoard!=traceBoard)return;
  ++s.nextAction;TraceSnapshot("after-action");
  if(traceBoard->mPause){WFTrace::Stop("paused-after-input");return;}
 }
 s.ordinal=-1;
 if(s.nextAction<int(s.config.actions.size())&&s.config.actions[s.nextAction].tick<tick){WFTrace::Stop("missed-action");return;}
 s.phase="frame";++s.step;
}
void TraceAfter(){
 if(!traceBoard||traceApp->mBoard!=traceBoard){WFTrace::Stop("board-changed");return;}
 TraceSnapshot("frame");
 if(traceBoard->mPause)WFTrace::Stop("paused-after-frame");
 else if(traceBoard->mGameUpdateCnt!=WFTrace::S().step)WFTrace::Stop("active-clock-mismatch");
 else if(traceBoard->mGameUpdateCnt>=WFTrace::S().config.limit)WFTrace::Stop("limit");
 else WFTrace::S().phase="between";
}
void TraceRequest(){WFTrace::S().requested=true;}
void TracePrepare(WinFishApp* app){
 auto& s=WFTrace::S();if(!s.requested)return;s.requested=false;
 const char* input=std::getenv("WINFISH_TRACE_INPUT"),*output=std::getenv("WINFISH_TRACE_OUT");
 if(!input||!*input||!output||!*output||s.attempted)return;
 // Refuse mismatched profiles without modifying the original game state.
 WFTrace::Config c;std::ifstream f(input);
 if(!WFTrace::ReadConfig(f,c)){WFTrace::Status(output,"Invalid WFBTRACE1 input");return;}
 auto* prof=app->mCurrentProfile;
 uint32_t mask=0;
 if(prof)for(int i=0;i<24;++i)if(prof->m0x5a[i])mask|=1u<<i;
 if(!prof||app->mGameMode!=GAMEMODE_ADVENTURE||app->mRelaxMode||app->IsScreenSaver()||prof->mTank!=4||prof->mLevel!=c.level
  ||prof->mFinishedGame||prof->mCheatCodeFlags||prof->mNumOfUnlockedPets<4||mask!=c.mask){
  WFTrace::Status(output,"Profile mismatch: fresh normal Tank 4 level, exact selected pets, no cheats/relax/finished game required");return;
 }
 s.attempted=true;
 int counter=0;auto next=[&](){return ++counter;};auto probe=[](int a,int b){return a<b;};const bool ltr=probe(next(),next());
#ifdef _MSC_VER
 const char* compiler="MSVC";
#elif defined(__clang__)
 const char* compiler="Clang";
#else
 const char* compiler="GCC";
#endif
 if(!WFTrace::Arm(c,output,app->mSeed,&TraceGlobalRandom(),ltr?"ltr":"rtl",compiler))return;
 traceApp=app;traceBoard=nullptr;
 // Precisely at Board constructor boundary, after RemoveBoard.
 app->mSeed->SRand(c.seed);TraceGlobalRandom().SRand(c.global);
 TraceStage("seeded");
 s.phase="constructor";
}
void TraceCreated(WinFishApp* app){
 if(!WFTrace::On())return;traceBoard=app->mBoard;TraceStage("constructed");WFTrace::S().phase="init";
}
void TraceInit(){if(WFTrace::On()){TraceStage("initialized");WFTrace::S().phase="start";}}
void TraceStarted(){if(WFTrace::On()){TraceSnapshot("started");WFTrace::S().phase="music";}}
void TraceReady(){
 if(!WFTrace::On())return;
 TraceSnapshot("ready");WFTrace::S().phase="between";
 WFTrace::S().beforeFrame=TraceBefore;WFTrace::S().afterFrame=TraceAfter;
}
void TraceRemoving(WinFishApp* app){
 if(WFTrace::On()&&traceBoard&&traceBoard==app->mBoard){WFTrace::Stop("board-removed");traceBoard=nullptr;}
}
}
