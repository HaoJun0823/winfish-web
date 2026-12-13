#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Synthetic end-to-end transfer contracts using real seal/assemble and
stage provenance verification. No actual native packager or publication."""
import importlib.util,json,pathlib,shutil,sys,tarfile,tempfile,unittest,zipfile
P=pathlib.Path
ROOT=P(__file__).resolve().parents[2]
def module(name):
    spec=importlib.util.spec_from_file_location(name.replace("-","_"),P(__file__).with_name(name+".py"))
    result=importlib.util.module_from_spec(spec);spec.loader.exec_module(result);return result
transfer=module("release-transfer")
fixture=module("stage-provenance-test")
desktop=module("desktop-asar-test")
from client_source import canonical,digest
class ReleaseTransfer(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture.StageProof.setUpClass();cls.addClassCleanup(fixture.StageProof.doClassCleanups)
        cls.f=fixture.StageProof
        cls.work=cls.f.work/"transfer";cls.work.mkdir()
        cls.proof=cls.work/"proof";shutil.copytree(cls.f.proof,cls.proof)
        cls.identity,cls.files=cls.f.identity,cls.f.files
        cls.pin=cls.f.pin;cls.manifest=cls.f.manifest
        cls.staged=cls.f.staged;cls.version=cls.identity["gameVersion"]
        cls.build=cls.work/"build";cls.build.mkdir()
        def provenance(path,kind,filename):
            result=transfer.stage.verify(path,kind,cls.proof,cls.pin,cls.f.head,cls.f.pop,
                tarball=cls.f.npm,manifest_sha=cls.manifest,root=cls.f.repo)
            (cls.proof/filename).write_bytes(canonical(result))
            return result
        cls.before=provenance(cls.staged,"stage","stage-provenance.json")
        cls.inputs={}
        cls.sealed=cls.work/"sealed";cls.sealed.mkdir();cls.pins={};cls.desktop_proofs={}
        for target in transfer.TARGETS:
            inp=cls.build/target;inp.mkdir();cls.inputs[target]=inp
            names=next(iter(transfer.filename_options(target,cls.version)))
            if target=="verify":
                for name in names:shutil.copyfile(cls.proof/name,inp/name)
            elif target=="portable":
                for name in names:shutil.copyfile(cls.proof/name,inp/name)
            elif target=="web":
                for name in names:
                    if name.endswith(".html"):shutil.copyfile(cls.proof/name,inp/name)
                    else:
                        with tarfile.open(inp/name,"w:gz") as archive:archive.add(cls.staged,arcname=".")
                        cls.static_report=provenance(inp/name,"static-tar","static-provenance.json")
            elif target=="android":
                for name in names:
                    with zipfile.ZipFile(inp/name,"w",compression=zipfile.ZIP_DEFLATED) as z:
                        # Explicitly synthetic outer APK layout; not an APK
                        # produced by Android Gradle or an executable DEX.
                        z.writestr("classes.dex",b"SYNTHETIC QA ONLY")
                        for f in cls.staged.rglob("*"):
                            if f.is_file():z.write(f,"assets/web/"+f.relative_to(cls.staged).as_posix(),
                                compress_type=zipfile.ZIP_STORED if f.suffix==".wasm" else zipfile.ZIP_DEFLATED)
                    cls.apk_report=provenance(inp/name,"apk","apk-provenance.json")
            else:
                desktop.write_report(inp,target,cls.proof,cls.pin,cls.manifest,cls.f)
                target_proof=cls.work/("proof-"+target);shutil.copytree(cls.proof,target_proof);cls.desktop_proofs[target]=target_proof
            result=transfer.seal(inp,cls.sealed/target,target,cls.identity,cls.files,
                                  proof=cls.proof,receipt_sha=cls.pin)
            cls.pins[target]=result["receiptSha256"]
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(dir=self.work,prefix="case-");self.addCleanup(self.tmp.cleanup)
        self.case=P(self.tmp.name);self.incoming=self.case/"incoming";self.incoming.mkdir()
        self.out=self.case/"release"
    def needs(self,targets,*,copy=True):
        result={t:{"result":"success" if t in targets else "failure","outputs":{"transfer_sha":self.pins[t]} if t in targets else {}}
                for t in transfer.TARGETS}
        if copy:
            for t in targets:shutil.copytree(self.sealed/t,self.incoming/t)
        return result
    def assemble(self,needs):return transfer.assemble(self.incoming,self.out,needs,self.identity,self.files)
    def rejected(self,needs,reason):
        with self.assertRaisesRegex(ValueError,reason):self.assemble(needs)
        self.assertFalse(self.out.exists(),"Failed transfer must not expose release output")
    def item(self,target):
        receipt=json.loads((self.incoming/target/transfer.receipt_name(target)).read_bytes())
        return self.incoming/target/receipt["artifacts"][0]["name"]
    def test_all_nine_successful_jobs_and_thirteen_artifacts(self):
        result=self.assemble(self.needs(transfer.TARGETS))
        self.assertEqual(result["artifacts"],13)
        self.assertEqual(set(result["targets"]),set(transfer.TARGETS))
        index=json.loads((self.out/"release-index.json").read_bytes())
        for item in index["artifacts"]:
            self.assertEqual(digest((self.out/item["name"]).read_bytes()),item["sha256"])
        self.assertEqual(len(list(self.out.iterdir())),23)
        self.assertEqual(digest((self.out/"release-index.json").read_bytes()),result["indexSha256"])
    def test_partial_release_preserves_original_successful_platform_policy(self):
        needs=self.needs(["verify","android","web"])
        needs["windows"]["result"]="skipped";needs["linux-x64"]["result"]="cancelled"
        result=self.assemble(needs);self.assertEqual(result["targets"],["verify","android","web"])
        self.assertEqual(result["artifacts"],3)
    def test_portable_survives_static_and_native_failures(self):
        result=self.assemble(self.needs(["verify","portable"]))
        self.assertEqual(result["targets"],["verify","portable"])
        self.assertEqual(result["artifacts"],2)
        self.assertFalse(list(self.out.glob("*.tar.gz")))
        self.assertEqual(len(list(self.out.glob("*.html"))),1)
    def test_static_survives_portable_failure(self):
        result=self.assemble(self.needs(["verify","web"]))
        self.assertEqual(result["targets"],["verify","web"])
        self.assertEqual(result["artifacts"],2)
        self.assertFalse(list(self.out.glob("*.html")))
    def test_portable_needs_no_stage_or_vendor_report(self):
        proof=self.case/"proof";shutil.copytree(self.proof,proof)
        for f in proof.glob("*-provenance.json"):f.unlink()
        result=transfer.seal(self.inputs["portable"],self.out,"portable",self.identity,self.files,proof=proof,receipt_sha=self.pin)
        self.assertEqual(result["status"],"passed")
        self.assertEqual(result["scope"],"verified-portable-html-transfer")
        self.assertEqual(len(result["artifacts"]),1)
    def test_portable_wrong_proof_binding_rejected(self):
        needs=self.needs(["verify","portable"])
        p=self.incoming/"portable"/transfer.receipt_name("portable")
        obj=json.loads(p.read_bytes());obj["evidence"]["portable"]["sha256"]="0"*64
        p.write_bytes(canonical(obj));needs["portable"]["outputs"]["transfer_sha"]=digest(p.read_bytes())
        self.rejected(needs,"Invalid portable proof binding")
    def test_portable_does_not_accept_static_or_legacy_combined_scope(self):
        needs=self.needs(["verify","portable"])
        p=self.incoming/"portable"/transfer.receipt_name("portable")
        obj=json.loads(p.read_bytes());obj["scope"]="verified-portable-and-static-web-transfer"
        p.write_bytes(canonical(obj));needs["portable"]["outputs"]["transfer_sha"]=digest(p.read_bytes())
        self.rejected(needs,"Transfer identity mismatch")
    def test_source_only_release(self):
        self.assertEqual(self.assemble(self.needs(["verify"]))["artifacts"],1)
    def test_failed_source_disallows_publication(self):
        self.rejected(self.needs(["web"]),"No successful verified source job")
    def test_success_without_pin(self):
        needs=self.needs(["verify","web"]);needs["web"]["outputs"]={}
        self.rejected(needs,"missing pinned receipt")
    def test_missing_successful_job_upload(self):
        needs=self.needs(["verify","android"]);shutil.rmtree(self.incoming/"android")
        self.rejected(needs,"Incoming job inventory mismatch")
    def test_unexpected_failed_job_upload(self):
        needs=self.needs(["verify"]);shutil.copytree(self.sealed/"web",self.incoming/"web")
        self.rejected(needs,"Incoming job inventory mismatch")
    def test_changed_artifact_same_size(self):
        needs=self.needs(["verify","windows"]);f=self.item("windows");raw=f.read_bytes();f.write_bytes(b"X"+raw[1:])
        self.rejected(needs,"Transferred artifact SHA256 mismatch")
    def test_rehash_artifact_and_receipt_does_not_bypass_job_output(self):
        needs=self.needs(["verify","windows"]);f=self.item("windows");f.write_bytes(b"replacement")
        path=self.incoming/"windows"/transfer.receipt_name("windows");r=json.loads(path.read_bytes())
        r["artifacts"][0].update(bytes=f.stat().st_size,sha256=digest(f.read_bytes()));path.write_bytes(canonical(r))
        self.rejected(needs,"Transfer receipt SHA256 mismatch")
    def test_extra_file_in_successful_job(self):
        needs=self.needs(["verify","web"]);(self.incoming/"web"/"stale.html").write_text("unexpected")
        self.rejected(needs,"Transfer inventory mismatch")
    def test_missing_artifact(self):
        needs=self.needs(["verify","web"]);self.item("web").unlink()
        self.rejected(needs,"Transfer inventory mismatch")
    def test_wrong_commit_even_with_matching_receipt_pin(self):
        needs=self.needs(["verify"]);path=self.incoming/"verify"/transfer.receipt_name("verify")
        r=json.loads(path.read_bytes());r["winfish"]["commit"]="0"*40;path.write_bytes(canonical(r))
        needs["verify"]["outputs"]["transfer_sha"]=digest(path.read_bytes())
        self.rejected(needs,"Transfer identity mismatch")
    def test_wrong_target_scope_even_with_matching_pin(self):
        needs=self.needs(["verify","windows"]);path=self.incoming/"windows"/transfer.receipt_name("windows")
        r=json.loads(path.read_bytes());r["scope"]="full-native-installer-verified";path.write_bytes(canonical(r))
        needs["windows"]["outputs"]["transfer_sha"]=digest(path.read_bytes())
        self.rejected(needs,"Transfer identity mismatch")
    def test_existing_release_never_overwritten(self):
        needs=self.needs(["verify"]);self.out.mkdir();(self.out/"sentinel.txt").write_text("keep")
        with self.assertRaisesRegex(ValueError,"already exists"):self.assemble(needs)
        self.assertEqual((self.out/"sentinel.txt").read_text(),"keep")
    def test_linked_artifact_rejected(self):
        needs=self.needs(["verify","windows"]);path=self.item("windows")
        source=self.case/"external.exe";shutil.copyfile(path,source);path.unlink()
        try:path.symlink_to(source)
        except (OSError,NotImplementedError):self.skipTest("symlink unavailable")
        self.rejected(needs,"Nonregular file")
    def test_ambiguous_debug_and_release_apk_rejected(self):
        path=self.case/"apk";path.mkdir()
        for option in transfer.filename_options("android",self.version):
            for name in option:(path/name).write_bytes(b"ambiguous synthetic")
        with self.assertRaisesRegex(ValueError,"Missing or ambiguous"):
            transfer.seal(path,self.out,"android",self.identity,self.files,proof=self.proof,receipt_sha=self.pin)
        self.assertFalse(self.out.exists())
    def test_changed_outer_apk_even_when_web_payload_still_valid(self):
        path=self.case/"apk";shutil.copytree(self.inputs["android"],path);apk=next(path.glob("*.apk"))
        # A non-web entry changes the outer archive bytes without changing
        # the staged web content, so the old payload-only pin would pass.
        with zipfile.ZipFile(apk,"a") as z:z.writestr("new-native.bin",b"changed native data")
        new=transfer.stage.verify(apk,"apk",self.proof,self.pin,self.f.head,self.f.pop,
            tarball=self.f.npm,manifest_sha=self.manifest,root=self.f.repo)
        self.assertEqual(new["manifestSha256"],self.apk_report["manifestSha256"])
        self.assertNotEqual(new["artifact"],self.apk_report["artifact"])
        with self.assertRaisesRegex(ValueError,"Packaged artifact differs from provenance report"):
            transfer.seal(path,self.out,"android",self.identity,self.files,proof=self.proof,receipt_sha=self.pin)
        self.assertFalse(self.out.exists())
    def test_portable_changed_after_clean_build(self):
        path=self.case/"portable";shutil.copytree(self.inputs["portable"],path);html=next(path.glob("*.html"))
        html.write_bytes(b"X"+html.read_bytes()[1:])
        with self.assertRaisesRegex(ValueError,"Portable artifact differs"):
            transfer.seal(path,self.out,"portable",self.identity,self.files,proof=self.proof,receipt_sha=self.pin)
    def test_desktop_receipt_explicitly_does_not_claim_post_pack(self):
        r=json.loads((self.sealed/"windows"/transfer.receipt_name("windows")).read_bytes())
        self.assertFalse(r["evidence"]["postPackWebPayloadVerified"])
        self.assertEqual(r["scope"],"desktop-asar-and-package-transfer")
        self.assertTrue(r["evidence"]["postPackAppAsarVerified"])
        self.assertEqual(r["evidence"]["embeddedAsarVerifiedArtifacts"],[])
    def test_wrong_stage_report_commit(self):
        proof=self.case/"proof";shutil.copytree(self.proof,proof);path=proof/"stage-provenance.json"
        r=json.loads(path.read_bytes());r["poplib"]["commit"]="0"*40;path.write_bytes(canonical(r))
        with self.assertRaisesRegex(ValueError,"Invalid or unrelated stage provenance"):
            transfer.seal(self.inputs["windows"],self.out,"windows",self.identity,self.files,proof=proof,receipt_sha=self.pin)
    def test_missing_postpack_proof(self):
        proof=self.case/"proof";shutil.copytree(self.proof,proof);(proof/"apk-provenance.json").unlink()
        with self.assertRaisesRegex(ValueError,"Missing, linked or oversized evidence"):
            transfer.seal(self.inputs["android"],self.out,"android",self.identity,self.files,proof=proof,receipt_sha=self.pin)
    def test_missing_desktop_postpack_proof(self):
        proof=self.case/"proof";shutil.copytree(self.desktop_proofs["windows"],proof)
        (proof/"desktop-provenance.json").unlink()
        with self.assertRaisesRegex(ValueError,"Missing, linked or oversized evidence"):
            transfer.seal(self.inputs["windows"],self.out,"windows",self.identity,self.files,proof=proof,receipt_sha=self.pin)
    def test_stale_desktop_package_after_asar_verification(self):
        path=self.case/"linux";shutil.copytree(self.inputs["linux-x64"],path)
        f=next(path.glob("*.tar.gz"));f.write_bytes(f.read_bytes()+b"changed outer")
        with self.assertRaisesRegex(ValueError,"Desktop package differs"):
            transfer.seal(path,self.out,"linux-x64",self.identity,self.files,proof=self.desktop_proofs["linux-x64"],receipt_sha=self.pin)
    def test_wrong_desktop_scope_even_if_pin_recomputed(self):
        needs=self.needs(["verify","linux-x64"]);p=self.incoming/"linux-x64"/transfer.receipt_name("linux-x64")
        r=json.loads(p.read_bytes());r["evidence"]["embeddedAsarVerifiedArtifacts"]=[];p.write_bytes(canonical(r))
        needs["linux-x64"]["outputs"]["transfer_sha"]=digest(p.read_bytes())
        self.rejected(needs,"Missing or invalid desktop ASAR scope")
    def test_strict_assembly_rejects_partial_desktop_container_scope(self):
        needs=self.needs(["verify","linux-x64"])
        with self.assertRaisesRegex(ValueError,"Full native container verification required for release assembly"):
            transfer.assemble(self.incoming,self.out,needs,self.identity,self.files,require_native_containers=True)
        self.assertFalse(self.out.exists())
    def test_empty_native_output_rejected(self):
        path=self.case/"windows";shutil.copytree(self.inputs["windows"],path);next(path.glob("*.exe")).write_bytes(b"")
        with self.assertRaisesRegex(ValueError,"Empty release artifact"):
            transfer.seal(path,self.out,"windows",self.identity,self.files,proof=self.proof,receipt_sha=self.pin)
if __name__=="__main__":unittest.main(verbosity=2)
