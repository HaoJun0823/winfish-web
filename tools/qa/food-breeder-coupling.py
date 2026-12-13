#!/usr/bin/env python3
"""Run real C++ Food/Breeder methods against actual Web tick and meal adapters.
No source redistribution or native binary claim. The bounded random draws are
captured from Web; native whole-Board RNG, live cursor, pets and effects are out.
"""
import argparse, json, pathlib, subprocess, sys, tempfile, hashlib, collections
import importlib.util
P=pathlib.Path
HERE=P(__file__).resolve().parent

def module(name,file):
    spec=importlib.util.spec_from_file_location(name,HERE/file)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
old=module('breeder_oracle','breeder-motion-oracle.py')
food_oracle=module('food_oracle','native-oracle.py')
FIELDS=[*old.D,*old.I,'mHungerAnimationTimer','mHungerShown']
FOOD=['id','x','y','delay','frameDelay','type','age','fade','snot','picked','rise']
FOOD_CPP=['id','mXD','mYD','mCantEatTimer','m0x17c','mFoodType','m0x178','m0x180','mExoticFoodType','mPickedUp','m0x190']
PINS={'Food.cpp':'713caeb88e24d70bfec5a0a342a204093f717578ea6c2e1aa9507d0b917ec11e',
      'Board.cpp':'0db028deccf44f4f8b8c43265375cf0c7a10394d3915c06cc628a258397aef9c',
      'Breeder.cpp':'0efe1b7dfd276286dc88c283fd79938351f4b003639810eecef8cab3e8f737be',
      'GameObject.cpp':'22cacd4f745354409842312e135d28e99cbab029fb1e1b74bc25e84fff1aeeff'}
GAME_METHODS=['void Sexy::GameObject::Unk02(bool flag)','bool Sexy::GameObject::IsHungryVisible()',
 'void Sexy::GameObject::UpdateHungerStateIfWasHungry(bool wasHungry)', 'void GameObject::UpdateHungerState(bool theHungryShown)',
 'void GameObject::UpdateHungerAnimCounter()', 'void GameObject::UpdateHungerCounter()', 'bool GameObject::ShouldDie()']

def digest(b):return hashlib.sha256(b).hexdigest()
def read_source(src,name):
    raw=(src/name).read_bytes();norm=raw.replace(b'\r\n',b'\n')
    if digest(norm)!=PINS[name]:raise ValueError('Reference hash mismatch: '+name)
    return norm.decode('utf-8-sig'),dict(file=name,sha256=digest(raw),normalizedSha256=digest(norm))

def build(src):
    texts={};manifest=[];methods=[];bodies=[]
    for name in PINS:
        text,meta=read_source(src,name);texts[name]=text;manifest.append(meta)
    for file,sigs in [('Breeder.cpp',old.SIGS+['void Sexy::Breeder::OnFoodAte(Food* theFood)']),
                      ('GameObject.cpp',GAME_METHODS),('Food.cpp',['void Sexy::Food::Update()'])]:
        for sig in sigs:
            body,meta=old.extract(texts[file],sig);bodies.append(body);methods.append(dict(file=file,**meta))
    order,meta=old.extract(texts['Board.cpp'],'void Board::SortGameObjects()')
    order_names=['mPentaList','mGrubberList','mFoodList','mFishList','mOscarList','mLarvaList','mGekkoList','mUltraList','mBreederList']
    pos=[order.index(n+'->size()') for n in order_names]
    if pos!=sorted(pos):raise ValueError('Unexpected reference order')
    methods.append(dict(file='Board.cpp',**meta,role='static ordering check, not executed'))
    h=old.HEADER
    h=h.replace('struct GameObject{int mX=0,mY=0,mWidth=80,mHeight=80,id=0;};',r'''
struct App; extern App* activeApp;
enum {TYPE_GEKKO=72,TYPE_PENTA=73,TYPE_GRUBBER=74,SIZE_MEDIUM=1,SIZE_LARGE=2,GAMEMODE_TIME_TRIAL=2,KILGORE=-999,SOUND_GROW=1,SOUND_EXPLODE_ID=2};
enum class SlotTypes {SLOT_BREEDER,SLOT_EGG};
struct GameObject{
 App* mApp=activeApp;
 int mX=0,mY=0,mWidth=80,mHeight=80,id=0,mType=0,mHunger=0,mSpeedySpeedState=0;
 int mHungerAnimationTimer=0,mHungerShown=0,mTimesFedToday=0,mHungerShowTreshold=300,mSongId=-1;
 int mVirtualTankId=-1,m0x118=0,mPreNamedTypeId=-1,m0x114=0,m0x10c=0;
 bool mSinging=false,mVoracious=false;
 void Unk02(bool);bool IsHungryVisible();void UpdateHungerStateIfWasHungry(bool);void UpdateHungerState(bool);
 void UpdateHungerAnimCounter();void UpdateHungerCounter();bool ShouldDie();
};''')
    h=h.replace('int mExoticFoodType=0,mCantEatTimer=0;',r'''
    int mExoticFoodType=0,mCantEatTimer=0,m0x178=0,m0x17c=3,mFoodType=0,m0x180=0,m0x18c=0;
    double mXD=0,mYD=0,mVX=0,mVY=-2;
    bool m0x190=false,m0x184=false,mPickedUp=false,mMouseVisible=false,removed=false;
    void Update();void UpdateCounters(){};void Move(int x,int y){mX=x;mY=y;}
''')
    h=h.replace('void Remove(){ev("remove",id);','void Remove(){removed=true;ev("remove",id);')
    h=h.replace('bool mPause=false;',r'''
    bool mPause=false,mShouldSave=false,mAlwaysShowWhenHungry=true,breederUnlocked=false;
    int meals=0,explosion=0,shells=0;
    void Unk07(int n){shells+=n;}
    void PlaySample(int,int,double){++explosion;}
    void SpawnShot(int,int,int){}
    void PlaySlurpSound(bool){++meals;}
    void MakeAndUnlockMenuButton(SlotTypes slot,bool){if(slot==SlotTypes::SLOT_BREEDER)breederUnlocked=true;}
''')
    h=h.replace('int mGameMode=0;};','int mGameMode=0;bool mRelaxMode=false;bool IsScreenSaver(){return false;}void PlaySample(int){};};')
    h=h.replace('App* mApp=activeApp; void* mMisslePtr=nullptr; int mType=0;','void* mMisslePtr=nullptr;')
    h=h.replace('void UpdateCounters(){ev("counters");}','void UpdateCounters(){if(mSpeedySpeedState!=0)--mSpeedySpeedState;}')
    for line in ['void UpdateHungerAnimCounter(){ev("hungerAnimCounter");}','void UpdateHungerCounter(){ev("hungerCounter");}', 'bool ShouldDie(){ev("shouldDie",dieFlag);return dieFlag;}']:
        if line not in h:raise ValueError('Stub not found: '+line)
        h=h.replace(line,'')
    h=h.replace('void Die(bool sound){ev("die",sound);}','void Die(bool){throw std::runtime_error("death boundary excluded");}')
    h=h.replace('void DropCoin(){ev("dropCoin");}', 'void DropCoin(){if(mSize>0 && ++m0x1d0>=m0x1d4)throw std::runtime_error("birth boundary excluded");}')
    h=h.replace('void OnFoodAte(Food* f){ev("meal",f->id);}', 'void OnFoodAte(Food* f);bool UpdateMentalState(){throw std::runtime_error("VT excluded");}')
    decl=' '.join(f'double {k}=0;' for k in old.D)+' '+' '.join(f'int {k}=0;' for k in old.I if k not in ('mX','mY','mWidth','mHeight','mHunger','mSpeedySpeedState'))
    h=h.replace('@@STATE_DECL@@',decl)
    main=r'''
void writeFood(Food& f){
 std::cout<<"["<<f.id<<","<<f.mXD<<","<<f.mYD<<","<<f.mCantEatTimer<<","<<f.m0x17c<<","<<f.mFoodType<<","<<f.m0x178<<","<<f.m0x180<<","<<(f.mExoticFoodType==2)<<","<<f.mPickedUp<<","<<(f.m0x190&&!f.m0x184)<<","<<f.removed<<","<<f.m0x178/f.m0x17c<<"]";
}
int main(){std::cout<<std::setprecision(17);int id,kind;try{
 while(std::cin>>id>>kind){
 events.clear();Board board;Tape tape{{},0,"seed"};localRand=&tape;App app{&board,&tape,0};activeApp=&app;
 int n;std::cin>>n;for(int i=0;i<n;i++){int v;std::cin>>v;tape.v.push_back(v);}
 Breeder fish;
 if(kind!=2){std::cin>>@@STATE_READ@@;}
 int nf;std::cin>>nf;vector<Food> foods(nf);
 for(auto& f:foods){std::cin>>@@FOOD_READ@@;f.mExoticFoodType=f.mExoticFoodType?2:0;f.mX=(int)f.mXD;f.mY=(int)f.mYD;f.list=&board.food;board.food.push_back(&f);}
 if(!std::cin)throw std::runtime_error("truncated input");
 if(kind==0){auto copy=board.food;for(auto* f:copy)if(!f->removed)f->Update();fish.Update();}
 else if(kind==1)fish.OnFoodAte(&foods.at(0));
 else if(kind==2)foods.at(0).Update();
 else throw std::runtime_error("invalid kind");
 std::cout<<"{\"id\":"<<id<<",\"state\":[";
 if(kind!=2){@@STATE_WRITE@@}
 std::cout<<"],\"food\":[";
 if(kind==2)writeFood(foods[0]);
 else if(kind==0){for(size_t j=0;j<board.food.size();j++){if(j)std::cout<<",";writeFood(*board.food[j]);}}
 std::cout<<"],\"meals\":"<<board.meals<<",\"rngCalls\":"<<tape.n<<",\"explosion\":"<<board.explosion<<",\"shells\":"<<board.shells<<",\"breederUnlocked\":"<<board.breederUnlocked<<"}\n";
 }
 }catch(const std::exception& e){std::cerr<<"case "<<id<<": "<<e.what()<<"\n";return 2;}
 return std::cin.eof()?0:3;
}
'''
    main=main.replace('@@STATE_READ@@',' >> '.join('fish.'+k for k in FIELDS)).replace('@@FOOD_READ@@',' >> '.join('f.'+k for k in FOOD_CPP))
    main=main.replace('@@STATE_WRITE@@','\n'.join('std::cout<<'+('' if i==0 else '\",\"<<')+'fish.'+k+';' for i,k in enumerate(FIELDS)))
    return h+'\n'+'\n'.join(bodies)+'\n'+main,manifest,methods,order_names

def encode(c):
    i=c['input'];row=[c['id'],{'coupled':0,'meal':1,'food':2}[c['family']],len(i['tape']),*i['tape']]
    if c['family']!='food':row.extend(i['state'][k] for k in FIELDS)
    row.append(len(i['food']))
    for f in i['food']:row.extend(f[k] for k in FOOD)
    return ' '.join(map(str,row))+'\n'

def comparison(c,n):
    w=c['expected'];family=c['family'];diff=[]
    def check(k,a,b):
        if isinstance(a,(int,float)) and isinstance(b,(int,float)):
            same=abs(a-b)<=1e-9
        else:same=a==b
        if not same:diff.append(dict(field=k,native=a,web=b))
    if family!='food':
        # The direct OnFoodAte call excludes the animation set by the caller.
        keys=FIELDS if family=='coupled' else ['mHunger','m0x1a4','m0x1a8','m0x1d0','m0x1d4','mSize','mGrowthAnimationTimer','mSpeedySpeedState','mHungerAnimationTimer','mHungerShown']
        for k in keys:check(k,n['state'][FIELDS.index(k)],w['state'][k])
        for k in ('meals','rngCalls'):check(k,n[k],w[k])
        if family=='meal':check('breederUnlocked',n['breederUnlocked'],w['breederUnlocked'])
    if family!='meal':
        check('food.length',len(n['food']),len(w['food']))
        for j,(a,b) in enumerate(zip(n['food'],w['food'])):
            for i,k in enumerate([*FOOD,'removed','frame']):check(f'food[{j}].{k}',a[i],b[k])
    if family=='food':
        for k in ('explosion','shells'):check(k,n[k],w[k])
    return diff

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--native-source',required=True,type=P);p.add_argument('--out',required=True,type=P);p.add_argument('--compiler',default='g++');a=p.parse_args()
    out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);report={'status':'incomplete'}
    try:
        cpp,sources,methods,order=build(a.native_source.resolve());report.update(sources=sources,methods=methods,staticOrder=order,scope='Food::Update, ordinary Breeder motion and OnFoodAte; replayed Web RNG, no complete native Board or live cursor, ordinary food m0x18c=0; birth callback limited to pre-birth timer, no native smoke/audio effects.')
        data=[r[2:] for r in food_oracle.vectors() if r[1]=='food']
        web=subprocess.run(['node',str(HERE/'food-breeder-coupling-web.mjs')],input=json.dumps(data),text=True,capture_output=True,check=True)
        captured=json.loads(web.stdout);rows=captured['rows'];report['prefixes']=captured['summaries'];report['caseCount']=len(rows)
        (out/'web.json').write_text(json.dumps(captured,separators=(',',':')),encoding='utf-8')
        inp=''.join(map(encode,rows));(out/'inputs.txt').write_text(inp,encoding='utf-8',newline='\n')
        with tempfile.TemporaryDirectory() as t:
            source=P(t)/'oracle.cpp';exe=P(t)/('oracle.exe' if sys.platform=='win32' else 'oracle');source.write_text(cpp,encoding='utf-8');report['generatedCppSha256']=digest(cpp.encode())
            cl=P(a.compiler).stem.lower()=='cl';cmd=[a.compiler,'/nologo','/EHsc','/std:c++17','/fp:precise',str(source),'/Fe:'+str(exe)] if cl else [a.compiler,'-std=c++17','-O0','-ffp-contract=off',str(source),'-o',str(exe)]
            r=subprocess.run(cmd,cwd=t,text=True,capture_output=True);(out/'compile.log').write_text(r.stdout+r.stderr);r.check_returncode()
            n=subprocess.run([str(exe)],input=inp,text=True,capture_output=True);(out/'native.jsonl').write_text(n.stdout);(out/'native.stderr.log').write_text(n.stderr);n.check_returncode()
        native=[json.loads(x) for x in n.stdout.splitlines()];assert len(native)==len(rows)
        counts=collections.defaultdict(lambda:dict(total=0,matched=0,different=0));first=[]
        for c,n in zip(rows,native):
            assert c['id']==n['id'];d=comparison(c,n);group=counts[c['family']];group['total']+=1;group['different' if d else 'matched']+=1
            if d and len(first)<30:first.append(dict(id=c['id'],family=c['family'],metadata=c['metadata'],differences=d))
        report.update(families=dict(counts),different=sum(g['different'] for g in counts.values()),firstDifferences=first)
        report['status']='different' if report['different'] else 'matched-scoped'
    except Exception as e:
        report['error']=str(e);raise
    finally:
        (out/'report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({k:report[k] for k in ('status','caseCount','families','different','prefixes')},indent=2))
    return 1 if report['different'] else 0
if __name__=='__main__':sys.exit(main())
