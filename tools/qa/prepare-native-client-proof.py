#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Bind a native job's staged web payload before invoking its packager.

No Android SDK or desktop runtime execution. Requires real installed
dependencies, the original locked npm tarball, and built dist trees.
"""
import argparse, importlib.util, json, pathlib, subprocess, sys, tempfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"scripts"))
from client_source import canonical,committed_sources,digest,require
spec=importlib.util.spec_from_file_location("stage_provenance",P(__file__).with_name("verify-stage-provenance.py"))
stage=importlib.util.module_from_spec(spec);spec.loader.exec_module(stage)
ALLOWED={"packaging/windows/web","packaging/android/app/src/main/assets/web"}
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("stage",choices=sorted(ALLOWED))
    p.add_argument("--out",type=P,required=True)
    p.add_argument("--expect-commit",required=True);p.add_argument("--expect-poplib",required=True)
    p.add_argument("--typescript",type=P,default=ROOT/"node_modules/typescript")
    g=p.add_mutually_exclusive_group(required=True);g.add_argument("--npm-cache",type=P);g.add_argument("--pixi-tarball",type=P)
    a=p.parse_args();a.out=a.out.resolve();a.typescript=a.typescript.resolve()
    try:
        require(not a.out.exists(),"Native proof output already exists")
        identity,files=committed_sources(ROOT,a.expect_commit,a.expect_poplib)
        # Early preflight: a missing vendor archive must not run a costly
        # build and then accidentally publish a partial proof.
        _,sri=stage.committed_lock(files)
        tarball=a.pixi_tarball if a.pixi_tarball is not None else stage.cached_tarball(a.npm_cache,sri)
        if not tarball.exists():raise FileNotFoundError("Locked PixiJS tarball is unavailable")
        stage.vendor_projection(files,tarball)
        with tempfile.TemporaryDirectory(prefix="winfish-native-proof-") as tmp:
            html=P(tmp)/"normal-portable.html"
            subprocess.run(["node","scripts/build-portable-html.mjs",str(html)],cwd=ROOT,check=True,timeout=180)
            subprocess.run([sys.executable,"-B",str(P(__file__).with_name("verify-reproducible-build.py")),
                "--out",str(a.out),"--typescript",str(a.typescript),"--expect-commit",a.expect_commit,
                "--expect-poplib",a.expect_poplib,"--compare-existing",str(html)],cwd=ROOT,check=True,timeout=600)
        receipt_sha=digest((a.out/"receipt.json").read_bytes())
        manifest_sha=digest((ROOT/a.stage/"bundle-info.json").read_bytes())
        result=stage.verify(ROOT/a.stage,"stage",a.out,receipt_sha,a.expect_commit,a.expect_poplib,
            tarball=tarball,manifest_sha=manifest_sha,root=ROOT)
        (a.out/"stage-provenance.json").write_bytes(canonical(result))
        print(json.dumps({"status":"passed","receiptSha256":receipt_sha,"manifestSha256":manifest_sha,
                          "scope":"Native staged web payload only; host packager and device runtime not executed"},indent=2))
        return 0
    except (OSError,ValueError,KeyError,subprocess.CalledProcessError,subprocess.TimeoutExpired) as e:
        blocked=isinstance(e,FileNotFoundError) and str(e).startswith("Locked PixiJS tarball is unavailable")
        print(json.dumps({"status":"blocked" if blocked else "failed","error":str(e)},indent=2))
        return 2 if blocked else 1
if __name__=="__main__":raise SystemExit(main())
