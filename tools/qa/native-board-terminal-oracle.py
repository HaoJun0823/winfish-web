#!/usr/bin/env python3
"""Source-pinned scoped native terminal boundary oracle, not full Board replay."""
import argparse,hashlib,json,pathlib,subprocess
P=pathlib.Path
PIN="0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c"
def extract(text,signature):
 start=text.index(signature);i=text.index('{',start);depth=1;j=i+1
 while depth:
  if text[j]=='{':depth+=1
  elif text[j]=='}':depth-=1
  j+=1
 return text[start:j]
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--native-source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 s=(a.native_source/'Board.cpp').read_text(encoding='utf-8-sig')
 assert hashlib.sha256(s.encode()).hexdigest()==PIN,'Board.cpp source mismatch'
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False)
 functions=[extract(s,f) for f in ["bool Sexy::Board::HasAnyFish()","void Sexy::Board::Unk04()","int Sexy::Board::Unk10()","void Sexy::Board::PauseGame(bool shouldPause)","bool Board::IsFirstLevel()"]]
 update=extract(s,'void Board::Update()')
 branch=extract(update,'if (!HasAnyFish() && mTank != 5)')
 pre=r"""
#include <iostream>
#include <vector>
#include <algorithm>
namespace Sexy{
 enum{GAMEMODE_ADVENTURE=0,GAMEMODE_VIRTUAL_TANK=3,DIALOG_GAME_OVER=1,DIALOG_FIRST_LVL_GAME_OVER=2};
 struct Dialog{enum{BUTTONS_FOOTER};};
 struct Profile{bool mFinishedGame=false;};
 struct App{
  Profile profile;Profile* mCurrentProfile=&profile;int mGameMode=GAMEMODE_ADVENTURE;
  int dialog=0;
  bool IsScreenSaver(){return false;}
  void DoDialogUnkF(int id,bool,const char*,const char*,const char*,int){dialog=id;}
 };
 struct Song{void PausedGameDelaySong(){}};
 struct Coin{bool m0x198;int value;int GetValue(){return value;}};
 struct Larva{bool mPickedUp;int value;int GetValue(){return value;}};
 struct Board{
  App app;App* mApp=&app;Song song;Song* mFishSongMgr=&song;
  int mLevel=3,mTank=4,mMoney=200;
  bool mPause=false,mShouldSave=true,m0x4ec=false,m0x4ed=false;
  int labelUpdates=0;
  std::vector<int> lives[7];
  std::vector<int>* mFishList=&lives[0],*mOscarList=&lives[1],*mPentaList=&lives[2],*mUltraList=&lives[3],*mGrubberList=&lives[4],*mGekkoList=&lives[5],*mBreederList=&lives[6];
  std::vector<Coin*> coins,pearls;std::vector<Larva*> larvae;
  std::vector<Coin*>* mCoinList=&coins,*mNikoPearlCoinList=&pearls;std::vector<Larva*>* mLarvaList=&larvae;
  bool HasAnyFish();bool IsFirstLevel();int Unk10();void Unk04();void PauseGame(bool);
  void UpdateMoneyLabelText(){++labelUpdates;}
  void WidgetSetupVT(){}void Unk13(){}void DetermineAlienSpawnCoordsVT(){}void UpdateNikoPosition(){}void UpdateHasVirtualTankFish(){}
  void TerminalBranch();
 };
}
using namespace Sexy;
"""
 main=r"""
int main(){
 int id=0;
 for(int level=3;level<=4;++level)for(int mask=0;mask<128;++mask)
 for(int money: {-400,-5,0,200,9999990,9999999})
 for(int selected=0;selected<8;++selected){
  Board b;b.mLevel=level;b.mMoney=money;
  for(int i=0;i<7;++i)if(mask&(1<<i))b.lives[i].push_back(1);
  Coin c{bool(selected&1),15},p{bool(selected&2),250};Larva l{bool(selected&4),150};
  b.coins.push_back(&c);b.pearls.push_back(&p);b.larvae.push_back(&l);
  b.TerminalBranch();
  std::cout<<"{\"id\":"<<id++<<",\"level\":"<<level<<",\"mask\":"<<mask<<",\"initialMoney\":"<<money<<",\"selected\":"<<selected<<",\"paused\":"<<int(b.mPause)<<",\"money\":"<<b.mMoney<<",\"gameover\":"<<(b.app.dialog==DIALOG_GAME_OVER)<<",\"shouldSave\":"<<int(b.mShouldSave)<<",\"labelUpdates\":"<<b.labelUpdates<<"}\n";
 }
}
"""
 code=pre+'\n'.join(functions)+'\nvoid Sexy::Board::TerminalBranch(){\n'+branch+'\n}\n'+main
 (out/'oracle.cpp').write_text(code)
 with (out/'compile.log').open('w') as f:subprocess.run([a.compiler,'-std=c++14','-O2',str(out/'oracle.cpp'),'-o',str(out/'oracle')],stdout=f,stderr=subprocess.STDOUT,check=True)
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle')],stdout=f,check=True)
 print('Native extracted branch rows:',sum(1 for _ in (out/'native.jsonl').open()))
if __name__=='__main__':main()
