#!/usr/bin/env python3
"""Compare normalized logical-tick JSONL traces (no native collector included)."""
import argparse
import json
import math
from pathlib import Path
import re
import sys

def read_trace(path):
    records=[]
    def invalid(v):raise ValueError("Non-finite JSON number "+v)
    def unique(pairs):
        d={}
        for k,v in pairs:
            if k in d:raise ValueError("Duplicate JSON key "+k)
            d[k]=v
        return d
    with path.open(encoding="utf-8") as f:
        for i,line in enumerate(f,1):
            if not line.strip():raise ValueError(f"Blank line {i}")
            records.append(json.loads(line,parse_constant=invalid,object_pairs_hook=unique))
    if len(records)<3:raise ValueError("Missing header/samples/end")
    header,*samples,end=records
    required={"type","schema","engine","buildId","scenario","inputSha256","initialSha256","contractSha256","rngMode","fields"}
    if not isinstance(header,dict) or set(header)!=required or header["type"]!="header" or type(header["schema"]) is not int or header["schema"]!=1:
        raise ValueError("Invalid trace header")
    for k in ("inputSha256","initialSha256","contractSha256"):
        if not isinstance(header[k],str) or not re.fullmatch("[0-9a-f]{64}",header[k]):raise ValueError("Invalid "+k)
    if any(not isinstance(header[k],str) or not header[k] for k in ("engine","buildId","scenario","rngMode")):
        raise ValueError("Invalid identity")
    fields=header["fields"]
    if not isinstance(fields,list) or not fields or any(not isinstance(f,str) or not f for f in fields) or len(set(fields))!=len(fields):
        raise ValueError("Invalid declared fields")
    if end!={"type":"end","samples":len(samples)}:raise ValueError("Missing/incomplete end record")
    # Contract: entry at tick 0, then exactly one input/step pair per tick.
    if len(samples)%2!=1:raise ValueError("Incomplete input/step pair")
    for i,row in enumerate(samples):
        tick,phase=(0,"entry") if i==0 else ((i+1)//2,"input" if i%2 else "step")
        if not isinstance(row,dict) or set(row)!={"type","tick","phase","state"} or row["type"]!="sample" or type(row["tick"]) is not int or row["tick"]!=tick or row["phase"]!=phase:
            raise ValueError(f"Invalid tick/phase at sample {i}")
        if not isinstance(row["state"],dict) or set(row["state"])!=set(fields):
            raise ValueError(f"Missing/extra state fields at sample {i}")
    return header,samples

def compare_value(x,y,path=""):
    if type(x) in (int,float) and type(y) in (int,float):
        if not math.isfinite(x) or not math.isfinite(y) or x!=y:return {"path":path,"before":x,"after":y}
        return None
    if type(x)!=type(y):return {"path":path,"before":x,"after":y}
    if isinstance(x,dict):
        for k in sorted(x.keys()|y.keys()):
            child=path+"/"+k.replace("~","~0").replace("/","~1")
            if k not in x or k not in y:return {"path":child,"beforePresent":k in x,"afterPresent":k in y,"before":x.get(k),"after":y.get(k)}
            diff=compare_value(x[k],y[k],child)
            if diff:return diff
    elif isinstance(x,list):
        if len(x)!=len(y):return {"path":path,"beforeLength":len(x),"afterLength":len(y)}
        for i,(a,b) in enumerate(zip(x,y)):
            diff=compare_value(a,b,path+"/"+str(i))
            if diff:return diff
    elif x!=y:return {"path":path,"before":x,"after":y}
    return None

def compare(a,b):
    ha,sa=read_trace(a);hb,sb=read_trace(b)
    for k in ("schema","scenario","inputSha256","initialSha256","contractSha256","rngMode","fields"):
        if ha[k]!=hb[k]:raise ValueError("Incompatible trace contract: "+k)
    first=None;changed=0
    for x,y in zip(sa,sb):
        diff=compare_value(x["state"],y["state"])
        if diff:
            changed+=1
            if first is None:first={"tick":x["tick"],"phase":x["phase"],**diff}
    if first is None and len(sa)!=len(sb):
        first={"tick":min(len(sa),len(sb))//2+1,"phase":"missing-tail","beforeSamples":len(sa),"afterSamples":len(sb)}
    return {"schema":1,"status":"different" if first else "matched-declared-fields",
         "scope":"only declared logical-tick fields; not proof of complete native parity",
         "before":ha,"after":hb,"samples":[len(sa),len(sb)],"changedPairedSamples":changed,
         "unpairedSamples":abs(len(sa)-len(sb)),"firstDifference":first}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("before",type=Path);p.add_argument("after",type=Path);p.add_argument("--out",type=Path,required=True);a=p.parse_args()
    if a.out.exists() or a.out.resolve() in (a.before.resolve(),a.after.resolve()):p.error("Use a new report file")
    try:r=compare(a.before,a.after)
    except Exception as e:r={"schema":1,"status":"incomplete","error":str(e)}
    a.out.write_text(json.dumps(r,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(r,ensure_ascii=False,indent=2))
    return {"matched-declared-fields":0,"different":1,"incomplete":2}[r["status"]]
if __name__=="__main__":sys.exit(main())
