#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Synthetic protocol contracts. No real 7-Zip or installer execution."""
import importlib.util,json,os,pathlib,shutil,struct,sys,tempfile,unittest
P=pathlib.Path
def module(name):
    spec=importlib.util.spec_from_file_location(name.replace("-","_"),P(__file__).with_name(name+".py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
qa=module("desktop-asar-test")
from native_container import Reader,verify_container,appimage_extent,parse_listing,bounded_command,Blocked
from client_source import canonical,digest
def listing(kind,items):
    return ("SYNTHETIC TECHNICAL LISTING - NOT 7-ZIP\n--\nType = "+kind+"\n\n----------\n"+
            "\n\n".join("\n".join(k+" = "+str(v) for k,v in row.items()) for row in items)+"\n").encode()
def item(name,raw,**kwargs):return {"Path":name,"Size":len(raw),"Folder":"-","Attributes":"A -rw-r--r--",**kwargs}
def appimage(machine=62,padding=4):
    ident=b"\x7fELF\x02\x01\x01\x00AI\x02"+b"\0"*5
    header=ident+struct.pack("<HHIQQQIHHHHHH",2,machine,1,0,0,64,0,64,56,0,64,1,0)
    sq=bytearray(96);sq[:4]=b"hsqs";struct.pack_into("<HH",sq,28,4,0);struct.pack_into("<Q",sq,40,96)
    return header+b"\0"*64+sq+b"\0"*padding,bytes(sq)
FAKE="""import hashlib,json,sys
from pathlib import Path
# Explicit synthetic reader. Never decodes a real archive.
root=Path(__file__).parent
args=sys.argv[1:];i=args.index("--");path=Path(args[i+1])
key=hashlib.sha256(path.read_bytes()).hexdigest()
row=json.loads((root/"synthetic-map.json").read_bytes())[key]
if args[0]=="l":
    sys.stdout.buffer.write((root/row["listing"]).read_bytes())
elif args[0]=="x":
    assert "-so" in args and "-spd" in args and len(args)==i+3
    sys.stdout.buffer.write((root/row["members"][args[i+2]]).read_bytes())
else:raise AssertionError("Unexpected test command")
"""
class NativeContainers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        qa.fixture.StageProof.setUpClass();cls.addClassCleanup(qa.fixture.StageProof.doClassCleanups)
        cls.f=qa.fixture.StageProof
        prior=qa.asar.stage.verify(cls.f.staged,"stage",cls.f.proof,cls.f.pin,cls.f.head,cls.f.pop,
            tarball=cls.f.npm,manifest_sha=cls.f.manifest,root=cls.f.repo)
        (cls.f.proof/"stage-provenance.json").write_bytes(canonical(prior))
        cls.raw=qa.encode(qa.application_files(cls.f.staged,cls.f.files))
        cls.expected={"bytes":len(cls.raw),"sha256":digest(cls.raw)}
    def setUp(self):
        if os.name=="nt":self.skipTest("Unix synthetic executable helper; Windows real reader untested")
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=P(self.tmp.name)
        self.exe=self.root/"synthetic-reader-not-7zip";self.exe.write_text("#!"+sys.executable+" -S\n"+FAKE);self.exe.chmod(0o700)
        self.map={};self.counter=0
        self.reader=Reader(self.exe,digest(self.exe.read_bytes()),timeout=3)
    def register(self,raw,kind,members,*,extra=()):
        self.counter+=1;prefix=str(self.counter)
        rec={"listing":prefix+"-listing","members":{}};rows=[]
        for i,(name,value) in enumerate(members.items()):
            dest=prefix+"-member-"+str(i);(self.root/dest).write_bytes(value)
            rec["members"][name]=dest;rows.append(item(name,value))
        (self.root/rec["listing"]).write_bytes(listing(kind,[*rows,*extra]))
        self.map[digest(raw)]=rec;(self.root/"synthetic-map.json").write_bytes(canonical(self.map))
    def make(self,target,*,asar_bytes=None,extra=()):
        data=self.raw if asar_bytes is None else asar_bytes
        if target=="windows":
            raw=b"MZ SYNTHETIC TEST EXE";inner=b"7z\xbc\xaf\x27\x1c SYNTHETIC NESTED"
            self.register(raw,"Nsis",{"$PLUGINSDIR\\app-64.7z":inner})
            self.register(inner,"7z",{"resources\\app.asar":data},extra=extra);ext=".exe"
        elif target.startswith("linux"):
            raw,inner=appimage(62 if target=="linux-x64" else 183)
            self.register(inner,"SquashFS",{"resources/app.asar":data},extra=extra);ext=".AppImage"
        else:
            raw=b"koly"+b"\0"*508;inner=b"\0"*1024+b"H+"+b"\0"*100
            self.register(raw,"Dmg",{"0.hfs":inner})
            self.register(inner,"HFS",{"WinFish Web.app/Contents/Resources/app.asar":data},extra=extra);ext=".dmg"
        path=self.root/("synthetic"+ext);path.write_bytes(raw);return path
    def test_all_five_targets_protocol_and_hashes(self):
        for target in qa.asar.DESKTOP:
            path=self.make(target);r=verify_container(path,self.expected,self.reader,target)
            self.assertTrue(r["embeddedAsarVerified"])
            self.assertEqual(r["artifact"]["sha256"],digest(path.read_bytes()))
            self.assertEqual(r["containerChain"][-1]["record"],self.expected)
    def test_same_size_tamper_rejected(self):
        path=self.make("windows",asar_bytes=b"X"+self.raw[1:])
        with self.assertRaisesRegex(ValueError,"Embedded ASAR SHA256"):verify_container(path,self.expected,self.reader,"windows")
    def test_wrong_asar_size_rejected(self):
        path=self.make("macos-x64",asar_bytes=self.raw+b"x")
        with self.assertRaisesRegex(ValueError,"Embedded ASAR size"):verify_container(path,self.expected,self.reader,"macos-x64")
    def test_unpacked_and_duplicate_asar(self):
        for name in ("resources/app.asar.unpacked/x","other/resources/app.asar"):
            path=self.make("linux-x64",extra=[item(name,b"x")])
            with self.assertRaises(ValueError):verify_container(path,self.expected,self.reader,"linux-x64")
    def test_linked_ancestor_rejected(self):
        path=self.make("linux-x64",extra=[{"Path":"resources","Folder":"+","Attributes":"D lrwxrwxrwx","Size":"0"}])
        with self.assertRaisesRegex(ValueError,"Non-directory or aliased"):verify_container(path,self.expected,self.reader,"linux-x64")
    def test_listing_rejects_duplicates_and_path_traversal(self):
        for names in (["a","A"],["../bad"],["C:\\bad"],["foo\\..\\bad"],["a/aux.txt"]):
            with self.assertRaises(ValueError):parse_listing(listing("7z",[item(n,b"x") for n in names]))
    def test_listing_requires_archive_type_and_unique_properties(self):
        for raw in (b"not a listing",listing("7z",[item("a",b"x")]).replace(b"Size = 1",b"Size = 1\nSize = 1")):
            with self.assertRaises(ValueError):parse_listing(raw)
    def test_wrong_reader_hash_and_missing_reader(self):
        with self.assertRaisesRegex(ValueError,"Reader executable SHA256"):Reader(self.exe,"0"*64)
        with self.assertRaises(Blocked):Reader(self.root/"missing","0"*64)
    def test_changed_reader_rejected(self):
        path=self.make("windows");self.exe.write_bytes(self.exe.read_bytes()+b"\n")
        with self.assertRaisesRegex(ValueError,"Reader executable changed"):verify_container(path,self.expected,self.reader,"windows")
    def test_elf_offset_no_magic_scan(self):
        raw,_=appimage();path=self.root/"image";path.write_bytes(raw)
        self.assertEqual(appimage_extent(path),(128,96,62))
        data=bytearray(raw);data[20:24]=b"hsqs";data[128:132]=b"nope";path.write_bytes(data)
        with self.assertRaisesRegex(ValueError,"computed AppImage offset"):appimage_extent(path)
    def test_real_elf_header_with_synthetic_filesystem_suffix(self):
        # A real system ELF's section/segment headers, no execution.
        binary=shutil.which("true")
        if binary is None:self.skipTest("No local ELF sample")
        original=P(binary).read_bytes()
        if original[:7]!=b"\x7fELF\x02\x01\x01":self.skipTest("Not a 64-bit little-endian ELF")
        eh=struct.unpack_from("<HHIQQQIHHHHHH",original,16)
        if eh[1] not in (62,183):self.skipTest("Unsupported architecture")
        image=bytearray(original);image[8:11]=b"AI\x02"
        _,superblock=appimage()
        path=self.root/"real-elf-synthetic-squashfs";path.write_bytes(image+superblock)
        self.assertEqual(appimage_extent(path),(len(original),96,eh[1]))
    def test_elf_truncation_or_nonzero_trailing_bytes(self):
        raw,_=appimage();path=self.root/"image"
        for b in (raw[:100],raw[:-10],raw[:-1]+b"x",raw+b"x"):
            path.write_bytes(b)
            with self.assertRaises(ValueError):appimage_extent(path)
    def test_elf_architecture_matches_target(self):
        path=self.make("linux-arm64")
        with self.assertRaisesRegex(ValueError,"architecture mismatch"):verify_container(path,self.expected,self.reader,"linux-x64")
    def test_decoder_output_bound(self):
        with self.assertRaisesRegex(ValueError,"output exceeds limit"):
            bounded_command([sys.executable,"-S","-c","import sys;sys.stdout.buffer.write(b'x'*200000)"],self.root/"out",64,3)
    def test_decoder_nonzero_and_diagnostic_rejected(self):
        for i,code in enumerate(("raise SystemExit(1)","import sys;sys.stderr.write('warning')")):
            with self.assertRaises(ValueError):bounded_command([sys.executable,"-S","-c",code],self.root/str(i),64,3)
    def test_decoder_timeout(self):
        with self.assertRaisesRegex(ValueError,"timed out"):bounded_command([sys.executable,"-S","-c","import time;time.sleep(5)"],self.root/"out",64,1)
    def test_full_source_proof_and_strict_seal(self):
        out=self.root/"output";out.mkdir()
        qa.write_report(out,"linux-x64",self.f.proof,self.f.pin,self.f.manifest,self.f)
        transfer=qa.module("release-transfer")
        with self.assertRaisesRegex(ValueError,"Full native container verification required"):
            transfer.seal(out,self.root/"partial-seal","linux-x64",self.f.identity,self.f.files,
                proof=self.f.proof,receipt_sha=self.f.pin,require_native_containers=True)
        src=self.make("linux-x64");shutil.copyfile(src,next(out.glob("*.AppImage")))
        proof=qa.asar.verify(out/"app.asar",out,"linux-x64",self.f.proof,self.f.pin,self.f.manifest,self.f.head,self.f.pop,
            tarball=self.f.npm,root=self.f.repo,native_reader=self.reader)
        self.assertTrue(proof["allContainerAsarsVerified"])
        (self.f.proof/"desktop-provenance.json").write_bytes(canonical(proof))
        result=transfer.seal(out,self.root/"full-seal","linux-x64",self.f.identity,self.f.files,
            proof=self.f.proof,receipt_sha=self.f.pin,require_native_containers=True)
        sealed,_=transfer.inspect_transfer(self.root/"full-seal","linux-x64",result["receiptSha256"],self.f.identity)
        self.assertTrue(sealed["evidence"]["allContainerAsarsVerified"])
        self.assertEqual(len(sealed["evidence"]["embeddedAsarVerifiedArtifacts"]),2)
        self.assertEqual(len(sealed["evidence"]["nativeContainerEvidence"]),1)
        # Ensure a coherent, re-pinned but malformed chain is still rejected.
        receipt_path=self.root/"full-seal/transfer-linux-x64.json"
        rec=json.loads(receipt_path.read_bytes());detail=next(iter(rec["evidence"]["nativeContainerEvidence"].values()))
        detail["containerChain"][0]["format"]="unrelated";receipt_path.write_bytes(canonical(rec))
        with self.assertRaisesRegex(ValueError,"native container evidence"):
            transfer.inspect_transfer(self.root/"full-seal","linux-x64",digest(receipt_path.read_bytes()),self.f.identity)
    def test_separate_mode_link_is_rejected(self):
        path=self.make("linux-x64",extra=[{"Path":"resources","Folder":"+","Mode":"lrwxrwxrwx","Size":"0"}])
        with self.assertRaisesRegex(ValueError,"Non-directory or aliased"):verify_container(path,self.expected,self.reader,"linux-x64")
if __name__=="__main__":unittest.main(verbosity=2)
