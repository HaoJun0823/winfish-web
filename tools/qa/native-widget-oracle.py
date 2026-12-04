#!/usr/bin/env python3
"""Compare pinned native live traversal with actual PopLib and mapped Board sort.
The native GUI callbacks, modal flags and rendering are stubbed; all tested
nodes use enabled update flags, one manager and explicit detach/attach."""
import argparse,hashlib,json,pathlib,random,subprocess
P=pathlib.Path
PINS={'SexyAppFramework/WidgetContainer.cpp': 'e8fb85b5bc3c9fa87a74f94809ff113c6b71f647f719d228574c073ec1b297d5', 'SexyAppFramework/WidgetManager.cpp': 'b289748110548875bf9562d1a743c216d886e0f0655052bdf960692fec4131b4', 'SexyAppFramework/Widget.cpp': 'a40b95112ecc5cb7a39ec911628cb86e8066e61c63b7a30e9866bd004157bae8', 'WinFish/Board.cpp': '0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c'}
def extract(s,sig):
 a=s.index('{',s.index(sig));b=a+1;depth=1
 while depth:
  depth+=(s[b]=='{')-(s[b]=='}');b+=1
 return s[a:b]
def make_cases():
 cases=[]
 def add(z,parent,at,actions,types=None,crowns=None):
  cases.append(dict(id=len(cases),z=z,parent=parent,at=at,actions=actions,types=types or [0]*len(z),crowns=crowns or [0]*len(z)))
 # op: add=0, remove=1, front=2, back=3, behind=4, infront=5, boardSort=6.
 # IDs start at 1. parent 0 is the root, -1 is detached. Each action is
 # [op,owner,target,reference]; one scripted callback per first frame.
 for z in [[0,0,0,0,0],[0,1,1,2,-1],[2,0,1,0,1]]:
  for at in [1,2,3,4]:
   for target in [1,2,3,4]:
    for op in [1,2,3,4,5]:
     for ref in ([1,3,5] if op>=4 else [0]):
      add(z,[0,0,0,0,-1],at,[[op,0,target,ref],[0,0,5,0]])
 # Direct edge cases, incl. removing last and appending; nested children
 # visited again after a move, adding before current cursor and reparenting.
 add([0]*5,[0,0,0,-1,-1],3,[[1,0,3,0],[0,0,4,0]])
 add([0]*6,[0,0,1,1,2,-1],3,[[1,1,3,0],[0,2,3,0],[0,1,6,0]])
 add([0]*6,[0,0,1,1,2,-1],3,[[2,0,1,0],[0,1,6,0]])
 add([0]*6,[0,0,1,1,2,-1],3,[[1,0,1,0],[0,0,6,0]])
 # Random deterministic operations on flat lists. Never create a cycle or
 # add an attached widget to a different parent without removing it first.
 rng=random.Random(0xdec2026)
 for i in range(400):
  z=[rng.randrange(-2,3) for _ in range(8)]
  at=rng.randrange(1,6)
  ops=[]
  for j in range(5):
   op=rng.randrange(1,6);target=rng.randrange(1,9);ref=rng.randrange(1,9)
   ops.append([op,0,target,ref])
  ops.append([0,0,6,0]);ops.append([0,0,7,0])
  add(z,[0]*5+[-1]*3,at,ops)
 # Board::SortGameObjects projected groups, including repeated crowned
 # guppy moves. Group types:
 # overlay1=1, dead=2, penta=3, grubber=4, food=5, fish=6, oscar=7,
 # gekko=8, ultra=9, breeder=10, alien=11, bilaterus=12, pet=13,
 # missile=14, energy=15, shot=16, coin=17, overlay2=18.
 # Initial placement intentionally scrambled, native sorts before first tick.
 base=[1,6,6,7,9,10,10,13,17,18,6,5,16,11,12,14,15,2,3,4,8]
 for i in range(100):
  types=base[:];crowns=[int(t==6 and (j+i)%2==0) for j,t in enumerate(types)]
  parent=[0]*10+[-1]+[0]*10
  at=[2,6,7,8,9,12,14,16,18][i%9]
  acts=[[0,0,11,0],[6,0,0,0]]
  if i%3==0:acts.insert(0,[1,0,12,0])
  if i%4==0:acts.append([6,0,0,0])
  add([0]*len(types),parent,at,acts,types,crowns)
 return cases
def main():
 ap=argparse.ArgumentParser()
 ap.add_argument('--native-source',required=True,type=P)
 ap.add_argument('--poplib-root',required=True,type=P)
 ap.add_argument('--out',required=True,type=P)
 ap.add_argument('--compiler',default='g++')
 args=ap.parse_args();out=args.out.resolve();out.mkdir(parents=True,exist_ok=False)
 texts={};hashes=[]
 for k,pin in PINS.items():
  raw=(args.native_source/k).read_bytes();norm=raw.replace(b'\r\n',b'\n')
  if hashlib.sha256(norm).hexdigest()!=pin:raise ValueError('Unpinned '+k)
  texts[k]=norm.decode('utf-8-sig')
  hashes.append(dict(file=k,normalizedSha256=pin,rawSha256=hashlib.sha256(raw).hexdigest()))
 c=texts['SexyAppFramework/WidgetContainer.cpp'];wm=texts['SexyAppFramework/WidgetManager.cpp'];board=texts['WinFish/Board.cpp'];widget=texts['SexyAppFramework/Widget.cpp']
 pre=r"""
#include <algorithm>
#include <array>
#include <cassert>
#include <functional>
#include <iostream>
#include <list>
#include <memory>
#include <vector>
#define DBG_ASSERT(x) assert(x)
#define SEXY_AUTO_PERF(x)
enum{WIDGETFLAGS_MARK_DIRTY=1,WIDGETFLAGS_UPDATE=2};
struct ModalFlags{bool mIsOver=false;int GetFlags(){return WIDGETFLAGS_UPDATE;}};
struct AutoModalFlags{AutoModalFlags(ModalFlags*,int){}};
struct Widget;struct WidgetManager;
using WidgetList=std::list<Widget*>;
struct WidgetContainer{
 WidgetList mWidgets;WidgetList::iterator mUpdateIterator;
 WidgetContainer* mParent=nullptr;WidgetManager* mWidgetManager=nullptr;
 bool mUpdateIteratorModified=false,mDirty=false;int mLastWMUpdateCount=0,mUpdateCnt=0,mWidgetFlagsMod=0,mZOrder=0;
 int id=0;
 WidgetContainer(){mUpdateIterator=mWidgets.end();}
 virtual ~WidgetContainer()=default;
 void AddWidget(Widget*);void RemoveWidget(Widget*);void InsertWidgetHelper(const WidgetList::iterator&,Widget*);
 void BringToFront(Widget*);void BringToBack(Widget*);void PutBehind(Widget*,Widget*);void PutInfront(Widget*,Widget*);
 virtual void Update();virtual void UpdateAll(ModalFlags*);
 void MarkDirty(){mDirty=true;}void MarkAllDirty(){}void MarkDirtyFull(){}
};
std::vector<int> visited,updated;
struct Widget:WidgetContainer{
 int mSize=0,mOtherTypePetType=0,mCoinType=0;bool mInvisible=false,mIsPresto=false;int mInvisibleTimer=0,type=0;
 std::function<void()> action;
 void AddedToManager(WidgetManager* m){for(auto w:mWidgets){w->mWidgetManager=m;w->AddedToManager(m);}}
 void WidgetRemovedHelper(){for(auto w:mWidgets)w->WidgetRemovedHelper();mWidgetManager=nullptr;}
 void OrderInManagerChanged(){}
 void Update() override;
 void UpdateAll(ModalFlags* f) override {if(mWidgetManager)visited.push_back(id);WidgetContainer::UpdateAll(f);}
};
struct WidgetManager:WidgetContainer{
 Widget* mBaseModalWidget=nullptr;
 WidgetManager(){mWidgetManager=this;}void RehupMouse(){}void InitModalFlags(ModalFlags*){}
 bool UpdateFrame();
};
using GameObject=Widget;using Fish=Widget;using OtherTypePet=Widget;using Coin=Widget;using Dialog=Widget;
struct App{std::list<Dialog*> mDialogList;};
struct Board{
 App* mApp;WidgetManager* mWidgetManager;Widget* mBoardOverlay1=nullptr,*mBoardOverlay2=nullptr,*mCyraxPtr=nullptr,*mMessageWidget=nullptr;
 int mLastCoinTypeClicked=-1;
"""
 fields=['Shadow','DeadFish','DeadAlien','Note','Warp','Penta','Grubber','Food','Fish','Oscar','Larva','Gekko','Ultra','Breeder','SpecialFish','Alien','Bilaterus','OtherTypePet','FishTypePet','MissleList1','MissleList2','SmallAlien','Shot','Coin','NikoPearlCoin']
 fields=[x if x.startswith('MissleList') else x+'List' for x in fields]
 pre+='\n'.join(f' std::vector<Widget*> {x};std::vector<Widget*>* m{x}=&{x};' for x in fields)
 pre+='\n void SortGameObjects();\n};\n'
 # Actual implementation bodies (no transcription).
 signatures=['void WidgetContainer::AddWidget(Widget* theWidget)','void WidgetContainer::RemoveWidget(Widget* theWidget)','void WidgetContainer::InsertWidgetHelper(const WidgetList::iterator &where, Widget *theWidget)','void WidgetContainer::BringToFront(Widget* theWidget)','void WidgetContainer::BringToBack(Widget* theWidget)','void WidgetContainer::PutBehind(Widget* theWidget, Widget* theRefWidget)','void WidgetContainer::PutInfront(Widget* theWidget, Widget* theRefWidget)','void WidgetContainer::Update()','void WidgetContainer::UpdateAll(ModalFlags* theFlags)']
 body='\n'.join(s+extract(c,s) for s in signatures)
 body+='\nbool WidgetManager::UpdateFrame()'+extract(wm,'bool WidgetManager::UpdateFrame()')
 body+='\nvoid Board::SortGameObjects()'+extract(board,'void Board::SortGameObjects()')
 # Execute native Widget::Update increment with trace and scripted action.
 body+='\nvoid Widget::Update(){'+extract(widget,'void Widget::Update()')[1:-1]+'\nupdated.push_back(id);if(action)action();}\n'
 driver=r"""
void numbers(const std::vector<int>& v){std::cout<<'[';for(size_t i=0;i<v.size();i++){if(i)std::cout<<',';std::cout<<v[i];}std::cout<<']';}
int main(){
 int id,n,at,na;
 while(std::cin>>id>>n>>at>>na){
  WidgetManager mgr;App app;Board b;b.mApp=&app;b.mWidgetManager=&mgr;
  std::vector<std::unique_ptr<Widget>> owned;std::vector<WidgetContainer*> nodes{&mgr};std::vector<int> parents;
  for(int i=1;i<=n;i++){
   int z,parent,type,crown;std::cin>>z>>parent>>type>>crown;
   auto w=std::make_unique<Widget>();w->id=i;w->mZOrder=z;w->type=type;w->mSize=crown?4:0;
   parents.push_back(parent);nodes.push_back(w.get());owned.push_back(std::move(w));
  }
  for(int i=1;i<=n;i++)if(parents[i-1]>=0)nodes[parents[i-1]]->AddWidget(owned[i-1].get());
  auto sort=[&](){
   b.DeadFishList.clear();b.PentaList.clear();b.GrubberList.clear();b.FoodList.clear();b.FishList.clear();b.OscarList.clear();b.GekkoList.clear();b.UltraList.clear();b.BreederList.clear();b.AlienList.clear();b.BilaterusList.clear();b.FishTypePetList.clear();b.MissleList1.clear();b.MissleList2.clear();b.ShotList.clear();b.CoinList.clear();
   for(auto& w:owned)if(w->mParent==&mgr){
    auto obj=w.get();switch(obj->type){
    case 1:b.mBoardOverlay1=obj;break;case 2:b.DeadFishList.push_back(obj);break;case 3:b.PentaList.push_back(obj);break;
    case 4:b.GrubberList.push_back(obj);break;case 5:b.FoodList.push_back(obj);break;case 6:b.FishList.push_back(obj);break;
    case 7:b.OscarList.push_back(obj);break;case 8:b.GekkoList.push_back(obj);break;case 9:b.UltraList.push_back(obj);break;
    case 10:b.BreederList.push_back(obj);break;case 11:b.AlienList.push_back(obj);break;case 12:b.BilaterusList.push_back(obj);break;
    case 13:b.FishTypePetList.push_back(obj);break;case 14:b.MissleList1.push_back(obj);break;case 15:b.MissleList2.push_back(obj);break;
    case 16:b.ShotList.push_back(obj);break;case 17:b.CoinList.push_back(obj);break;case 18:b.mBoardOverlay2=obj;break;
    }
   }
   b.SortGameObjects();
  };
  if(owned[0]->type!=0)sort();
  std::vector<std::array<int,4>> acts(na);for(auto& a:acts)for(int& v:a)std::cin>>v;
  bool fired=false;owned[at-1]->action=[&](){
   if(fired)return;fired=true;
   for(auto a:acts){
    auto owner=nodes[a[1]];auto target=a[2]?owned[a[2]-1].get():nullptr;auto ref=a[3]?owned[a[3]-1].get():nullptr;
    switch(a[0]){case 0:owner->AddWidget(target);break;case 1:owner->RemoveWidget(target);break;case 2:owner->BringToFront(target);break;case 3:owner->BringToBack(target);break;case 4:owner->PutBehind(target,ref);break;case 5:owner->PutInfront(target,ref);break;case 6:sort();break;}
   }
  };
  for(int frame=1;frame<=2;frame++){
   visited.clear();updated.clear();mgr.UpdateFrame();
   std::cout<<"{\"id\":"<<id<<",\"frame\":"<<frame<<",\"visited\":";numbers(visited);std::cout<<",\"updated\":";numbers(updated);
   std::cout<<",\"orders\":[";
   for(int i=0;i<=n;i++){if(i)std::cout<<',';std::vector<int> v;for(auto w:nodes[i]->mWidgets)v.push_back(w->id);numbers(v);}
   std::cout<<"],\"counts\":";std::vector<int> cnt;for(auto x:nodes)cnt.push_back(x->mUpdateCnt);numbers(cnt);
   std::cout<<"}\n";
  }
 }
}
"""
 (out/'oracle.cpp').write_text(pre+body+driver)
 msvc=P(args.compiler).name.lower() in ['cl','cl.exe']
 cmd=[args.compiler,'/nologo','/std:c++17','/EHsc','/O2','oracle.cpp','/Fe:oracle.exe'] if msvc else [args.compiler,'-std=c++17','-O2','oracle.cpp','-o','oracle']
 r=subprocess.run(cmd,cwd=out,capture_output=True,text=True);(out/'compile.log').write_text(r.stdout+r.stderr)
 if r.returncode:raise RuntimeError(r.stdout+r.stderr)
 cases=make_cases()
 (out/'cases.json').write_text(json.dumps(cases))
 with (out/'inputs.txt').open('w') as f:
  for c in cases:
   f.write(f"{c['id']} {len(c['z'])} {c['at']} {len(c['actions'])}\n")
   for row in zip(c['z'],c['parent'],c['types'],c['crowns']):f.write(' '.join(map(str,row))+'\n')
   for row in c['actions']:f.write(' '.join(map(str,row))+'\n')
 exe=out/('oracle.exe' if msvc else 'oracle')
 with (out/'inputs.txt').open() as i,(out/'native.jsonl').open('w') as o:subprocess.run([str(exe)],stdin=i,stdout=o,check=True,timeout=60)
 with (out/'web.jsonl').open('w') as o:subprocess.run(['node',str(P(__file__).with_name('native-widget-web.mjs')),str(out/'cases.json'),str(args.poplib_root.resolve())],stdout=o,check=True,timeout=60)
 a=[json.loads(l) for l in (out/'native.jsonl').read_text().splitlines()];b=[json.loads(l) for l in (out/'web.jsonl').read_text().splitlines()]
 assert len(a)==len(b)==2*len(cases)
 diff=[dict(id=x['id'],frame=x['frame'],fields=[k for k in x if x[k]!=y[k]]) for x,y in zip(a,b) if x!=y]
 report=dict(status='matched-scoped' if not diff else 'mismatch',cases=len(cases),frames=len(a),matched=len(a)-len(diff),boardCases=sum(c['types'][0]!=0 for c in cases),nestedCases=sum(any(p>0 for p in c['parent']) for c in cases),visits=sum(len(x['visited']) for x in a),updates=sum(len(x['updated']) for x in a),diffs=diff[:40],compiler=args.compiler,hashes=hashes,scope='Actual extracted WidgetContainer add/remove/insert/reorder/update, Widget::Update increment, WidgetManager::UpdateFrame, Board::SortGameObjects. Enabled nonmodal update only, stubbed manager notifications, no native game executable.')
 (out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:v for k,v in report.items() if k!='hashes'},indent=2))
 if diff:raise SystemExit(1)
if __name__=='__main__':main()
