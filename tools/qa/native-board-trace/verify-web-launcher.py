#!/usr/bin/env python3
"""Validate latest fixed-input Web traces against the existing trace schema.
All comparisons are Web-vs-Web. No original C++ Board is executed here.
"""
import argparse, collections, hashlib, importlib.util, json, pathlib
P=pathlib.Path
spec=importlib.util.spec_from_file_location("compare",P(__file__).with_name("compare-traces.py"))
ct=importlib.util.module_from_spec(spec);spec.loader.exec_module(ct)
def digest(f):
 h=hashlib.sha256()
 with f.open("rb") as stream:
  for block in iter(lambda:stream.read(1024*1024),b""):h.update(block)
 return h.hexdigest()
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument("--manifest",type=P,required=True)
 p.add_argument("--parent-physical",type=P,required=True)
 p.add_argument("--final-physical",type=P,required=True)
 p.add_argument("--final-direct",type=P,required=True)
 p.add_argument("--draw-every",type=int,default=3)
 p.add_argument("--require-parent-parity",action="store_true")
 p.add_argument("--out",type=P,required=True)
 a=p.parse_args()
 if not 1<=a.draw_every<=1200:raise ValueError("Invalid Draw cadence")
 manifest=json.loads(a.manifest.read_text(encoding="utf-8"))
 if manifest.get("schema")!=1 or not manifest.get("cases"):raise ValueError("Invalid manifest")
 a.out.mkdir(parents=True,exist_ok=False)
 comparisons=[];files=[];totals=collections.Counter()
 expected=set()
 for c in manifest["cases"]:
  name=c["id"]
  if not isinstance(name,str) or not name or P(name).name!=name or name in expected:
   raise ValueError("Unsafe or duplicate case ID")
  expected.add(name)
  for order in ["rtl","ltr"]:
   prefix=f"{name}-{order}"
   sources=[("parent-physical",a.parent_physical,"physical"),("final-physical",a.final_physical,"physical"),
            ("final-api",a.final_direct,"api"),("final-gui",a.final_direct,"gui")]
   traces=[];hashes=[]
   for label,folder,mode in sources:
    file=folder/f"{prefix}-{mode}.jsonl"
    t=ct.Trace(file,c,"web")
    if t.errors:raise ValueError(f"Invalid {file}: {t.errors}")
    if t.meta.get("experiment")!="native-crown-order" or t.meta.get("argumentOrder")!=order or t.meta.get("inputMode")!=mode:
     raise ValueError(f"Unexpected experiment/order/path: {file}")
    if mode=="physical" and (t.meta.get("drawEvery")!=a.draw_every or t.meta.get("host")!="AppBase/WidgetManager/Board"):
     raise ValueError(f"Unexpected physical host/cadence: {file}")
    h=digest(file);hashes.append(h);traces.append(t)
    files.append({"case":name,"order":order,"source":label,"file":file.name,"sha256":h,"rows":t.rows,"frames":t.frames})
    totals["traces"]+=1;totals["rows"]+=t.rows;totals["frames"]+=t.frames
   for label,i,j in [("parent-final-physical",0,1),("api-gui",2,3),("gui-physical",3,1)]:
    result=ct.compare(traces[i],traces[j])
    if result["status"]=="invalid-or-incomplete":raise ValueError("Invalid trace comparison")
    (a.out/f"{prefix}-{label}.json").write_text(json.dumps(result,indent=2)+"\n")
    comparisons.append({"case":name,"order":order,"comparison":label,"status":result["status"],
                        "byteExact":hashes[i]==hashes[j],
                        **{k:result[k] for k in ["stateRows","matchedStateRows","drawBuckets","matchedDrawBuckets","firstDifference"]}})
 # Verify the actual count of Draw calls recorded by the physical launcher.
 # The plan has no original native Draw schedule, so this only validates
 # the explicit Web cadence rather than asserting cross-runtime equality.
 for folder in [a.parent_physical,a.final_physical]:
  summaries=json.loads((folder/"summary.json").read_text())["results"]
  if {(x["case"],x["order"],x["inputMode"]) for x in summaries}!={(n,o,"physical") for n in expected for o in ["rtl","ltr"]} or len(summaries)!=2*len(expected):
   raise ValueError("Incomplete physical summary")
  for item in summaries:
   if item["drawEvery"]!=a.draw_every or item["drawCalls"]!=item["ticks"]//a.draw_every:
    raise ValueError("Draw schedule/count mismatch")
 report={"scope":"Web-vs-Web fixed-input traces; no native execution; exact parent/final hashes and scoped path parity",
         "manifestSha256":digest(a.manifest),"totals":dict(totals),"files":files,"comparisons":comparisons}
 (a.out/"report.json").write_text(json.dumps(report,indent=2)+"\n")
 stats={}
 for name in ["parent-final-physical","api-gui","gui-physical"]:
  rows=[r for r in comparisons if r["comparison"]==name]
  stats[name]={"matched":sum(r["status"]=="matched-scoped" for r in rows),"total":len(rows),
               "byteExact":sum(r["byteExact"] for r in rows),
               **{k:sum(r[k] for r in rows) for k in ["stateRows","matchedStateRows","drawBuckets","matchedDrawBuckets"]}}
 print(json.dumps({"totals":dict(totals),"comparisons":stats},indent=2))
 return int(a.require_parent_parity and any(r["status"]!="matched-scoped" or not r["byteExact"] for r in comparisons if r["comparison"]=="parent-final-physical"))
if __name__=="__main__":raise SystemExit(main())
