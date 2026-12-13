#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Rebuild portable WinFish twice from committed sources with pinned tsc.

Requires a trusted, already installed TypeScript package and Node.
This verifies the portable CPU client and compiler output only, not
PixiJS, native packaging, a signed attestation or cross-OS reproducibility.
"""
import argparse, hashlib, json, os, pathlib, re, shutil, subprocess, sys, tempfile, zipfile, zlib
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"scripts"))
from client_source import committed_sources,archive_bytes,verify_archive,canonical,digest,require,write_new_or_identical

def inventory(path):
    path=P(path);require(path.is_dir() and not path.is_symlink(),"Missing or invalid build directory: "+str(path))
    entries=[]
    for f in sorted(path.rglob("*")):
        require(not f.is_symlink(),"Unexpected build symlink: "+str(f))
        if f.is_dir():continue
        require(f.is_file(),"Unexpected build entry: "+str(f))
        raw=f.read_bytes()
        entries.append({"path":f.relative_to(path).as_posix(),"bytes":len(raw),"sha256":digest(raw)})
    require(entries,"Empty build directory: "+str(path))
    return entries

def assert_same(label,left,right):
    l={x["path"]:(x["bytes"],x["sha256"]) for x in left}
    r={x["path"]:(x["bytes"],x["sha256"]) for x in right}
    diff=sorted(k for k in l.keys()|r.keys() if l.get(k)!=r.get(k))
    require(not diff,label+" mismatch: "+", ".join(diff[:12]))

def toolchain(files,compiler):
    compiler=P(compiler).resolve()
    require((compiler/"lib/tsc.js").is_file(),"TypeScript package is unavailable")
    package=json.loads((compiler/"package.json").read_bytes())
    version=package.get("version")
    require(package.get("name")=="typescript" and isinstance(version,str),"Invalid TypeScript package")
    for prefix in ["winfish-web/","winfish-web/poplib-web/"]:
        meta=json.loads(files[prefix+"package.json"])
        lock=json.loads(files[prefix+"package-lock.json"])
        require(meta["devDependencies"]["typescript"]==version and lock["packages"]["node_modules/typescript"]["version"]==version,
                "TypeScript does not match committed dependency pin: "+prefix)
    return compiler,version,inventory(compiler)

def run(args,cwd,log,env):
    r=subprocess.run(args,cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=180,env=env)
    log.write_text(r.stdout,encoding="utf-8")
    require(r.returncode==0,"Build command failed: "+log.name)

def build(work,files,identity,compiler,compiler_files,env,logs,node):
    # All code/asset inputs originate in the committed Git blobs.
    for name,raw in files.items():
        path=work/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(raw)
    repo=work/"winfish-web";sub=repo/"poplib-web"
    installed=repo/"node_modules/typescript"
    shutil.copytree(compiler,installed)
    assert_same("Copied TypeScript package",compiler_files,inventory(installed))
    tsc=[node,str(installed/"lib/tsc.js")]
    run(tsc+["--version"],repo,logs/"tsc-version.log",env)
    require((logs/"tsc-version.log").read_text().strip()=="Version "+json.loads((installed/"package.json").read_bytes())["version"],"TypeScript executable version mismatch")
    run(tsc+["-p","tsconfig.json"],sub,logs/"poplib-tsc.log",env)
    run([node,"scripts/copy-assets.mjs"],sub,logs/"poplib-assets.log",env)
    # Only the public package description and freshly emitted dist are
    # exposed to the game compiler. No stale installed framework build.
    dep=repo/"node_modules/poplib-web";dep.mkdir()
    shutil.copyfile(sub/"package.json",dep/"package.json")
    shutil.copytree(sub/"dist",dep/"dist")
    run([node,"scripts/build-locales.mjs"],repo,logs/"locales.log",env)
    for name in ("catalogs.generated.ts","build-info.generated.ts"):
        relative="src/i18n/"+name
        require((repo/relative).read_bytes()==files["winfish-web/"+relative],"Committed generated source differs from regeneration: "+relative)
    run(tsc+["-p","tsconfig.json"],repo,logs/"winfish-tsc.log",env)
    portable=work/"portable.html"
    run([node,"scripts/build-portable-html.mjs",str(portable)],repo,logs/"portable.log",env)
    raw=portable.read_bytes()
    return {"winfishDist":inventory(repo/"dist"),"poplibDist":inventory(sub/"dist"),"portable":{"bytes":len(raw),"sha256":digest(raw)}},raw

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out",required=True,type=P);p.add_argument("--typescript",type=P,default=ROOT/"node_modules/typescript")
    p.add_argument("--expect-commit");p.add_argument("--expect-poplib")
    p.add_argument("--compare-existing",type=P,help="Also compare both local dist trees and this existing portable HTML against the clean rebuild")
    a=p.parse_args()
    # Never mix stale results with a failed run.
    a.out.mkdir(parents=True,exist_ok=False)
    report={"status":"failed","scope":"Two clean builds of committed source blobs, pinned installed TypeScript, portable CPU output only; not a signed attestation, real Pixi/native package or cross-platform reproducibility"}
    try:
        identity,files=committed_sources(ROOT,a.expect_commit,a.expect_poplib)
        compiler,tsversion,compiler_files=toolchain(files,a.typescript)
        node=shutil.which("node");require(node is not None,"Node is unavailable")
        # Isolate common environment overrides without contacting npm.
        env={**os.environ,"TZ":"UTC","LANG":"C","LC_ALL":"C"}
        for key in ("NODE_OPTIONS","NODE_PATH","TS_NODE_PROJECT","TS_NODE_COMPILER_OPTIONS"):
            env.pop(key,None)
        version=subprocess.check_output([node,"--version"],text=True,env=env).strip()
        raw_source=archive_bytes(identity,files)
        source=verify_archive(raw_source,identity,files)
        report.update(source=source,toolchain={"node":version,"nodeExecutableSha256":digest(P(node).resolve().read_bytes()),
            "typescript":tsversion,"typescriptInventorySha256":digest(canonical(compiler_files)),
            "typescriptFiles":len(compiler_files),"python":sys.version.split()[0],"zlib":zlib.ZLIB_RUNTIME_VERSION})
        results=[];raws=[]
        with tempfile.TemporaryDirectory(prefix="winfish-clean-builds-") as tmp:
            for i in (1,2):
                work=P(tmp)/f"build-{i}";work.mkdir()
                logs=a.out/f"build-{i}";logs.mkdir()
                result,raw=build(work,files,identity,compiler,compiler_files,env,logs,node)
                results.append(result);raws.append(raw)
        for name in ("winfishDist","poplibDist"):
            assert_same(name,results[0][name],results[1][name])
        require(raws[0]==raws[1],"Portable HTML differs between clean builds")
        if a.compare_existing:
            assert_same("Existing WinFish dist",results[0]["winfishDist"],inventory(ROOT/"dist"))
            assert_same("Existing PopLib dist",results[0]["poplibDist"],inventory(ROOT/"poplib-web/dist"))
            require(a.compare_existing.read_bytes()==raws[0],"Existing portable HTML differs from clean rebuild")
        # Check that the selected commit did not change during verification.
        from client_source import oid
        require(oid(ROOT,"HEAD^{commit}")==identity["winfish"]["commit"] and oid(ROOT/"poplib-web","HEAD^{commit}")==identity["poplib"]["commit"],
                "Source checkout changed during build")
        report.update(status="passed",cleanBuilds=2,existingCompared=a.compare_existing is not None,
                      outputs=results[0],sourceArchiveFilename=f"WinFish-Web-{identity['gameVersion']}-source.zip",
                      portableFilename=f"WinFish-Web-{identity['gameVersion']}-portable.html")
        write_new_or_identical(a.out/report["sourceArchiveFilename"],raw_source)
        write_new_or_identical(a.out/report["portableFilename"],raws[0])
        write_new_or_identical(a.out/"typescript-inventory.json",canonical(compiler_files))
    except (OSError,ValueError,KeyError,subprocess.CalledProcessError,subprocess.TimeoutExpired,zipfile.BadZipFile) as e:
        report.update(status="failed",error=str(e))
    (a.out/"receipt.json").write_bytes(canonical(report))
    print(json.dumps({k:v for k,v in report.items() if k!="outputs"},indent=2))
    return 0 if report["status"]=="passed" else 1
if __name__=="__main__":raise SystemExit(main())
