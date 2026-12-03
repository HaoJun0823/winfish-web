#!/usr/bin/env python3
"""Compile selected reference C++ methods with explicit minimal stubs.

Not a native game executable or full-board simulation. No reference source
is redistributed; extraction happens from the caller's local source tree.
"""
import argparse
import hashlib
import itertools
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
METHODS = {
    "Penta.cpp": ["void Sexy::Penta::UpdateAnimations()"],
    "Grubber.cpp": ["void Sexy::Grubber::UpdateAnimations()",
                    "int Sexy::Grubber::GetRowToDraw(bool hungry)"],
    "Breeder.cpp": ["int Sexy::Breeder::GetRowToDraw(bool hungry)"],
    "GameObject.cpp": ["void GameObject::UpdateHungerAnimCounter()",
                       "void GameObject::UpdateHungerCounter()",
                       "void GameObject::UpdateHungerState(bool theHungryShown)",
                       "void Sexy::GameObject::UpdateHungerStateIfWasHungry(bool wasHungry)",
                       "bool Sexy::GameObject::IsHungryVisible()"],
    "Food.cpp": ["void Sexy::Food::Update()"],
}

def sha(data):
    return hashlib.sha256(data).hexdigest()

def extract(text, signature):
    # All supported signatures/bodies are from the pinned reference tree.
    # Ignore quoted strings and comments when counting braces.
    matches = list(re.finditer(r"(?m)^\s*" + re.escape(signature) + r"\s*\{", text))
    if len(matches) != 1:
        raise ValueError(f"Expected one exact method: {signature}; found {len(matches)}")
    start = text.index(signature, matches[0].start(), matches[0].end())
    brace = matches[0].end() - 1
    tokens = re.finditer(r'//[^\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|'
                        r"'(?:\\.|[^'\\])*'|[{}]", text[brace:])
    depth = 0
    for token in tokens:
        if token.group() == "{":
            depth += 1
        elif token.group() == "}":
            depth -= 1
            if depth == 0:
                end = brace + token.end()
                return text[start:end], text.count("\n", 0, start)+1, text.count("\n", 0, end)+1
    raise ValueError(f"Unbalanced method: {signature}")

STUB = r"""
#include <iostream>
#include <iomanip>
#include <string>
namespace Sexy {
struct Board {
    bool mAlwaysShowWhenHungry=true, mPause=false;
    int explosion=0, shells=0;
    void Unk07(int n){shells+=n;}
    void PlaySample(int,int,double){++explosion;}
    void SpawnShot(int,int,int){}
};
struct Seed { unsigned Next(){return 0;} };
struct App {
    Board* mBoard;
    Seed seed; Seed* mSeed=&seed;
    bool IsScreenSaver(){return false;}
};
struct GameObject {
    App* mApp=nullptr;
    int mHunger=0,mHungerAnimationTimer=0,mHungerShowTreshold=300,
        mSongId=-1,mTimesFedToday=0;
    bool mHungerShown=false;
    void UpdateHungerAnimCounter();
    void UpdateHungerCounter();
    void UpdateHungerState(bool theHungryShown);
    void UpdateHungerStateIfWasHungry(bool wasHungry);
    bool IsHungryVisible();
};
struct Penta {
    double mVX=0; int mMovementAnimTimer=0,mPentaAnimIndex=0;
    void UpdateAnimations();
};
struct Grubber {
    double mVX=0;
    int mEatingAnimTimer=0,mMovementAnimTimer=0,mGrubberAnimIndex=0,mVoraciousScreamCounter=0;
    void* mMisslePtr=nullptr;
    void UpdateInvisible(){}
    void UpdateCrosshairAnimation(){}
    void UpdateAnimations();
    int GetRowToDraw(bool hungry);
};
struct Breeder {
    int mSize=0,mTurnAnimationTimer=0,mEatingAnimationTimer=0,mVoraciousScreamCounter=0;
    int GetRowToDraw(bool hungry);
};
const int SOUND_EXPLODE_ID=0;
struct Food {
    App* mApp=nullptr;
    double mXD=0,mYD=0,mVX=0,mVY=0;
    int mX=0,mY=0,mCantEatTimer=0,m0x178=0,m0x17c=3,mFoodType=0,m0x180=0,
        m0x18c=0,mExoticFoodType=0;
    bool m0x190=false,m0x184=false,mPickedUp=false,mMouseVisible=false,removed=false;
    void UpdateCounters(){}
    void Move(double x,double y){mX=(int)x;mY=(int)y;}
    void Remove(){removed=true;}
    void Update();
};
}
using namespace Sexy;
"""
MAIN = r"""
int main(){
 std::cout << std::setprecision(17);
 int id; std::string kind;
 while(std::cin>>id>>kind){
  Board board; App app; app.mBoard=&board;
  std::cout<<"["<<id;
  if(kind=="penta"||kind=="grubber"){
   double vx; int phase,frame,eat,hungry;
   std::cin>>vx>>phase>>frame>>eat>>hungry;
   if(kind=="penta"){
    Penta p; p.mVX=vx;p.mMovementAnimTimer=phase;p.mPentaAnimIndex=frame;
    p.UpdateAnimations();
    std::cout<<","<<p.mMovementAnimTimer<<","<<p.mPentaAnimIndex<<","<<eat<<","<<hungry;
   }else{
    Grubber f;f.mVX=vx;f.mMovementAnimTimer=phase;f.mGrubberAnimIndex=frame;f.mEatingAnimTimer=eat;
    f.UpdateAnimations();
    std::cout<<","<<f.mMovementAnimTimer<<","<<f.mGrubberAnimIndex<<","<<f.mEatingAnimTimer<<","<<f.GetRowToDraw(hungry);
   }
  }else if(kind=="hunger"||kind=="meal"){
   GameObject f;f.mApp=&app;int shown,extra;
   std::cin>>f.mHunger>>f.mHungerAnimationTimer>>shown>>extra;f.mHungerShown=shown;
   if(kind=="hunger"){
    f.UpdateHungerAnimCounter();
    if(extra)f.UpdateHungerCounter();
   }else{
    bool was=f.IsHungryVisible();f.mHunger=extra;
    f.UpdateHungerStateIfWasHungry(was);
   }
   std::cout<<","<<f.mHunger<<","<<f.mHungerAnimationTimer<<","<<f.mHungerShown<<","<<f.IsHungryVisible();
  }else if(kind=="breeder-row"){
   Breeder b;int hungry;
   std::cin>>b.mSize>>b.mTurnAnimationTimer>>b.mEatingAnimationTimer>>hungry;
   std::cout<<","<<b.GetRowToDraw(hungry);
  }else if(kind=="food"){
   Food f; f.mApp=&app;
   int age,snot,pick,rise;
   std::cin>>f.mXD>>f.mYD>>f.mCantEatTimer>>f.m0x17c>>f.mFoodType>>age>>f.m0x180>>snot>>pick>>rise;
   f.mX=(int)f.mXD;f.mY=(int)f.mYD;f.mExoticFoodType=snot?2:0;
   f.mPickedUp=pick;f.m0x190=rise;f.m0x178=age%(f.m0x17c*10);
   f.Update();
   std::cout<<","<<f.mXD<<","<<f.mYD<<","<<f.mCantEatTimer<<","<<f.m0x180<<","<<f.removed
            <<","<<(f.m0x190&&!f.m0x184)<<","<<f.m0x178/f.m0x17c<<","<<board.explosion<<","<<board.shells;
  }else return 3;
  if(!std::cin)return 4;
  std::cout<<"]\n";
 }
}
"""

def vectors():
    v = []
    speeds = [-3,-1.0001,-1,-0.1,0,0.1,1,1.0001,3]
    for vx,phase,hungry in itertools.product(speeds,range(40),range(2)):
        v.append(["penta",vx,phase,7,0,hungry])
        for eat in range(21):
            v.append(["grubber",vx,phase,7,eat,hungry])
    for h,fade,shown,decay in itertools.product([1,2,299,300,301,303,304,305,306,307,1000],
                                                range(6),range(2),range(2)):
        v.append(["hunger",h,fade,shown,decay])
    for h,new in itertools.product([1,299,300,301,500],[299,300,301,500,1000,1400]):
        v.append(["meal",h,0,int(h<=300),new])
    for size,turn,eat,hungry in itertools.product(range(3),[-19,0,19],[0,1,8,20],range(2)):
        v.append(["breeder-row",size,turn,eat,hungry])
    # Food::Update without Zorf's launch impulse. All one-step input
    # states have published integer coordinates derived from world coords.
    for y,delay,frame_delay,kind,fade in itertools.product(
        [95,119.9,120,125,135,149.9,150,151,398.5,399,400,408.5,409,410,411],
        [0,1,20],[3,4],[0,1,2,3],[0,1,2,15]):
        # A bottom potion is removed instead of entering a fade.
        if kind==3 and fade: continue
        v.append(["food",234.25,y,delay,frame_delay,kind,frame_delay*10-1,fade,0,0,0])
        if kind<3 and fade==0:
            v.append(["food",234.25,y,delay,frame_delay,kind,7,0,0,0,1])
    for x,y,picked in itertools.product([20,234.25,550,580],[29,39.9,40,100,410,411],range(2)):
        v.append(["food",x,y,0,3,0,29,0,1,picked,0])
    return [[i,*row] for i,row in enumerate(v)]

def run(argv, cwd, timeout=180, input_text=None):
    return subprocess.run([str(a) for a in argv], cwd=cwd, input=input_text,
                          encoding="utf-8", errors="replace", capture_output=True,
                          timeout=timeout, check=False)

def oracle(repo, source, out, compiler=None):
    repo,source,out = map(lambda x:Path(x).resolve(), (repo,source,out))
    out.mkdir(parents=True, exist_ok=False)
    evidence={"schema":1,"scope":"compiled reference-method bodies with scoped stubs, not native game execution",
              "status":"incomplete","methods":[],"families":{},"differences":[],
              "excluded":["whole native board", "Widget scheduling", "real RNG sequence",
                          "Zorf launch", "special fish states", "native sound and smoke effects",
                          "screensaver/music hunger exceptions", "native rendering pipeline"]}
    try:
        bodies=[]
        for filename,signatures in METHODS.items():
            paths=[source/filename] if (source/filename).is_file() else list(source.rglob(filename))
            if len(paths)!=1: raise ValueError(f"{filename}: expected unique source file, got {len(paths)}")
            path=paths[0]; raw=path.read_bytes()
            text=raw.decode("utf-8-sig",errors="strict").replace("\r\n","\n")
            for signature in signatures:
                body,first,last=extract(text,signature)
                bodies.append(body)
                evidence["methods"].append({"file":filename,"signature":signature,
                     "lines":[first,last],"sourceSha256":sha(raw),"bodySha256":sha(body.encode())})
        compiler=compiler or next((shutil.which(c) for c in ("cl","g++","clang++") if shutil.which(c)),None)
        if not compiler: raise ValueError("No C++ compiler. Use a VS Developer terminal, g++, or clang++.")
        compiler=str(Path(compiler).resolve()) if Path(compiler).is_file() else shutil.which(compiler)
        if not compiler: raise ValueError("Compiler not found")
        rows=vectors()
        inp="".join(" ".join(map(str,row))+"\n" for row in rows)
        evidence["vectorCount"]=len(rows);evidence["inputSha256"]=sha(inp.encode())
        (out/"inputs.txt").write_text(inp,encoding="utf-8",newline="\n")
        generated=STUB+"\n"+"\n\n".join(bodies)+"\n"+MAIN
        evidence["generatedCppSha256"]=sha(generated.encode())
        with tempfile.TemporaryDirectory(prefix="winfish-native-oracle-") as tmp:
            tmp=Path(tmp); cpp=tmp/"oracle.cpp"; exe=tmp/("oracle.exe" if os.name=="nt" else "oracle")
            cpp.write_text(generated,encoding="utf-8",newline="\n")
            cl=Path(compiler).stem.lower()=="cl"
            command=[compiler,"/nologo","/EHsc","/std:c++14",str(cpp),"/Fe:"+str(exe)] if cl else [
                compiler,"-std=c++14","-O0",str(cpp),"-o",str(exe)]
            r=run(command,tmp)
            (out/"compiler.log").write_text(r.stdout+r.stderr,encoding="utf-8")
            evidence["compiler"]=Path(compiler).name
            evidence["compilerLogSha256"]=sha((r.stdout+r.stderr).encode())
            evidence["compilerExitCode"]=r.returncode
            if r.returncode: raise RuntimeError("Native method compile failed; see compiler.log")
            evidence["oracleExecutableSha256"]=sha(exe.read_bytes())
            native=run([exe],tmp,input_text=inp)
            web=run(["node",HERE/"native-oracle-web.mjs",repo],repo,input_text=inp)
        for name,res in [("native",native),("web",web)]:
            (out/(name+".jsonl")).write_text(res.stdout,encoding="utf-8")
            (out/(name+".stderr.log")).write_text(res.stderr,encoding="utf-8")
            if res.returncode: raise RuntimeError(f"{name} oracle exit {res.returncode}")
        nr=[json.loads(s) for s in native.stdout.splitlines()]
        wr=[json.loads(s) for s in web.stdout.splitlines()]
        if len(nr)!=len(rows) or len(wr)!=len(rows):raise ValueError("Incomplete vector output")
        for row,a,b in zip(rows,nr,wr):
            if not isinstance(a,list) or not isinstance(b,list) or len(a)!=len(b) or a[0]!=row[0] or b[0]!=row[0]:
                raise ValueError(f"Vector identity/shape mismatch at {row[0]}")
            kind=row[1]
            # Only Food world coordinates have a numeric tolerance.
            equal=lambda i,x,y: (math.isfinite(x) and math.isfinite(y) and abs(x-y)<=1e-9
                 if kind=="food" and i in (1,2) and type(x) in (int,float) and type(y) in (int,float)
                 else type(x)==type(y) and x==y)
            ok=all(equal(i,x,y) for i,(x,y) in enumerate(zip(a,b)))
            f=evidence["families"].setdefault(kind,{"total":0,"matched":0,"different":0})
            f["total"]+=1;f["matched" if ok else "different"]+=1
            if not ok:evidence["differences"].append({"input":row,"native":a,"web":b})
        evidence["status"]="different" if evidence["differences"] else "matched"
    except Exception as e:
        evidence["error"]=str(e)
    (out/"report.json").write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    return evidence

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--repo",type=Path,default=HERE.parents[1])
    p.add_argument("--native-source",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--compiler")
    a=p.parse_args()
    result=oracle(a.repo,a.native_source,a.out,a.compiler)
    print(json.dumps({k:v for k,v in result.items() if k not in ("methods","differences")},ensure_ascii=False,indent=2))
    sys.exit({"matched":0,"different":1,"incomplete":2}[result["status"]])
