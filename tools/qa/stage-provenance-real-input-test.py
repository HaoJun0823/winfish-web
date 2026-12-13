#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Check actual committed source and compiled dist projection using the real
stager in a disposable fixture. This intentionally excludes vendor from
the comparison and cannot produce a full deployment provenance receipt.

The fixture contains an explicitly synthetic, non-runnable vendor; the
real committed PixiJS lock is NEVER replaced or treated as verified.
"""
import argparse,importlib.util,json,pathlib,shutil,subprocess,sys,tempfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
def module(name):
    spec=importlib.util.spec_from_file_location(name.replace("-","_"),P(__file__).with_name(name+".py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
stage=module("verify-stage-provenance")
from client_source import committed_sources,canonical,digest,require
fixtures=module("stage-provenance-test")
TARGETS=["packaging/windows/web","packaging/android/app/src/main/assets/web","release/static-site"]
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out",type=P,required=True);p.add_argument("--proof",type=P,required=True)
    p.add_argument("--receipt-sha256",required=True);p.add_argument("--expect-commit",required=True);p.add_argument("--expect-poplib",required=True)
    a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
    report={"status":"failed","scope":"Partial actual source and dist projection QA; synthetic vendor, no full deployment or GPU/host acceptance",
            "fullProvenanceVerified":False,"syntheticVendor":True,"cases":[]}
    try:
        identity,files=committed_sources(ROOT,a.expect_commit,a.expect_poplib)
        checked=stage.receipt_tool.verify(a.proof,a.expect_commit,a.expect_poplib,a.receipt_sha256,root=ROOT,committed=(identity,files))
        raw=stage.receipt_tool.read_bounded(a.proof/"receipt.json",8*1024*1024)
        require(digest(raw)==a.receipt_sha256,"Receipt changed after verification")
        expected=stage.source_projection(files,stage.package_tool.parse(raw)["outputs"])
        report.update(source=checked["source"],receiptSha256=a.receipt_sha256,sourceProjectionFiles=len(expected),
                      sourceProjectionBytes=sum(x["bytes"] for x in expected.values()),lockedVendor=stage.committed_lock(files)[0])
        with tempfile.TemporaryDirectory(prefix="winfish-real-input-projection-") as tmp:
            repo=P(tmp)/"repo";repo.mkdir()
            # Use committed blobs for all source/metadata inputs; actual
            # dist files will be independently checked against the receipt.
            for name,value in files.items():
                rel=name[len("winfish-web/"):]
                if (rel.startswith(("examples/classic/","examples/resources/","LICENSES/","poplib-web/LICENSES/"))
                    or rel in ("LICENSE","package.json","package-lock.json","poplib-web/LICENSE","poplib-web/LICENSE.popcap")):
                    fixtures.put(repo,rel,value)
            for rel in ("dist","poplib-web/dist"):shutil.copytree(ROOT/rel,repo/rel)
            fixtures.put(repo,"node_modules/pixi.js/dist/pixi.mjs","// SYNTHETIC QA ONLY - NOT PIXIJS, NOT RUNNABLE\nexport {};\n")
            fixtures.put(repo,"node_modules/pixi.js/LICENSE","Synthetic test notice, not an actual PixiJS license.\n")
            js="import {stageClient} from "+json.dumps((ROOT/"scripts/stage-client.mjs").as_uri())+";\n"
            for target in TARGETS:js+="await stageClient("+json.dumps(str(repo))+","+json.dumps(str(repo/target))+");\n"
            proc=subprocess.run(["node","--input-type=module","-e",js],cwd=ROOT,capture_output=True,text=True,timeout=120)
            (a.out/"staging.log").write_text(proc.stdout+proc.stderr)
            require(proc.returncode==0,"Fixture staging failed")
            stage_path=repo/TARGETS[0];version=identity["gameVersion"]
            def compare(path):
                prior=stage.package_tool.verify(path,"stage",version)
                with stage.package_tool.open_payload(path,"stage",version) as payload:
                    stage.compare_projection(payload,expected,only_source=True)
                return prior
            hashes=[]
            for rel in TARGETS:
                verified=compare(repo/rel);hashes.append(verified["manifestSha256"])
                report["cases"].append({"case":rel,"passed":True,"scope":"non-vendor files only","files":len(expected),"syntheticManifestSha256":verified["manifestSha256"]})
            require(len(set(hashes))==1,"Synthetic target manifest mismatch")
            (a.out/"synthetic-fixture-manifest.json").write_bytes((stage_path/"bundle-info.json").read_bytes())
            (a.out/"actual-source-projection.json").write_bytes(canonical([{"path":k,**expected[k]} for k in sorted(expected)]))
            for name,rel in [("changed-compiled-module","dist/index.js"),("changed-framework-wasm","framework/assets/libopenmpt/libopenmpt.wasm"),("changed-client-source","examples/classic/main.mjs")]:
                f=stage_path/rel;old=f.read_bytes();f.write_bytes(bytes([old[0]^1])+old[1:]);fixtures.refresh_manifest(stage_path)
                require(stage.package_tool.verify(stage_path,"stage",version)["status"]=="passed","Expected coherent fixture manifest")
                try:compare(stage_path)
                except ValueError as e:
                    require("Stage origin content mismatch" in str(e),"Unexpected partial gate failure")
                    report["cases"].append({"case":name,"passed":True,"expectedRejection":True,"error":str(e)})
                else:raise ValueError("Changed real source or dist was accepted")
                f.write_bytes(old);fixtures.refresh_manifest(stage_path)
            # Real lock has NOT been modified; explicitly attempt the
            # full gate with a synthetic archive to prove it is rejected.
            fake=P(tmp)/"synthetic.tgz";fake.write_bytes(fixtures.npm_archive(fixtures.VENDOR))
            try:
                stage.verify(stage_path,"stage",a.proof,a.receipt_sha256,a.expect_commit,a.expect_poplib,tarball=fake,root=ROOT)
            except ValueError as e:
                require("PixiJS tarball integrity mismatch" in str(e),"Unexpected full gate failure")
                report["cases"].append({"case":"synthetic-vendor-against-real-lock","passed":True,"expectedRejection":True,"error":str(e)})
            else:raise ValueError("Synthetic vendor passed the real lock")
        report.update(status="passed",partialChecksPassed=len(report["cases"]),fullProvenanceVerified=False)
    except (OSError,ValueError,KeyError,subprocess.CalledProcessError,subprocess.TimeoutExpired) as e:
        report.update(status="failed",error=str(e))
    (a.out/"report.json").write_bytes(canonical(report))
    print(json.dumps(report,indent=2));return 0 if report["status"]=="passed" else 1
if __name__=="__main__":raise SystemExit(main())
