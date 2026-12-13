#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Check portable receipt + source ZIP + HTML against a trusted checkout.

An external receipt SHA binds the receipt bytes, not the truth of its
execution claim. Re-run verify-reproducible-build.py to check the build.
"""
import argparse,json,pathlib,re,subprocess,sys,zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"scripts"))
from client_source import committed_sources,verify_archive,digest,canonical,require,MAX_TOTAL

def read_bounded(path,limit):
    path=P(path)
    require(path.is_file() and not path.is_symlink() and path.stat().st_size<=limit,"Missing, linked or oversized evidence: "+str(path))
    return path.read_bytes()
def validate_entries(entries):
    from client_source import safe_name
    require(isinstance(entries,list) and 0<len(entries)<=20000,"Invalid output inventory")
    seen=set()
    for e in entries:
        require(isinstance(e,dict) and safe_name(e.get("path")) and e["path"].lower() not in seen
                and type(e.get("bytes")) is int and 0<=e["bytes"]<=MAX_TOTAL
                and isinstance(e.get("sha256"),str) and re.fullmatch(r"[a-f0-9]{64}",e["sha256"]),"Invalid output inventory entry")
        seen.add(e["path"].lower())
def verify(directory,expected_commit=None,expected_poplib=None,receipt_sha256=None,*,root=ROOT,committed=None):
    directory=P(directory)
    raw=read_bounded(directory/"receipt.json",8*1024*1024)
    pin=digest(raw)
    if receipt_sha256 is not None:require(pin==receipt_sha256,"Receipt SHA256 mismatch")
    report=json.loads(raw)
    require(isinstance(report,dict) and report.get("status")=="passed" and report.get("cleanBuilds")==2,"Incomplete or failed build receipt")
    identity,files=committed if committed is not None else committed_sources(root,expected_commit,expected_poplib)
    require(expected_commit is None or identity["winfish"]["commit"]==expected_commit,"WinFish commit mismatch")
    require(expected_poplib is None or identity["poplib"]["commit"]==expected_poplib,"PopLib commit mismatch")
    version=identity["gameVersion"];source_name=f"WinFish-Web-{version}-source.zip";portable_name=f"WinFish-Web-{version}-portable.html"
    require(report.get("sourceArchiveFilename")==source_name and report.get("portableFilename")==portable_name,"Receipt artifact name mismatch")
    archive=read_bounded(directory/source_name,MAX_TOTAL+8*1024*1024)
    expected=verify_archive(archive,identity,files)
    require(report.get("source")==expected,"Receipt source identity mismatch")
    output=report["outputs"]
    for key in ("winfishDist","poplibDist"):validate_entries(output[key])
    html=read_bounded(directory/portable_name,64*1024*1024)
    require(output.get("portable")=={"bytes":len(html),"sha256":digest(html)},"Portable artifact integrity mismatch")
    compiler=read_bounded(directory/"typescript-inventory.json",8*1024*1024)
    entries=json.loads(compiler);validate_entries(entries)
    tc=report["toolchain"]
    require(tc.get("typescriptInventorySha256")==digest(canonical(entries)) and tc.get("typescriptFiles")==len(entries),"Compiler inventory mismatch")
    for prefix in ("winfish-web/","winfish-web/poplib-web/"):
        require(tc.get("typescript")==json.loads(files[prefix+"package.json"])["devDependencies"]["typescript"],"Compiler version mismatch")
    return {"status":"passed","source":expected,"portable":output["portable"],"receiptSha256":pin,
            "receiptPinMatched":receipt_sha256 is not None,"scope":"Receipt consistency and exact committed source archive verification. No rebuild, signature or proof of native execution."}
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("directory",type=P)
    p.add_argument("--expect-commit");p.add_argument("--expect-poplib");p.add_argument("--receipt-sha256")
    a=p.parse_args()
    try:result=verify(a.directory,a.expect_commit,a.expect_poplib,a.receipt_sha256);code=0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,subprocess.CalledProcessError,zipfile.BadZipFile) as error:
        result={"status":"failed","error":str(error)};code=1
    print(json.dumps(result,indent=2));return code
if __name__=="__main__":raise SystemExit(main())
