#!/usr/bin/env python3
"""Scoped Breeder reference oracle. No game build, assets, network or repository writes."""
import argparse, collections, hashlib, itertools, json, math, os, pathlib, re, shlex, shutil, subprocess, sys
P = pathlib.Path
PIN = "b02cf88f990e766c2a4dca8861c33c1a040ba7f3714f8ac5b3ce2b223dd7141f"
BASE = "362c6a4f74f8402fbdf316b0a36e059af17feeb8"  # historical Web baseline; not used by native-only runner
SIGS = [
    "Sexy::Breeder::Breeder()",
    "Sexy::Breeder::Breeder(int theX, int theY)",
    "Sexy::Breeder::Breeder(int theX, int theY, int theSize, bool velocityRight)",
    "void Sexy::Breeder::Init(int theX, int theY)",
    "void Sexy::Breeder::Update()",
    "bool Sexy::Breeder::HungryLogic()",
    "bool Sexy::Breeder::HungryBehavior()",
    "Sexy::GameObject* Sexy::Breeder::FindNearestFood()",
    "void Sexy::Breeder::CollideWithFood()",
    "void Sexy::Breeder::UpdateAnimations()",
]
# Values not written by an extracted method are explicit fixture values, not claims about default native state.
D = dict(mXD=200.25,mYD=200.25,mVX=1.0,mVY=-0.5,mPrevVX=1.0,mSpeedMod=1.8)
I = dict(mX=200,mY=200,mWidth=80,mHeight=80,mXDirection=1,m0x17c=0,
    mYMax=370,mYMin=95,mXMin=10,mXMax=540,m0x1a4=0,mHunger=600,
    m0x1a8=4,mSpecialMovementStateChangeTimer=40,m0x1b8=0,mSwimAnimationTimer=0,
    mVXAbs=1,mAnimationIndex=0,mTurnAnimationTimer=0,mEatingAnimationTimer=0,
    m0x1d0=0,m0x1d4=1000,mMovementState=1,mGrowthAnimationTimer=0,mBoughtTimer=0,
    mSize=1,mSpeedySpeedState=0,mVoraciousScreamCounter=0,mExoticDietFoodType=0,
    m0x1dc=0,mClip=0,mMouseVisible=1,mSpeedy=0,mInvisible=0)
W = dict(mode=0,board=1,pause=0,alien=0,bilaterus=0,gumbo=0,gumboX=230,gumboY=210,
    special=0,attractX=220,attractY=180,shouldDie=0,initSize=0,initRight=1,initX=200,initY=200)
FAMILIES = ("motion","hunt","select","contact","init","init-sized","hunger-gate")
FOOD_FIELDS = ("id","x","y","exoticType","cantEatTimer")
SCOPE = {
    "nativeMethods": SIGS,
    "reference": "WinFish/source/WinFish/Breeder.cpp",
    "inputStage": "Explicit post-counter and post-hunger-decrement state. Counter callbacks are recorded no-ops.",
    "rng": "Injected finite nonnegative integer tapes for mSeed->Next() and Rand(), not native RNG algorithm.",
    "food": "Ordinary diet only. Food widget coordinates are integers. Remove erases active list immediately but preserves object lifetime. OnFoodAte records ID only; no hunger, growth, or economy mutation.",
    "stubs": ["UpdateCounters","UpdateHungerCounter","UpdateHungerAnimCounter","ShouldDie","Die","DropCoin",
        "OnFoodAte","VoraciousScream","ShowInvisibility","UpdateInvisible","UpdateCrosshairAnimation",
        "Move (integer coordinates, no widget-manager effects)","SpawnBubble","Board lists and AliensInTank"],
    "excluded": ["complete Board/game execution","native RNG implementation","birth/economy", "actual meal effects",
        "special/exotic diets","rendering/audio","multi-tick real scheduling","full GameObject constructor"],
}
def sha(b): return hashlib.sha256(b).hexdigest()
def dump(obj): return json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(",",":"))
def write_json(p,obj): p.write_text(json.dumps(obj,ensure_ascii=False,allow_nan=False,indent=2)+"\n",encoding="utf-8")
def write_lines(p,rows): p.write_text("".join(dump(x)+"\n" for x in rows),encoding="utf-8",newline="\n")
def reject_duplicate_keys(pairs):
    out={}
    for k,v in pairs:
        if k in out: raise ValueError("duplicate JSON key: "+k)
        out[k]=v
    return out
def read_lines(p):
    return [json.loads(l,object_pairs_hook=reject_duplicate_keys,parse_constant=lambda s: (_ for _ in ()).throw(ValueError(s))) for l in p.read_text(encoding="utf-8-sig").splitlines() if l.strip()]
def masked(src):
    # Retain byte/character offsets and line numbers while hiding comments and literal braces.
    pat=r'//[^\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\''
    return re.sub(pat,lambda m:"".join("\n" if c=="\n" else " " for c in m.group()),src)
def extract(src,sig):
    clean=masked(src)
    tokens=re.findall(r"\w+|::|[^\s]",sig)
    pat=r"(?m)^[ \t]*"+r"\s*".join(map(re.escape,tokens))+r"\s*\{"
    matches=list(re.finditer(pat,clean))
    if len(matches)!=1: raise ValueError(f"expected exactly one definition of {sig}, got {len(matches)}")
    m=matches[0]; start=m.end()-1; depth=0
    for end in range(start,len(clean)):
        if clean[end]=="{": depth+=1
        elif clean[end]=="}":
            depth-=1
            if not depth:
                body=src[start:end+1]
                return sig+"\n"+body,dict(signature=sig,lines=[src.count("\n",0,m.start())+1,src.count("\n",0,end)+1],bodySha256=sha(body.encode()))
    raise ValueError("unclosed function: "+sig)
def cases():
    out=[]
    def add(family, state=None, world=None, food=(), seed=(1,2,3,4,5,6,7,8), rand=(5,6,7,8)):
        s={**D,**I,**(state or {})}
        if state and "mXD" in state and "mX" not in state: s["mX"]=int(s["mXD"])
        if state and "mYD" in state and "mY" not in state: s["mY"]=int(s["mYD"])
        w={**W,**(world or {})}
        out.append(dict(id=len(out),family=family,state=s,world=w,
            food=[dict(zip(FOOD_FIELDS,p)) for p in food],seed=list(seed),rand=list(rand)))
    # Both constructors; modulo and ordering, mode and alien visibility.
    for mode,alien,direction,spd in itertools.product((0,1),(0,1,2),(0,1),(0,1,2)):
        for family,size,right in [("init",0,1)]+[("init-sized",sz,rt) for sz in (0,1,2) for rt in (0,1)]:
            for tail in (0,1):
                add(family,world=dict(mode=mode,alien=alien,initSize=size,initRight=right),
                    seed=(direction,spd,199 if tail else 0,1 if tail else 0,9 if tail else 0,399 if tail else 0,7,8),rand=(8 if tail else 0,2))
    # State machine: all states, boundary timers, both velocity signs and zero.
    for st,t,age,vx in itertools.product(range(-1,10),(39,40,41),(19,20,21),(-3.0,-0.1,0.0,1.0,3.0)):
        add("motion",dict(mMovementState=st,mSpecialMovementStateChangeTimer=t,m0x1b8=age,mVX=vx),seed=(0,8,1,2,3,4,5,6))
        if age==20: add("motion",dict(mMovementState=st,mSpecialMovementStateChangeTimer=t,m0x1b8=age,mVX=vx))
    # Position thresholds, purchased fish, and speed modifiers. No giant cross product.
    for st,x in itertools.product(range(-1,10),(9.9,10,14.9,15,174.9,175,250,250.1,535,535.1,540,540.1)):
        for direction in (-1,1):
            add("motion",dict(mMovementState=st,mXD=x,mXDirection=direction,mVX=direction*2.0))
    for st,y in itertools.product(range(-1,10),(94.9,95,114.9,115,239.9,240,240.1,320,370,370.1)):
        for bought in (0,1,32,42):
            add("motion",dict(mMovementState=st,mYD=y,mBoughtTimer=bought,mVY=1.0))
    for vx,sp,sy in itertools.product((-3,-2,-1,-.1,0,.1,1,2,3),(1.6,1.8,2.0),((0,0),(1,0),(1,100))):
        add("motion",dict(mVX=vx,mSpeedMod=sp,mSpeedy=sy[0],mSpeedySpeedState=sy[1],mSpecialMovementStateChangeTimer=0,mYMax=320))
    for vx,vy,st in itertools.product((-4,0,4),(-3,0,4),(0,1,2)):
        add("motion",dict(mVX=vx,mVY=vy,mMovementState=st),world=dict(alien=2,gumbo=1,gumboX=210,gumboY=200))
    for x,y,sz in itertools.product((140,215,220,225,300),(110,175,180,185,255),(0,2)):
        add("motion",dict(mXD=x,mYD=y,mSize=sz),world=dict(special=1))
    for flags in (dict(board=0),dict(pause=1),dict(bilaterus=1)):
        add("motion",world=flags)
    # Chase boundaries: integer centers are derived from double state, food uses widget coords.
    for hunger,t,dx,dy in itertools.product((300,301),(2,3),(11,12,13,15,16,17,19,20,21,23,24,25,27,28,29),(13,14,15,19,20,21,25,26,27)):
        add("hunt",dict(mHunger=hunger,mSpecialMovementStateChangeTimer=t,mXD=160+dx+.75,mYD=155+dy+.75,mVX=0,mVY=0),
            food=((1,200,200,0,0),))
    for h,vx,vy,dx,dy in itertools.product((300,301),(-4,-3,-2.9,2.9,3,4),(-3,-2,2.9,3,4),(11,29),(13,27)):
        add("hunt",dict(mHunger=h,mXD=160+dx+.25,mYD=155+dy+.25,mVX=vx,mVY=vy),food=((1,200,200,0,0),))
    for t in (2,3):
        add("hunt",dict(mSpecialMovementStateChangeTimer=t,mHunger=300))
    # Strict contact edges and animation pre-contact edges; regular diet, including ineligible pellets.
    for dx,dy,exo,delay in itertools.product((-15,-14,0,1,39,40,54,55),(-5,-4,0,1,34,35,39,40),(0,2),(0,1)):
        add("contact",dict(mXD=160+dx+.9,mYD=165+dy+.9),food=((1,200,200,exo,delay),))
    for timer in (0,8,20):
        for items in (
            ((1,200,200,0,0),(2,200,200,0,0),(3,200,200,0,0)),
            ((3,200,200,0,0),(2,200,200,0,0),(1,200,200,0,0)),
            ((1,200,200,2,0),(2,200,200,0,0)),
            ((1,200,200,0,1),(2,200,200,0,0))):
            add("contact",dict(mXD=180,mYD=185,mEatingAnimationTimer=timer),food=items)
    # Ties, strict 100-pixel scream boundary and eligibility.
    for dist,order,exo,delay in itertools.product((0,1,99,100,101),(0,1),(0,2),(0,1)):
        items=((1,220+dist,220,exo,delay),(2,220-dist,220,0,0))
        add("select",dict(mXD=200.75,mYD=200.75),food=items[::-1] if order else items)
    add("select",food=())
    # HungryLogic gating with supplied post-hunger state; no real counter decrement/death.
    for h,alien,bil,die in itertools.product((299,300,301,499,500,501),(0,1,2),(0,1),(0,1)):
        add("hunger-gate",dict(mHunger=h),world=dict(alien=alien,bilaterus=bil,shouldDie=die),food=((1,200,200,0,0),))
    # Combined update with a real target, including food removal before integration.
    for h,st,t in itertools.product((300,301,499,500),(0,1,5),(2,3,40)):
        add("motion",dict(mHunger=h,mMovementState=st,mSpecialMovementStateChangeTimer=t,mXD=180,mYD=185),food=((1,200,200,0,0),(2,205,200,0,0)))
    return out

HEADER=r'''
#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <memory>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
using std::abs;
using std::vector;
namespace Sexy {
enum { GAMEMODE_VIRTUAL_TANK=1, TYPE_BREEDER=71, SIZE_SMALL=0, ALIEN_GUS=1, PET_GUMBO=0 };
int gUnkInt02=0,gUnkInt05=0,gUnkInt06=0;
vector<std::string> events;
void ev(const char* s){events.push_back(std::string("[\"")+s+"\"]");}
void ev(const char* s,int a){events.push_back(std::string("[\"")+s+"\","+std::to_string(a)+"]");}
void ev(const char* s,int a,int b){events.push_back(std::string("[\"")+s+"\","+std::to_string(a)+","+std::to_string(b)+"]");}
struct Tape {
    vector<int> v; size_t n=0; const char* name;
    int Next(){if(n>=v.size())throw std::runtime_error("RNG tape exhausted");int x=v[n++];ev(name,x);return x;}
};
Tape* localRand=nullptr;
int Rand(){return localRand->Next();}
struct GameObject{int mX=0,mY=0,mWidth=80,mHeight=80,id=0;};
struct Food:GameObject{
    int mExoticFoodType=0,mCantEatTimer=0;
    vector<Food*>* list=nullptr;
    void Remove(){ev("remove",id);list->erase(std::remove(list->begin(),list->end(),this),list->end());}
};
struct Alien {int mAlienType=0;};
struct FishTypePet:GameObject{int mFishTypePetType=PET_GUMBO;};
struct Board {
    bool mPause=false;
    vector<Alien*> aliens,bils; vector<FishTypePet*> pets; vector<Food*> food;
    vector<Alien*>* mAlienList=&aliens; vector<Alien*>* mBilaterusList=&bils;
    vector<FishTypePet*>* mFishTypePetList=&pets; vector<Food*>* mFoodList=&food;
    int mPetsInTank[1]={0};
    bool AliensInTank(){return !aliens.empty()||!bils.empty();}
    void SpawnBubble(int x,int y){ev("bubble",x,y);}
};
struct App {Board* mBoard=nullptr; Tape* mSeed=nullptr; int mGameMode=0;};
App* activeApp=nullptr; bool dieFlag=false;
struct Breeder:GameObject{
    App* mApp=activeApp; void* mMisslePtr=nullptr; int mType=0;
    @@STATE_DECL@@
    Breeder(); Breeder(int,int); Breeder(int,int,int,bool);
    void Init(int,int); void Update(); bool HungryLogic(); bool HungryBehavior();
    GameObject* FindNearestFood(); void CollideWithFood(); void UpdateAnimations();
    void UpdateCounters(){ev("counters");}
    void UpdateHungerAnimCounter(){ev("hungerAnimCounter");}
    void UpdateHungerCounter(){ev("hungerCounter");}
    bool ShouldDie(){ev("shouldDie",dieFlag);return dieFlag;}
    void Die(bool sound){ev("die",sound);}
    void DropCoin(){ev("dropCoin");}
    void OnFoodAte(Food* f){ev("meal",f->id);}
    void VoraciousScream(int v){ev("scream",v);}
    void ShowInvisibility(){ev("showInvisibility");}
    void UpdateInvisible(){ev("updateInvisible");}
    void UpdateCrosshairAnimation(){ev("crosshair");}
    GameObject* FindNearestExoticFood(int,int){throw std::runtime_error("exotic diet excluded");}
    int ExoticFoodCollision(int,int){throw std::runtime_error("exotic diet excluded");}
    void Move(int x,int y){mX=x;mY=y;ev("move",x,y);}
};
}
using namespace Sexy;
'''
MAIN=r'''
int main(){
  std::cout<<std::setprecision(17);
  const char* names[]={"motion","hunt","select","contact","init","init-sized","hunger-gate"};
  int id,kind;
  try{
    while(std::cin>>id>>kind){
      if(kind<0||kind>6)throw std::runtime_error("invalid family");
      events.clear();
      @@WORLD_DECL@@
      std::cin >> @@WORLD_READ@@;
      Board board; board.mPause=pause;
      Alien a,b; a.mAlienType=alien; if(alien)board.aliens.push_back(&a); if(bilaterus)board.bils.push_back(&b);
      FishTypePet pet;pet.mX=gumboX;pet.mY=gumboY;
      if(gumbo){board.pets.push_back(&pet);board.mPetsInTank[PET_GUMBO]=1;}
      gUnkInt02=special;gUnkInt05=attractX;gUnkInt06=attractY;dieFlag=shouldDie;
      Tape tape{{},0,"seed"}, randTape{{},0,"rand"};
      for(Tape* t:{&tape,&randTape}){int n;std::cin>>n;if(n<0||n>100)throw std::runtime_error("bad tape length");for(int j=0;j<n;++j){int v;std::cin>>v;if(v<0)throw std::runtime_error("negative tape");t->v.push_back(v);}}
      localRand=&randTape; App app{boardFlag?&board:nullptr,&tape,mode};activeApp=&app;
      std::unique_ptr<Breeder> fish(new Breeder());
      std::cin >> @@STATE_READ@@;
      int nf;std::cin>>nf;if(nf<0||nf>64)throw std::runtime_error("bad food count");
      vector<Food> foods(nf);
      for(auto& f:foods){std::cin>>f.id>>f.mX>>f.mY>>f.mExoticFoodType>>f.mCantEatTimer;f.list=&board.food;board.food.push_back(&f);}
      if(!std::cin)throw std::runtime_error("truncated input");
      int ret=-1;
      if(kind==0)fish->Update();
      else if(kind==1)ret=fish->HungryBehavior();
      else if(kind==2){auto* f=fish->FindNearestFood();ret=f?f->id:-1;}
      else if(kind==3)fish->CollideWithFood();
      else if(kind==4)fish.reset(new Breeder(initX,initY));
      else if(kind==5)fish.reset(new Breeder(initX,initY,initSize,initRight!=0));
      else if(kind==6)ret=fish->HungryLogic();
      std::cout<<"{\"id\":"<<id<<",\"family\":\""<<names[kind]<<"\",\"return\":"<<ret<<",\"state\":{";
      @@STATE_WRITE@@
      std::cout<<"},\"seedCalls\":"<<tape.n<<",\"randCalls\":"<<randTape.n<<",\"remainingFood\":[";
      for(size_t i=0;i<board.food.size();i++){if(i)std::cout<<",";std::cout<<board.food[i]->id;}
      std::cout<<"],\"events\":[";
      for(size_t i=0;i<events.size();i++){if(i)std::cout<<",";std::cout<<events[i];}
      std::cout<<"]}\n";
    }
    if(!std::cin.eof())throw std::runtime_error("bad input");
  }catch(const std::exception& ex){std::cerr<<"case "<<id<<": "<<ex.what()<<"\n";return 2;}
}
'''
def build_cpp(src):
    methods=[]; meta=[]
    for sig in SIGS:
        method,info=extract(src,sig);methods.append(method);meta.append(info)
    # Constructor cases intentionally start from zeroed fixture fields, not prior motion defaults.
    decl=" ".join(f"double {k}=0;" for k in D)+" "+" ".join(f"int {k}=0;" for k in I if k not in ("mX","mY","mWidth","mHeight"))
    fields=[*D,*I]
    world=["boardFlag" if k=="board" else k for k in W]
    source=HEADER.replace("@@STATE_DECL@@",decl)+"\n\n"+"\n\n".join(methods)+"\n"+MAIN
    source=source.replace("@@WORLD_DECL@@","int "+",".join(world)+";").replace("@@WORLD_READ@@"," >> ".join(world))
    source=source.replace("@@STATE_READ@@"," >> ".join("fish->"+k for k in fields))
    source=source.replace("@@STATE_WRITE@@","\n".join('      std::cout<<'+json.dumps(("" if j==0 else ",")+json.dumps(k)+":")+'<<fish->'+k+';' for j,k in enumerate(fields)))
    return source,meta
def native_rows(rows):
    for c in rows:
        a=[c["id"],FAMILIES.index(c["family"]),*(c["world"][k] for k in W),len(c["seed"]),*c["seed"],len(c["rand"]),*c["rand"],
           *(c["state"][k] for k in (*D,*I)),len(c["food"])]
        for f in c["food"]: a.extend(f[k] for k in FOOD_FIELDS)
        yield " ".join(map(str,a))+"\n"
def run(args):
    source=P(args.native_source)
    if source.is_dir(): source=source/"Breeder.cpp"
    raw=source.read_bytes()
    norm=raw.replace(b"\r\n",b"\n")
    pinned=PIN in (sha(raw),sha(norm),sha(norm.replace(b"\n",b"\r\n")))
    if not pinned and not args.allow_unpinned_source:
        raise ValueError("Breeder.cpp does not match run-002 reference SHA-256 (including CRLF normalization). Use the exact reference or explicitly --allow-unpinned-source.")
    out=P(args.out).resolve()
    out.mkdir(parents=True,exist_ok=False)
    report=dict(schema=1,status="incomplete",scope=SCOPE,webBaseline=BASE,
        sourceSha256=sha(raw),normalizedSourceSha256=sha(norm),referencePinned=pinned,referenceExpectedSha256=PIN)
    try:
        cpp,methods=build_cpp(norm.decode("utf-8-sig"))
        rows=cases()
        report.update(methods=methods,caseCount=len(rows),families=dict(collections.Counter(c["family"] for c in rows)))
        # Do not archive generated C++ unless requested; it contains the supplied GPL reference bodies.
        generated=out/"oracle.cpp"
        generated.write_text(cpp,encoding="utf-8")
        report["generatedCppSha256"]=sha(generated.read_bytes())
        inp=out/"inputs.jsonl";write_lines(inp,rows)
        report["inputsSha256"]=sha(inp.read_bytes())
        exe=out/("oracle.exe" if os.name=="nt" else "oracle")
        compiler=args.compiler or (shutil.which("cl.exe") or shutil.which("g++") or shutil.which("clang++"))
        if not compiler: raise ValueError("No supported C++ compiler (cl.exe, g++, clang++). Use a developer command prompt or --compiler.")
        compiler=str(P(compiler).resolve()) if P(compiler).exists() else compiler
        msvc=P(compiler).name.lower() in ("cl","cl.exe")
        cmd=[compiler,"/nologo","/EHsc","/std:c++17","/fp:precise","/Od",str(generated),"/Fe:"+str(exe)] if msvc else [compiler,"-std=c++17","-O0","-ffp-contract=off",str(generated),"-o",str(exe)]
        report["compilerCommand"]=cmd
        c=subprocess.run(cmd,cwd=out,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=120)
        (out/"compiler.log").write_bytes(c.stdout);report["compilerExitCode"]=c.returncode
        if c.returncode: raise RuntimeError("C++ compile failed; see compiler.log")
        with (out/"native.jsonl").open("wb") as stdout,(out/"native.stderr.log").open("wb") as stderr:
            p=subprocess.run([str(exe)],input="".join(native_rows(rows)).encode(),stdout=stdout,stderr=stderr,cwd=out,timeout=120)
        report["oracleExitCode"]=p.returncode
        if p.returncode: raise RuntimeError("C++ execution failed; see native.stderr.log")
        result=read_lines(out/"native.jsonl")
        if len(result)!=len(rows) or any(r["id"]!=c["id"] or r["family"]!=c["family"] for r,c in zip(result,rows)):
            raise RuntimeError("missing, reordered, or misidentified native result")
        report["nativeSha256"]=sha((out/"native.jsonl").read_bytes())
        report["status"]="native-generated" if pinned else "native-generated-unpinned"
        report["webComparison"]="not-run"
    except Exception as e:
        report["error"]=str(e);raise
    finally:
        write_json(out/"report.json",report)
        if not args.keep_cpp and report["status"]!="incomplete":
            for p in (out/"oracle.cpp",out/"oracle",out/"oracle.exe",out/"oracle.obj"):
                if p.exists():p.unlink()
    print(dump({"status":report["status"],"caseCount":report["caseCount"],"out":str(out)}))
def mismatch(a,b,path=""):
    if type(a) in (int,float) and type(b) in (int,float):
        # Only fields representing continuous state have numeric tolerance.
        if path in ["/state/"+k for k in D]:
            return None if math.isfinite(a) and math.isfinite(b) and abs(a-b)<=1e-9 else (path,a,b)
        return None if type(a) is int and type(b) is int and a==b else (path,a,b)
    if type(a)!=type(b):return (path,a,b)
    if isinstance(a,dict):
        if set(a)!=set(b):return (path+"/keys",sorted(a),sorted(b))
        for k in a:
            m=mismatch(a[k],b[k],path+"/"+k)
            if m:return m
    elif isinstance(a,list):
        if len(a)!=len(b):return (path+"/length",len(a),len(b))
        for i,(x,y) in enumerate(zip(a,b)):
            m=mismatch(x,y,path+"/"+str(i))
            if m:return m
    elif a!=b:return (path,a,b)
    return None
def compare(args):
    d=P(args.native_run); report=json.loads((d/"report.json").read_text(encoding="utf-8"))
    for file,key in (("inputs.jsonl","inputsSha256"),("native.jsonl","nativeSha256")):
        if sha((d/file).read_bytes())!=report.get(key):raise ValueError(file+" SHA-256 mismatch")
    if report.get("status") not in ("native-generated","native-generated-unpinned"):raise ValueError("incomplete native run")
    inputs=read_lines(d/"inputs.jsonl"); native=read_lines(d/"native.jsonl");web=read_lines(P(args.web))
    if len(inputs)!=report["caseCount"] or len(native)!=len(inputs) or len(web)!=len(inputs):
        raise ValueError(f"row count mismatch: inputs={len(inputs)}, native={len(native)}, web={len(web)}")
    counts=collections.defaultdict(lambda:{"total":0,"matched":0,"different":0}); first=[]
    for c,n,w in zip(inputs,native,web):
        if n.get("id")!=c["id"] or n.get("family")!=c["family"] or w.get("id")!=c["id"] or w.get("family")!=c["family"]:
            raise ValueError("misordered or duplicate case at "+str(c["id"]))
        f=counts[c["family"]];f["total"]+=1
        m=mismatch(n,w)
        if m:
            f["different"]+=1
            if len(first)<30:first.append(dict(id=c["id"],family=c["family"],path=m[0],native=m[1],web=m[2],input=c))
        else:f["matched"]+=1
    different=sum(f["different"] for f in counts.values())
    status="different" if different else ("matched-scoped" if report["referencePinned"] else "matched-unpinned")
    result=dict(schema=1,status=status,scope=SCOPE,referencePinned=report["referencePinned"],
        nativeSha256=report["nativeSha256"],webSha256=sha(P(args.web).read_bytes()),caseCount=len(inputs),
        families=dict(counts),different=different,firstDifferences=first,
        webAdapterIdentity="not independently attested; caller must run production Web code")
    write_json(P(args.out),result)
    print(dump({k:result[k] for k in ("status","caseCount","different")}))
    return 1 if different else (0 if report["referencePinned"] else 2)
def main():
    p=argparse.ArgumentParser(description=__doc__);sub=p.add_subparsers(dest="command",required=True)
    a=sub.add_parser("native");a.add_argument("--native-source",required=True);a.add_argument("--out",required=True);a.add_argument("--compiler");a.add_argument("--allow-unpinned-source",action="store_true");a.add_argument("--keep-cpp",action="store_true")
    b=sub.add_parser("compare");b.add_argument("--native-run",required=True);b.add_argument("--web",required=True);b.add_argument("--out",required=True)
    args=p.parse_args()
    try:
        if args.command=="native":run(args);return 0
        return compare(args)
    except Exception as e:
        print("ERROR:",e,file=sys.stderr);return 2
if __name__=="__main__":raise SystemExit(main())
