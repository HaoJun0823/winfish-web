#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual committed wrapper + compiled Web files in a synthetic ASAR.

No Electron builder/runtime or real vendor; never a release proof.
"""
import argparse, importlib.util, json, pathlib, shutil, subprocess, sys, tempfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
def module(name):
    spec=importlib.util.spec_from_file_location(name.replace("-","_"),P(__file__).with_name(name+".py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
qa=module("desktop-asar-test")
asar=qa.asar
from client_source import committed_sources,canonical,digest,require
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out",type=P,required=True);p.add_argument("--proof",type=P,required=True)
    p.add_argument("--receipt-sha256",required=True);p.add_argument("--expect-commit",required=True);p.add_argument("--expect-poplib",required=True)
    p.add_argument("--nested-7z-library",type=P);p.add_argument("--nested-7z-library-sha256")
    a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
    report={"status":"failed","syntheticAsar":True,"syntheticVendor":True,"fullProvenanceVerified":False,
            "scope":"Actual committed wrapper/non-vendor inputs, synthetic ASAR and native containers; no actual packager/runtime execution","cases":[]}
    try:
        require((a.nested_7z_library is None)==(a.nested_7z_library_sha256 is None),"Supply trusted libarchive path and SHA256 together")
        if a.nested_7z_library is not None:
            from native_container import record
            require(record(a.nested_7z_library,256*1024*1024)["sha256"]==a.nested_7z_library_sha256,"Libarchive library SHA256 mismatch")
        identity,files=committed_sources(ROOT,a.expect_commit,a.expect_poplib)
        checked=asar.stage.receipt_tool.verify(a.proof,a.expect_commit,a.expect_poplib,a.receipt_sha256,committed=(identity,files))
        raw=asar.stage.receipt_tool.read_bounded(a.proof/"receipt.json",8*1024*1024)
        require(digest(raw)==a.receipt_sha256,"Receipt changed")
        expected=asar.stage.source_projection(files,asar.stage.package_tool.parse(raw)["outputs"])
        report.update(source=checked["source"],receiptSha256=a.receipt_sha256,actualWebFiles=len(expected))
        with tempfile.TemporaryDirectory(prefix="winfish-actual-asar-inputs-") as tmp:
            repo=P(tmp)/"repo";repo.mkdir()
            for name,value in files.items():
                rel=name[len("winfish-web/"):]
                if (rel.startswith(("examples/classic/","examples/resources/","LICENSES/","poplib-web/LICENSES/"))
                    or rel in ("LICENSE","package.json","package-lock.json","poplib-web/LICENSE","poplib-web/LICENSE.popcap")):
                    qa.fixture.put(repo,rel,value)
            for rel in ("dist","poplib-web/dist"):shutil.copytree(ROOT/rel,repo/rel)
            qa.fixture.put(repo,"node_modules/pixi.js/dist/pixi.mjs","// SYNTHETIC QA ONLY - NOT PIXIJS\nexport {};\n")
            qa.fixture.put(repo,"node_modules/pixi.js/LICENSE","SYNTHETIC QA ONLY - NOT A PIXI LICENSE\n")
            target=repo/"packaging/windows/web"
            js="import {stageClient} from "+json.dumps((ROOT/"scripts/stage-client.mjs").as_uri())+";\nawait stageClient("+json.dumps(str(repo))+","+json.dumps(str(target))+");"
            proc=subprocess.run(["node","--input-type=module","-e",js],cwd=ROOT,capture_output=True,text=True,timeout=120)
            (a.out/"staging.log").write_text(proc.stdout+proc.stderr);require(proc.returncode==0,"Test staging failed")
            # Verify real non-vendor tree before encoding. Only the two
            # explicit synthetic vendor files are independently labelled.
            with asar.stage.package_tool.open_payload(target,"stage",identity["gameVersion"]) as payload:
                asar.stage.compare_projection(payload,expected,only_source=True)
            test_expected=dict(expected)
            for name in ("vendor/pixi.mjs","licenses/PixiJS-LICENSE.txt"):
                test_expected[name]=asar.stage.file_record((target/name).read_bytes(),"synthetic-qa-only")
            app=qa.application_files(target,files)
            raw=qa.encode(app);pin=digest(app["web/bundle-info.json"])
            result=asar.compare_asar(raw,test_expected,files,identity["gameVersion"],pin)
            report.update(asar=result,actualCommittedMain=True,actualNonVendorFiles=len(expected))
            report["cases"].append({"case":"actual-compiled-inputs-and-wrapper","passed":True})
            (a.out/"synthetic-asar-inventory.json").write_bytes(canonical([
                {"path":name,"bytes":value["bytes"],"sha256":value["sha256"]}
                for name,value in sorted(asar.parse_asar(raw).items())]))
            if a.nested_7z_library is not None:
                writer=module("nested-7z-test")
                from native_container import crosscheck_7z
                lib=a.nested_7z_library
                archive=P(tmp)/"actual-inputs.7z"
                # Real compressed archive containing the exact independently
                # checked ASAR, plus a non-ASAR regular member.
                # ASAR/Pixi fixture limitations remain unchanged.
                writer.write_7z(archive,lib,[("resources/app.asar",raw,0o100000),
                    ("QA-SCOPE.txt",b"Actual 7z compression. Synthetic ASAR/vendor. Not a release artifact.",0o100000)])
                verified=crosscheck_7z(archive,result["asar"],lib,a.nested_7z_library_sha256,P(tmp))
                report["realNested7z"]=verified
                report["cases"].append({"case":"real-compressed-7z-actual-non-vendor-inputs","passed":True})
                (a.out/"real-7z-report.json").write_bytes(canonical(verified))
                # Preserve the real archive as clearly labelled test input,
                # not as app-64.7z to distribute inside an actual EXE.
                shutil.copyfile(archive,a.out/"QA-actual-inputs-synthetic-asar.7z")
                changed=P(tmp)/"changed.7z"
                writer.write_7z(changed,lib,[("resources/app.asar",b"X"+raw[1:],0o100000)])
                bad=P(tmp)/"changed-check";bad.mkdir()
                try:crosscheck_7z(changed,result["asar"],lib,a.nested_7z_library_sha256,bad)
                except ValueError as e:
                    require("Archive reader failed" in str(e),"Unexpected compressed tamper failure")
                    report["cases"].append({"case":"real-7z-reencoded-wrong-asar","passed":True,"error":str(e)})
                else:raise ValueError("Wrong actual-input ASAR accepted")
            for target_name in ("linux-x64","macos-arm64"):
                out=P(tmp)/target_name;qa.desktop_artifacts(out,target_name,identity["gameVersion"],raw)
                path=next(f for f in out.iterdir() if f.name.endswith((".tar.gz",".zip")))
                rec=asar.embedded_asar(path,"zip" if path.name.endswith(".zip") else "tar",result["asar"])
                report["cases"].append({"case":target_name+"-embedded-synthetic-asar","passed":True,**rec})
            for name in ("main.cjs","web/dist/index.js","web/framework/assets/libopenmpt/libopenmpt.wasm"):
                changed=dict(app);value=changed[name];changed[name]=bytes([value[0]^1])+value[1:]
                try:asar.compare_asar(qa.encode(changed),test_expected,files,identity["gameVersion"],pin)
                except ValueError as e:
                    require("origin mismatch" in str(e) or "main.cjs differs" in str(e),"Unexpected tamper rejection")
                    report["cases"].append({"case":"changed-"+name,"passed":True,"error":str(e)})
                else:raise ValueError("Tampered actual input was accepted")
            fake=P(tmp)/"synthetic.tgz";fake.write_bytes(qa.fixture.npm_archive(qa.fixture.VENDOR))
            try:asar.stage.vendor_projection(files,fake)
            except ValueError as e:
                require("tarball integrity mismatch" in str(e),"Unexpected vendor rejection")
                report["cases"].append({"case":"synthetic-vendor-rejected-by-real-lock","passed":True})
            else:raise ValueError("Synthetic vendor passed real lock")
        report.update(status="passed",partialChecksPassed=len(report["cases"]))
    except (OSError,ValueError,KeyError,subprocess.CalledProcessError,subprocess.TimeoutExpired) as e:report.update(error=str(e))
    (a.out/"report.json").write_bytes(canonical(report));print(json.dumps(report,indent=2))
    return 0 if report["status"]=="passed" else 1
if __name__=="__main__":raise SystemExit(main())
