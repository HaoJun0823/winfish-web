#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Bind every staged web payload file to committed source, a pinned clean
build receipt, or the exact PixiJS npm tarball locked in committed JSON.

Read-only, offline. Does not run dependency code, verify signatures,
build APKs, prove the receipt's execution claim, or test real GPU/hosts.
"""
import argparse, base64, hashlib, hmac, importlib.util, io, json, pathlib, re, subprocess, sys, tarfile, zipfile

P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"scripts"))
from client_source import committed_sources, digest, require, safe_name, oid
def local_module(filename):
    spec=importlib.util.spec_from_file_location(filename.replace("-","_"),P(__file__).with_name(filename+".py"))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module
receipt_tool=local_module("verify-build-receipt")
package_tool=local_module("verify-client-package")
# Independent known transformation in stage-client.mjs. Changing the
# staging recipe requires explicitly updating this verification contract.
CSP="default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"
PREFIX="winfish-web/"
MAX_VENDOR_ARCHIVE=128*1024*1024
MAX_VENDOR_EXPANDED=512*1024*1024
MAX_VENDOR_MEMBERS=20000
HEX64=re.compile(r"[0-9a-f]{64}")
def file_record(raw,origin):
    return {"bytes":len(raw),"sha256":digest(raw),"origin":origin}
def add(out,path,record):
    require(package_tool.client_path(path),"Invalid projected stage path: "+path)
    require(path not in out,"Duplicate projected stage file: "+path)
    out[path]=record
def code_file(name):
    # Mirrors stage-client's extension and private-data filters; do not
    # include .d.ts (path.extname returns .ts in the staging script).
    return P(name).suffix.lower() in package_tool.EXTENSIONS and not re.match(
        r"^(QA-|.*-save\.json$|story-text\.json$|fish-bios\.json$)",name.rsplit("/",1)[-1],re.I)
def committed_lock(files):
    pkg=package_tool.parse(files[PREFIX+"package.json"])
    lock_raw=files[PREFIX+"package-lock.json"]
    lock=package_tool.parse(lock_raw)
    version=pkg["dependencies"]["pixi.js"]
    locked=lock["packages"]["node_modules/pixi.js"]
    require(isinstance(version,str) and re.fullmatch(r"\d+\.\d+\.\d+",version)
            and locked.get("version")==version
            and lock["packages"][""]["dependencies"]["pixi.js"]==version,
            "Committed PixiJS version pin mismatch")
    integrity=locked.get("integrity")
    require(isinstance(integrity,str) and re.fullmatch(r"sha512-[A-Za-z0-9+/]{86}==",integrity),
            "Expected a single canonical SHA512 npm integrity pin")
    raw=base64.b64decode(integrity.split("-",1)[1],validate=True)
    require(len(raw)==64 and base64.b64encode(raw).decode()==integrity.split("-",1)[1],"Invalid npm integrity pin")
    return {"name":"pixi.js","version":version,"integrity":integrity,"packageLockSha256":digest(lock_raw)},raw
def cached_tarball(cache,sha512):
    # npm cacache content addresses the original compressed tarball, not
    # a repacked node_modules directory. Always recheck raw SRI below.
    hx=sha512.hex()
    return P(cache)/"_cacache/content-v2/sha512"/hx[:2]/hx[2:4]/hx[4:]
def vendor_projection(files,tarball):
    meta,pin=committed_lock(files)
    raw=receipt_tool.read_bounded(tarball,MAX_VENDOR_ARCHIVE)
    require(hmac.compare_digest(hashlib.sha512(raw).digest(),pin),"PixiJS tarball integrity mismatch")
    expected={};seen=set();expanded=0;metadata=None
    # Iterate once through gzip; never extract package files or run scripts.
    with tarfile.open(fileobj=io.BytesIO(raw),mode="r|gz") as archive:
        for member in archive:
            name=member.name.rstrip("/")
            require(len(seen)<MAX_VENDOR_MEMBERS and safe_name(name) and
                    (name=="package" or name.startswith("package/")),"Unsafe npm archive member: "+name)
            require(name not in seen,"Duplicate npm archive member: "+name);seen.add(name)
            if member.isdir():
                require(member.size==0,"Invalid npm directory member");continue
            require(member.isfile() and not member.issparse() and name!="package","Nonregular npm archive member: "+name)
            expanded+=member.size
            require(0<=member.size<=MAX_VENDOR_EXPANDED and expanded<=MAX_VENDOR_EXPANDED,"Expanded npm archive exceeds limit")
            rel=name[len("package/"):]
            if rel=="package.json":
                require(member.size<=1024*1024,"npm metadata exceeds limit")
                value=archive.extractfile(member).read()
                require(len(value)==member.size,"Truncated npm metadata")
                metadata=package_tool.parse(value)
            elif rel=="LICENSE" or (rel.startswith("dist/") and P(rel).suffix.lower() in (".mjs",".js",".wasm")):
                # Include exactly what stage-client copies, including its
                # mandatory license. No trust in the installed package.
                value=archive.extractfile(member).read()
                require(len(value)==member.size,"Truncated npm payload")
                target="licenses/PixiJS-LICENSE.txt" if rel=="LICENSE" else "vendor/"+rel[len("dist/"):]
                add(expected,target,file_record(value,"locked-pixi-tarball"))
    require(isinstance(metadata,dict) and metadata.get("name")==meta["name"] and metadata.get("version")==meta["version"],
            "PixiJS tarball package identity mismatch")
    require({"vendor/pixi.mjs","licenses/PixiJS-LICENSE.txt"}<=expected.keys(),"Missing locked PixiJS deployment file")
    return expected,{**meta,"archiveBytes":len(raw),"archiveSha256":digest(raw),"deployedFiles":len(expected)}
def source_projection(files,outputs):
    expected={}
    for source,raw in files.items():
        rel=source[len(PREFIX):] if source.startswith(PREFIX) else ""
        if (rel.startswith("examples/classic/") or rel.startswith("examples/resources/")) and code_file(rel):
            add(expected,rel,file_record(raw,"committed-client-source"))
        elif rel.startswith("LICENSES/") and code_file(rel):
            add(expected,"licenses/"+rel,file_record(raw,"committed-license"))
        elif rel.startswith("poplib-web/LICENSES/") and code_file(rel):
            add(expected,"licenses/poplib-web-LICENSES/"+rel[len("poplib-web/LICENSES/"):],file_record(raw,"committed-license"))
    for source,target in [
        ("LICENSE","licenses/WinFish-LICENSE.txt"),
        ("poplib-web/LICENSE.popcap","licenses/PopCapFramework.txt"),
        ("poplib-web/LICENSE","licenses/PopLib-LICENSE.txt")]:
        add(expected,target,file_record(files[PREFIX+source],"committed-license"))
    html=files[PREFIX+"examples/classic/index.html"]
    require(html.count(b"<head>")==1,"Cannot reproduce staged HTML transformation")
    html=html.replace(b"<head>",('<head>\n<meta http-equiv="Content-Security-Policy" content="'+CSP+'">').encode(),1)
    expected["examples/classic/index.html"]=file_record(html,"committed-html-with-csp")
    add(expected,"index.html",file_record(html,"committed-html-with-csp"))
    for key,prefix in [("winfishDist","dist/"),("poplibDist","framework/")]:
        entries=outputs[key];receipt_tool.validate_entries(entries)
        for entry in entries:
            if code_file(entry["path"]):
                add(expected,prefix+entry["path"],{"bytes":entry["bytes"],"sha256":entry["sha256"],"origin":"pinned-build-receipt:"+key})
    return expected
def compare_projection(payload,expected,*,only_source=False):
    actual=set(payload.files)-{package_tool.MANIFEST}
    if only_source:
        # This helper is used for a clearly labelled partial QA test only.
        # The public CLI always checks the full locked vendor projection.
        actual={k for k in actual if not k.startswith("vendor/") and k!="licenses/PixiJS-LICENSE.txt"}
    missing=sorted(expected.keys()-actual);extra=sorted(actual-expected.keys())
    require(not missing and not extra,"Stage origin inventory mismatch: missing="+", ".join(missing[:8])+"; extra="+", ".join(extra[:8]))
    for path,entry in expected.items():
        require(payload.files[path][0]==entry["bytes"] and payload.hash(path)==entry["sha256"],
                "Stage origin content mismatch: "+path)
def artifact_record(path):
    path=P(path)
    st=package_tool.regular_file(path)
    require(st.st_size<=4*1024*1024*1024,"Package exceeds artifact limit")
    h=hashlib.sha256();size=0
    with path.open("rb") as f:
        while chunk:=f.read(1024*1024):
            size+=len(chunk);require(size<=st.st_size,"Package changed while hashing");h.update(chunk)
    require(size==st.st_size,"Package changed while hashing")
    return {"bytes":size,"sha256":h.hexdigest()}

def verify(path,kind,proof,receipt_sha,expected_commit,expected_poplib,*,tarball=None,npm_cache=None,manifest_sha=None,root=ROOT):
    require(isinstance(receipt_sha,str) and HEX64.fullmatch(receipt_sha),"An externally supplied receipt SHA256 is required")
    for commit in (expected_commit,expected_poplib):
        require(isinstance(commit,str) and re.fullmatch(r"[0-9a-f]{40}",commit),"Full expected Git commits are required")
    require((tarball is None)!=(npm_cache is None),"Choose exactly one PixiJS tarball or npm cache")
    identity,files=committed_sources(root,expected_commit,expected_poplib)
    proof_report=receipt_tool.verify(proof,expected_commit,expected_poplib,receipt_sha,root=root,committed=(identity,files))
    raw=receipt_tool.read_bounded(P(proof)/"receipt.json",8*1024*1024)
    require(digest(raw)==receipt_sha,"Receipt changed after verification")
    outputs=package_tool.parse(raw)["outputs"]
    expected=source_projection(files,outputs)
    _,sri=committed_lock(files)
    tarball=P(tarball) if tarball is not None else cached_tarball(npm_cache,sri)
    if not tarball.exists():
        # Distinguish missing vendor input from a supplied invalid package.
        raise FileNotFoundError("Locked PixiJS tarball is unavailable: "+str(tarball))
    vendor,meta=vendor_projection(files,tarball)
    for target,entry in vendor.items():add(expected,target,entry)
    version=identity["gameVersion"]
    artifact=artifact_record(path) if kind in ("apk","static-tar") else None
    checked=package_tool.verify(path,kind,version,manifest_sha)
    with package_tool.open_payload(P(path),kind,version) as payload:
        manifest=payload.raw(package_tool.MANIFEST,package_tool.MAX_MANIFEST)
        require(digest(manifest)==checked["manifestSha256"],"Manifest changed after package verification")
        compare_projection(payload,expected)
        records=package_tool.parse(manifest)["entries"]
        require(len(records)==len(expected) and all(
            e["path"] in expected and e["bytes"]==expected[e["path"]]["bytes"] and e["sha256"]==expected[e["path"]]["sha256"]
            for e in records),"Stage manifest differs from independent projection")
    require(oid(root,"HEAD^{commit}")==expected_commit and oid(P(root)/"poplib-web","HEAD^{commit}")==expected_poplib,
            "Source checkout changed during verification")
    if artifact is not None:
        require(artifact_record(path)==artifact,"Package changed during provenance verification")
    counts={}
    for entry in expected.values():
        origin=entry["origin"];counts[origin]=counts.get(origin,0)+1
    return {"status":"passed","kind":kind,"version":version,
            "winfish":identity["winfish"],"poplib":identity["poplib"],
            "sourceArchiveSha256":proof_report["source"]["sourceArchiveSha256"],"receiptSha256":receipt_sha,
            "manifestSha256":checked["manifestSha256"],"externalManifestPinMatched":manifest_sha is not None,
            "artifact":artifact,"vendor":meta,"files":len(expected),"bytes":sum(e["bytes"] for e in expected.values()),"origins":counts,
            "entries":[{"path":name,**expected[name]} for name in sorted(expected)],
            "scope":"Exact web payload projection from trusted Git objects, externally pinned build receipt and locked npm tarball. No signed attestation, host executable or runtime verification."}
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("path",type=P);p.add_argument("--kind",choices=["stage","static-tar","apk","desktop"],required=True)
    p.add_argument("--proof",type=P,required=True);p.add_argument("--receipt-sha256",required=True)
    p.add_argument("--expect-commit",required=True);p.add_argument("--expect-poplib",required=True)
    p.add_argument("--manifest-sha256")
    group=p.add_mutually_exclusive_group(required=True)
    group.add_argument("--pixi-tarball",type=P);group.add_argument("--npm-cache",type=P)
    a=p.parse_args()
    try:
        result=verify(a.path,a.kind,a.proof,a.receipt_sha256,a.expect_commit,a.expect_poplib,
                      tarball=a.pixi_tarball,npm_cache=a.npm_cache,manifest_sha=a.manifest_sha256);code=0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,subprocess.CalledProcessError,tarfile.TarError,zipfile.BadZipFile) as error:
        result={"status":"blocked" if isinstance(error,FileNotFoundError) and str(error).startswith("Locked PixiJS tarball is unavailable") else "failed","error":str(error)}
        code=2 if result["status"]=="blocked" else 1
    print(json.dumps(result,indent=2));return code
if __name__=="__main__":raise SystemExit(main())
