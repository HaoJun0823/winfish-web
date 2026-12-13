#!/usr/bin/env python3
"""Portable instrumentation/inspector fixture. NOT original game execution.
The manually constructed mock types and method bodies exercise exact
patch_food_observations anchors and known initialized mode values.
"""
import argparse, copy, importlib.util, json, pathlib, shutil, subprocess
P=pathlib.Path;HERE=P(__file__).resolve().parent
def load(name,file):
 s=importlib.util.spec_from_file_location(name,HERE/file);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
prep=load('prep','prepare-native-trace.py')
audit=load('audit','inspect-food-trace.py')
def run(out,compiler):
 out.mkdir(parents=True,exist_ok=False)
 fixture={
 'food':r"""
namespace Sexy {
struct Food;
struct FakeApp { Board* mBoard; };
FakeApp* mApp;
}
using namespace Sexy;
Food::Food(int mode, int dir) : m0x18c(mode)
{
 mXD=200; mYD=200; mX=200; mY=200; mVX=dir==2?3:-3; mVY=-2;
 m0x178=0; m0x17c=3; m0x180=0; m0x184=false; mPickedUp=false;
 mFoodType=0; m0x190=false; mExoticFoodType=0; mMouseVisible=false;
	mCantEatTimer = 20;
}
void Sexy::Food::Update()
{
 if (!mApp->mBoard || mApp->mBoard->mPause) return;
	UpdateCounters();
	if (mCantEatTimer != 0)
  --mCantEatTimer;
 ++m0x178;
 if (m0x180 != 0)
 {
  --m0x180;
		if(m0x180 != 0)
			return;
  Remove();
  return;
 }
 mYD+=1.5;
	if (m0x18c != 0)
 {
  if(mVY<0){mVY+=.5;mYD+=mVY;}
		if (m0x18c == 2)
  {if(mVX>0){mVX-=.05;mXD+=mVX;}}
		else if (m0x18c == 1 && mVX < 0.0)
  {mVX+=.05;mXD+=mVX;}
 }
	Move(mXD, mYD);
}

void Sexy::Food::Draw() {}
void Sexy::Food::Remove()
{
	WFTrace::Event("food-remove",this);
 mApp->mBoard->mFoodList->clear();
}
""",
 'board':r"""
void Board::AddGameObject(GameObject* theObject)
{
	WFTrace::Event("add",theObject,nullptr,theObject->mType);
 mFoodList->push_back(static_cast<Food*>(theObject));
}
void Board::DropFood(Food* aFood,int theFoodCantEatTimer)
{
 for(size_t i=0;i<mFoodList->size();++i){
			if (mFoodList->at(i)->m0x18c == 0 && mFoodList->at(i)->mExoticFoodType != 0)
   ++exotics;
 }
 if(aFood==nullptr)return;
 if(theFoodCantEatTimer>-1)
		aFood->mCantEatTimer = theFoodCantEatTimer;

	AddGameObject(aFood);
}
""",
 'breeder':r"""
void Breeder::OnFoodAte(Food* theFood)
{
	WFTrace::Event("breeder-meal",this,theFood);
 ++meals;
 theFood->Remove();
}
"""}
 defs=r"""
#include "NativeBoardTrace.h"
#include <cassert>
#include <iostream>
using namespace WFTrace;
namespace Sexy {
enum {TYPE_FOOD=7};
struct GameObject {int mType=TYPE_FOOD;};
struct Food:GameObject {
 double mXD,mYD,mVX,mVY;int mX,mY,m0x178,m0x17c,m0x180,mFoodType,m0x18c,mExoticFoodType,mCantEatTimer;
 bool m0x184,mPickedUp,m0x190,mMouseVisible;
 int updates=0;bool fixtureFade=false;
 Food(int,int);
 void UpdateCounters(){++updates;}
 void Move(double x,double y){mX=int(x);mY=int(y);}
 void Update();void Draw();void Remove();
};
struct Board {
 bool mPause=false;int exotics=0;std::vector<Food*> list;std::vector<Food*>* mFoodList=&list;
 void AddGameObject(GameObject*);void DropFood(Food*,int);
};
struct Breeder {
 double mXD=200,mYD=195;int mX=200,mY=195,mHunger=300,meals=0;
 void OnFoodAte(Food*);
};
}
using namespace Sexy;
"""
 main=r"""
void fixtureRng(std::ostream& o){
 uint32_t words[624];words[0]=17;
 for(int i=1;i<624;++i)words[i]=1812433253u*(words[i-1]^(words[i-1]>>30))+uint32_t(i);
 auto hash=WordHash(words,624);
 o<<",\"rng\":{\"seed\":{\"index\":624,\"hash\":"<<hash<<"},\"global\":{\"index\":624,\"hash\":"<<hash<<"}}";
}
void state(const char* name,Board& b,int tick){
 auto& o=Row("state");o<<",\"name\":\""<<name<<"\",\"tick\":"<<tick<<",\"food\":[";
 bool first=true;for(auto f:b.list){if(!first)o<<',';first=false;o<<"{\"id\":";Id(o,f);
 o<<",\"x\":"<<Number{f->mXD}<<",\"y\":"<<Number{f->mYD}<<",\"ix\":"<<f->mX<<",\"iy\":"<<f->mY
  <<",\"type\":"<<f->mFoodType<<",\"delay\":"<<f->mCantEatTimer<<",\"frameDelay\":"<<f->m0x17c<<",\"fade\":"<<f->m0x180<<",\"pickedUp\":"<<int(f->mPickedUp)<<"}";}
 o<<"]";fixtureRng(o);CloseRow();
}
void deliver(Food* f){OwnerScope owner(f,true);f->Update();}
int main(int argc,char** argv){
 assert(argc==3||argc==5);assert(FoodMode("disabled",nullptr,-17)==-17);assert(!On());
 Config c;std::ifstream in(argv[1]);assert(ReadConfig(in,c));
 Board b;FakeApp app{&b};mApp=&app;Breeder m;
 int sd=1,g=2;
 assert(Arm(c,argv[2],&sd,&g,"rtl","portable-mock"));
 for(auto name:{"seeded","constructed","initialized"}){auto& o=Row("stage");o<<",\"name\":\""<<name<<"\"";fixtureRng(o);CloseRow();}
 S().phase="between";state("ready",b,0);
 // Reuse exactly one pointer for two Food lifetimes, with explicit
 // initialized modes, to test generation identity.
 alignas(Food) unsigned char storage[sizeof(Food)];
 S().phase="input";S().ordinal=0;state("before-action",b,0);
 Row("action")<<",\"tick\":0,\"x\":400,\"y\":300";CloseRow();
 Food* f=new(storage) Food(argc==5?std::stoi(argv[3]):1,0);b.DropFood(f,2);
 // Existing board-limit evaluation before the first update.
 b.DropFood(nullptr,0);++S().nextAction;state("after-action",b,0);
 S().phase="frame";S().ordinal=-1;S().step=1;deliver(f);state("frame",b,1);
 S().step=2;deliver(f);m.OnFoodAte(f);state("frame",b,2);
 std::cout<<f->mXD<<','<<f->mYD<<','<<f->mVX<<','<<f->mVY<<','<<f->updates<<','<<m.meals<<'\n';
 f->~Food();
 S().phase="input";S().ordinal=1;state("before-action",b,2);
 Row("action")<<",\"tick\":2,\"x\":400,\"y\":300";CloseRow();
 f=new(storage) Food(argc==5?std::stoi(argv[4]):-858993460,2);f->fixtureFade=true;b.DropFood(f,0);++S().nextAction;state("after-action",b,2);
 S().phase="frame";S().ordinal=-1;S().step=3;deliver(f);state("frame",b,3);
 // Fade early return and expiry are explicitly controlled fixture states;
 // the extra publication marks the fixture setup outside actual game.
 S().step=4;deliver(f);state("frame",b,4);
 S().step=5;deliver(f);state("frame",b,5);
 std::cout<<f->mXD<<','<<f->mYD<<','<<f->mVX<<','<<f->mVY<<','<<f->updates<<','<<m.meals<<'\n';
 Stop("limit");f->~Food();
}
"""
 # The constructor and motion are mock implementations. Add one known
 # controlled fade transition INSIDE the mock's ordinary publication,
 # not by editing a logged state after execution.
 fixture['food']=fixture['food'].replace('\tMove(mXD, mYD);\n}\n\nvoid Sexy::Food::Draw',' if(updates==1 && fixtureFade)m0x180=2;\n\tMove(mXD, mYD);\n}\n\nvoid Sexy::Food::Draw')
 patched=copy.deepcopy(fixture)
 def replace(rel,old,new):
  assert patched[rel].count(old)==1,(rel,old)
  patched[rel]=patched[rel].replace(old,new,1)
 prep.patch_food_observations(replace,'board','breeder','food')
 # Test missing/ambiguous anchor refusal independently.
 bad=copy.deepcopy(fixture);bad['food']=bad['food'].replace('mCantEatTimer = 20','mCantEatTimer = 21')
 def bad_replace(rel,old,new):
  if bad[rel].count(old)!=1:raise ValueError('anchor')
  bad[rel]=bad[rel].replace(old,new,1)
 try:prep.patch_food_observations(bad_replace,'board','breeder','food')
 except ValueError:pass
 else:raise AssertionError('missing anchor accepted')
 shutil.copyfile(HERE/'NativeBoardTrace.h',out/'NativeBoardTrace.h')
 plan={'id':'food-fixture','seed':17,'globalSeed':17,'level':3,'limit':5,'petsMask':73736,'actions':[{'tick':0,'x':400,'y':300},{'tick':2,'x':400,'y':300}]}
 (out/'plan.json').write_text(json.dumps(plan,indent=2)+'\n')
 (out/'plan.txt').write_text('WFBTRACE1 food-fixture 17 17 3 5 73736 2\n0 400 300\n2 400 300\n')
 outputs={}
 for tag,src in [('baseline',fixture),('patched',patched)]:
  path=out/(tag+'.cpp');path.write_text(defs+'\n'+src['food']+src['board']+src['breeder']+main)
  r=subprocess.run([compiler,'-std=c++14','-O2','-pthread','-DWF_TRACE_TEST_FIXTURE',str(path),'-o',str(out/tag)],capture_output=True,text=True)
  (out/(tag+'-compile.log')).write_text(r.stdout+r.stderr)
  if r.returncode:raise RuntimeError(r.stdout+r.stderr)
  r=subprocess.run([str(out/tag),str(out/'plan.txt'),str(out/(tag+'.jsonl'))],capture_output=True,text=True,check=True)
  outputs[tag]=r.stdout;(out/(tag+'-state.txt')).write_text(r.stdout)
 assert outputs['baseline']==outputs['patched']
 short_outputs={}
 for tag in outputs:
  r=subprocess.run([str(out/tag),str(out/'plan.txt'),str(out/(tag+'-zero-two.jsonl')),'0','2'],capture_output=True,text=True,check=True)
  short_outputs[tag]=r.stdout;(out/(tag+'-zero-two-state.txt')).write_text(r.stdout)
 assert short_outputs['baseline']==short_outputs['patched']
 short_report=audit.inspect(out/'patched-zero-two.jsonl',plan,fixture=True)
 assert short_report['modeReads']==5 and short_report['modeReadSites']=={'board-limit':1,'food-update':3,'food-update-two':1}
 assert [x['constantObservedMode'] for x in short_report['lifecycles']]==[0,2] and short_report['inconsistentUpdates']==0
 (out/'zero-two-report.json').write_text(json.dumps(short_report,indent=2)+'\n')
 trace=out/'patched.jsonl'
 result=audit.inspect(trace,plan,fixture=True)
 assert result['constructed']==result['configured']==result['attached']==2
 assert result['beforeUpdates']==5 and result['published']==3 and result['fadeReturns']==1 and result['removed']==2
 assert result['firstModeCounts']=={'1':1,'-858993460':1}
 assert result['lifecycles'][0]['id']==result['lifecycles'][1]['id']
 assert result['lifecycles'][0]['generation']!=result['lifecycles'][1]['generation']
 assert result['lifecycles'][0]['firstMode']['site']=='board-limit'
 assert result['firstMeal']['step']==2
 assert result['activeAtEnd']==0
 (out/'food-report.json').write_text(json.dumps(result,indent=2)+'\n')
 rows=[json.loads(x) for x in trace.open()]
 results=[]
 def reject(name,fn,expected,fixture=True):
  data=copy.deepcopy(rows);fn(data)
  for i,x in enumerate(data):x['seq']=i
  path=out/'negative.jsonl';path.write_text(''.join(json.dumps(x)+'\n' for x in data))
  try:audit.inspect(path,plan,fixture=fixture)
  except ValueError as e:
   assert expected in str(e),(name,str(e));results.append({'name':name,'rejected':True,'reason':str(e)})
  else:raise AssertionError('accepted '+name)
 def first(rs,typ,site=None):
  return next(x for x in rs if x['type']==typ and (site is None or x.get('site')==site))
 reject('fixture-refused-as-native',lambda r:None,'wrong trace source',False)
 reject('old-trace-missing-feature',lambda r:r[0].pop('foodTrace'),'not advertised')
 reject('no-constructor',lambda r:r.remove(first(r,'food-state','constructed')),'without live constructor')
 reject('no-configuration',lambda r:r.remove(first(r,'food-state','configured')),'unconfigured')
 reject('missing-launch-evaluation',lambda r:r.remove(first(r,'food-mode','food-update')),'unexpected two-branch evaluation')
 reject('mode-before-attachment',lambda r:r.insert(r.index(first(r,'food-state','attached')),copy.deepcopy(first(r,'food-mode','board-limit'))),'before attachment')
 reject('duplicate-update',lambda r:r.insert(r.index(first(r,'food-state','before-update')),copy.deepcopy(first(r,'food-state','before-update'))),'nested update')
 reject('bad-published-coordinates',lambda r:first(r,'food-state','published').update(ix=999),'snapshot disagrees')
 reject('bad-mode-type',lambda r:first(r,'food-mode').update(mode='1'),'invalid mode')
 reject('missing-meal-observation',lambda r:r.remove(first(r,'breeder-meal-state')),'legacy lifecycle event')
 reject('bad-meal-position',lambda r:first(r,'breeder-meal-state').update(foodIY=123),'last observed')
 reject('missing-remove-event',lambda r:r.remove(next(x for x in r if x['type']=='event' and x['name']=='food-remove')),'missing paired')
 reject('missing-fade-return',lambda r:r.remove(first(r,'food-state','fade-return')),'unclosed Food callback')
 reject('missing-add-event',lambda r:r.remove(next(x for x in r if x['type']=='event' and x['name']=='add')),'lacks Board add event')
 reject('missing-widget-update',lambda r:r.remove(next(x for x in r if x['type']=='event' and x['name']=='update')),'lacks Widget update delivery')
 reject('missing-rng-checkpoint',lambda r:next(x for x in r if x['type']=='state').pop('rng'),'missing dual RNG checkpoint')
 reject('missing-inner-one-read',lambda r:r.remove(first(r,'food-mode','food-update-one')),'incomplete Food launch branch evaluations')
 reject('zero-with-inner-read',lambda r:first(r,'food-mode','food-update').update(mode=0),'unexpected two-branch evaluation')
 reject('two-with-extra-one-read',lambda r:first(r,'food-mode','food-update-two').update(mode=2),'unexpected one-branch evaluation')
 reject('wrong-branch-version',lambda r:r[0].update(foodTrace=1),'unexpected two-branch evaluation')
 reject('missing-end',lambda r:r.pop(),'missing end')
 # A genuine inconsistent observation must be retained, not normalized
 # to the first value or declared a failed arithmetic result. This is
 # explicitly a mutated diagnostic fixture, not native evidence.
 divergent=copy.deepcopy(rows);first(divergent,'food-mode','food-update-one')['mode']=3
 path=out/'inconsistent-fixture.jsonl';path.write_text(''.join(json.dumps(x)+'\n' for x in divergent))
 observed=audit.inspect(path,plan,fixture=True)
 assert observed['inconsistentUpdates']==1 and observed['lifecycles'][0]['constantObservedMode'] is None
 assert observed['lifecycles'][0]['modeCounts']['3']==1
 # Old v1 fixture stays inspectable with incomplete branch coverage.
 legacy=[copy.deepcopy(r) for r in rows if not (r['type']=='food-mode' and r['site'] in ('food-update-two','food-update-one'))]
 legacy[0]['foodTrace']=1
 for i,r in enumerate(legacy):r['seq']=i
 path=out/'v1-fixture.jsonl';path.write_text(''.join(json.dumps(x)+'\n' for x in legacy))
 old=audit.inspect(path,plan,fixture=True)
 assert old['branchReadsComplete'] is False and old['modeReads']==4
 assert result['branchReadsComplete'] is True and result['modeReads']==10
 assert result['modeReadSites']=={'board-limit':1,'food-update':3,'food-update-two':3,'food-update-one':3}
 assert result['inconsistentUpdates']==0 and result['constantObservedLifetimes']==2
 (out/'negative.jsonl').unlink()
 report={'status':'passed-portable-mock','compiler':compiler,'fixture':True,'stateOutputIdentical':True,'negativeCases':results,'foodReport':result,'zeroTwoReport':short_report,'inconsistentFixtureRetained':True,'legacyV1Readable':True,
  'scope':'Manually authored initialized mock fields; exact new anchor transformations and actual header code. No original C++ game or MSVC execution.'}
 (out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 # Keep source, compile logs, mock traces and reports; omit executables.
 for tag in outputs:(out/tag).unlink()
 print(json.dumps({'status':report['status'],'compiler':compiler,'negativeCases':len(results),'constructed':result['constructed'],'beforeUpdates':result['beforeUpdates'],'modeReads':result['modeReads']},indent=2))
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--out',required=True,type=P);ap.add_argument('--compiler',default='g++');a=ap.parse_args();run(a.out.resolve(),a.compiler)
