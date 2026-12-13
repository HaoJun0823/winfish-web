#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Synthetic ASAR binary layouts, actual provenance gates, no Electron."""
import hashlib,importlib.util,io,json,pathlib,struct,tarfile,tempfile,unittest,zipfile
P=pathlib.Path
def module(name):
    spec=importlib.util.spec_from_file_location(name.replace("-","_"),P(__file__).with_name(name+".py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
asar=module("verify-desktop-asar")
fixture=module("stage-provenance-test")
from client_source import canonical,digest
def pickle_string(text):
    string=text.encode("utf8")
    padded=string+b"\0"*((-len(string))%4)
    return struct.pack("<II",4+len(padded),len(string))+padded
def pack(tree,body):
    header=pickle_string(json.dumps(tree,separators=(",",":")))
    return struct.pack("<II",4,len(header))+header+body
def encode(files,mutate=None):
    tree={"files":{}};body=bytearray()
    for path,raw in sorted(files.items()):
        current=tree["files"]
        parts=path.split("/")
        for name in parts[:-1]:current=current.setdefault(name,{"files":{}})["files"]
        n=4*1024*1024
        current[parts[-1]]={"size":len(raw),"offset":str(len(body)),
            "integrity":{"algorithm":"SHA256","hash":digest(raw),"blockSize":n,
                         "blocks":[digest(raw[i:i+n]) for i in range(0,len(raw),n)]}}
        body.extend(raw)
    if mutate:mutate(tree,body)
    return pack(tree,body)
def application_files(staged,files,*,strip=True):
    app={f"web/{f.relative_to(staged).as_posix()}":f.read_bytes() for f in staged.rglob("*") if f.is_file()}
    app["main.cjs"]=files["winfish-web/packaging/windows/main.cjs"]
    pkg=json.loads(files["winfish-web/packaging/windows/package.json"])
    if strip:
        for name in ["build","scripts","devDependencies"]:pkg.pop(name,None)
    app["package.json"]=canonical(pkg)
    return app
def desktop_artifacts(output,target,version,raw):
    transfer=module("release-transfer")
    output.mkdir(exist_ok=True)
    for name in next(iter(transfer.filename_options(target,version))):
        path=output/name
        if name.endswith(".zip"):
            with zipfile.ZipFile(path,"w",compression=zipfile.ZIP_DEFLATED) as z:
                z.writestr("WinFish Web.app/Contents/Resources/app.asar",raw)
                link=zipfile.ZipInfo("WinFish Web.app/Contents/Frameworks/Example.framework/Versions/Current")
                link.create_system=3;link.external_attr=0o120777<<16;z.writestr(link,"A")
        elif name.endswith(".tar.gz"):
            with tarfile.open(path,"w:gz") as t:
                i=tarfile.TarInfo("WinFish Web/resources/app.asar");i.size=len(raw);t.addfile(i,io.BytesIO(raw))
        else:path.write_bytes(b"SYNTHETIC QA ONLY - NON-RUNNABLE "+name.encode())
def write_report(output,target,proof,pin,manifest,f):
    app=application_files(f.staged,f.files)
    raw=encode(app);path=output/"app.asar";path.write_bytes(raw)
    desktop_artifacts(output,target,f.identity["gameVersion"],raw)
    result=asar.verify(path,output,target,proof,pin,manifest,f.head,f.pop,tarball=f.npm,root=f.repo)
    (proof/"desktop-provenance.json").write_bytes(canonical(result));return result

class DesktopAsar(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture.StageProof.setUpClass();cls.addClassCleanup(fixture.StageProof.doClassCleanups)
        cls.f=fixture.StageProof
        cls.app=application_files(cls.f.staged,cls.f.files)
        cls.raw=encode(cls.app)
        cls.expected=asar.stage.source_projection(cls.f.files,json.loads((cls.f.proof/"receipt.json").read_bytes())["outputs"])
        vendor,_=asar.stage.vendor_projection(cls.f.files,cls.f.npm)
        cls.expected.update(vendor)
        prior=asar.stage.verify(cls.f.staged,"stage",cls.f.proof,cls.f.pin,cls.f.head,cls.f.pop,
            tarball=cls.f.npm,manifest_sha=cls.f.manifest,root=cls.f.repo)
        (cls.f.proof/"stage-provenance.json").write_bytes(canonical(prior))
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.path=P(self.tmp.name)
    def compare(self,raw=None):
        return asar.compare_asar(self.raw if raw is None else raw,self.expected,self.f.files,self.f.identity["gameVersion"],self.f.manifest)
    def test_exact_wrapper_and_web(self):
        r=self.compare();self.assertEqual(r["applicationFiles"],len(self.expected)+3)
        self.assertEqual(r["asar"]["sha256"],digest(self.raw));self.assertEqual(r["wrapper"]["entry"],"main.cjs")
    def test_unstripped_metadata_also_valid(self):
        self.compare(encode(application_files(self.f.staged,self.f.files,strip=False)))
    def test_all_five_desktop_targets(self):
        for target in asar.DESKTOP:
            out=self.path/target;out.mkdir()
            result=write_report(out,target,self.f.proof,self.f.pin,self.f.manifest,self.f)
            self.assertEqual(result["target"],target)
            self.assertEqual(sum(a["embeddedAsarVerified"] for a in result["artifacts"]),0 if target=="windows" else 1)
    def test_changed_main_even_with_correct_asar_hashes(self):
        app=dict(self.app);app["main.cjs"]+=b"\n// changed"
        with self.assertRaisesRegex(ValueError,"main.cjs differs"):self.compare(encode(app))
    def test_changed_package_runtime_entry(self):
        app=dict(self.app);obj=json.loads(app["package.json"]);obj["main"]="other.cjs";app["package.json"]=canonical(obj)
        with self.assertRaisesRegex(ValueError,"metadata mismatch"):self.compare(encode(app))
    def test_unexpected_runtime_metadata(self):
        app=dict(self.app);obj=json.loads(app["package.json"]);obj["type"]="module";app["package.json"]=canonical(obj)
        with self.assertRaisesRegex(ValueError,"Unexpected packaged wrapper"):self.compare(encode(app))
    def test_changed_vendor_with_correct_asar_integrity(self):
        app=dict(self.app);app["web/vendor/pixi.mjs"]+=b"x"
        with self.assertRaisesRegex(ValueError,"Web origin mismatch"):self.compare(encode(app))
    def test_wrong_manifest_even_if_web_unchanged(self):
        app=dict(self.app);app["web/bundle-info.json"]+=b" "
        with self.assertRaisesRegex(ValueError,"manifest SHA256 mismatch"):self.compare(encode(app))
    def test_missing_and_extra_entries(self):
        for action in ("delete","add"):
            app=dict(self.app)
            if action=="delete":del app["web/dist/index.js"]
            else:app["other.cjs"]=b"x"
            with self.assertRaisesRegex(ValueError,"inventory mismatch"):self.compare(encode(app))
    def test_invalid_pickle_header_and_truncation(self):
        for raw in (b"",b"\0"*16,self.raw[:20],self.raw[:-1],b"\x05"+self.raw[1:]):
            with self.assertRaises(ValueError):asar.parse_asar(raw)
    def test_duplicate_json_key(self):
        header=pickle_string('{"files":{},"files":{}}')
        with self.assertRaisesRegex(ValueError,"Duplicate JSON key"):asar.parse_asar(struct.pack("<II",4,len(header))+header)
    def test_unsafe_and_case_colliding_paths(self):
        for files in ({"../bad":b"x"},{"main.cjs":b"a","MAIN.cjs":b"b"}):
            with self.assertRaisesRegex(ValueError,"Unsafe or colliding"):asar.parse_asar(encode(files))
    def test_links_and_unpacked_nodes(self):
        for node in ({"link":"main.cjs"},{"size":1,"unpacked":True}):
            with self.assertRaisesRegex(ValueError,"links or unpacked"):
                asar.parse_asar(pack({"files":{"evil":node}},b"x"))
    def test_overlaps_and_trailing_data(self):
        with self.assertRaisesRegex(ValueError,"Overlapping"):
            asar.parse_asar(pack({"files":{"a":{"size":2,"offset":"0"},"b":{"size":2,"offset":"1"}}},b"abc"))
        with self.assertRaisesRegex(ValueError,"trailing"):asar.parse_asar(self.raw+b"x")
    def test_embedded_integrity_blocks(self):
        def mutate(tree,body):tree["files"]["main.cjs"]["integrity"]["blocks"][0]="0"*64
        with self.assertRaisesRegex(ValueError,"block integrity mismatch"):asar.parse_asar(encode(self.app,mutate))
    def test_external_unpacked_dir(self):
        path=self.path/"app.asar";path.write_bytes(self.raw);(self.path/"app.asar.unpacked").mkdir()
        with self.assertRaisesRegex(ValueError,"External ASAR unpacked"):asar.read_asar(path)
    def test_outer_zip_same_size_wrong_asar(self):
        path=self.path/"app.zip"
        with zipfile.ZipFile(path,"w") as z:z.writestr("A.app/Contents/Resources/app.asar",b"X"+self.raw[1:])
        with self.assertRaisesRegex(ValueError,"SHA256 mismatch"):asar.embedded_asar(path,"zip",{"bytes":len(self.raw),"sha256":digest(self.raw)})
    def test_archive_sidecar_or_multiple_asar_rejected(self):
        for name in ("A.app/Contents/Resources/app.asar.unpacked/native.node","B.app/Contents/Resources/app.asar"):
            path=self.path/"app.zip"
            with zipfile.ZipFile(path,"w") as z:
                z.writestr("A.app/Contents/Resources/app.asar",self.raw);z.writestr(name,b"x")
            with self.assertRaises(ValueError):asar.embedded_asar(path,"zip",{"bytes":len(self.raw),"sha256":digest(self.raw)})
    def test_archive_linked_ancestor_rejected(self):
        path=self.path/"app.tar.gz"
        with tarfile.open(path,"w:gz") as t:
            i=tarfile.TarInfo("App/resources");i.type=tarfile.SYMTYPE;i.linkname="elsewhere";t.addfile(i)
            i=tarfile.TarInfo("App/resources/app.asar");i.size=len(self.raw);t.addfile(i,io.BytesIO(self.raw))
        with self.assertRaisesRegex(ValueError,"ASAR ancestor"):
            asar.embedded_asar(path,"tar",{"bytes":len(self.raw),"sha256":digest(self.raw)})
    def test_prior_report_identity_required(self):
        prior=self.f.proof/"stage-provenance.json";old=prior.read_bytes()
        try:
            doc=json.loads(old);doc["manifestSha256"]="0"*64;prior.write_bytes(canonical(doc))
            out=self.path/"windows";out.mkdir()
            with self.assertRaisesRegex(ValueError,"pre-pack proof"):write_report(out,"windows",self.f.proof,self.f.pin,self.f.manifest,self.f)
        finally:prior.write_bytes(old)
if __name__=="__main__":unittest.main(verbosity=2)
