# SPDX-License-Identifier: AGPL-3.0-only
"""Deterministic source bundle from the two committed Git trees.

The manifest is a claim about Git objects, not a signature. Exact
verification against a trusted local repository or external digest is
required to bind the archive to an expected commit.
"""
import hashlib, io, json, pathlib, re, stat, subprocess, tempfile, zipfile

P=pathlib.Path
IDENTITY="source-identity.json"
MAX_FILES=20000
MAX_FILE=128*1024*1024
MAX_TOTAL=512*1024*1024
FIXED_TIME=(1980,1,1,0,0,0)
def require(ok,message):
    if not ok:raise ValueError(message)
def git(repo,*args):
    return subprocess.check_output(["git","--no-replace-objects",*args],cwd=repo)
def oid(repo,ref):
    return git(repo,"rev-parse","--verify",ref).decode("ascii").strip()
def digest(raw):
    return hashlib.sha256(raw).hexdigest()
def canonical(data):
    return (json.dumps(data,ensure_ascii=False,sort_keys=True,indent=2)+"\n").encode("utf-8")
def safe_name(name):
    return isinstance(name,str) and 0<len(name)<=1024 and "\\" not in name and all(
        x and x not in (".","..") and len(x)<=255 and not x.endswith((" ","."))
        and not any(ord(c)<32 or c==127 or c in ':*?"<>|' for c in x)
        and not re.match(r"^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)",x,re.I)
        and x.lower()!=".git" for x in name.split("/"))
def tree_entries(repo,commit):
    records=[]
    for line in git(repo,"ls-tree","-r","-z",commit).split(b"\0"):
        if not line:continue
        header,name=line.split(b"\t",1)
        mode,kind,blob=header.decode("ascii").split()
        path=name.decode("utf-8")
        require(safe_name(path),"Unsafe source path: "+path)
        records.append((mode,kind,blob,path))
    return records
def committed_sources(root,expected_commit=None,expected_poplib=None):
    root=P(root).resolve();sub=root/"poplib-web"
    require((sub/".git").exists(),"PopLib checkout is not initialized")
    require(P(git(root,"rev-parse","--show-toplevel").decode("utf-8").strip()).resolve()==root
            and P(git(sub,"rev-parse","--show-toplevel").decode("utf-8").strip()).resolve()==sub.resolve(),
            "Unexpected Git checkout root")
    head=oid(root,"HEAD^{commit}");pop=oid(sub,"HEAD^{commit}")
    if expected_commit is not None:require(head==expected_commit,"WinFish commit mismatch")
    if expected_poplib is not None:require(pop==expected_poplib,"PopLib commit mismatch")
    require(git(root,"rev-parse","--show-object-format").strip()==b"sha1" and git(sub,"rev-parse","--show-object-format").strip()==b"sha1","Unsupported Git object format")
    top=tree_entries(root,head);nested=tree_entries(sub,pop)
    links=[(blob,path) for mode,kind,blob,path in top if kind=="commit"]
    require(links==[(pop,"poplib-web")],"PopLib checkout does not match the committed gitlink")
    require(not any(kind=="commit" for _,kind,_,_ in nested),"Unexpected nested gitlink")
    files={};entries=[];seen=set();total=0
    for repo,commit,prefix,records in [(root,head,"winfish-web/",top),(sub,pop,"winfish-web/poplib-web/",nested)]:
        # Read all committed regular blobs, not git archive's export-ignore
        # or export-subst filtered view. The batch protocol is length framed.
        blobs=[r for r in records if r[1]!="commit"]
        with tempfile.TemporaryFile() as requests:
            requests.write(b"".join((r[2]+"\n").encode("ascii") for r in blobs));requests.seek(0)
            with subprocess.Popen(["git","--no-replace-objects","cat-file","--batch"],cwd=repo,stdin=requests,stdout=subprocess.PIPE) as proc:
                try:
                    for mode,kind,blob,path in blobs:
                        require(kind=="blob" and mode in ("100644","100755"),"Unsupported source entry: "+path)
                        name=prefix+path;require(name.lower() not in seen,"Source path collision: "+name);seen.add(name.lower())
                        header=proc.stdout.readline().decode("ascii").split()
                        require(len(header)==3 and header[0]==blob and header[1]=="blob","Missing Git blob: "+path)
                        size=int(header[2]);total+=size
                        require(0<=size<=MAX_FILE and total<=MAX_TOTAL and len(files)<MAX_FILES,"Source archive exceeds limit")
                        raw=proc.stdout.read(size)
                        require(len(raw)==size and proc.stdout.read(1)==b"\n","Truncated Git object")
                        require(hashlib.sha1(b"blob "+str(size).encode()+b"\0"+raw).hexdigest()==blob,"Git blob digest mismatch")
                        files[name]=raw;entries.append({"path":name,"mode":mode,"gitBlob":blob,"bytes":size,"sha256":digest(raw)})
                    require(proc.wait()==0,"Git object reader failed")
                except BaseException:
                    proc.kill();proc.wait();raise
    version=json.loads(files["winfish-web/package.json"])["version"]
    require(isinstance(version,str) and re.fullmatch(r"\d+\.\d+\.\d+",version),"Invalid committed version")
    identity={"format":"winfish-web-source-identity","version":1,"gameVersion":version,
        "winfish":{"commit":head,"tree":oid(root,head+"^{tree}")},
        "poplib":{"commit":pop,"tree":oid(sub,pop+"^{tree}")},
        "entries":sorted(entries,key=lambda e:e["path"])}
    return identity,files
def archive_bytes(identity,files):
    modes={e["path"]:e["mode"] for e in identity["entries"]}
    out=io.BytesIO()
    with zipfile.ZipFile(out,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for name,raw in sorted({**files,IDENTITY:canonical(identity)}.items()):
            info=zipfile.ZipInfo(name,FIXED_TIME);info.create_system=3
            info.external_attr=(stat.S_IFREG| (0o755 if modes.get(name)=="100755" else 0o644))<<16
            info.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(info,raw,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    return out.getvalue()
def verify_archive(raw,identity,files):
    """Exact comparison against Git-derived expected data, not only the
    untrusted archive's embedded self-description. Never extract."""
    expected={**files,IDENTITY:canonical(identity)}
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        entries=z.infolist();names=[e.filename for e in entries]
        require(len(names)==len(set(names)) and set(names)==set(expected),"Source archive inventory mismatch")
        modes={e["path"]:e["mode"] for e in identity["entries"]}
        for e in entries:
            mode=0o755 if modes.get(e.filename)=="100755" else 0o644
            require(e.create_system==3 and (e.external_attr>>16)==stat.S_IFREG|mode and not e.flag_bits&1,"Invalid source archive entry: "+e.filename)
            require(e.file_size==len(expected[e.filename]) and z.read(e)==expected[e.filename],"Source archive content mismatch: "+e.filename)
    return {"gameVersion":identity["gameVersion"],"winfish":identity["winfish"],"poplib":identity["poplib"],
            "sourceFiles":len(files),"sourceArchiveSha256":digest(raw)}
def write_new_or_identical(path,raw):
    # Publish through a sibling temporary file. A different existing
    # artifact is not silently overwritten by another source identity.
    path=P(path)
    if path.exists() or path.is_symlink():
        require(path.is_file() and not path.is_symlink() and path.read_bytes()==raw,"Different output already exists: "+str(path))
        return
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent,prefix=".winfish-source-",delete=False) as f:
        temp=P(f.name);f.write(raw)
    try:
        # Exclusive creation avoids an overwrite race. Hard links are
        # available on the normal CI filesystems; fail closed otherwise.
        import os
        os.link(temp,path)
    finally:temp.unlink(missing_ok=True)
