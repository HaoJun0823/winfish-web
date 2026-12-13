#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Synthetic contract tests for deployment origin verification.

The fixture has its own Git repositories, fake compiler output and npm
lock. It is not a substitute for the production PixiJS tarball.
"""
import base64, hashlib, importlib.util, io, json, pathlib, shutil, subprocess, sys, tarfile, tempfile, unittest, warnings, zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("stage_provenance",P(__file__).with_name("verify-stage-provenance.py"))
stage=importlib.util.module_from_spec(spec);spec.loader.exec_module(stage)
from client_source import committed_sources,archive_bytes,verify_archive,canonical,digest

def git(repo,*args):
    return subprocess.check_output(["git","-c","user.name=QA","-c","user.email=qa@example.invalid",*args],cwd=repo,stderr=subprocess.STDOUT).decode().strip()
def put(root,name,data):
    path=root/name;path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(data.encode() if isinstance(data,str) else data)
def commit(repo):
    git(repo,"add","-A");git(repo,"commit","-qm","synthetic provenance fixture");return git(repo,"rev-parse","HEAD")
def npm_archive(files,extra=None):
    out=io.BytesIO()
    with tarfile.open(fileobj=out,mode="w:gz") as t:
        for name,raw in files.items():
            info=tarfile.TarInfo(name);info.size=len(raw);t.addfile(info,io.BytesIO(raw))
        if extra:extra(t)
    return out.getvalue()
def fixture_lock(raw):
    return {"packages":{"":{"dependencies":{"pixi.js":"8.23.0"}},"node_modules/pixi.js":{"version":"8.23.0",
        "integrity":"sha512-"+base64.b64encode(hashlib.sha512(raw).digest()).decode()}}}
VENDOR={"package/package.json":b'{"name":"pixi.js","version":"8.23.0"}',
        "package/dist/pixi.mjs":b"// SYNTHETIC QA ONLY - NOT PIXIJS\nexport {};\n",
        "package/dist/chunks/test.js":b"// QA chunk\n",
        "package/dist/test.wasm":b"\0asm\1\0\0\0",
        "package/dist/ignored.d.ts":b"export {};\n",
        "package/LICENSE":b"Synthetic fixture notice, not a PixiJS license.\n"}
def records(files):
    return [{"path":name,"bytes":len(raw),"sha256":digest(raw)} for name,raw in sorted(files.items())]
def refresh_manifest(path):
    # Simulate an attacker or stale builder rewriting both file and its
    # internal manifest. This must not bypass the origin gate.
    mpath=path/"bundle-info.json";m=json.loads(mpath.read_bytes())
    items=records({f.relative_to(path).as_posix():f.read_bytes() for f in path.rglob("*") if f.is_file() and f!=mpath})
    m.update(entries=items,files=len(items))
    m["sha256Wasm"]=next(x["sha256"] for x in items if x["path"]=="framework/assets/libopenmpt/libopenmpt.wasm")
    mpath.write_bytes(canonical(m))
class StageProof(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory(prefix="winfish-synthetic-stage-proof-");cls.addClassCleanup(cls.tmp.cleanup)
        cls.work=P(cls.tmp.name);cls.repo=cls.work/"repo";cls.repo.mkdir()
        git(cls.repo,"init","-q")
        sub=cls.repo/"poplib-web";sub.mkdir();git(sub,"init","-q")
        put(sub,"package.json",json.dumps({"version":"0.6.2","devDependencies":{"typescript":"5.8.3"}}))
        put(sub,"LICENSE","Synthetic framework notice\n");put(sub,"LICENSE.popcap","Synthetic upstream notice\n")
        put(sub,"LICENSES/vendor.md","Synthetic framework vendor notice\n");cls.pop=commit(sub)
        put(cls.repo,"package.json",json.dumps({"version":"0.25.43","dependencies":{"pixi.js":"8.23.0"},"devDependencies":{"typescript":"5.8.3"}}))
        cls.npm=cls.work/"synthetic-not-pixi.tgz";cls.npm.write_bytes(npm_archive(VENDOR))
        put(cls.repo,"package-lock.json",canonical(fixture_lock(cls.npm.read_bytes())))
        put(cls.repo,"LICENSE","Synthetic game notice\n");put(cls.repo,"LICENSES/upstream.md","Synthetic license\n")
        put(cls.repo,"examples/classic/index.html","<html><head></head><body>QA only</body></html>\n")
        put(cls.repo,"examples/classic/main.mjs","// QA synthetic client\nexport {};\n")
        put(cls.repo,"examples/resources/index.html","<html>QA resources</html>\n")
        put(cls.repo,"examples/classic/QA-private.json","not deployed")
        for name in ("package.json","main.cjs"):
            put(cls.repo,"packaging/windows/"+name,(ROOT/"packaging/windows"/name).read_bytes())
        cls.head=commit(cls.repo)
        cls.identity,cls.files=committed_sources(cls.repo,cls.head,cls.pop)
        # Synthetic compiler outputs and receipt for structural gate tests.
        # Actual double-build receipt is tested separately in the real repo.
        win={"index.js":b"// synthetic compiler output\n","index.js.map":b"{}","index.d.ts":b"export {}"}
        pop={"index.js":b"// synthetic framework output\n","assets/libopenmpt/libopenmpt.js":b"// synthetic loader\n",
             "assets/libopenmpt/libopenmpt.wasm":b"\0asm\1\0\0\0","index.d.ts":b"export {}"}
        for name,raw in win.items():put(cls.repo,"dist/"+name,raw)
        for name,raw in pop.items():put(sub,"dist/"+name,raw)
        for name,raw in VENDOR.items():put(cls.repo,"node_modules/pixi.js/"+name[len("package/"):],raw)
        cls.proof=cls.work/"proof";cls.proof.mkdir()
        source=archive_bytes(cls.identity,cls.files)
        source_name="WinFish-Web-0.25.43-source.zip";html_name="WinFish-Web-0.25.43-portable.html"
        html=b"<!doctype html><title>SYNTHETIC QA ONLY</title>"
        compiler=records({"lib/tsc.js":b"fake compiler, not executed"})
        receipt={"status":"passed","cleanBuilds":2,"scope":"SYNTHETIC FIXTURE RECEIPT - no actual compiler execution",
            "source":verify_archive(source,cls.identity,cls.files),"sourceArchiveFilename":source_name,"portableFilename":html_name,
            "outputs":{"winfishDist":records(win),"poplibDist":records(pop),"portable":{"bytes":len(html),"sha256":digest(html)}},
            "toolchain":{"typescript":"5.8.3","typescriptInventorySha256":digest(canonical(compiler)),"typescriptFiles":len(compiler)}}
        for name,raw in [(source_name,source),(html_name,html),("receipt.json",canonical(receipt)),("typescript-inventory.json",canonical(compiler))]:
            put(cls.proof,name,raw)
        cls.pin=digest((cls.proof/"receipt.json").read_bytes())
        cls.staged=cls.repo/"release/static-site"
        js="import {stageClient} from "+json.dumps((ROOT/"scripts/stage-client.mjs").as_uri())+";\nawait stageClient("+json.dumps(str(cls.repo))+","+json.dumps(str(cls.staged))+");"
        subprocess.run(["node","--input-type=module","-e",js],check=True,capture_output=True,text=True,timeout=90)
        cls.manifest=digest((cls.staged/"bundle-info.json").read_bytes())
    def setUp(self):
        self.case=tempfile.TemporaryDirectory(dir=self.work,prefix="case-");self.addCleanup(self.case.cleanup)
        self.path=P(self.case.name)/"web";shutil.copytree(self.staged,self.path)
    def verify(self,path=None,kind="stage",**kwargs):
        args={"tarball":self.npm,"root":self.repo,**kwargs}
        return stage.verify(path or self.path,kind,self.proof,self.pin,self.head,self.pop,**args)
    def test_full_stage_projected(self):
        r=self.verify(manifest_sha=self.manifest)
        self.assertEqual(r["status"],"passed")
        self.assertTrue(r["externalManifestPinMatched"])
        self.assertEqual(r["vendor"]["deployedFiles"],4)
        self.assertEqual(sum(r["origins"].values()),r["files"])
        self.assertNotIn("dist/index.d.ts",{x["path"] for x in r["entries"]})
        self.assertNotIn("examples/classic/QA-private.json",{x["path"] for x in r["entries"]})
    def test_archive_and_desktop_layouts(self):
        tar=P(self.case.name)/"site.tar.gz";apk=P(self.case.name)/"not-an-apk.zip"
        with tarfile.open(tar,"w:gz") as t:t.add(self.path,arcname=".")
        with zipfile.ZipFile(apk,"w",compression=zipfile.ZIP_DEFLATED) as z:
            for f in self.path.rglob("*"):
                if f.is_file():z.write(f,"assets/web/"+f.relative_to(self.path).as_posix(),
                    compress_type=zipfile.ZIP_STORED if f.suffix==".wasm" else zipfile.ZIP_DEFLATED)
        desktop=P(self.case.name)/"desktop";desktop.mkdir();shutil.copytree(self.path,desktop/"web")
        put(desktop,"package.json",'{"version":"0.25.43"}');put(desktop,"main.cjs","// synthetic wrapper")
        for p,k in [(tar,"static-tar"),(apk,"apk"),(desktop,"desktop")]:
            report=self.verify(p,k,manifest_sha=self.manifest)
            self.assertEqual(report["manifestSha256"],self.manifest)
            if k!="desktop":self.assertEqual(report["artifact"],{"bytes":p.stat().st_size,"sha256":digest(p.read_bytes())})
            else:self.assertIsNone(report["artifact"])
    def test_coherently_rehashed_wrong_origins_rejected(self):
        for name in ["dist/index.js","framework/index.js","examples/classic/main.mjs",
                     "licenses/WinFish-LICENSE.txt","framework/assets/libopenmpt/libopenmpt.wasm","vendor/pixi.mjs","vendor/chunks/test.js","licenses/PixiJS-LICENSE.txt"]:
            with self.subTest(name=name):
                path=self.path/name;old=path.read_bytes();path.write_bytes(b"X"+old[1:]);refresh_manifest(self.path)
                self.assertEqual(stage.package_tool.verify(self.path,"stage","0.25.43")["status"],"passed")
                with self.assertRaisesRegex(ValueError,"Stage origin content mismatch"):self.verify()
                path.write_bytes(old);refresh_manifest(self.path)
    def test_coherently_changed_csp_rejected(self):
        for name in ["index.html","examples/classic/index.html"]:
            path=self.path/name;path.write_bytes(path.read_bytes().replace(b"default-src",b"default-xxx"))
        refresh_manifest(self.path)
        self.assertEqual(stage.package_tool.verify(self.path,"stage","0.25.43")["status"],"passed")
        with self.assertRaisesRegex(ValueError,"Stage origin content mismatch"):self.verify()
    def test_coherently_omitted_vendor_chunk_rejected(self):
        (self.path/"vendor/chunks/test.js").unlink();refresh_manifest(self.path)
        self.assertEqual(stage.package_tool.verify(self.path,"stage","0.25.43")["status"],"passed")
        with self.assertRaisesRegex(ValueError,"origin inventory mismatch"):self.verify()
    def test_coherently_added_code_rejected(self):
        put(self.path,"dist/stale.js","// stale compiler output");refresh_manifest(self.path)
        self.assertEqual(stage.package_tool.verify(self.path,"stage","0.25.43")["status"],"passed")
        with self.assertRaisesRegex(ValueError,"origin inventory mismatch"):self.verify()
    def test_external_manifest_pin(self):
        with self.assertRaisesRegex(ValueError,"Client manifest SHA256 mismatch"):self.verify(manifest_sha="0"*64)
    def test_wrong_receipt_pin(self):
        with self.assertRaisesRegex(ValueError,"Receipt SHA256 mismatch"):
            stage.verify(self.path,"stage",self.proof,"0"*64,self.head,self.pop,tarball=self.npm,root=self.repo)
    def test_wrong_commit(self):
        with self.assertRaisesRegex(ValueError,"WinFish commit mismatch"):
            stage.verify(self.path,"stage",self.proof,self.pin,"0"*40,self.pop,tarball=self.npm,root=self.repo)
    def test_wrong_pixi_tarball(self):
        bad=P(self.case.name)/"bad.tgz";bad.write_bytes(self.npm.read_bytes()+b"X")
        with self.assertRaisesRegex(ValueError,"tarball integrity mismatch"):self.verify(tarball=bad)
    def test_missing_locked_archive(self):
        with self.assertRaisesRegex(FileNotFoundError,"Locked PixiJS tarball is unavailable"):self.verify(tarball=P(self.case.name)/"absent.tgz")
    def test_npm_cache_uses_raw_sri(self):
        _,pin=stage.committed_lock(self.files)
        cache=P(self.case.name)/"cache";path=stage.cached_tarball(cache,pin);path.parent.mkdir(parents=True);shutil.copyfile(self.npm,path)
        r=self.verify(tarball=None,npm_cache=cache)
        self.assertEqual(r["vendor"]["archiveSha256"],digest(self.npm.read_bytes()))
    def test_lock_version_and_integrity_validation(self):
        for field,value in [("version","8.0.0"),("integrity","sha1-abc")]:
            files=dict(self.files);lock=json.loads(files["winfish-web/package-lock.json"])
            lock["packages"]["node_modules/pixi.js"][field]=value;files["winfish-web/package-lock.json"]=canonical(lock)
            with self.assertRaises(ValueError):stage.committed_lock(files)
    def vendor_case(self,raw,reason):
        # These intentionally malformed *fixture* tarballs have matching
        # synthetic lock hashes, to reach deeper archive validation.
        files=dict(self.files);files["winfish-web/package-lock.json"]=canonical(fixture_lock(raw))
        path=P(self.case.name)/"malformed-fixture.tgz";path.write_bytes(raw)
        with self.assertRaisesRegex(ValueError,reason):stage.vendor_projection(files,path)
    def test_tarball_package_identity_checked_even_if_hash_matches(self):
        bad={**VENDOR,"package/package.json":b'{"name":"pixi.js","version":"8.0.0"}'}
        self.vendor_case(npm_archive(bad),"package identity mismatch")
    def test_missing_vendor_license_even_if_hash_matches(self):
        bad=dict(VENDOR);del bad["package/LICENSE"]
        self.vendor_case(npm_archive(bad),"Missing locked PixiJS deployment file")
    def test_tar_path_traversal_rejected_even_if_hash_matches(self):
        self.vendor_case(npm_archive({**VENDOR,"package/../escape.js":b"x"}),"Unsafe npm archive member")
    def test_tar_duplicate_rejected_even_if_hash_matches(self):
        def extra(t):
            raw=VENDOR["package/dist/pixi.mjs"];i=tarfile.TarInfo("package/dist/pixi.mjs");i.size=len(raw);t.addfile(i,io.BytesIO(raw))
        self.vendor_case(npm_archive(VENDOR,extra),"Duplicate npm archive member")
    def test_tar_symlink_rejected_even_if_hash_matches(self):
        def extra(t):
            i=tarfile.TarInfo("package/dist/link.js");i.type=tarfile.SYMTYPE;i.linkname="/elsewhere";t.addfile(i)
        self.vendor_case(npm_archive(VENDOR,extra),"Nonregular npm archive member")
if __name__=="__main__":unittest.main(verbosity=2)
