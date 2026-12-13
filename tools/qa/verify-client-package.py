#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Verify a staged web tree, extracted Electron app, static tar, or APK web payload.

Does not authenticate a manifest unless its expected SHA-256 is supplied
from a trusted external record. Never extracts or executes package files.
APK mode does not verify signatures, dex, or Android runtime behavior.
"""
import argparse, contextlib, hashlib, json, os, pathlib, re, stat, tarfile, zipfile
P=pathlib.Path
MANIFEST="bundle-info.json"
MAX_ENTRIES=8192
MAX_FILE=512*1024*1024
MAX_TOTAL=1024*1024*1024
MAX_MANIFEST=8*1024*1024
REQUIRED={"index.html","examples/classic/index.html","examples/classic/main.mjs","examples/resources/index.html",
          "dist/index.js","framework/index.js","framework/assets/libopenmpt/libopenmpt.js","framework/assets/libopenmpt/libopenmpt.wasm",
          "vendor/pixi.mjs","licenses/WinFish-LICENSE.txt","licenses/PopCapFramework.txt","licenses/PopLib-LICENSE.txt","licenses/PixiJS-LICENSE.txt"}
EXTENSIONS={".js",".mjs",".map",".wasm",".svg",".html",".json",".txt",".md",".css"}
def demand(condition,message):
    if not condition:raise ValueError(message)
def components(name):
    return isinstance(name,str) and 0<len(name)<=1024 and all(
        0<len(x)<=255 and re.fullmatch(r"[A-Za-z0-9_.@+-]+",x) and x not in (".","..")
        and not x.endswith(".") and not re.match(r"^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)",x,re.I)
        for x in name.split("/"))
def client_path(name):
    return components(name) and (name=="index.html" or (
        re.match(r"^(examples/(classic|resources)/|dist/|framework/|vendor/|licenses/)",name)
        and pathlib.PurePosixPath(name).suffix.lower() in EXTENSIONS
        and not re.match(r"^(QA-|.*-save\.json$|story-text\.json$|fish-bios\.json$)",name.rsplit("/",1)[-1],re.I)))
def pairs(items):
    d={}
    for k,v in items:
        demand(k not in d,"Duplicate JSON key: "+k);d[k]=v
    return d
def parse(raw):
    return json.loads(raw.decode("utf-8"),object_pairs_hook=pairs)
def regular_file(path):
    st=path.lstat()
    demand(stat.S_ISREG(st.st_mode) and not path.is_symlink(),"Nonregular file: "+str(path))
    return st
def safe_archive_name(name,kind):
    if kind=="static-tar" and name.startswith("./"):name=name[2:]
    name=name.rstrip("/")
    if kind=="static-tar" and name in ("","."):return ""
    demand(name and not name.startswith("/") and "\\" not in name and "\x00" not in name
           and all(p not in ("",".","..") for p in name.split("/"))
           and not re.match(r"^[A-Za-z]:",name),"Unsafe archive path: "+name)
    return name
class Entries:
    def __init__(self):
        self.files={};self.paths={};self.directories=set();self.total=0
    def add(self,name,size,opener):
        demand(name==MANIFEST or client_path(name),"Unexpected client path: "+name)
        demand(name not in self.files,"Duplicate client file: "+name)
        for i in range(1,len(name.split("/"))+1):
            part="/".join(name.split("/")[:i]);old=self.paths.setdefault(part.lower(),part)
            demand(old==part,"Case-insensitive client path collision: "+part)
            if part!=name:
                demand(part not in self.files,"File/directory collision: "+part);self.directories.add(part)
        demand(name not in self.directories,"File/directory collision: "+name)
        demand(type(size) is int and 0<=size<=(MAX_MANIFEST if name==MANIFEST else MAX_FILE),"Invalid client file size: "+name)
        self.total+=size;demand(len(self.files)<MAX_ENTRIES+1 and self.total<=MAX_TOTAL+MAX_MANIFEST,"Client payload exceeds limit")
        self.files[name]=(size,opener)
    def raw(self,name,limit):
        demand(name in self.files,"Missing client file: "+name)
        size,opener=self.files[name];demand(size<=limit,"Client metadata exceeds limit")
        with opener() as f:raw=f.read(limit+1)
        demand(len(raw)==size,"Client file length changed: "+name)
        return raw
    def hash(self,name):
        size,opener=self.files[name];h=hashlib.sha256();length=0
        with opener() as f:
            while chunk:=f.read(1024*1024):
                length+=len(chunk);demand(length<=size,"Client file length changed: "+name);h.update(chunk)
        demand(length==size,"Client file length changed: "+name)
        return h.hexdigest()
@contextlib.contextmanager
def open_payload(path,kind,version):
    entries=Entries()
    if kind in ("stage","desktop"):
        demand(path.is_dir() and not path.is_symlink(),"Invalid client directory")
        if kind=="desktop":
            wrapper=path/"package.json";st=regular_file(wrapper)
            demand(st.st_size<=MAX_MANIFEST,"Desktop wrapper metadata exceeds limit")
            metadata=parse(wrapper.read_bytes())
            demand(isinstance(metadata,dict) and metadata.get("version")==version,"Desktop wrapper version mismatch")
            regular_file(path/"main.cjs")
            path=path/"web"
        demand(path.is_dir() and not path.is_symlink(),"Invalid web directory")
        def walk_error(error):raise error
        for base,dirs,files in os.walk(path,followlinks=False,onerror=walk_error):
            for d in dirs:
                full=P(base)/d;demand(not full.is_symlink(),"Unexpected client symlink: "+str(full))
            for n in files:
                full=P(base)/n;st=regular_file(full);entries.add(full.relative_to(path).as_posix(),st.st_size,lambda f=full:f.open("rb"))
        yield entries
    elif kind=="apk":
        with zipfile.ZipFile(path) as z:
            seen=set()
            demand(len(z.infolist())<=100000,"Archive member count exceeds limit")
            for info in z.infolist():
                name=safe_archive_name(info.filename,kind)
                demand(name not in seen,"Duplicate archive member: "+name);seen.add(name)
                mode=(info.external_attr>>16)&0o170000
                if name=="assets/web":
                    demand(info.is_dir() and mode in (0,stat.S_IFDIR),"Invalid APK web root");continue
                if name.lower().startswith("assets/web/"):demand(name.startswith("assets/web/"),"Noncanonical APK web prefix")
                if not name.startswith("assets/web/"):continue
                if info.is_dir():
                    demand(mode in (0,stat.S_IFDIR),"Nonregular client directory: "+name);continue
                demand(mode in (0,stat.S_IFREG) and not info.flag_bits&1,"Nonregular/encrypted client entry: "+name)
                rel=name[len("assets/web/"):]
                if rel.endswith(".wasm"):demand(info.compress_type==zipfile.ZIP_STORED,"APK WASM must be stored uncompressed: "+rel)
                entries.add(rel,info.file_size,lambda i=info:z.open(i))
            yield entries
    else:
        with tarfile.open(path,"r:*") as t:
            seen=set()
            for info in t:
                name=safe_archive_name(info.name,kind)
                demand(len(seen)<100000,"Archive member count exceeds limit")
                demand(name not in seen,"Duplicate archive member: "+name);seen.add(name)
                if info.isdir():continue
                demand(info.isfile() and name,"Nonregular client archive member: "+name)
                entries.add(name,info.size,lambda i=info:t.extractfile(i))
            yield entries
def verify(path,kind,version,expected_manifest=None):
    demand(re.fullmatch(r"\d+\.\d+\.\d+",version),"Invalid expected version")
    if expected_manifest is not None:demand(re.fullmatch(r"[a-f0-9]{64}",expected_manifest),"Invalid expected manifest SHA256")
    with open_payload(P(path),kind,version) as payload:
        raw=payload.raw(MANIFEST,MAX_MANIFEST);digest=hashlib.sha256(raw).hexdigest()
        if expected_manifest is not None:demand(digest==expected_manifest,"Client manifest SHA256 mismatch")
        m=parse(raw)
        demand(isinstance(m,dict) and m.get("manifestVersion")==2 and m.get("version")==version and m.get("originalAssets") is False,"Invalid client manifest or version")
        records=m.get("entries")
        demand(isinstance(records,list) and len(records)<=MAX_ENTRIES and type(m.get("files")) is int and m["files"]==len(records),"Invalid client manifest count")
        expected={};seen=set();total=0
        for e in records:
            demand(isinstance(e,dict),"Invalid client manifest entry")
            name=e.get("path");size=e.get("bytes");h=e.get("sha256")
            demand(client_path(name) and name.lower() not in seen and type(size) is int and 0<=size<=MAX_FILE
                   and isinstance(h,str) and re.fullmatch(r"[a-f0-9]{64}",h),"Invalid client manifest entry")
            seen.add(name.lower());expected[name]=e;total+=size
        demand(total<=MAX_TOTAL and REQUIRED<=expected.keys(),"Missing required client files or invalid size")
        demand(set(payload.files)==set(expected)|{MANIFEST},"Client file inventory mismatch")
        for name,e in expected.items():
            demand(payload.files[name][0]==e["bytes"] and payload.hash(name)==e["sha256"],"Client file integrity mismatch: "+name)
        demand(m.get("sha256Wasm")==expected["framework/assets/libopenmpt/libopenmpt.wasm"]["sha256"],"Client WASM identity mismatch")
        demand(expected["index.html"]["sha256"]==expected["examples/classic/index.html"]["sha256"],"Client entry HTML mismatch")
        return {"status":"passed","kind":kind,"version":version,"files":len(expected),"bytes":total,"manifestSha256":digest,
                "identityBound":expected_manifest is not None,"scope":"Web payload inventory and SHA256 only; no signature, executable, runtime, or source authenticity verification"}
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("path",type=P);p.add_argument("--kind",choices=["stage","desktop","apk","static-tar"],required=True)
    p.add_argument("--expect-version",required=True);p.add_argument("--manifest-sha256")
    a=p.parse_args()
    try:report=verify(a.path,a.kind,a.expect_version,a.manifest_sha256);code=0
    except (OSError,ValueError,RuntimeError,TypeError,KeyError,zipfile.BadZipFile,tarfile.TarError) as e:
        report={"status":"failed","kind":a.kind,"error":str(e)};code=1
    print(json.dumps(report,indent=2));return code
if __name__=="__main__":raise SystemExit(main())
