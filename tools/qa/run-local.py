#!/usr/bin/env python3
"""Local WinFish consistency runner (Python 3.10+, Node 20+, Pillow).

Compare two isolated Git checkouts with the SAME matrix and campaign
drivers copied from this tool's checkout. Unit tests remain each
checkout's own tests. Reports are written outside both source trees.
Exit: 0 matched; 1 regression; 2 incomplete; 3 differences need review.
A matched report is NOT native executable parity.
"""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
SUITES = {
 "levels": ("compare-level-matrix.mjs", [], 16),
 "breeder": ("compare-breeder-feeding.mjs", [], 16),
 "gekko": ("compare-level-matrix.mjs", ["--gekko"], 8),
 "ultra": ("compare-level-matrix.mjs", ["--ultra"], 4),
 "battle": ("compare-battle-matrix.mjs", [], 64),
 "stress": ("compare-battle-matrix.mjs", ["--stress"], 64),
}
SUCCESS = {"win", "clear"}
OUTCOME = SUCCESS | {"gameover", "timeout", "paused", "terminal"}
DRIVERS = [*sorted((ROOT/"tools").glob("*.mjs")),
           ROOT/"tools/check_game_resources.py",
           *sorted((ROOT/"tests/helpers").glob("*.mjs"))]
# Clear all legacy replay environment variables, so a full run cannot
# silently become a diagnostic replay or use an overridden seed.
ENV = {k:v for k,v in os.environ.items() if not k.startswith("WINFISH_")}
ENV["NO_COLOR"]="1"

def sha_file(path):
    h=hashlib.sha256()
    with Path(path).open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
    return h.hexdigest()

def dump(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2,allow_nan=False)+"\n",encoding="utf-8")

def manifest(base,files):
    return {f.relative_to(base).as_posix():sha_file(f) for f in sorted(files)}

def tree_hash(base):
    rows=manifest(base,(f for f in base.rglob("*") if f.is_file()))
    return hashlib.sha256(json.dumps(rows,sort_keys=True,separators=(",",":")).encode()).hexdigest()

def git(repo,*args):
    return subprocess.check_output(["git","-C",str(repo),*args],text=True,encoding="utf-8",errors="replace").strip()

def identity(repo):
    fw=repo/"poplib-web"
    head=git(repo,"rev-parse","HEAD"); framework=git(fw,"rev-parse","HEAD")
    pin=git(repo,"ls-tree","HEAD","poplib-web").split()
    if len(pin)<3 or pin[0]!="160000" or pin[2]!=framework:raise ValueError("PopLib submodule HEAD differs from gitlink")
    if git(repo,"status","--porcelain") or git(fw,"status","--porcelain"):
        raise ValueError("Worktree not clean: commit changes locally before testing")
    return {"commit":head,"frameworkCommit":framework,"version":json.loads((repo/"package.json").read_text(encoding="utf-8"))["version"]}

def logrun(argv,cwd,log,timeout):
    argv=list(map(str,argv))
    if os.name=="nt" and argv[0].lower()=="npm":
        npm=shutil.which("npm.cmd")
        if not npm:raise RuntimeError("npm.cmd not found")
        # Only fixed npm scripts and existing local cwd are used.
        argv=[os.environ.get("COMSPEC","cmd.exe"),"/d","/c",npm,*argv[1:]]
    print("RUN",log.name,flush=True)
    with log.open("w",encoding="utf-8") as out:
        try:
            r=subprocess.run(argv,cwd=cwd,env=ENV,stdout=out,stderr=subprocess.STDOUT,timeout=timeout,check=False)
            rc=r.returncode
        except subprocess.TimeoutExpired:
            rc=None
            out.write(f"\nTIMEOUT after {timeout} seconds\n")
    return {"command":argv,"exitCode":rc,"log":log.name}

def stage(repo,target):
    target.mkdir()
    shutil.copy2(repo/"package.json",target/"package.json")
    shutil.copytree(repo/"dist",target/"dist")
    # CPU tests use compiled PopLib, not its Pixi/WebGL backend.
    fw=target/"node_modules/poplib-web";fw.mkdir(parents=True)
    shutil.copy2(repo/"poplib-web/package.json",fw/"package.json")
    shutil.copytree(repo/"poplib-web/dist",fw/"dist")
    for src in DRIVERS:
        dest=target/src.relative_to(ROOT);dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(src,dest)
    if manifest(target,[target/f.relative_to(ROOT) for f in DRIVERS])!=manifest(ROOT,DRIVERS):
        raise ValueError("Driver copy hash mismatch")

def read_matrix(path,suite):
    d=json.loads(path.read_text(encoding="utf-8"))
    if d.get("schema")!=1 or not isinstance(d.get("cases"),list) or not isinstance(d.get("seeds"),list):
        raise ValueError("Matrix schema mismatch")
    if "revisions" in d:
        if len(d["revisions"])!=1:raise ValueError("Expected one revision")
        runs=d["revisions"][0]["runs"]
        if [r.get("feedingPolicy") for r in runs]!=["legacy","above"]:raise ValueError("Feeding policy coverage mismatch")
    else:
        runs=d["runs"]
        if len(runs)!=1:raise ValueError("Expected one run")
    if len({c["id"] for c in d["cases"]})!=len(d["cases"]) or len(set(d["seeds"]))!=len(d["seeds"]):
        raise ValueError("Duplicate case definition or seed")
    if any(type(s) is not int or not 0<=s<=0xffffffff for s in d["seeds"]):
        raise ValueError("Invalid uint32 seed")
    policies=["legacy","above"] if suite=="breeder" else ["legacy"]
    expected={(p,c["id"],s) for p in policies for c in d["cases"] for s in d["seeds"]}
    result={}
    for run in runs:
        p=run.get("feedingPolicy","legacy")
        for row in run["results"]:
            key=(p,row["case"],row["seed"])
            if key in result:raise ValueError(f"Duplicate case {key}")
            if row.get("outcome") not in OUTCOME or type(row.get("ticks")) is not int or row["ticks"]<0:
                raise ValueError(f"Invalid result {key}")
            if type(row.get("checkpointCount")) is not int or row["checkpointCount"]<0:
                raise ValueError(f"Invalid checkpoint count {key}")
            if not isinstance(row.get("traceHash"),str) or not row["traceHash"]:
                raise ValueError(f"Missing trace hash {key}")
            result[key]=row
    if set(result)!=expected or len(result)!=SUITES[suite][2]:
        raise ValueError(f"Missing/extra cases: expected {SUITES[suite][2]}, got {len(result)}")
    return d,result

def matrix_compare(a,b,suite):
    da,ra=read_matrix(a,suite);db,rb=read_matrix(b,suite)
    if da["cases"]!=db["cases"] or da["seeds"]!=db["seeds"] or da.get("maxTicks")!=db.get("maxTicks") or ra.keys()!=rb.keys():
        raise ValueError("Different cases, seeds, or limits")
    changes=[];regressions=[];known=[];improved=[]
    for key in sorted(ra):
        x,y=ra[key],rb[key]
        fields=sorted(k for k in x.keys()|y.keys() if k not in x or k not in y or x[k]!=y[k])
        if fields:changes.append({"case":list(key),"fields":fields,"before":{k:x.get(k) for k in fields},"after":{k:y.get(k) for k in fields}})
        failure={"case":list(key),"before":x["outcome"],"after":y["outcome"],"ticks":[x["ticks"],y["ticks"]]}
        if y["outcome"] not in SUCCESS:
            if x["outcome"] in SUCCESS or x["outcome"]!=y["outcome"]:regressions.append(failure)
            else:known.append(failure)
        elif x["outcome"] not in SUCCESS:improved.append(failure)
    def totals(rows):
        return {"trials":len(rows),"successes":sum(r["outcome"] in SUCCESS for r in rows.values()),
            "checkpoints":sum(r["checkpointCount"] for r in rows.values()),
            "continuationTicks":sum(r.get("continuationTicks",0) for r in rows.values())}
    return {"before":totals(ra),"after":totals(rb),"newFailures":regressions,"knownFailures":known,
            "improved":improved,"changedCases":changes,"exact":not changes}

def campaign_result(log):
    matches=[]
    for line in log.read_text(encoding="utf-8",errors="replace").splitlines():
        if line.startswith('{"classicBoot":'):
            matches.append(json.loads(line))
    if len(matches)!=1:raise ValueError("No unique complete campaign result")
    r=matches[0]
    if r.get("classicBoot") != "passed" or not isinstance(r.get("runProbes"),dict) or type(r["runProbes"].get("count")) is not int or r["runProbes"]["count"]<1:
        raise ValueError("Incomplete campaign coverage")
    # Check resource loading separately; don't infer it from process exit.
    text=log.read_text(encoding="utf-8",errors="replace")
    m=re.search(r'"definitions"\s*:\s*(\d+),\s*"loaded"\s*:\s*(\d+),\s*"program"\s*:\s*(\d+),\s*"errors"\s*:\s*\[\s*\]',text)
    if not m or int(m[1])!=int(m[2])+int(m[3]) or int(m[2])<=0:
        raise ValueError("Resource count missing or incomplete")
    return {"resources":{"definitions":int(m[1]),"loaded":int(m[2]),"program":int(m[3])},"result":r}

def unit_counts(log):
    text=log.read_text(encoding="utf-8",errors="replace")
    fields={}
    for name in ("tests","pass","fail","cancelled","skipped","todo"):
        matches=re.findall(r"(?m)^# "+name+r" (\d+)\s*$",text)
        if not matches:raise ValueError("Missing Node test summary: "+name)
        fields[name]=int(matches[-1])
    if fields["tests"]<=0 or fields["tests"]!=fields["pass"] or any(fields[k] for k in ("fail","cancelled","skipped","todo")):
        raise ValueError("Not all enumerated tests passed")
    return fields

def run_suite(stage_dir,out,suite,timeout):
    script,flags,_=SUITES[suite]
    log=out/(suite+".json")
    # Keep stdout and stderr distinct, preserving machine-readable JSON.
    print("RUN",out.name,suite,flush=True)
    with log.open("w",encoding="utf-8") as stdout,(out/(suite+".stderr.log")).open("w",encoding="utf-8") as stderr:
        try:
            r=subprocess.run(["node",str(stage_dir/"tools"/script),*flags,str(stage_dir)],cwd=stage_dir,
                  env=ENV,stdout=stdout,stderr=stderr,timeout=timeout,check=False)
            rc=r.returncode
        except subprocess.TimeoutExpired:rc=None
    if rc!=0:raise RuntimeError(f"{suite}: matrix exit {rc}")
    _,rows=read_matrix(log,suite)
    return {"exitCode":0,"cases":len(rows)}

def run_side(repo,staged,out,args,report):
    result=report.setdefault("runs",{}).setdefault(out.name,{})
    out.mkdir()
    result["identity"]=identity(repo)
    if not args.prepared:
        for name,cwd in [("framework",repo/"poplib-web"),("game",repo)]:
            run=logrun(["npm","run","build"],cwd,out/(name+"-build.log"),args.timeout)
            result[name+"Build"]=run
            if run["exitCode"]!=0:raise RuntimeError(f"{name} build failed")
    else:result["build"]="prepared dist, not rebuilt by runner"
    result["distSha256"]=tree_hash(repo/"dist")
    result["frameworkDistSha256"]=tree_hash(repo/"poplib-web/dist")
    for name,cwd in [("framework",repo/"poplib-web"),("game",repo)]:
        files=sorted((cwd/"tests").glob("*.test.mjs"))
        if not files:raise ValueError(f"{name}: no tests")
        # Node's explicit file arguments avoid Windows shell glob differences.
        run=logrun(["node","--test",*files],cwd,out/(name+"-tests.log"),args.timeout)
        if run["exitCode"]!=0:raise RuntimeError(f"{name}: unit test exit {run['exitCode']}")
        result[name+"Tests"]={**run,**unit_counts(out/(name+"-tests.log"))}
    if not args.prepared:
        run=logrun(["npm","run","build:html"],repo,out/"html-build.log",args.timeout)
        result["htmlBuild"]=run
        if run["exitCode"]!=0:raise RuntimeError("Portable HTML build failed")
    if identity(repo)!=result["identity"]:raise ValueError("Source changed while testing")
    stage(repo,staged)
    # Single fixed driver copies run the same cases in both staged repos.
    result["suites"]={}
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures={k:pool.submit(run_suite,staged,out,k,args.timeout) for k in SUITES}
        for k,f in futures.items():
            result["suites"][k]=f.result()
    argv=[sys.executable,staged/"tools/check_game_resources.py",args.assets]
    if args.campaign_trace:argv+=["--campaign-trace",out/"campaign-trace.json"]
    run=logrun(argv,staged,out/"campaign.log",args.timeout)
    result["campaign"]=run
    if run["exitCode"]!=0:raise RuntimeError(f"Campaign exit {run['exitCode']}")
    dump(out/"campaign.json",campaign_result(out/"campaign.log"))
    if args.native_source:
        run=logrun([sys.executable,ROOT/"tools/qa/native-oracle.py","--repo",staged,"--native-source",args.native_source,"--out",out/"native-oracle",
                    *(["--compiler",args.compiler] if args.compiler else [])],staged,out/"native-oracle.log",args.timeout)
        result["nativeOracle"]=run
        if run["exitCode"] not in (0,1):raise RuntimeError("Native-method oracle incomplete")
    else:result["nativeOracle"]={"status":"not-run"}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ("before","after","assets","out"):
        p.add_argument("--"+name,required=True,type=Path)
    p.add_argument("--native-source",type=Path)
    p.add_argument("--compiler")
    p.add_argument("--prepared",action="store_true",help="Use already built dist; explicitly recorded")
    p.add_argument("--campaign-trace",action="store_true",help="Capture long entry/RNG traces for later diagnosis")
    p.add_argument("--jobs",type=int,choices=range(1,5),default=2)
    p.add_argument("--timeout",type=int,default=3600,help="Per-command seconds (default 3600; expiry is incomplete)")
    a=p.parse_args()
    for name in ("before","after","assets","out","native_source"):
        v=getattr(a,name)
        if v is not None:setattr(a,name,v.resolve())
    if a.before==a.after or not a.assets.is_file() or a.timeout<1:
        p.error("Need distinct checkouts, a local asset ZIP and positive timeout")
    if any(a.out==r or r in a.out.parents for r in (a.before,a.after,ROOT)):
        p.error("Output directory must be outside both source trees and driver repo")
    if a.out.exists():p.error("Use a new output directory; previous reports must not be overwritten")
    a.out.mkdir(parents=True)
    report={"schema":1,"status":"incomplete","scope":"Web regression; optional scoped reference-method oracle",
       "started":datetime.now(timezone.utc).isoformat(),"prepared":a.prepared,
       "driverManifest":manifest(ROOT,DRIVERS+[Path(__file__),ROOT/"tools/qa/native-oracle.py",ROOT/"tools/qa/native-oracle-web.mjs"]),
       "assetZipSha256":sha_file(a.assets),
       "nativeExecutableParity":"not-tested","realBrowser":"not-tested","platformBuilds":"not-tested"}
    try:
        report["node"]=subprocess.check_output(["node","--version"],text=True).strip()
        report["python"]=sys.version.split()[0]
        with tempfile.TemporaryDirectory(prefix="winfish-qa-") as tmp:
            tmp=Path(tmp)
            for side,repo in (("before",a.before),("after",a.after)):
                run_side(repo,tmp/side,a.out/side,a,report)
                dump(a.out/"report.json",report)
        comparison={k:matrix_compare(a.out/"before"/(k+".json"),a.out/"after"/(k+".json"),k) for k in SUITES}
        report["matrices"]=comparison
        x=json.loads((a.out/"before/campaign.json").read_text(encoding="utf-8"))
        y=json.loads((a.out/"after/campaign.json").read_text(encoding="utf-8"))
        delta={k:{"before":x["result"].get(k),"after":y["result"].get(k)} for k in sorted(x["result"].keys()|y["result"].keys())
               if k not in x["result"] or k not in y["result"] or x["result"][k]!=y["result"][k]}
        report["campaignComparison"]={"sameResourceCounts":x["resources"]==y["resources"],"changedFields":delta,
             "before":x["resources"],"after":y["resources"],"restorationProbes":[x["result"]["runProbes"]["count"],y["result"]["runProbes"]["count"]]}
        reg=any(v["newFailures"] for v in comparison.values())
        review=bool(delta) or any(not v["exact"] for v in comparison.values())
        if not report["campaignComparison"]["sameResourceCounts"]:reg=True
        if a.native_source:
            nr=[json.loads((a.out/side/"native-oracle/report.json").read_text(encoding="utf-8")) for side in ("before","after")]
            if nr[0]["methods"]!=nr[1]["methods"] or nr[0]["inputSha256"]!=nr[1]["inputSha256"]:
                raise ValueError("Native source or oracle vectors changed between runs")
            old={d["input"][0] for d in nr[0]["differences"]};new={d["input"][0] for d in nr[1]["differences"]}
            report["nativeOracleComparison"]={"vectors":nr[0]["vectorCount"],"before":nr[0]["families"],"after":nr[1]["families"],
                 "newDifferences":sorted(new-old),"resolvedDifferences":sorted(old-new),"remainingDifferences":sorted(new&old)}
            reg|=bool(new-old)
            review|=bool(new|old)
        if sha_file(a.assets)!=report["assetZipSha256"]:raise ValueError("Asset ZIP changed during run")
        if identity(a.before)!=report["runs"]["before"]["identity"] or identity(a.after)!=report["runs"]["after"]["identity"]:
            raise ValueError("Checkout changed during run")
        if manifest(ROOT,DRIVERS+[Path(__file__),ROOT/"tools/qa/native-oracle.py",ROOT/"tools/qa/native-oracle-web.mjs"])!=report["driverManifest"]:
            raise ValueError("Test driver changed during run")
        report["status"]="regression" if reg else "review" if review else "matched"
    except Exception as e:
        report["error"]=str(e)
    report["finished"]=datetime.now(timezone.utc).isoformat()
    dump(a.out/"report.json",report)
    print("STATUS:",report["status"],"REPORT:",a.out/"report.json",flush=True)
    if report.get("error"):print("ERROR:",report["error"],flush=True)
    return {"matched":0,"regression":1,"incomplete":2,"review":3}[report["status"]]

if __name__=="__main__":sys.exit(main())
