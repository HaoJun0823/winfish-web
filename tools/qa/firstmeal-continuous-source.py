#!/usr/bin/env python3
"""Continuous isolated original-source first-meal replay.

C++ receives initial constructor coordinates, bounded RNG deliveries and
fixed click coordinates. Creature/food state is never reset between ticks.
Only the single-Breeder, ordinary-food, no-birth/no-invasion prefix is
supported. WidgetManager, sound, and external Board/pet effects are stubs;
this is not the original full executable or an independent MT comparison.
"""
import argparse, hashlib, importlib.util, json, pathlib, subprocess, sys
P=pathlib.Path
HERE=P(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('coupling',HERE/'food-breeder-coupling.py')
couple=importlib.util.module_from_spec(spec);spec.loader.exec_module(couple)
def sha(b):return hashlib.sha256(b).hexdigest()
def need(ok,msg):
    if not ok:raise ValueError(msg)
def replace(s,old,new):
    need(s.count(old)==1,'Unexpected harness anchor: '+old[:100])
    return s.replace(old,new,1)

def build(native,prepared=None):
    base,sources,methods,order=couple.build(native)
    if prepared:
        root=prepared.resolve().parents[1]
        original_root=native.resolve().parents[1]
        manifest=json.loads((root/'native-trace-source-manifest.json').read_text())
        trace_dir=HERE/'native-board-trace'
        prep_spec=importlib.util.spec_from_file_location('source_prep',trace_dir/'prepare-native-trace.py')
        prep=importlib.util.module_from_spec(prep_spec);prep_spec.loader.exec_module(prep)
        added={'source/SexyAppFramework/NativeBoardTrace.h':'NativeBoardTrace.h',
               'source/WinFish/NativeBoardReplay.inc':'NativeBoardReplay.inc'}
        need(set(manifest)==set(prep.PINS)|set(added),'prepared manifest coverage mismatch')
        for rel,pin in prep.PINS.items():
            m=manifest[rel];raw=(original_root/rel).read_bytes()
            need(sha(prep.norm(raw))==pin and sha(raw)==m['rawSha256'] and m['normalizedSha256']==pin,'original pin mismatch: '+rel)
            need(sha((root/rel).read_bytes())==m.get('patchedRawSha256',m['rawSha256']),'prepared source mismatch: '+rel)
        for rel,template in added.items():
            need(sha((root/rel).read_bytes())==manifest[rel]['addedRawSha256']==sha((trace_dir/template).read_bytes()),'prepared hook mismatch: '+rel)
    # Reuse the existing source-checked C++ harness declaration only.
    # All original method bodies remain the extracted actual source.
    header,bodies=base.split('Sexy::Breeder::Breeder()\n',1)
    bodies='Sexy::Breeder::Breeder()\n'+bodies.split('void writeFood(Food& f){',1)[0]
    header=replace(header,'struct GameObject{','''struct Widget{
 void MouseDown(int,int,int){};void MouseUp(int,int,int){};
};
struct GameObject:Widget{''')
    header=replace(header,'int mX=0,mY=0,mWidth=80,mHeight=80,id=0,mType=0,mHunger=0,mSpeedySpeedState=0;',
       'int mX=0,mY=0,mWidth=80,mHeight=80,id=0,mType=0,mHunger=0,mSpeedySpeedState=0; bool mDoFinger=false;')
    header=replace(header,'void Update();void UpdateCounters(){};void Move(int x,int y){mX=x;mY=y;}',
       '''bool mClip=false;Food(int,int,int,bool,int);void Update();void UpdateCounters(){};void Move(int x,int y){mX=x;mY=y;}
       bool Contains(int,int){throw std::runtime_error("exotic food outside scope");}
       void PickUp(){throw std::runtime_error("exotic food outside scope");}''')
    header=replace(header,'void Remove(){removed=true;ev("remove",id);list->erase(std::remove(list->begin(),list->end(),this),list->end());}',
       'void Remove();')
    header=replace(header,'struct Alien {int mAlienType=0;};','''struct Alien {int mAlienType=0;
 bool Shot(int,int){throw std::runtime_error("combat excluded");}
 bool FoodDroppedAtAlien(int,int){throw std::runtime_error("combat excluded");}
};
struct Bilaterus:Alien {bool Shoot(int,int){throw std::runtime_error("combat excluded");}};
struct Missle:Alien{};
struct WidgetManager {void AddWidget(GameObject*){};void RemoveWidget(GameObject*){};};
struct Message {int mMessageTimer=0;};
struct Dialog {enum{BUTTONS_FOOTER=0};};
enum {TYPE_FOOD=77,SOUND_DROPFOOD_ID=3,SOUND_BUZZER_ID=4,DIALOG_OUT_OF_MONEY_LOAN=5};
int gFoodLimit=1,gFoodType=0;''')
    header=replace(header,'struct Board {','''struct Board:Widget {
 App* mApp=nullptr;WidgetManager wm;WidgetManager* mWidgetManager=&wm;
 Message message;Message* mMessageWidget=&message;
 bool mIsBonusRound=false,mBonusRoundStarted=false,m0x4ec=false,m0x4ed=false,m0x440=false;
 bool mSlotUnlocked[12]={};
 int m0x3d0=0,m0x3d4=0,mDropFoodDelay=0,m0x3c4=0,m0x3c0=0,mTank=4,mMoney=200,m0x4ac=5,m0x450=0,mGameUpdateCnt=0;
 vector<Alien*> small;vector<Alien*>* mSmallAlienList=&small;Alien* mCyraxPtr=nullptr;
 vector<Missle*> missiles;vector<Missle*>* mMissleList1=&missiles;
 vector<std::unique_ptr<Food>> owned;
 void AddGameObject(GameObject*);
 void RemoveGameObjectFromLists(GameObject* o,bool){
  auto f=static_cast<Food*>(o);f->removed=true;
  auto i=std::find(food.begin(),food.end(),f);if(i==food.end())throw std::runtime_error("remove nonmember");
  food.erase(i);
 }
 void SortGameObjects(){};void UpdateMoneyLabelText(){};
 bool IsTankAndLevelNB(int,int){return false;}bool IsFirstLevel(){return false;}
 void ShowText(const char*,bool,int){throw std::runtime_error("tutorial outside scope");}
 void Unk05(){throw std::runtime_error("bonus outside scope");}
 void CheckMouseDown(int,int){throw std::runtime_error("right click outside scope");}
 void SpawnLaserShot(int,int){throw std::runtime_error("combat outside scope");}
 void PlayZapSound(){throw std::runtime_error("combat outside scope");}
 int Unk10(){return 0;}
 int Unk01();bool Buy(int,bool);bool Unk11(int,int);
 void MouseDown(int,int,int);void MouseUp(int,int,int);
 void DropFood(int,int,int,bool,int,int);
''')
    header=replace(header,'vector<Alien*> aliens,bils;', 'vector<Alien*> aliens;vector<Bilaterus*> bils;')
    header=replace(header,'vector<Alien*>* mAlienList=&aliens; vector<Alien*>* mBilaterusList=&bils;',
        'vector<Alien*>* mAlienList=&aliens; vector<Bilaterus*>* mBilaterusList=&bils;')
    header=replace(header,'void PlaySample(int,int,double){++explosion;}',
        'void PlaySample(int id,int,double){if(id==SOUND_EXPLODE_ID)++explosion;}')
    header=replace(header,'void PlaySample(int){};};','''void PlaySample(int){};
      WidgetManager* mWidgetManager=nullptr;int mFrameTime=28;
      void SafeDeleteWidget(GameObject*){};
      template<class... Args>void DoDialogUnkF(Args...){throw std::runtime_error("dialog outside scope");}
    };''')
    header=replace(header,'void Die(bool){throw std::runtime_error("death boundary excluded");}',
       '''bool dead=false;void Die(bool){dead=true;}
       void MouseDown(int,int,int);void MouseUp(int,int,int);''')
    # Source original Food::m0x18c is NOT explicitly initialized. Our
    # harness declaration intentionally provides a defined mode=0, never
    # reads unknown storage or infers the retail program's value.
    defs=[('Food.cpp','Sexy::Food::Food(int theX, int theY, int unk1, bool unk2, int theExoFoodType)'),
          ('Food.cpp','void Sexy::Food::Remove()'),
          ('Board.cpp','void Board::MouseDown(int x, int y, int theClickCount)'),
          ('Board.cpp','void Board::MouseUp(int x, int y, int theClickCount)'),
          ('Board.cpp','bool Sexy::Board::Buy(int theCost, bool playBuzzer)'),
          ('Board.cpp','bool Sexy::Board::Unk11(int x, int y)'),
          ('Board.cpp','int Sexy::Board::Unk01()'),
          ('Board.cpp','void Sexy::Board::DropFood(int theX, int theY, int unk1, bool unk2, int theFoodCantEatTimer, int theFoodTypeOverride)'),
          ('Breeder.cpp','void Sexy::Breeder::MouseDown(int x, int y, int theClickCount)'),
          ('Breeder.cpp','void Sexy::Breeder::MouseUp(int x, int y, int theClickCount)')]
    observed={'void Sexy::Food::Update()','void Sexy::Breeder::OnFoodAte(Food* theFood)'}
    patched_methods=[]
    if prepared:
        header='#define WF_TRACE_TEST_FIXTURE 1\n#include "NativeBoardTrace.h"\n'+header
        for meta in methods:
            if meta['signature'] not in observed:continue
            src=(native/meta['file']).read_text(encoding='utf-8-sig')
            old,_=couple.old.extract(src,meta['signature'])
            new,m=couple.old.extract((prepared/meta['file']).read_text(encoding='utf-8-sig'),meta['signature'])
            bodies=replace(bodies,old,new);patched_methods.append(dict(file=meta['file'],**m))
    for file,sig in defs:
        src,_=couple.read_source(native,file);body,meta=couple.old.extract(src,sig)
        methods.append(dict(file=file,**meta))
        if prepared:
            body,meta=couple.old.extract((prepared/file).read_text(encoding='utf-8-sig'),sig)
            patched_methods.append(dict(file=file,**meta))
        bodies+='\n'+body+'\n'
    startup,_=couple.read_source(native,'Board.cpp')
    start,meta=couple.old.extract(startup,'void Sexy::Board::StartGame()')
    need(start.count('mBreederList->at(0)->m0x1a4 = 2;')==1,'unexpected initial growth credit')
    methods.append(dict(file='Board.cpp',**meta,role='static initial growth-credit check'))
    # Board attachment and deletion keep actual Food objects alive until
    # the case ends, matching the source's deferred SafeDelete boundary.
    add='''void Board::AddGameObject(GameObject* o){
      auto f=static_cast<Food*>(o);
      if(f->mType!=TYPE_FOOD||f->mExoticFoodType!=0||f->mFoodType!=0)throw std::runtime_error("ordinary food only");
      owned.emplace_back(f);f->id=int(owned.size());food.push_back(f);f->list=&food;
    '''
    if prepared:add+='WFTrace::Event("add",o,nullptr,o->mType);WFTrace::FoodState("attached",f);'
    add+='}\n'
    main=r'''
void readTape(Tape& t){int n;std::cin>>n;if(n<0||n>100)throw std::runtime_error("bad tape");t.v.clear();t.n=0;for(int i=0;i<n;i++){int v;std::cin>>v;t.v.push_back(v);}}
void writeState(int c,int phase,int tick,const Breeder& fish,const Board& b,const Tape& t){
 if(t.n!=t.v.size())throw std::runtime_error("unused bounded random delivery");
 std::cout<<"{\"case\":"<<c<<",\"phase\":"<<phase<<",\"tick\":"<<tick<<",\"state\":[";
 @@STATE_WRITE@@
 std::cout<<"],\"dead\":"<<fish.dead<<",\"money\":"<<b.mMoney<<",\"meals\":"<<b.meals<<",\"rngCalls\":"<<t.n<<",\"food\":[";
 bool first=true;for(auto f:b.food){if(!first)std::cout<<',';first=false;
 std::cout<<"{\"id\":"<<f->id<<",\"x\":"<<f->mXD<<",\"y\":"<<f->mYD<<",\"ix\":"<<f->mX<<",\"iy\":"<<f->mY<<",\"delay\":"<<f->mCantEatTimer<<",\"frameDelay\":"<<f->m0x17c<<",\"type\":"<<f->mFoodType<<",\"age\":"<<f->m0x178<<",\"fade\":"<<f->m0x180<<"}";
 }
 std::cout<<"]}\n";
}
int main(int argc,char** argv){
 std::cout<<std::setprecision(17);
 int nc,c=-1,phase=-1,tick=0;
 try{
 std::cin>>nc;for(c=0;c<nc;c++){
  int x,y,money,phases;std::cin>>x>>y>>money>>gFoodLimit>>gFoodType>>phases;
  Board b;b.mMoney=money;Tape tape{{},0,"seed"};localRand=&tape;
  App app{&b,&tape,0};activeApp=&app;b.mApp=&app;app.mWidgetManager=&b.wm;
  events.clear();
#ifdef WF_TRACE_TEST_FIXTURE
  WFTrace::Config cfg;cfg.id="continuous-source-"+std::to_string(c);cfg.limit=408;
  const std::string path=std::string(argv[1])+"-"+std::to_string(c)+".jsonl";
  if(!WFTrace::Arm(cfg,path.c_str(),&tape,&tape,"explicit","isolated-source-fixture"))throw std::runtime_error("trace arm failed");
#endif
  readTape(tape);Breeder fish(x,y);fish.m0x1a4=2;
  phase=-1;tick=0;writeState(c,phase,tick,fish,b,tape);
  for(phase=0;phase<phases;phase++){
   int kind,expectedTick;std::cin>>kind>>expectedTick;
   if(fish.dead||fish.mSize!=0||gFoodType!=0||b.AliensInTank())throw std::runtime_error("prefix scope exceeded");
   if(kind==0){
    int px,py;std::cin>>px>>py;readTape(tape);
    if(tick!=expectedTick)throw std::runtime_error("input clock mismatch");
#ifdef WF_TRACE_TEST_FIXTURE
    WFTrace::S().phase="input";WFTrace::S().step=tick;WFTrace::S().ordinal=phase;
#endif
    // Explicit single-widget integer rectangle dispatch. Full native
    // WidgetManager and other pet receivers are outside this harness.
    if(px>=fish.mX&&px<fish.mX+fish.mWidth&&py>=fish.mY&&py<fish.mY+fish.mHeight){
     int lx=px-fish.mX,ly=py-fish.mY;fish.MouseDown(lx,ly,1);fish.MouseUp(lx,ly,1);
    }else{b.MouseDown(px,py,1);b.MouseUp(px,py,1);}
   }else if(kind==1){
    readTape(tape);if(++tick!=expectedTick)throw std::runtime_error("update clock mismatch");
    b.mGameUpdateCnt=tick;
#ifdef WF_TRACE_TEST_FIXTURE
    WFTrace::S().phase="frame";WFTrace::S().step=tick;WFTrace::S().ordinal=-1;
#endif
    auto copy=b.food;for(auto f:copy)if(!f->removed)f->Update();
    fish.Update();
   }else throw std::runtime_error("bad phase");
   if(!std::cin)throw std::runtime_error("truncated phase");
   writeState(c,phase,tick,fish,b,tape);
  }
#ifdef WF_TRACE_TEST_FIXTURE
  WFTrace::Stop("isolated-complete");
#endif
 }
 }catch(const std::exception& e){std::cerr<<"case "<<c<<" phase "<<phase<<" tick "<<tick<<": "<<e.what()<<"\n";return 2;}
 return std::cin.bad()?3:0;
}
'''
    main=main.replace('@@STATE_WRITE@@','\n'.join('std::cout<<'+('' if i==0 else '\",\"<<')+'fish.'+k+';' for i,k in enumerate(couple.FIELDS)))
    return header+'\n'+add+'\n'+bodies+'\n'+main,{'sources':sources,'methods':methods,'patchedMethods':patched_methods,'staticOrder':order}

def encode(runs):
    def tape(t):
        need(all(type(n)is int and type(v)is int and n>0 and 0<=v<n for n,v in t),'invalid bounded delivery')
        return [len(t),*(v for n,v in t)]
    lines=[[len(runs)]]
    for r in runs:
        i=r['initial'];lines.append([i['x'],i['y'],i['money'],i['foodLimit'],i['foodType'],len(r['phases']),*tape(i['tape'])])
        for phase in r['phases']:
            lines.append([0,phase['tick'],phase['x'],phase['y'],*tape(phase['tape'])] if phase['kind']=='input' else [1,phase['tick'],*tape(phase['tape'])])
    return ''.join(' '.join(map(str,row))+'\n' for row in lines)

def compare(runs,rows):
    expected=[];results=[];differences=[]
    for c,r in enumerate(runs):
        for j,p in enumerate([{'tick':0,**r['initial']},*r['phases']]):
            expected.append((c,j-1,p))
    need(len(rows)==len(expected),'incomplete native phase coverage')
    for (c,j,p),a in zip(expected,rows):
        need((a['case'],a['phase'],a['tick'])==(c,j,p['tick']),'native phase identity mismatch')
        e=p['expected'];d=[]
        need(set(a)=={'case','phase','tick','state','dead','money','meals','rngCalls','food'},'native row shape')
        need(isinstance(a['state'],list) and len(a['state'])==len(couple.FIELDS),'native state coverage')
        need(isinstance(a['food'],list),'native food coverage')
        for f in a['food']:need(set(f)=={'id','x','y','ix','iy','delay','frameDelay','type','age','fade'},'native food row coverage')
        def check(k,x,y):
            if isinstance(x,(int,float)) and isinstance(y,(int,float)):
                same=abs(x-y)<=1e-9
            else:same=x==y
            if not same:d.append({'field':k,'native':x,'web':y})
        for k,v in zip(couple.FIELDS,a['state']):check(k,v,e['state'][k])
        for k in ['dead','money','meals']:check(k,a[k],e[k])
        check('rngCalls',a['rngCalls'],len(p['tape']))
        check('food.length',len(a['food']),len(e['food']))
        for f,g in zip(a['food'],e['food']):
            for k,v in f.items():check('food.'+k,v,g[k])
        if d:differences.append({'case':runs[c]['case'],'phase':j,'tick':p['tick'],'differences':d})
    for c,r in enumerate(runs):
        subset=[a for a in rows if a['case']==c]
        results.append({'case':r['case'],'phases':len(subset),'updates':sum(p['kind']=='update' for p in r['phases']),
            'firstMealNative':next((a['tick'] for a in subset if a['meals']),None),'firstMealWeb':r['firstMeal'],
            'deathNative':next((a['tick'] for a in subset if a['dead']),None),'deathWeb':r['death'],
            'differentPhases':sum(d['case']==r['case'] for d in differences)})
    return {'status':'different' if differences else 'matched-scoped','phases':len(expected),'differentPhases':len(differences),'firstDifferences':differences[:30],'cases':results}

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--native-source',required=True,type=P)
    ap.add_argument('--prepared-source',type=P);ap.add_argument('--web',required=True,type=P)
    ap.add_argument('--out',required=True,type=P);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
    a.out.mkdir(parents=True,exist_ok=False);runs=json.loads(a.web.read_text())['runs']
    inp=encode(runs);(a.out/'inputs.txt').write_text(inp)
    cpp,meta=build(a.native_source,a.prepared_source)
    source=a.out/'oracle.cpp';source.write_text(cpp)
    exe=a.out/'oracle';cmd=[a.compiler,'-std=c++17','-O0','-ffp-contract=off','-I'+str(HERE/'native-board-trace'),str(source),'-o',str(exe)]
    r=subprocess.run(cmd,capture_output=True,text=True);(a.out/'compile.log').write_text(r.stdout+r.stderr);r.check_returncode()
    r=subprocess.run([str(exe),str(a.out/'hook')],input=inp,text=True,capture_output=True)
    (a.out/'native.jsonl').write_text(r.stdout);(a.out/'native.stderr.log').write_text(r.stderr);r.check_returncode()
    rows=[json.loads(l) for l in r.stdout.splitlines()]
    report=compare(runs,rows)
    report.update(scope=__doc__,inputSha256=sha(inp.encode()),webSha256=sha(a.web.read_bytes()),
        sourceSha256=sha(cpp.encode()),prepared=bool(a.prepared_source),preparedManifestSha256=sha((a.prepared_source.resolve().parents[1]/'native-trace-source-manifest.json').read_bytes()) if a.prepared_source else None,**meta)
    (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
    exe.unlink()
    print(json.dumps({k:report[k] for k in ('status','phases','differentPhases','firstDifferences','cases')},indent=2))
    return int(report['status']!='matched-scoped')
if __name__=='__main__':sys.exit(main())
