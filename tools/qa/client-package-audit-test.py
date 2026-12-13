#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Offline package-integrity tests with real compiled WinFish/PopLib
outputs and an explicitly synthetic Pixi placeholder. No actual APK or
Electron executable is generated or run. Requires built dist trees."""
import argparse,hashlib,io,json,pathlib,shutil,subprocess,sys,tarfile,tempfile,warnings,zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
TARGETS=["packaging/windows/web","packaging/android/app/src/main/assets/web","release/static-site"]
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--out",type=P,required=True)
    a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
    version=json.loads((ROOT/"package.json").read_text())["version"]
    cases=[]
    with tempfile.TemporaryDirectory(prefix="winfish-package-fixture-") as tmp:
        temp=P(tmp);repo=temp/"repo";repo.mkdir()
        for name in ["dist","examples/classic","examples/resources","LICENSES","poplib-web/dist","poplib-web/LICENSES"]:
            shutil.copytree(ROOT/name,repo/name)
        for name in ["package.json","LICENSE","poplib-web/LICENSE","poplib-web/LICENSE.popcap"]:
            path=repo/name;path.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/name,path)
        vendor=repo/"node_modules/pixi.js";(vendor/"dist").mkdir(parents=True)
        (vendor/"dist/pixi.mjs").write_text("// SYNTHETIC QA PLACEHOLDER - NOT PIXIJS, NOT RUNNABLE\nexport {};\n")
        (vendor/"LICENSE").write_text("Synthetic test input only. Not a PixiJS license or distribution.\n")
        # Use the actual staging implementation, not a reimplementation.
        js="import {stageClient} from "+json.dumps((ROOT/"scripts/stage-client.mjs").as_uri())+";\n"
        for target in TARGETS:js+="await stageClient("+json.dumps(str(repo))+","+json.dumps(str(repo/target))+");\n"
        r=subprocess.run(["node","--input-type=module","-e",js],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=90)
        (a.out/"staging.log").write_text(r.stdout)
        if r.returncode:raise RuntimeError("Fixture staging failed")
        stage=repo/TARGETS[0];manifest=(stage/"bundle-info.json").read_bytes()
        assert all((repo/x/"bundle-info.json").read_bytes()==manifest for x in TARGETS)
        pin=hashlib.sha256(manifest).hexdigest()
        (a.out/"fixture-manifest.json").write_bytes(manifest)
        files={f.relative_to(stage).as_posix():f.read_bytes() for f in stage.rglob("*") if f.is_file()}
        def check(name,path,kind,expected=None,reason=None,version_override=None):
            args=[sys.executable,"-S",str(ROOT/"tools/qa/verify-client-package.py"),str(path),"--kind",kind,
                  "--expect-version",version_override or version]
            if expected is not None:args.extend(["--manifest-sha256",expected])
            r=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=90)
            try:result=json.loads(r.stdout)
            except ValueError:result={"error":r.stdout}
            passed=(r.returncode==0 and result.get("status")=="passed") if reason is None else (
                r.returncode==1 and result.get("status")=="failed" and reason in result.get("error",""))
            case={"case":name,"passed":passed,"expectedFailure":reason is not None,"exit":r.returncode,"result":result}
            cases.append(case);print(name,"PASS" if passed else "FAIL",flush=True)
        def tar(path,contents,extra=None):
            with tarfile.open(path,"w:gz",compresslevel=1) as f:
                for name,raw in contents.items():
                    info=tarfile.TarInfo("./"+name);info.size=len(raw);f.addfile(info,io.BytesIO(raw))
                if extra:extra(f)
        def apk(path,contents,compressed_wasm=False,duplicate=False):
            with zipfile.ZipFile(path,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=1) as z:
                z.writestr("assets/web/","")
                for name,raw in contents.items():
                    compress=zipfile.ZIP_STORED if name.endswith(".wasm") and not compressed_wasm else zipfile.ZIP_DEFLATED
                    z.writestr("assets/web/"+name,raw,compress_type=compress)
                if duplicate:
                    with warnings.catch_warnings():
                        warnings.simplefilter("ignore");z.writestr("assets/web/dist/index.js",contents["dist/index.js"])
        for i,target in enumerate(TARGETS):check("stage-"+str(i),repo/target,"stage",pin)
        desktop=temp/"desktop-layout";desktop.mkdir()
        shutil.copytree(stage,desktop/"web")
        for name in ["package.json","main.cjs"]:shutil.copyfile(ROOT/"packaging/windows"/name,desktop/name)
        check("desktop-extracted-layout",desktop,"desktop",pin)
        tarpath=temp/"static.tar.gz";tar(tarpath,files)
        check("static-tar",tarpath,"static-tar",pin)
        if shutil.which("tar"):
            r=subprocess.run(["tar","-czf",str(tarpath),"-C",str(stage),"."],capture_output=True,text=True,timeout=90)
            if r.returncode:raise RuntimeError(r.stderr)
            check("actual-tar-command",tarpath,"static-tar",pin)
        apkpath=temp/"apk-layout.zip";apk(apkpath,files)
        check("apk-web-layout",apkpath,"apk",pin)
        check("wrong-version",stage,"stage",pin,"version",version_override="0.25.44")
        check("wrong-manifest-pin",stage,"stage","0"*64,"SHA256 mismatch")
        changed=dict(files);changed["dist/index.js"]=b"X"+changed["dist/index.js"][1:]
        tar(tarpath,changed);check("tampered-static-module",tarpath,"static-tar",pin,"integrity mismatch")
        missing=dict(files);del missing["framework/index.js"]
        apk(apkpath,missing);check("missing-apk-module",apkpath,"apk",pin,"inventory mismatch")
        extra=dict(files);extra["dist/extra.js"]=b"export {};"
        tar(tarpath,extra);check("extra-static-module",tarpath,"static-tar",pin,"inventory mismatch")
        apk(apkpath,files,compressed_wasm=True);check("compressed-apk-wasm",apkpath,"apk",pin,"stored uncompressed")
        apk(apkpath,files,duplicate=True);check("duplicate-apk-member",apkpath,"apk",pin,"Duplicate archive member")
        def duplicate(f):
            raw=files["dist/index.js"];info=tarfile.TarInfo("dist/index.js");info.size=len(raw);f.addfile(info,io.BytesIO(raw))
        tar(tarpath,files,duplicate);check("duplicate-static-member",tarpath,"static-tar",pin,"Duplicate archive member")
        def traversal(f):
            info=tarfile.TarInfo("../escape.js");info.size=1;f.addfile(info,io.BytesIO(b"x"))
        tar(tarpath,files,traversal);check("traversal-static-member",tarpath,"static-tar",pin,"Unsafe archive path")
        def linked(f):
            info=tarfile.TarInfo("dist/link.js");info.type=tarfile.SYMTYPE;info.linkname="/elsewhere";f.addfile(info)
        tar(tarpath,files,linked);check("linked-static-member",tarpath,"static-tar",pin,"Nonregular client archive member")
        # A coherent replacement manifest is self-consistent, not trusted.
        m=json.loads(manifest);item=next(e for e in m["entries"] if e["path"]=="dist/index.js")
        item["sha256"]=hashlib.sha256(changed["dist/index.js"]).hexdigest()
        changed["bundle-info.json"]=json.dumps(m).encode()
        tar(tarpath,changed);check("coherent-replacement-unpinned",tarpath,"static-tar")
        check("coherent-replacement-pinned",tarpath,"static-tar",pin,"SHA256 mismatch")
        wrapper=json.loads((desktop/"package.json").read_text());wrapper["version"]="0.25.44"
        (desktop/"package.json").write_text(json.dumps(wrapper))
        check("desktop-wrapper-version-mismatch",desktop,"desktop",pin,"wrapper version mismatch")
        source_hashes={key:hashlib.sha256((ROOT/key).read_bytes()).hexdigest() for key in [
            "scripts/stage-client.mjs","scripts/client-integrity.mjs","tools/qa/verify-client-package.py","dist/index.js","poplib-web/dist/index.js"]}
        result={"scope":"Real built WinFish/PopLib files plus synthetic Pixi placeholder in isolated fixtures. No runnable deployment, APK signing, Electron, Android or GPU execution.",
                "syntheticVendor":True,"version":version,"fixtureManifestSha256":pin,
                "fixtureFiles":len(files)-1,"sourceHashes":source_hashes,"passed":sum(c["passed"] for c in cases),"total":len(cases),"cases":cases}
    (a.out/"report.json").write_text(json.dumps(result,indent=2)+"\n")
    return 0 if result["passed"]==result["total"] else 1
if __name__=="__main__":raise SystemExit(main())
