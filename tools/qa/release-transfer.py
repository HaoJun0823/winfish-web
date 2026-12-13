#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Seal successful CI outputs and verify their transfer before release.

A receipt SHA passed through trusted job outputs binds the uploaded file
set to that job. It is not a digital signature or proof of execution.
Desktop scope includes the builder app.asar and embedded ASAR in Linux
TAR/macOS ZIP. EXE/AppImage/DMG remain exact outer-byte transfer only.
"""
import argparse, contextlib, importlib.util, json, os, pathlib, re, shutil, subprocess, sys, tempfile, zipfile, tarfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"scripts"))
from client_source import committed_sources,canonical,digest,require,verify_archive
spec=importlib.util.spec_from_file_location("stage_provenance",P(__file__).with_name("verify-stage-provenance.py"))
stage=importlib.util.module_from_spec(spec);spec.loader.exec_module(stage)
HEX=re.compile(r"[0-9a-f]{64}")
TARGETS=("verify","windows","android","linux-x64","linux-arm64","macos-x64","macos-arm64","web","portable")
DESKTOP=("windows","linux-x64","linux-arm64","macos-x64","macos-arm64")
SCOPES={t:"desktop-asar-and-package-transfer" for t in TARGETS}
SCOPES.update(verify="committed-source-archive-transfer",web="verified-static-web-transfer",portable="verified-portable-html-transfer",android="apk-web-payload-and-package-transfer")
MAX_RECEIPT=1024*1024
def valid_hash(h):
    return isinstance(h,str) and HEX.fullmatch(h) is not None
def filename_options(target,version):
    prefix=f"WinFish-Web-{version}"
    if target=="verify":return [{prefix+"-source.zip"}]
    if target=="web":return [{prefix+"-static-site.tar.gz"}]
    if target=="portable":return [{prefix+"-portable.html"}]
    if target=="android":return [{prefix+"-release.apk"},{prefix+"-debug.apk"}]
    if target=="windows":return [{prefix+"-x64-portable.exe"}]
    platform,arch=target.split("-")
    extensions=(".AppImage",".tar.gz") if platform=="linux" else (".dmg",".zip")
    return [{prefix+"-"+platform+"-"+arch+e for e in extensions}]
def receipt_name(target):return f"transfer-{target}.json"
def identity_fields(identity):
    return {k:identity[k] for k in ("gameVersion","winfish","poplib")}
def select_files(directory,target,version):
    directory=P(directory)
    require(directory.is_dir() and not directory.is_symlink(),"Invalid package output directory")
    options=filename_options(target,version)
    present={name for name in set().union(*options) if (directory/name).exists() or (directory/name).is_symlink()}
    require(present in options,"Missing or ambiguous expected "+target+" artifacts: "+", ".join(sorted(present)))
    return sorted(present)
@contextlib.contextmanager
def new_directory(out):
    out=P(out).absolute()
    require(not out.exists() and not out.is_symlink(),"Output directory already exists: "+str(out))
    out.parent.mkdir(parents=True,exist_ok=True)
    temp=P(tempfile.mkdtemp(prefix=".winfish-transfer-",dir=out.parent))
    try:
        yield temp
        require(not out.exists() and not out.is_symlink(),"Output directory appeared during verification")
        # Same filesystem rename; caller must not concurrently mutate the
        # destination or inputs. No overwrite of a preexisting release.
        os.rename(temp,out)
    finally:
        if temp.exists():shutil.rmtree(temp)
def copy_checked(src,dst,record):
    require(stage.artifact_record(src)==record,"Artifact changed before copy: "+src.name)
    with src.open("rb") as r,dst.open("xb") as f:shutil.copyfileobj(r,f,1024*1024)
    require(stage.artifact_record(dst)==record and stage.artifact_record(src)==record,"Artifact changed during copy: "+src.name)
def native_record_valid(obj):
    return isinstance(obj,dict) and type(obj.get("bytes")) is int and obj["bytes"]>0 and valid_hash(obj.get("sha256"))
def validate_native_evidence(name,evidence,asar):
    reader=evidence.get("reader");chain=evidence.get("containerChain")
    formats={"exe":("Nsis","7z"),"appimage":("AppImage-type2","SquashFS"),"dmg":("Dmg","HFS")}
    ext=name.rsplit(".",1)[-1].lower()
    require(ext in formats and native_record_valid(reader) and isinstance(chain,list) and len(chain)==2
            and all(isinstance(row,dict) and native_record_valid(row.get("record")) for row in chain)
            and tuple(row.get("format") for row in chain)==formats[ext]
            and chain[-1]["record"]==asar and chain[-1].get("member")==evidence.get("member")
            and isinstance(evidence.get("member"),str) and evidence["member"].endswith("/app.asar"),
            "Missing or invalid native container evidence")
    first=chain[0]
    if "independent7z" in first:
        x=first["independent7z"]
        require(ext=="exe" and isinstance(x,dict) and x.get("status")=="passed" and x.get("format")=="7z"
                and x.get("archive")==first["record"] and x.get("asar")==asar
                and x.get("member")==evidence["member"] and native_record_valid(x.get("library"))
                and isinstance(x.get("libarchiveVersion"),str) and bool(x["libarchiveVersion"])
                and type(x.get("entries")) is int and 0<x["entries"]<=100000
                and type(x.get("expandedBytes")) is int and asar["bytes"]<=x["expandedBytes"]<=2*1024*1024*1024,
                "Invalid independent nested 7z evidence")
    require((type(first.get("offset")) is int and first["offset"]>=64) if ext=="appimage"
            else isinstance(first.get("member"),str) and bool(first["member"]),"Invalid native container chain")
def proof_binding(proof,target,identity,files,artifacts,receipt_sha,*,require_native_containers=False):
    require(proof is not None and valid_hash(receipt_sha),"Trusted build receipt SHA256 is required")
    proof=P(proof)
    checked=stage.receipt_tool.verify(proof,identity["winfish"]["commit"],identity["poplib"]["commit"],receipt_sha,committed=(identity,files))
    if target=="portable":
        html=artifacts[0]
        require(checked["portable"]=={"bytes":html["bytes"],"sha256":html["sha256"]},"Portable artifact differs from clean build")
        return {"receiptSha256":receipt_sha,"sourceArchiveSha256":checked["source"]["sourceArchiveSha256"],
                "portable":checked["portable"],"postPackWebPayloadVerified":True}
    def report(filename,kind):
        raw=stage.receipt_tool.read_bounded(proof/filename,8*1024*1024)
        obj=stage.package_tool.parse(raw)
        require(obj.get("status")=="passed" and obj.get("kind")==kind and obj.get("version")==identity["gameVersion"]
                and obj.get("winfish")==identity["winfish"] and obj.get("poplib")==identity["poplib"]
                and obj.get("receiptSha256")==receipt_sha
                and obj.get("sourceArchiveSha256")==checked["source"]["sourceArchiveSha256"]
                and obj.get("externalManifestPinMatched") is True and valid_hash(obj.get("manifestSha256")),
                "Invalid or unrelated stage provenance report: "+filename)
        locked,_=stage.committed_lock(files)
        require(all(obj.get("vendor",{}).get(k)==v for k,v in locked.items()) and valid_hash(obj["vendor"].get("archiveSha256")),
                "Unrelated vendor identity: "+filename)
        return obj,digest(raw)
    before,before_hash=report("stage-provenance.json","stage")
    result={"receiptSha256":receipt_sha,"sourceArchiveSha256":checked["source"]["sourceArchiveSha256"],
            "stageReportSha256":before_hash,"manifestSha256":before["manifestSha256"],
            "vendor":before["vendor"],"postPackWebPayloadVerified":False}
    if target in ("web","android"):
        kind="static-tar" if target=="web" else "apk"
        name="static-provenance.json" if target=="web" else "apk-provenance.json"
        after,after_hash=report(name,kind)
        require(after["manifestSha256"]==before["manifestSha256"] and after["vendor"]==before["vendor"]
                and after.get("entries")==before.get("entries"),"Post-pack provenance differs from pre-pack")
        archive=next(a for a in artifacts if a["name"].endswith(".tar.gz" if target=="web" else ".apk"))
        require(after.get("artifact")=={"bytes":archive["bytes"],"sha256":archive["sha256"]},
                "Packaged artifact differs from provenance report")
        result.update(postPackReportSha256=after_hash,postPackWebPayloadVerified=True)
    if target in DESKTOP:
        raw=stage.receipt_tool.read_bounded(proof/"desktop-provenance.json",8*1024*1024)
        after=stage.package_tool.parse(raw)
        require(after.get("status")=="passed" and after.get("kind")=="desktop-asar"
                and after.get("target")==target and after.get("version")==identity["gameVersion"]
                and after.get("winfish")==identity["winfish"] and after.get("poplib")==identity["poplib"]
                and after.get("receiptSha256")==receipt_sha and after.get("stageReportSha256")==before_hash
                and after.get("sourceArchiveSha256")==checked["source"]["sourceArchiveSha256"]
                and after.get("manifestSha256")==before["manifestSha256"] and after.get("vendor")==before["vendor"],
                "Invalid or unrelated desktop post-pack report")
        asar=after.get("asar");wrapper=after.get("wrapper")
        require(isinstance(asar,dict) and type(asar.get("bytes")) is int and asar["bytes"]>0
                and valid_hash(asar.get("sha256")) and isinstance(wrapper,dict)
                and wrapper.get("mainSha256")==digest(files["winfish-web/packaging/windows/main.cjs"])
                and valid_hash(wrapper.get("packageSha256")) and wrapper.get("entry")=="main.cjs"
                and wrapper.get("version")==identity["gameVersion"]
                and after.get("webFiles")==len(before["entries"]) and after.get("applicationFiles")==len(before["entries"])+3,
                "Invalid desktop ASAR identity")
        reports=after.get("artifacts")
        require(isinstance(reports,list) and len(reports)==len(artifacts),"Invalid desktop artifact inventory")
        expected={a["name"]:{"bytes":a["bytes"],"sha256":a["sha256"]} for a in artifacts}
        seen=set();embedded=[];native_evidence={}
        for a in reports:
            name=a.get("name");require(name in expected and name not in seen and a.get("artifact")==expected[name],
                                      "Desktop package differs from post-pack report")
            seen.add(name)
            archive=name.endswith((".tar.gz",".zip"))
            verified=a.get("embeddedAsarVerified")
            require(type(verified) is bool and (verified or not archive) and
                    (isinstance(a.get("member"),str) and a["member"].endswith("/app.asar") if verified else a.get("member") is None),
                    "Invalid desktop embedded ASAR scope")
            if verified and not archive:
                validate_native_evidence(name,a,asar)
                native_evidence[name]={k:a[k] for k in ("reader","containerChain","member")}
            if verified:embedded.append(name)
        all_verified=len(embedded)==len(artifacts)
        require(after.get("allContainerAsarsVerified",False) is all_verified,"Inconsistent container coverage")
        require(not require_native_containers or all_verified,"Full native container verification required")
        result.update(desktopReportSha256=digest(raw),appAsar=asar,postPackAppAsarVerified=True,
                      embeddedAsarVerifiedArtifacts=sorted(embedded),allContainerAsarsVerified=all_verified,
                      nativeContainerEvidence=native_evidence,
                      postPackWebPayloadVerified=all_verified)
    return result
def seal(directory,out,target,identity,files,*,proof=None,receipt_sha=None,require_native_containers=False):
    require(target in TARGETS,"Unknown release target")
    require(not require_native_containers or target in DESKTOP,"Full native container option is desktop-only")
    directory=P(directory);version=identity["gameVersion"]
    names=select_files(directory,target,version)
    artifacts=[{"name":n,**stage.artifact_record(directory/n)} for n in names]
    require(all(a["bytes"]>0 for a in artifacts),"Empty release artifact")
    if target=="verify":
        source=stage.receipt_tool.read_bounded(directory/names[0],stage.receipt_tool.MAX_TOTAL+8*1024*1024)
        require(verify_archive(source,identity,files)["sourceArchiveSha256"]==artifacts[0]["sha256"],"Source archive changed during verification")
        evidence={"sourceArchiveSha256":artifacts[0]["sha256"]}
    else:evidence=proof_binding(proof,target,identity,files,artifacts,receipt_sha,require_native_containers=require_native_containers)
    receipt={"format":"winfish-release-transfer","version":1,"target":target,**identity_fields(identity),
             "scope":SCOPES[target],"artifacts":artifacts,"evidence":evidence}
    raw=canonical(receipt)
    with new_directory(out) as temp:
        for item in artifacts:copy_checked(directory/item["name"],temp/item["name"],{"bytes":item["bytes"],"sha256":item["sha256"]})
        (temp/receipt_name(target)).write_bytes(raw)
    return {"status":"passed","target":target,"receiptSha256":digest(raw),"scope":receipt["scope"],"artifacts":artifacts}
def successful_jobs(needs):
    require(isinstance(needs,dict) and set(needs)==set(TARGETS),"Unexpected release job set")
    expected={}
    for target in TARGETS:
        job=needs[target]
        require(isinstance(job,dict) and job.get("result") in ("success","failure","skipped","cancelled"),"Invalid job result: "+target)
        if job["result"]=="success":
            pin=job.get("outputs",{}).get("transfer_sha")
            require(valid_hash(pin),"Successful job missing pinned receipt: "+target)
            expected[target]=pin
    require(expected and "verify" in expected,"No successful verified source job")
    return expected
def inspect_transfer(directory,target,pin,identity):
    directory=P(directory)
    require(directory.is_dir() and not directory.is_symlink(),"Missing target transfer: "+target)
    name=receipt_name(target);raw=stage.receipt_tool.read_bounded(directory/name,MAX_RECEIPT)
    require(digest(raw)==pin,"Transfer receipt SHA256 mismatch: "+target)
    obj=stage.package_tool.parse(raw)
    require(isinstance(obj,dict) and obj.get("format")=="winfish-release-transfer" and obj.get("version")==1
            and obj.get("target")==target and obj.get("scope")==SCOPES[target]
            and all(obj.get(k)==v for k,v in identity_fields(identity).items()),"Transfer identity mismatch: "+target)
    items=obj.get("artifacts")
    require(isinstance(items,list) and 1<=len(items)<=2,"Invalid transfer inventory")
    found={}
    for item in items:
        require(isinstance(item,dict) and isinstance(item.get("name"),str) and item["name"] not in found
                and type(item.get("bytes")) is int and 0<item["bytes"]<=4*1024*1024*1024 and valid_hash(item.get("sha256")),
                "Invalid transfer record")
        found[item["name"]]=item
    require(set(found) in filename_options(target,identity["gameVersion"]),"Unexpected artifact names: "+target)
    require({p.name for p in directory.iterdir()}==set(found)|{name},"Transfer inventory mismatch: "+target)
    for item in found.values():
        require(stage.artifact_record(directory/item["name"])=={"bytes":item["bytes"],"sha256":item["sha256"]},
                "Transferred artifact SHA256 mismatch: "+item["name"])
    evidence=obj.get("evidence")
    require(isinstance(evidence,dict) and valid_hash(evidence.get("sourceArchiveSha256")),"Missing source evidence")
    if target=="verify":require(evidence["sourceArchiveSha256"]==items[0]["sha256"],"Source receipt mismatch")
    elif target=="portable":
        require(valid_hash(evidence.get("receiptSha256")) and evidence.get("postPackWebPayloadVerified") is True
                and evidence.get("portable")=={"bytes":items[0]["bytes"],"sha256":items[0]["sha256"]},
                "Invalid portable proof binding")
    else:
        require(all(valid_hash(evidence.get(k)) for k in ("receiptSha256","stageReportSha256","manifestSha256"))
                and type(evidence.get("postPackWebPayloadVerified")) is bool
                and (target in DESKTOP or evidence["postPackWebPayloadVerified"] is True),"Invalid provenance scope")
        if target in ("web","android"):require(valid_hash(evidence.get("postPackReportSha256")),"Missing post-pack report")
        if target in DESKTOP:
            asar=evidence.get("appAsar")
            require(evidence.get("postPackAppAsarVerified") is True and valid_hash(evidence.get("desktopReportSha256"))
                    and isinstance(asar,dict) and type(asar.get("bytes")) is int and asar["bytes"]>0
                    and valid_hash(asar.get("sha256")),"Missing or invalid desktop ASAR scope")
            embedded=evidence.get("embeddedAsarVerifiedArtifacts")
            mandatory={name for name in found if name.endswith((".tar.gz",".zip"))}
            require(isinstance(embedded,list) and all(isinstance(n,str) for n in embedded)
                    and embedded==sorted(set(embedded)) and mandatory<=set(embedded)<=set(found)
                    and evidence.get("allContainerAsarsVerified",False) is (len(embedded)==len(found))
                    and evidence["postPackWebPayloadVerified"] is (len(embedded)==len(found)),
                    "Missing or invalid desktop ASAR scope")
            details=evidence.get("nativeContainerEvidence",{})
            require(isinstance(details,dict) and set(details)==set(embedded)-mandatory,
                    "Missing native container evidence in transfer")
            for name,record in details.items():validate_native_evidence(name,record,asar)
    return obj,raw
def assemble(incoming,out,needs,identity,files,*,require_native_containers=False):
    incoming=P(incoming);expected=successful_jobs(needs)
    require(incoming.is_dir() and not incoming.is_symlink(),"Invalid incoming root")
    require({p.name for p in incoming.iterdir()}==set(expected),"Incoming job inventory mismatch")
    sealed={t:inspect_transfer(incoming/t,t,pin,identity) for t,pin in expected.items()}
    if require_native_containers:
        require(all(r["evidence"].get("allContainerAsarsVerified") is True for t,(r,_) in sealed.items() if t in DESKTOP),
                "Full native container verification required for release assembly")
    source,_=sealed["verify"]
    # Exact source ZIP verified again against trusted current checkout.
    source_item=source["artifacts"][0]
    raw=stage.receipt_tool.read_bounded(incoming/"verify"/source_item["name"],stage.receipt_tool.MAX_TOTAL+8*1024*1024)
    require(verify_archive(raw,identity,files)["sourceArchiveSha256"]==source_item["sha256"],"Transferred source differs from Git")
    names=set();all_items=[]
    with new_directory(out) as temp:
        for target,(receipt,raw) in sealed.items():
            for item in receipt["artifacts"]:
                name=item["name"]
                require(name.lower() not in names,"Release artifact collision: "+name);names.add(name.lower())
                copy_checked(incoming/target/name,temp/name,{"bytes":item["bytes"],"sha256":item["sha256"]})
                all_items.append({"target":target,**item})
            require(stage.receipt_tool.read_bounded(incoming/target/receipt_name(target),MAX_RECEIPT)==raw,"Receipt changed during assembly")
            (temp/receipt_name(target)).write_bytes(raw)
        index={"format":"winfish-release-index","version":1,**identity_fields(identity),
               "targets":[{"target":t,"receiptSha256":expected[t],"scope":sealed[t][0]["scope"]} for t in expected],
               "artifacts":sorted(all_items,key=lambda x:x["name"])}
        (temp/"release-index.json").write_bytes(canonical(index))
    return {"status":"passed","targets":list(expected),"artifacts":len(all_items),"indexSha256":digest(canonical(index)),
            "scope":"Exact file transfer from independently pinned job receipts; not release signatures or runtime acceptance"}
def main():
    p=argparse.ArgumentParser(description=__doc__)
    sub=p.add_subparsers(dest="command",required=True)
    s=sub.add_parser("seal");s.add_argument("directory",type=P);s.add_argument("--target",choices=TARGETS,required=True)
    s.add_argument("--proof",type=P);s.add_argument("--receipt-sha256");s.add_argument("--github-output",type=P)
    s.add_argument("--require-native-containers",action="store_true")
    a=sub.add_parser("assemble");a.add_argument("incoming",type=P)
    a.add_argument("--require-native-containers",action="store_true")
    for q in (s,a):
        q.add_argument("--out",type=P,required=True);q.add_argument("--expect-commit",required=True);q.add_argument("--expect-poplib",required=True)
    args=p.parse_args()
    try:
        identity,files=committed_sources(ROOT,args.expect_commit,args.expect_poplib)
        if args.command=="seal":
            result=seal(args.directory,args.out,args.target,identity,files,proof=args.proof,receipt_sha=args.receipt_sha256,require_native_containers=args.require_native_containers)
            if args.github_output:
                with args.github_output.open("a",encoding="utf-8") as f:f.write("transfer_sha="+result["receiptSha256"]+"\n")
        else:
            needs=stage.package_tool.parse(os.environ["WINFISH_RELEASE_NEEDS"].encode())
            result=assemble(args.incoming,args.out,needs,identity,files,require_native_containers=args.require_native_containers)
        code=0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,subprocess.CalledProcessError,zipfile.BadZipFile,tarfile.TarError) as e:
        result={"status":"failed","error":str(e)};code=1
    print(json.dumps(result,indent=2));return code
if __name__=="__main__":raise SystemExit(main())
