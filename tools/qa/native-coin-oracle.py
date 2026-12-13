#!/usr/bin/env python3
"""Scoped original Coin and Board economy reference, not full native Board.
Uses native function bodies with minimal OS, sound and Widget fixtures.
Ordinary Adventure coin types 1..7; no bonus, pets, combat overlap or bombs."""
import argparse,hashlib,json,pathlib,random,subprocess
from itertools import zip_longest
P=pathlib.Path
PINS={'WinFish/Coin.cpp': '64dddc3c856caa4a7072f66efedf2beedbef49badc00b2c24fd9074a340c4ff2', 'WinFish/Coin.h': 'e23924a719922e11636d86ff2a6223700e50f363f101a89a8cfb2aba3fec4c38', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c', 'WinFish/GameObject.cpp': '22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff', 'WinFish/GameObject.h': 'b2ae871229fb77a0f6880c07f14a09465cdab68c92634da368b7ab089bdce0de', 'WinFish/Res.h': 'e54f4a56b42b21e4dc018f7d45dff7792adf5bd8695676d9774c65a1510aa25b', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'SexyAppFramework/MTRand.cpp': '697adb99d0c9dffb1043428075532af415fc300108473845b8c231a01ed08bf0', 'SexyAppFramework/MTRand.h': '5ddd8f5fed7093ef024f8bfb0c1881aaf2518e0eced830071b3e420f5d4c4206'}
def extract(text,signature):
 start=text.index('{',text.index(signature));depth=1;end=start+1
 while depth:
  depth+=(text[end]=='{')-(text[end]=='}');end+=1
 return text[start:end]

def cases():
 r=random.Random(260507);cs=[]
 for kind in range(1,8):
  for y in [-10,29,39,40,75,119,120,124,125,129,130,134,135,149,150,280,369,370,371]:
   for pattern in range(6):
    # Fixed schedules include late and repeated clicks, expiry, paused
    # frames, and pending-credit purchases. Positions are integer ctor args.
    x=r.choice([-15,0,30,200,549,550,551,620])
    cs.append(dict(kind=kind,seed=r.getrandbits(32),x=x,y=y,frames=96 if pattern!=0 else 300,
      click=[-1,0,7,23,45,79][pattern],repeat=pattern in [2,4],
      money=r.choice([0,5,50,200,9999990,9999999]),cost=r.choice([0,5,35,200,2000,10000000]),
      purchase=[-1,0,7,24,46,80][pattern],paused=pattern==5,probe=pattern%4))
 # Keep a late-fade collection fixture for every ordinary type.
 for kind in [1,2,3,4,6,7]:
  cs.append(dict(kind=kind,seed=17,x=200,y=370,frames=70,click=20,repeat=True,money=0,cost=15,purchase=20,paused=False,probe=0))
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
#include <vector>
using namespace Sexy;
enum {COIN_UNKNOWN,COIN_SILVER_C,COIN_GOLD_C,COIN_STAR,COIN_DIAMOND,COIN_DIAMOND_PENTA,COIN_PEARL,COIN_TREASURE,
 SHELL_SILVER,SHELL_GOLD,SHELL_STAR,SHELL_BLUE,SHELL_BLUE_PENTA,SHELL_SPIRAL,SHELL_SACK,COIN_NIKOPEARL,COIN_NOTE,COIN_SHRAPNEL_BOMB,COIN_PEANUT};
enum {GAMEMODE_VIRTUAL_TANK=1,TYPE_COIN=1,DIALOG_OUT_OF_MONEY_LOAN=1};
struct Dialog{enum{BUTTONS_FOOTER};};
std::vector<int> sounds;std::vector<uint32_t> draws;
struct TraceRand{MTRand rng;TraceRand(uint32_t seed):rng(seed){}uint32_t Next(){auto n=rng.Next();draws.push_back(n);return n;}};
struct SoundInstance{int id;void SetVolume(double){}void Play(bool,bool){sounds.push_back(id);}};
struct SoundManager{SoundInstance obj{0};SoundInstance* GetSoundInstance(int id){obj.id=id;return &obj;}};
int GetSoundById(int id){return id;}
struct Board;struct GameObject;struct Coin;
struct Profile{void AddShells(int){assert(false);}};
struct App{TraceRand* mSeed;Board* mBoard;int mGameMode=0;bool mRelaxMode=false;Profile profile;Profile* mCurrentProfile=&profile;
 SoundManager snd;SoundManager* mSoundManager=&snd;
 bool IsScreenSaver(){return false;}void PlaySample(int id){sounds.push_back(id);}
 void SafeDeleteWidget(GameObject*);void DoDialogUnkF(int,bool,const char*,const char*,const char*,int){assert(false);}
};App* mApp;
struct Widget{
 int mX=0,mY=0,mWidth=0,mHeight=0,mUpdateCnt=0;bool mClip=false,mMouseVisible=true,mDoFinger=false,mRemoved=false;
 void Resize(int x,int y,int w,int h){mX=x;mY=y;mWidth=w;mHeight=h;}void Move(int,int);bool Contains(int,int);
 void Update(){mUpdateCnt++;}
};
struct GameObject:Widget{
 int mType=0,mVoraciousScreamCounter=0,m0x10c=0,mSpeedySpeedState=0,m0x114=0,mSongId=-1,mPreNamedTypeId=-1,mCanBeEatenDelay=0,mVirtualTankId=-1;
 void UpdateCounters();void ShowInvisibility(){assert(false);}
};
struct Fish:GameObject{void Die(bool){assert(false);}};
using Penta=Fish;using Grubber=Fish;using Gekko=Fish;using Breeder=Fish;
struct OtherTypePet:GameObject{bool m0x1c0=false;};
struct Bilaterus{GameObject* mActiveHead=nullptr;};
struct Larva{bool mPickedUp=false;int GetValue(){return 150;}};
struct Coin:GameObject{
 double mXD=0,mYD=0,mVY=0;
 bool m0x168=false,m0x198=false;
 int mAnimationTimer=0,m0x170=0,mAnimationFrame=0,mDisappearTimer=0,m0x17c=0,m0x180=0,m0x184=0,mCoinType=0,m0x19c=0,mComboCount=0,m0x1a0=0;
 OtherTypePet* m0x190=nullptr;
 Coin(int,int,int,OtherTypePet*,double);
 void Update();void MouseDown(int,int,int);void Remove();bool IsShell();int GetValue();void ReceiveMoney();
};
struct WM{void RemoveWidget(GameObject*){}};
struct Board:Widget{
 int mMoney=0,m0x460=0,m0x450=0,m0x400=0,m0x3f4=0;
 int mSoundPlayedTimerArray[64];bool mPause=false,mIsBonusRound=false,mShouldSave=false,mPetsInTank[24]={};
 std::vector<Fish*> fish;std::vector<Fish*> *mFishList=&fish,*mOscarList=&fish,*mUltraList=&fish,*mGekkoList=&fish,*mPentaList=&fish,*mGrubberList=&fish,*mBreederList=&fish;
 std::vector<GameObject*> other;std::vector<GameObject*> *mMissleList1=&other,*mAlienList=&other;
 std::vector<Bilaterus*> bil;std::vector<Bilaterus*>* mBilaterusList=&bil;
 std::vector<OtherTypePet*> pets;std::vector<OtherTypePet*>* mOtherTypePetList=&pets;
 std::vector<Coin*> coins,niko;std::vector<Coin*>* mCoinList=&coins,*mNikoPearlCoinList=&niko;
 std::vector<Larva*> larvae;std::vector<Larva*>* mLarvaList=&larvae;
 WM wm;WM* mWidgetManager=&wm;
 Board(){std::fill_n(mSoundPlayedTimerArray,64,-1000);}
 bool IsFirstLevel(){return false;}bool AliensInTank(){return false;}
 int Unk10();void Unk04();void Unk07(int);bool Buy(int,bool);
 void UpdateMoneyLabelText(){}
 void PlaySample(int,int,double);bool CanPlaySound(int,int);void PlayPointsSound();
 bool Unk09(Coin*){assert(false);return false;}void PlayChompSound(bool){assert(false);}
 void MouseDown(int,int,int){assert(false);}void CheckMouseDown(int,int){assert(false);}
 void SpawnShot(int,int,int){assert(false);}
 void RemoveGameObjectFromLists(GameObject* p,bool){coins.erase(std::remove_if(coins.begin(),coins.end(),[&](Coin* c){return c==p;}),coins.end());}
 int PlayFishSong(int,int){assert(false);return -1;}bool IsSongPlaying(int){assert(false);return false;}void MakeNote(int,int,int,const char*){assert(false);}
};
bool gUnkBool04=false;
void App::SafeDeleteWidget(GameObject* p){p->mRemoved=true;}
"""
DRIVER=r"""
int main(){
 std::cout<<std::setprecision(17);
 int id,kind,x,y,frames,click,repeat,money,cost,purchase,paused,probe;uint32_t seed;
 while(std::cin>>id>>kind>>seed>>x>>y>>frames>>click>>repeat>>money>>cost>>purchase>>paused>>probe){
  TraceRand rng(seed);Board b;App app{&rng,&b};mApp=&app;b.mMoney=money;
  Coin c(x,y,kind,nullptr,-1.0);b.coins.push_back(&c);
  auto out=[&](int tick,int phase,int hit,int bought){
   std::cout<<"{\"case\":"<<id<<",\"tick\":"<<tick<<",\"phase\":"<<phase<<",\"state\":["<<c.mXD<<','<<c.mYD<<','<<c.mX<<','<<c.mY<<','<<c.m0x170<<','<<c.m0x19c<<','<<c.mDisappearTimer<<','<<c.m0x198<<','<<c.mRemoved<<','<<c.mAnimationTimer<<','<<c.mAnimationFrame<<','<<c.m0x168<<','<<c.m0x17c<<','<<(c.m0x17c?c.m0x180:0)<<','<<(c.m0x17c?c.m0x184:0)<<"],\"value\":"<<c.GetValue()<<",\"money\":"<<b.mMoney<<",\"pending\":"<<b.Unk10()<<",\"earned\":"<<b.m0x460<<",\"hit\":"<<hit<<",\"bought\":"<<bought<<",\"draws\":[";
   for(size_t i=0;i<draws.size();i++){if(i)std::cout<<',';std::cout<<draws[i];}
   std::cout<<"],\"sounds\":[";
   for(size_t i=0;i<sounds.size();i++){if(i)std::cout<<',';std::cout<<sounds[i];}
   std::cout<<"]}\n";
  };
  draws.clear();sounds.clear();out(0,0,-1,-1);
  for(int t=0;t<frames;t++){
   draws.clear();sounds.clear();b.mUpdateCnt=t;b.mPause=false;
   int hit=-1,bought=-1;
   if(t==click||(repeat&&t==click+1)){
    const int ox=probe==0?36:probe==1?0:probe==2?71:72;
    const int cx=c.mX+ox,cy=c.mY+36;
    hit=!c.mRemoved&&c.mMouseVisible&&c.Contains(cx,cy);
    if(hit)c.MouseDown(cx-c.mX,cy-c.mY,1);
   }
   if(t==purchase||t==purchase+1&&purchase>=0)bought=b.Buy(cost,true);
   out(t,1,hit,bought);
   draws.clear();sounds.clear();b.mPause=paused&&t%11==0;c.Update();
   out(t,2,-1,-1);if(c.mRemoved)break;
  }
  draws.clear();sounds.clear();b.Unk04();out(frames,3,-1,-1);
 }
}
"""
def main():
 p=argparse.ArgumentParser();p.add_argument('--native-source',type=P,required=True);p.add_argument('--out',type=P,required=True);p.add_argument('--compiler',default='g++');a=p.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False)
 texts={};hashes=[]
 for rel,pin in PINS.items():
  raw=(a.native_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n')
  assert hashlib.sha256(norm).hexdigest()==pin,rel
  texts[rel]=norm.decode('utf-8-sig');hashes.append(dict(file=rel,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()))
 for name in ['MTRand.cpp','MTRand.h']:
  s='#include <cstdint>\n#include <cstring>\n'+texts['SexyAppFramework/'+name].replace('unsigned long','uint32_t')
  s=s.replace('#include <windows.h>','').replace('#include "Debug.h"','#include <cassert>\n#define DBG_ASSERT(x) assert(x)')
  (out/name).write_text(s)
 # Extract resource ID enum entries in actual order; the original
 # Board::PlaySample hard-codes SOUND_START_ID=262.
 res=texts['WinFish/Res.h'];chunk=res[res.index('SOUND_AWOOGA_ID,'):res.index('RESOURCE_ID_MAX',res.index('SOUND_AWOOGA_ID,'))]
 enum='enum {'+chunk.replace('SOUND_AWOOGA_ID,','SOUND_AWOOGA_ID=262,',1)+'\n};\n'
 names=[line.strip().rstrip(',').removesuffix('_ID') for line in chunk.splitlines() if line.strip().endswith('_ID,') and '=' not in line]
 # Direct sound resource IDs are mapped to the same symbolic names in this fixture.
 enum+='enum {'+','.join(f'{k}={k}_ID' for k in names if k not in ['SOUND_START','SOUND_END'])+'};\n'
 coin=texts['WinFish/Coin.cpp'];board=texts['WinFish/Board.cpp'];go=texts['WinFish/GameObject.cpp'];widget=texts['SexyAppFramework/Widget.cpp']
 funcs=[]
 def add(src,sig):funcs.append(sig.replace('Sexy::','')+extract(src,sig))
 for sig in ['Sexy::Coin::Coin(int theX, int theY, int theType, OtherTypePet* unk, double theVel)','void Sexy::Coin::Update()','void Sexy::Coin::MouseDown(int x, int y, int theClickCount)','void Sexy::Coin::Remove()','bool Sexy::Coin::IsShell()','int Sexy::Coin::GetValue()','void Sexy::Coin::ReceiveMoney()']:add(coin,sig)
 for sig in ['int Sexy::Board::Unk10()','void Sexy::Board::Unk04()','void Sexy::Board::Unk07(int unk)','bool Sexy::Board::Buy(int theCost, bool playBuzzer)','void Sexy::Board::PlayPointsSound()','bool Sexy::Board::CanPlaySound(int theSoundId, int theTimePassed)','void Sexy::Board::PlaySample(int theSoundId, int theUpdatesBeforePlayingAgain, double theVolume)']:add(board,sig)
 add(go,'void GameObject::UpdateCounters()')
 add(widget,'void Widget::Move(int theNewX, int theNewY)');add(widget,'bool Widget::Contains(int theX, int theY)')
 (out/'oracle.cpp').write_text(PRE+enum+'\n'.join(funcs)+DRIVER)
 cc=subprocess.run([a.compiler,'-std=c++17','-O2','-ffp-contract=off','oracle.cpp','MTRand.cpp','-o','oracle'],cwd=out,capture_output=True,text=True)
 (out/'compile.log').write_text(cc.stdout+cc.stderr)
 if cc.returncode:raise RuntimeError(cc.stderr)
 cs=cases();(out/'cases.json').write_text(json.dumps(cs))
 # Sound enum mapping supplied to adapter from the actual resource order.
 idmap={};cur=261
 for line in chunk.splitlines():
  item=line.strip().rstrip(',')
  if '=' in item:continue
  if item.endswith('_ID'):cur+=1;idmap[item[6:-3]]=cur
 (out/'sound-map.json').write_text(json.dumps(idmap))
 with (out/'inputs.txt').open('w') as f:
  for i,c in enumerate(cs):f.write(' '.join(map(str,[i,*[int(c[k]) for k in ['kind','seed','x','y','frames','click','repeat','money','cost','purchase','paused','probe']]]))+'\n')
 with (out/'inputs.txt').open() as f,(out/'native.jsonl').open('w') as h:subprocess.run([str(out/'oracle')],stdin=f,stdout=h,check=True,timeout=120)
 with (out/'web.jsonl').open('w') as h:subprocess.run(['node',str(P(__file__).with_name('native-coin-model-web.mjs')),str(out/'cases.json'),str(out/'sound-map.json')],stdout=h,check=True,timeout=120)
 count=matched=draws=hits=credits=0;err=0;diffs=[]
 with (out/'native.jsonl').open() as f,(out/'web.jsonl').open() as h:
  for x,y in zip_longest(f,h):
   assert x is not None and y is not None,'row count'
   x,y=json.loads(x),json.loads(y);count+=1;draws+=len(x['draws']);hits+=x['hit']==1;credits+=x['phase']==2 and x['state'][8]==1 and x['state'][7]==1
   bad=[]
   for k in x:
    if k=='state':
     if len(x[k])!=len(y[k]):bad.append(k+' length')
     for i,(v,w) in enumerate(zip(x[k],y[k])):
      if i<2:
       err=max(err,abs(v-w))
       if abs(v-w)>1e-9:bad.append(k+str(i))
      elif v!=w:bad.append(k+str(i))
    elif x[k]!=y[k]:bad.append(k)
   if not bad:matched+=1
   elif len(diffs)<20:diffs.append(dict(fields=bad,native=x,web=y))
 report=dict(status='matched-scoped' if count==matched else 'mismatch',cases=len(cs),rows=count,matched=matched,rawDraws=draws,acceptedClicks=hits,arrivalCredits=credits,maxAbsoluteFloatError=err,compiler=a.compiler,hashes=hashes,diffs=diffs,scope='Native extracted Coin constructor/Update/MouseDown/Remove/GetValue/ReceiveMoney/IsShell, Board Buy/Unk10/Unk04/Unk07/PlayPointsSound/CanPlaySound/PlaySample, Widget Move/Contains and GameObject UpdateCounters vs actual Web model; ordinary money types, fixed input, non-combat, mapped OS services; no full native Board run.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['hashes','diffs']},indent=2))
 if diffs:print(json.dumps(diffs[0],indent=2));raise SystemExit(1)
if __name__=='__main__':main()
