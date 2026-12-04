#!/usr/bin/env python3
"""Pinned native MTRand and scoped Tank4 startup oracle; GCC/Clang or MSVC.
On LP64 translate unsigned long to uint32_t (Windows ABI). No full Board claim.
"""
import argparse,hashlib,json,pathlib,re,subprocess
P=pathlib.Path
PINS={'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206', 'SexyAppFramework/Common.cpp': 'bc66e681830c8fb9e8db6330f801a5c4063c98bb8328d321225add56cf15408e', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/BubbleMgr.cpp': '991e9ab30716908204591f5b8dc2353479a2ebcc42c642c43a269b86f2994366', 'WinFish/Fish.cpp': 'dc445c662a7c8b8b42dbf37735e392764f9c441c51789a54b48db1e1e964f6fa', 'WinFish/FishTypePet.cpp': 'febd8b4a18f909cfff3917e2676884a282acec3af50228fa1ef0fcf13635471f', 'WinFish/Shadow.cpp': '8c1d17d261e8e4864c22e4809bffdd27b8c1130b59957d162fe2e0b3a3a6c5a0', 'WinFish/Breeder.cpp': '0efe1b7dfd276286dc88c283fd79938351f4b003639810eecef8cab3e8f737be'}
def digest(x):return hashlib.sha256(x).hexdigest()
def extract(s,signature):
    start=s.index(signature); a=s.index('{',start); depth=1; b=a+1
    while depth:
        depth+=(s[b]=='{')-(s[b]=='}');b+=1
    return s[a:b]
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--native-source',required=True,type=P,help='WinFish-master/source')
    ap.add_argument('--out',required=True,type=P)
    ap.add_argument('--compiler',default='g++')
    args=ap.parse_args();out=args.out.resolve();out.mkdir(parents=True,exist_ok=False)
    texts={};hashes=[]
    for name,pin in PINS.items():
        raw=(args.native_source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n')
        if digest(norm)!=pin:raise ValueError('Unpinned source '+name)
        hashes.append(dict(file=name,rawSha256=digest(raw),normalizedSha256=pin))
        texts[name]=norm.decode('utf-8-sig')
    # Exact MTRand functions, only include shims and Windows 32-bit word type.
    for name in ['MTRand.cpp','MTRand.h']:
        text=texts['SexyAppFramework/'+name].replace('unsigned long','uint32_t')
        text='#include <cstdint>\n#include <cstring>\n'+text
        text=text.replace('#include <windows.h>', '').replace('#include "Debug.h"','#include <cassert>\n#define DBG_ASSERT(x) assert(x)')
        (out/name).write_text(text)
    # Startup extraction: actual Bubble constructor, Fish::Init and Breeder
    # Init/constructor, with their non-RNG dependent state supplied by stubs.
    bubble=extract(texts['WinFish/BubbleMgr.cpp'],'Bubble::Bubble()')
    fish=extract(texts['WinFish/Fish.cpp'],'void Fish::Init(int theX, int theY)')
    breeder=extract(texts['WinFish/Breeder.cpp'],'void Sexy::Breeder::Init(int theX, int theY)')
    ctor=extract(texts['WinFish/Breeder.cpp'],'Sexy::Breeder::Breeder(int theX, int theY)')
    shadow=extract(texts['WinFish/Shadow.cpp'],'Sexy::Shadow::Shadow(int theSize, GameObject* theObject)')
    # Exact Board expressions are checked and compiled in an isolated
    # startup projection, not an invocation of the real Board/Widget system.
    board=texts['WinFish/Board.cpp']
    checks=['mTankLightingSpeeds[i] = mApp->mSeed->Next() % 640;',
       'int aRandVal = (mApp->mSeed->Next() & 3) + 2;',
       'while (aRandVal > -1)',
       'theX = mApp->mSeed->Next() % 265 + 105;',
       'theY = mApp->mSeed->Next() % 520 + 20;',
       'SpawnBreeder(mApp->mSeed->Next() % 520 + 20, mApp->mSeed->Next() % 265 + 105);',
       'mBubbleMgr->SpawnBubble(mApp->mSeed->Next() % 22 + 150, mApp->mSeed->Next() % 6 + 400);',
       'mBreederList->at(0)->m0x1a4 = 2;']
    if any(c not in board for c in checks):raise ValueError('Unexpected Board projection')
    # FishTypePet invokes Fish(theX,theY); only Amp overrides speed in scope.
    pet=texts['WinFish/FishTypePet.cpp']
    if ': Fish(theX, theY)' not in pet or 'mSpeedMod = 0.5;' not in pet:raise ValueError('Unexpected pet constructor')
    pre=r"""
#include "MTRand.h"
#include <iostream>
#include <iomanip>
#include <sstream>
#include <vector>
#include <string>
#include <utility>
#include <cassert>
using namespace Sexy;
MTRand* g; int Rand(){return g->Next();} int Rand(int n){return g->Next((uint32_t)n);}
enum {GAMEMODE_VIRTUAL_TANK=1,TYPE_GUPPY=2,TYPE_BREEDER=3,TYPE_SHADOW=4,SIZE_SMALL=0};
struct Board {std::vector<int>* mAlienList;std::vector<int>* mBilaterusList; bool IsFirstLevel(){return false;}};
struct App {MTRand* mSeed;Board* mBoard=nullptr;int mGameMode=0;}; App* mApp;
struct Bubble {int mType=0,mX=0,mY=0,mShakeOffset=0;float mVY=0;Bubble();};
const float gBubbleParticleSpeed1=2.0f,gBubbleParticleSpeed2=2.5f,gBubbleParticleSpeed3=3.0f,gBubbleParticleSpeed4=3.2f,gBubbleParticleSpeed5=2.3f,gBubbleParticleSpeed6=2.8f;
struct GameObject {int mY=0;void* mShadowPtr=nullptr;};
struct Shadow {GameObject* mObjectPtr=nullptr;int mType=0,m0x160=0,mX=0,mY=0,mWidth=0,mHeight=0,mShadowSize=0;double m0x168=0;bool mMouseVisible=false,mClip=false;Shadow(int,GameObject*);};
struct Fish {
 double mXD=0,mYD=0,mVX=0,mVY=0,mPrevVX=0,mSpeedMod=0;
 int mType=0,mX=0,mY=0,mWidth=0,mHeight=0,mXDirection=0,m0x17c=0,mYMax=0,mYMin=0,mXMin=0,mXMax=0,mFoodAte=0,mHunger=0,mFoodNeededToGrow=0,mSpecialMovementStateChangeTimer=0,mMovementStateChangeTimer=0,mSwimFrameCounter=0,mVXAbs=0,mAnimationFrameIndexFish=0,mTurnAnimationTimer=0,mEatingAnimationTimer=0,mGrowthAnimationTimer=0,mRainbowFishDeterminant=0,mCoinDropTimer=0,mMovementState=0,mCoinDropT=0,mBoughtTimer=0,mWadsworthVXModCounter=0,mUnusedTimer=0,mUnusedVXWadsworthAddon=0;
 bool mClip=false,mVirtualFish=false,mHasSpecialColors=false,mRainbowFish=false,mBeginner=false,mMouseVisible=false,mIsGuppy=false;
 int DetermineCoinDropT(int n){return n;} void Init(int,int);
};
struct Breeder {
 double mXD=0,mYD=0,mVX=0,mVY=0,mPrevVX=0,mSpeedMod=0;
 int mType=0,m0x1dc=0,mX=0,mY=0,mWidth=0,mHeight=0,mXDirection=0,m0x17c=0,mYMax=0,mYMin=0,mXMin=0,mXMax=0,m0x1a4=0,mHunger=0,m0x1a8=0,mSpecialMovementStateChangeTimer=0,m0x1b8=0,mSwimAnimationTimer=0,mVXAbs=0,mAnimationIndex=0,mTurnAnimationTimer=0,mEatingAnimationTimer=0,m0x1d0=0,mMovementState=0,mGrowthAnimationTimer=0,mBoughtTimer=0,mSize=0,m0x1d4=0;
 bool mClip=false,mMouseVisible=false;void Init(int,int);Breeder(int,int);
};
"""
    # Fish::Init dereferences Board even in the scoped case; stub IsFirstLevel
    # false, as it is for these levels. Breeder Init gets empty alien lists.
    body='\n'.join(['Bubble::Bubble()'+bubble,'void Fish::Init(int theX,int theY)'+fish,'void Breeder::Init(int theX,int theY)'+breeder,'Breeder::Breeder(int theX,int theY)'+ctor,'Shadow::Shadow(int theSize,GameObject* theObject)'+shadow])
    driver=r"""
std::pair<int,int> pairDraw(MTRand& a,int xr,int xo,int yr,int yo,bool rtl) {
 int x,y;if(rtl){y=a.Next()%yr+yo;x=a.Next()%xr+xo;}else{x=a.Next()%xr+xo;y=a.Next()%yr+yo;}return {x,y};
}
std::pair<int,int> capturePair(int x,int y){return {x,y};}
void state(MTRand& a){auto s=a.Serialize();std::cout<<'"';for(unsigned char c:s)std::cout<<std::hex<<std::setw(2)<<std::setfill('0')<<(int)c;std::cout<<std::dec<<'"';}
int main(){
 std::cout<<std::setprecision(17);
 uint32_t seed,globalSeed;int mode;
 while(std::cin>>mode>>seed>>globalSeed){
  MTRand a(seed),global(globalSeed);g=&global;
  std::vector<int> empty;Board board{&empty,&empty};App app{&a,&board,0};mApp=&app;
  if(mode==2){
   // Actual multi-argument expressions, NOT an explicit ordered pair.
   auto actual=capturePair(a.Next()%520+20,a.Next()%265+105);
   MTRand l(seed),r(seed);
   auto left=pairDraw(l,520,20,265,105,false),right=pairDraw(r,520,20,265,105,true);
   std::cout<<"{\"seed\":"<<seed<<",\"order\":\""<<(actual==left&&actual==right?"ambiguous":actual==left?"ltr":actual==right?"rtl":"other")<<"\"}\n";
   continue;
  }
  if(mode==0){
   int n;std::cin>>n;std::cout<<"{\"values\":[";
   for(int i=0;i<n;i++){
    if(i)std::cout<<',';
    if(i%4==0)std::cout<<a.Next();
    else if(i%4==1)std::cout<<a.Next((uint32_t)(1+i%997));
    else if(i%4==2)std::cout<<a.Next((float)(i%37-18)*0.125f);
    else std::cout<<a.NextNoAssert();
   }
   std::cout<<"],\"bytes\":";state(a);std::cout<<"}\n";
  }else{
   int rtl,np;std::cin>>rtl>>np;std::cout<<"{\"lighting\":[";
   for(int i=0;i<3;i++){if(i)std::cout<<',';std::cout<<a.Next()%640;}
   std::cout<<"],\"bubbles\":[";
   int count=(a.Next()&3)+2;
   for(int i=0;i<=count;i++){
    if(i)std::cout<<',';
    auto xy=pairDraw(a,22,150,6,400,rtl);
    Bubble b;b.mX=xy.first;b.mY=xy.second;
    std::cout<<'['<<b.mType<<','<<b.mX<<','<<b.mY<<','<<b.mVY<<']';
   }
   std::cout<<"],\"pets\":[";
   for(int i=0;i<np;i++){
    int id;std::cin>>id;int x=a.Next()%265+105;int y=a.Next()%520+20;
    Fish f;f.Init(x,y);if(id==16)f.mSpeedMod=.5;
    GameObject obj;obj.mY=y;Shadow shadow(0,&obj);
    if(i)std::cout<<',';
    std::cout<<'['<<id<<','<<x<<','<<y<<','<<f.mSpeedMod<<','<<f.mPrevVX<<','<<f.mVX<<','<<f.mMovementState<<','<<shadow.mY<<']';
   }
   auto xy=pairDraw(a,520,20,265,105,rtl);
   Breeder b(xy.first,xy.second);b.m0x1a4=2;
   GameObject obj;obj.mY=b.mY;Shadow shadow(0,&obj);
   std::cout<<"],\"breeder\":["<<b.mX<<','<<b.mY<<','<<b.mVX<<','<<b.mVY<<','<<b.mPrevVX<<','<<b.mSpeedMod<<','<<b.mHunger<<','<<b.m0x1a8<<','<<b.mMovementState<<','<<b.m0x1d4<<','<<b.m0x1a4<<"],\"shadow\":"<<shadow.mY<<",\"seedBytes\":";
   state(a);std::cout<<",\"globalBytes\":";state(global);
   // Raw serialization omits cursor; also compare next values across both streams.
   std::cout<<",\"tail\":[";
   for(int i=0;i<20;i++){if(i)std::cout<<',';std::cout<<a.Next()<<','<<global.Next();}
   std::cout<<"]}\n";
  }
 }
}
"""
    (out/'oracle.cpp').write_text(pre+body+driver)
    msvc=P(args.compiler).name.lower() in ('cl','cl.exe')
    cmd=[args.compiler,'/nologo','/std:c++17','/EHsc','/O2','MTRand.cpp','oracle.cpp','/Fe:oracle.exe'] if msvc else [args.compiler,'-std=c++17','-O2','MTRand.cpp','oracle.cpp','-o','oracle']
    cp=subprocess.run(cmd,cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(cp.stdout+cp.stderr)
    if cp.returncode:raise RuntimeError(cp.stdout+cp.stderr)
    cases=[]
    seeds=[0,1,17,101,2026,4357,5489,65537,0x80000000,0xffffffff]
    for seed in seeds:
        for n in [1,623,624,625,1248,5000]:cases.append(dict(mode=0,seed=seed,globalSeed=0,n=n))
    for seed in seeds:
        for gseed in [0,seed^0x9e3779b9]:
            for rtl in [0,1]:
                for pets in [[],[3],[13,16],[3,13,16],[3,13,17]]:
                    cases.append(dict(mode=1,seed=seed,globalSeed=gseed,rtl=rtl,pets=pets))
    inputs='\n'.join(f"0 {c['seed']} {c['globalSeed']} {c['n']}" if c['mode']==0 else f"1 {c['seed']} {c['globalSeed']} {c['rtl']} {len(c['pets'])} "+' '.join(map(str,c['pets'])) for c in cases)+'\n'
    (out/'cases.json').write_text(json.dumps(cases))
    exe=out/('oracle.exe' if msvc else 'oracle')
    r=subprocess.run([str(exe)],input=inputs,text=True,capture_output=True,check=True)
    probe=subprocess.run([str(exe)],input=''.join(f"2 {seed} 0\n" for seed in seeds),text=True,capture_output=True,check=True)
    observations=[json.loads(l) for l in probe.stdout.splitlines()]
    (out/'compiler-order.json').write_text(json.dumps(observations,indent=2))
    (out/'native.jsonl').write_text(r.stdout);(out/'native.stderr.log').write_text(r.stderr)
    web=subprocess.run(['node',str(P(__file__).with_name('native-rng-web.mjs')),str(out/'cases.json')],capture_output=True,text=True,check=True)
    (out/'web.jsonl').write_text(web.stdout)
    a=[json.loads(l) for l in r.stdout.splitlines()];b=[json.loads(l) for l in web.stdout.splitlines()]
    assert len(a)==len(b)==len(cases)
    diffs=[]
    for i,(x,y) in enumerate(zip(a,b)):
        if x!=y:diffs.append(dict(case=i,spec=cases[i],fields=[k for k in x if x[k]!=y.get(k)]))
    report=dict(status='matched-scoped' if not diffs else 'mismatch',cases=len(cases),rngCases=sum(c['mode']==0 for c in cases),rngValues=sum(c.get('n',0) for c in cases),startupCases=sum(c['mode']==1 for c in cases),matched=len(cases)-len(diffs),diffs=diffs,hashes=hashes,
       compiler=args.compiler,compilerOrder=observations,scope='MTRand actual source, fixed-width Windows words; extracted Bubble/Fish/Breeder/Shadow methods, Board startup projection, explicit argument order variants; no native complete Board or live scheduling')
    (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='hashes'},indent=2))
    if diffs:raise SystemExit(1)
if __name__=='__main__':main()
