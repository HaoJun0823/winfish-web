// SPDX-License-Identifier: MIT
// Independently authored portable ordinary-pellet motion fixture.
// Explicit initialized values, actual v2 logger. NOT original WinFish.
#include "NativeBoardTrace.h"
#include <cassert>
#include <memory>
#include <vector>
#include <iostream>
using namespace WFTrace;
struct Pellet {
 double mXD,mYD,mVX,mVY=-2;
 int mX,mY,mCantEatTimer=20,m0x17c,m0x178=0,m0x180=0,mFoodType=0,mExoticFoodType=0;
 bool m0x190,m0x184=false,mPickedUp=false,mMouseVisible=false;
 int mode;bool removed=false;
 Pellet(int x,int y,int dir,int val,bool rise,int frame):mXD(x),mYD(y),mVX(dir==2?3:-3),
 mX(x),mY(y),m0x17c(frame),m0x190(rise),mode(val){
  FoodState("constructed",this);
 }
 void remove(){FoodState("remove",this);Event("food-remove",this);removed=true;}
 void update(){
  OwnerScope owner(this,true);
  FoodState("before-update",this);
  if(mCantEatTimer!=0)--mCantEatTimer;
  m0x178=(m0x178+1)%(10*m0x17c);
  if(m0x180!=0){
   --m0x180;
   if(m0x180)FoodState("fade-return",this);else remove();
   return;
  }
  // Ordinary unpicked pellets only. Model the documented rise latch
  // and falling motion, with independent explicit branch observations.
  if(!m0x190||m0x184)mYD+=1.5;
  else if(mYD<120)m0x184=true;
  else mYD-=mYD>=150?8:2.5;
  if(FoodMode("food-update",this,mode)!=0){
   if(mVY<0){mVY+=.5;mYD+=mVY;}
   int next=FoodMode("food-update-two",this,mode);
   if(next==2){if(mVX>0){mVX-=.05;mXD+=mVX;}}
   else if(FoodMode("food-update-one",this,mode)==1&&mVX<0){mVX+=.05;mXD+=mVX;}
   if(mXD<20)mXD=20;
   if(mXD>550)mXD=550;
  }
  if(mYD>410)m0x180=15;
  mX=static_cast<int>(mXD);mY=static_cast<int>(mYD);
  FoodState("published",this);
 }
};
struct Mother{double mXD=0,mYD=0;int mX=0,mY=0,mHunger=200;};
void rng(std::ostream& o){
 uint32_t words[624];words[0]=17;
 for(int i=1;i<624;++i)words[i]=1812433253u*(words[i-1]^(words[i-1]>>30))+uint32_t(i);
 uint32_t h=WordHash(words,624);
 o<<",\"rng\":{\"seed\":{\"index\":624,\"hash\":"<<h<<"},\"global\":{\"index\":624,\"hash\":"<<h<<"}}";
}
void snapshot(const char* name,int step,const std::vector<std::unique_ptr<Pellet>>& ps,Mother& m){
 auto& o=Row("state");o<<",\"name\":\""<<name<<"\",\"tick\":"<<step<<",\"breeders\":[{\"id\":";Id(o,&m);o<<"}],\"food\":[";
 bool first=true;
 for(auto& f:ps)if(!f->removed){
  if(!first)o<<',';first=false;
  o<<"{\"id\":";Id(o,f.get());o<<",\"x\":"<<Number{f->mXD}<<",\"y\":"<<Number{f->mYD}<<",\"ix\":"<<f->mX<<",\"iy\":"<<f->mY
   <<",\"type\":"<<f->mFoodType<<",\"delay\":"<<f->mCantEatTimer<<",\"frameDelay\":"<<f->m0x17c<<",\"fade\":"<<f->m0x180<<",\"pickedUp\":"<<int(f->mPickedUp)<<"}";
 }
 o<<']';rng(o);CloseRow();
}
int main(int argc,char** argv){
 assert(argc==3||argc==4);bool foodFirst=argc==4;Config c;std::ifstream in(argv[1]);assert(ReadConfig(in,c));
 int seed=1,global=2;assert(Arm(c,argv[2],&seed,&global,"rtl","portable-motion-fixture"));
 std::vector<std::unique_ptr<Pellet>> ps;Mother m;
 for(const char* name:{"seeded","constructed","initialized"}){Row("stage")<<",\"name\":\""<<name<<'"';rng(S().out);CloseRow();}
 S().phase="between";snapshot("ready",0,ps,m);
 S().phase="input";S().ordinal=0;snapshot("before-action",0,ps,m);
 Row("action")<<",\"tick\":0,\"x\":300,\"y\":200";CloseRow();
 const int modes[]={-2147483647-1,-858993460,-1,0,1,2,3,4,2147483647};
 const int positions[][3]={{19,150,0},{551,150,0},{220,410,0},{220,120,1},{220,119,1},{220,151,1}};
 for(int mode:modes)for(int dir:{0,2})for(auto& q:positions){
  auto f=std::make_unique<Pellet>(q[0],q[1],dir,mode,q[2]!=0,dir==0?3:4);
  f->mCantEatTimer=ps.size()<2?0:q[1]==410?2:20;f->mFoodType=dir==0?0:2;
  FoodState("configured",f.get());Event("add",f.get());FoodState("attached",f.get());
  ps.push_back(std::move(f));
 }
 ++S().nextAction;snapshot("after-action",0,ps,m);
 S().ordinal=-1;
 for(int step=1;step<=c.limit;++step){
  S().step=step;S().phase="frame";
  // Deliberately vary the mock dispatch order; no claim about native
  // Board order. Two actual fixture meals remove objects on step 5/6.
  auto mother=[&](){
   OwnerScope owner(&m,true);
   if(step==5||step==6){
    Pellet* f=ps[step-5].get();assert(!f->removed);
    m.mXD=f->mX-20;m.mYD=f->mY-15;m.mX=int(m.mXD);m.mY=int(m.mYD);
    BreederMeal(&m,f);Event("breeder-meal",&m,f);f->remove();
   }
  };
  if(!foodFirst&&step%2==0)mother();
  for(auto& f:ps)if(!f->removed)f->update();
  if(foodFirst||step%2!=0)mother();
  snapshot("frame",step,ps,m);
 }
 Stop("limit");
}
