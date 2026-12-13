#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Read-only strict ASAR and desktop archive provenance for WinFish.

Uses the documented Electron ASAR Pickle/JSON format. Does not invoke
Electron, mount images, execute installers, or extract untrusted paths.
Packed regular files only: this app has no native production modules.
"""
import argparse, hashlib, importlib.util, io, json, pathlib, re, stat, struct, subprocess, sys, tarfile, zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
def module(name):
    spec=importlib.util.spec_from_file_location(name.replace("-","_"),P(__file__).with_name(name+".py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
stage=module("verify-stage-provenance")
from client_source import committed_sources, digest, require, oid, canonical
from native_container import Reader, Blocked, verify_container
MAX_ASAR=128*1024*1024
MAX_HEADER=16*1024*1024
MAX_FILES=8195
DESKTOP=("windows","linux-x64","linux-arm64","macos-x64","macos-arm64")
HEX=re.compile(r"[0-9a-f]{64}")

def parse_asar(raw):
    """Accept a deliberately restricted packed-file subset, not all ASAR."""
    require(16<=len(raw)<=MAX_ASAR,"Invalid ASAR size")
    tag,header_size,payload_size,json_size=struct.unpack_from("<4I",raw)
    require(tag==4 and 8<=header_size<=MAX_HEADER and header_size%4==0
            and header_size==4+payload_size and payload_size==4+((json_size+3)//4)*4
            and 8+header_size<=len(raw),"Invalid ASAR Pickle header")
    end=16+json_size;base=8+header_size
    require(end<=base and not any(raw[end:base]),"Invalid ASAR header padding")
    tree=stage.package_tool.parse(raw[16:end])
    require(isinstance(tree,dict) and set(tree)=={"files"},"Invalid ASAR root")
    records={};seen=set();ranges=[];nodes=0
    def walk(files,prefix="",depth=0):
        nonlocal nodes
        require(isinstance(files,dict) and depth<=32,"Invalid ASAR directory")
        for name,node in files.items():
            nodes+=1
            require(nodes<=MAX_FILES*4,"ASAR node limit exceeded")
            path=prefix+name
            require(stage.package_tool.components(name) and "/" not in name and len(path)<=1024
                    and path.lower() not in seen,"Unsafe or colliding ASAR path: "+path)
            seen.add(path.lower())
            require(isinstance(node,dict) and "link" not in node and node.get("unpacked",False) is False,
                    "ASAR links or unpacked entries are not supported: "+path)
            if "files" in node:
                require(set(node)<={"files","unpacked"},"Invalid ASAR directory metadata")
                walk(node["files"],path+"/",depth+1);continue
            require(set(node)<={"size","offset","integrity","executable","unpacked"},"Unknown ASAR file metadata")
            size=node.get("size");offset=node.get("offset")
            require(type(size) is int and 0<=size<=stage.package_tool.MAX_FILE
                    and isinstance(offset,str) and re.fullmatch(r"0|[1-9][0-9]{0,12}",offset)
                    and type(node.get("executable",False)) is bool,"Invalid ASAR file range: "+path)
            start=base+int(offset)
            require(base<=start<=len(raw) and start+size<=len(raw),"ASAR range outside archive: "+path)
            require(len(records)<MAX_FILES,"ASAR file limit exceeded")
            # Bytes are read from the exact same bounded archive snapshot.
            data=memoryview(raw)[start:start+size];h=hashlib.sha256(data).hexdigest()
            if "integrity" in node:
                info=node["integrity"]
                require(isinstance(info,dict) and info.get("algorithm")=="SHA256" and info.get("hash")==h,
                        "ASAR integrity hash mismatch: "+path)
                block=info.get("blockSize");blocks=info.get("blocks")
                require(type(block) is int and 1<=block<=16*1024*1024 and isinstance(blocks,list),
                        "Invalid ASAR integrity blocks: "+path)
                expected=(size+block-1)//block
                # @electron/asar may record the hash of an empty block.
                require(len(blocks)==expected or size==0 and blocks==[digest(b"")],"ASAR block count mismatch: "+path)
                require(all(blocks[i]==hashlib.sha256(data[i*block:min(size,(i+1)*block)]).hexdigest()
                            for i in range(expected)),"ASAR block integrity mismatch: "+path)
            records[path]={"bytes":size,"sha256":h,"data":data}
            if size:ranges.append((start,start+size,path))
    walk(tree["files"])
    # This application is built by the packed regular-file builder.
    # Fail closed for aliased ranges, unused payload gaps and trailing data.
    cursor=base
    for start,end,path in sorted(ranges):
        require(start==cursor,"Overlapping or unaccounted ASAR data: "+path)
        cursor=end
    require(cursor==len(raw),"Unaccounted ASAR trailing data")
    return records

def check_wrapper(records,files):
    prefix="winfish-web/packaging/windows/"
    expected=stage.package_tool.parse(files[prefix+"package.json"])
    actual=stage.package_tool.parse(bytes(records["package.json"]["data"]))
    require(isinstance(actual,dict) and set(actual)<=set(expected),"Unexpected packaged wrapper metadata")
    # Builder may remove build-only metadata. Runtime entry, identity and
    # all retained values must still match the committed wrapper.
    removable={"build","devDependencies","scripts"}
    require(set(expected)-removable<=set(actual),"Missing packaged wrapper metadata")
    for key,value in actual.items():
        want=expected[key]
        require(value==want or (key=="author" and isinstance(want,str) and value=={"name":want}),
                "Packaged wrapper metadata mismatch: "+key)
    require(actual.get("main")=="main.cjs","Unexpected desktop runtime entry")
    main=files[prefix+"main.cjs"]
    require(records["main.cjs"]["sha256"]==digest(main) and records["main.cjs"]["bytes"]==len(main),
            "Packaged main.cjs differs from committed source")
    return {"mainSha256":digest(main),"packageSha256":records["package.json"]["sha256"],
            "entry":actual["main"],"version":actual["version"]}

def compare_asar(raw,expected,files,version,manifest_sha):
    records=parse_asar(raw)
    require(set(records)=={"main.cjs","package.json","web/bundle-info.json"}|{"web/"+p for p in expected},
            "ASAR application file inventory mismatch")
    wrapper=check_wrapper(records,files)
    manifest=bytes(records["web/bundle-info.json"]["data"])
    require(digest(manifest)==manifest_sha,"ASAR manifest SHA256 mismatch")
    m=stage.package_tool.parse(manifest)
    require(isinstance(m,dict) and m.get("manifestVersion")==2 and m.get("version")==version
            and m.get("originalAssets") is False and m.get("files")==len(expected),"Invalid ASAR Web manifest")
    entries=m.get("entries")
    require(isinstance(entries,list) and len(entries)==len(expected) and
            len({e["path"] for e in entries})==len(expected),"Invalid ASAR Web manifest entries")
    for e in entries:
        path=e["path"];require(path in expected,"Unexpected ASAR manifest path")
        want=expected[path];actual=records["web/"+path]
        require(e["bytes"]==want["bytes"] and e["sha256"]==want["sha256"]
                and actual["bytes"]==want["bytes"] and actual["sha256"]==want["sha256"],
                "ASAR Web origin mismatch: "+path)
    require(m.get("sha256Wasm")==expected["framework/assets/libopenmpt/libopenmpt.wasm"]["sha256"],
            "ASAR WASM identity mismatch")
    return {"asar":{"bytes":len(raw),"sha256":digest(raw)},"wrapper":wrapper,"webFiles":len(expected),
            "applicationFiles":len(records),"manifestSha256":manifest_sha}

def read_asar(path):
    path=P(path)
    require(not path.with_name(path.name+".unpacked").exists() and not path.with_name(path.name+".unpacked").is_symlink(),
            "External ASAR unpacked directory is not supported")
    return stage.receipt_tool.read_bounded(path,MAX_ASAR)

def embedded_asar(path,kind,expected):
    """Only read one regular ASAR member, not native files in the package."""
    path=P(path);outer=stage.artifact_record(path)
    with (zipfile.ZipFile(path) if kind=="zip" else tarfile.open(path,"r:*")) as archive:
        items=archive.infolist() if kind=="zip" else archive
        seen={};candidates=[];count=0
        for item in items:
            count+=1;require(count<=100000,"Desktop archive member limit exceeded")
            name=stage.package_tool.safe_archive_name(item.filename if kind=="zip" else item.name,"static-tar")
            require(len(name)<=4096 and not any(ord(c)<32 or ord(c)==127 for c in name),"Invalid desktop archive name")
            require(name.lower() not in seen,"Duplicate or colliding desktop archive path: "+name)
            # A macOS framework can legitimately include links elsewhere.
            mode=(item.external_attr>>16)&0o170000 if kind=="zip" else None
            directory=item.is_dir() and mode in (0,stat.S_IFDIR) if kind=="zip" else item.isdir()
            regular=(not directory and mode in (0,stat.S_IFREG) and not item.flag_bits&1) if kind=="zip" else item.isfile() and not item.issparse()
            seen[name.lower()]=(name,directory,regular)
            parts=name.split("/")
            require("app.asar.unpacked" not in [x.lower() for x in parts],"External unpacked ASAR content in package")
            if parts[-1].lower()=="app.asar":
                require(parts[-1]=="app.asar" and regular,"Nonregular embedded ASAR")
                if kind=="zip":
                    require(len(parts)>=4 and parts[-2:]==["Resources","app.asar"] and parts[-3]=="Contents" and parts[-4].endswith(".app"),
                            "Unexpected macOS ASAR location")
                else:require(parts[-2:]==["resources","app.asar"],"Unexpected Linux ASAR location")
                candidates.append((name,item))
        require(len(candidates)==1,"Expected exactly one embedded ASAR")
        name,item=candidates[0];parts=name.split("/")
        for i in range(1,len(parts)):
            ancestor="/".join(parts[:i]);entry=seen.get(ancestor.lower())
            require(entry is None or entry[0]==ancestor and entry[1],"Non-directory or aliased ASAR ancestor")
        size=item.file_size if kind=="zip" else item.size
        require(size==expected["bytes"] and size<=MAX_ASAR,"Embedded ASAR size mismatch")
        with (archive.open(item) if kind=="zip" else archive.extractfile(item)) as f:
            h=hashlib.sha256();n=0
            while chunk:=f.read(1024*1024):
                n+=len(chunk);require(n<=size,"Embedded ASAR size changed");h.update(chunk)
        require(n==size and h.hexdigest()==expected["sha256"],"Embedded ASAR SHA256 mismatch")
    require(stage.artifact_record(path)==outer,"Desktop package changed during verification")
    return {"artifact":outer,"member":name,"embeddedAsarVerified":True}

def verify(asar_path,output,target,proof,receipt_sha,manifest_sha,head,pop,*,tarball=None,npm_cache=None,root=ROOT,native_reader=None,nested_7z=None):
    require(target in DESKTOP,"Unsupported desktop target")
    require(nested_7z is None or target=="windows" and native_reader is not None,
            "Independent nested 7z check requires a Windows native reader")
    require(isinstance(receipt_sha,str) and HEX.fullmatch(receipt_sha) and isinstance(manifest_sha,str) and HEX.fullmatch(manifest_sha),
            "External build and manifest SHA256 pins required")
    require(all(isinstance(x,str) and re.fullmatch(r"[0-9a-f]{40}",x) for x in (head,pop)),"Full expected Git commits required")
    identity,files=committed_sources(root,head,pop)
    checked=stage.receipt_tool.verify(proof,head,pop,receipt_sha,committed=(identity,files))
    raw=stage.receipt_tool.read_bounded(P(proof)/"receipt.json",8*1024*1024)
    require(digest(raw)==receipt_sha,"Build receipt changed")
    expected=stage.source_projection(files,stage.package_tool.parse(raw)["outputs"])
    require((tarball is None)!=(npm_cache is None),"Choose exactly one vendor archive source")
    _,sri=stage.committed_lock(files)
    tarball=P(tarball) if tarball is not None else stage.cached_tarball(npm_cache,sri)
    if not tarball.exists():raise FileNotFoundError("Locked PixiJS tarball is unavailable")
    vendor,meta=stage.vendor_projection(files,tarball)
    for path,record in vendor.items():stage.add(expected,path,record)
    before=stage.receipt_tool.read_bounded(P(proof)/"stage-provenance.json",8*1024*1024)
    prior=stage.package_tool.parse(before)
    require(prior.get("status")=="passed" and prior.get("kind")=="stage" and prior.get("receiptSha256")==receipt_sha
            and prior.get("winfish")==identity["winfish"] and prior.get("poplib")==identity["poplib"]
            and prior.get("version")==identity["gameVersion"] and prior.get("manifestSha256")==manifest_sha
            and prior.get("sourceArchiveSha256")==checked["source"]["sourceArchiveSha256"]
            and prior.get("externalManifestPinMatched") is True and prior.get("vendor")==meta
            and prior.get("entries")==[{"path":p,**expected[p]} for p in sorted(expected)],
            "Desktop pre-pack proof differs from independent projection")
    data=read_asar(asar_path)
    result=compare_asar(data,expected,files,identity["gameVersion"],manifest_sha)
    transfer=module("release-transfer")
    artifacts=[]
    for name in transfer.select_files(output,target,identity["gameVersion"]):
        path=P(output)/name
        if name.endswith((".tar.gz",".zip")):
            rec=embedded_asar(path,"zip" if name.endswith(".zip") else "tar",result["asar"])
        elif native_reader is not None:rec=verify_container(path,result["asar"],native_reader,target,nested_7z=nested_7z)
        else:rec={"artifact":stage.artifact_record(path),"member":None,"embeddedAsarVerified":False}
        artifacts.append({"name":name,**rec})
    require(stage.artifact_record(asar_path)==result["asar"],"ASAR changed during verification")
    require(oid(root,"HEAD^{commit}")==head and oid(P(root)/"poplib-web","HEAD^{commit}")==pop,"Source checkout changed")
    return {"status":"passed","kind":"desktop-asar","target":target,"version":identity["gameVersion"],
            "winfish":identity["winfish"],"poplib":identity["poplib"],
            "sourceArchiveSha256":checked["source"]["sourceArchiveSha256"],"receiptSha256":receipt_sha,
            "stageReportSha256":digest(before),"vendor":meta,"artifacts":artifacts,**result,
            "allContainerAsarsVerified":all(a["embeddedAsarVerified"] for a in artifacts),
            "scope":"Packed app.asar source and Web verification; embedded ASAR only where explicitly verified. No executable, signature or runtime acceptance."}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("output",type=P);p.add_argument("--asar",type=P);p.add_argument("--target",choices=DESKTOP,required=True)
    p.add_argument("--proof",type=P,required=True);p.add_argument("--receipt-sha256",required=True);p.add_argument("--manifest-sha256",required=True)
    p.add_argument("--expect-commit",required=True);p.add_argument("--expect-poplib",required=True)
    g=p.add_mutually_exclusive_group(required=True);g.add_argument("--pixi-tarball",type=P);g.add_argument("--npm-cache",type=P)
    p.add_argument("--native-reader",type=P,help="Opt-in full 7-Zip reader for EXE/AppImage/DMG; never executes these artifacts")
    p.add_argument("--native-reader-sha256")
    p.add_argument("--nested-7z-library",type=P,help="Optional independent libarchive 7z decoder (Windows nested payload only)")
    p.add_argument("--nested-7z-library-sha256")
    a=p.parse_args()
    try:
        require((a.native_reader is None)==(a.native_reader_sha256 is None),"Supply reader path and trusted reader SHA256 together")
        reader=Reader(a.native_reader,a.native_reader_sha256) if a.native_reader is not None else None
        require((a.nested_7z_library is None)==(a.nested_7z_library_sha256 is None),"Supply libarchive path and trusted SHA256 together")
        nested=None
        if a.nested_7z_library is not None:
            require(a.target=="windows" and reader is not None,"Independent nested 7z check requires a Windows native reader")
            if not a.nested_7z_library.is_file():raise Blocked("Trusted libarchive library unavailable")
            nested=(a.nested_7z_library,a.nested_7z_library_sha256)
        asar_path=a.asar
        if asar_path is None:
            candidates=[f for f in a.output.rglob("app.asar") if f.is_file() or f.is_symlink()]
            require(len(candidates)==1,"Expected exactly one builder app.asar")
            asar_path=candidates[0]
        result=verify(asar_path,a.output,a.target,a.proof,a.receipt_sha256,a.manifest_sha256,a.expect_commit,a.expect_poplib,
                      tarball=a.pixi_tarball,npm_cache=a.npm_cache,native_reader=reader,nested_7z=nested);code=0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,RecursionError,subprocess.CalledProcessError,tarfile.TarError,zipfile.BadZipFile) as error:
        blocked=isinstance(error,Blocked) or isinstance(error,FileNotFoundError) and str(error).startswith("Locked PixiJS tarball is unavailable")
        result={"status":"blocked" if blocked else "failed","error":str(error)};code=2 if blocked else 1
    print(json.dumps(result,indent=2));return code
if __name__=="__main__":raise SystemExit(main())
