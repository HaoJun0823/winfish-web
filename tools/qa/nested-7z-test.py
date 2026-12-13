#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Actual libarchive 7z encoder/decoder tests. Not an NSIS build or smoke."""
import argparse,ctypes as C,importlib.util,json,pathlib,sys,tempfile,unittest
P=pathlib.Path
def module(name):
    spec=importlib.util.spec_from_file_location(name.replace("-","_"),P(__file__).with_name(name+".py"))
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
decoder=module("verify-nested-7z")
qa=module("desktop-asar-test")
from client_source import digest
from native_container import record

def write_7z(path,library,items,*,compression="lzma2"):
    """Test-only encoder. Entries are real 7z files compressed by libarchive."""
    lib=C.CDLL(str(library));bind=decoder.bind;ptr=C.c_void_p;ip=C.c_int;strp=C.c_char_p
    new=bind(lib,"archive_write_new",ptr)
    fmt=bind(lib,"archive_write_set_format_7zip",ip,ptr)
    options=bind(lib,"archive_write_set_options",ip,ptr,strp)
    opening=bind(lib,"archive_write_open_filename",ip,ptr,strp)
    header=bind(lib,"archive_write_header",ip,ptr,ptr)
    data=bind(lib,"archive_write_data",C.c_ssize_t,ptr,ptr,C.c_size_t)
    close=bind(lib,"archive_write_close",ip,ptr);free=bind(lib,"archive_write_free",ip,ptr)
    err=bind(lib,"archive_error_string",strp,ptr)
    enew=bind(lib,"archive_entry_new",ptr)
    efree=bind(lib,"archive_entry_free",None,ptr)
    name=bind(lib,"archive_entry_set_pathname_utf8",None,ptr,strp)
    size=bind(lib,"archive_entry_set_size",None,ptr,C.c_int64)
    typ=bind(lib,"archive_entry_set_filetype",None,ptr,C.c_uint)
    perm=bind(lib,"archive_entry_set_perm",None,ptr,C.c_int)
    link=bind(lib,"archive_entry_set_symlink",None,ptr,strp)
    a=new()
    def ok(n):
        if n!=0:raise ValueError((err(a) or b"archive writer failed").decode())
    try:
        ok(fmt(a));ok(options(a,("compression="+compression).encode()));ok(opening(a,str(path).encode()))
        for path_name,value,kind in items:
            e=enew()
            try:
                name(e,path_name.encode("utf8"));typ(e,kind);perm(e,0o755 if kind==0o040000 else 0o644)
                size(e,len(value) if kind==0o100000 else 0)
                if kind==0o120000:link(e,value)
                ok(header(a,e))
                if kind==0o100000 and value:
                    b=C.create_string_buffer(value)
                    if data(a,b,len(value))!=len(value):raise ValueError("Archive writer short write")
            finally:efree(e)
        ok(close(a))
    finally:free(a)

class RealNested7z(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        qa.fixture.StageProof.setUpClass();cls.addClassCleanup(qa.fixture.StageProof.doClassCleanups)
        f=qa.fixture.StageProof
        cls.raw=qa.encode(qa.application_files(f.staged,f.files))
        cls.expected={"bytes":len(cls.raw),"sha256":digest(cls.raw)}
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=P(self.tmp.name)
    def make(self,*,items=None,compression="lzma2"):
        path=self.root/"app-64.7z"
        write_7z(path,LIBRARY,items if items is not None else [
            ("resources",b"",0o040000),("resources/app.asar",self.raw,0o100000),
            ("chrome_100_percent.pak",b"real compression fixture"*100,0o100000),
            ("locales/测试.pak",b"unicode path",0o100000)],compression=compression)
        return path
    def decode(self,path,expected=None):return decoder.decode(path,self.expected if expected is None else expected,LIBRARY,PIN)
    def test_actual_lzma2_7z(self):
        path=self.make();r=self.decode(path)
        self.assertEqual(r["format"],"7z");self.assertEqual(r["asar"],self.expected)
        self.assertEqual(r["archive"],record(path));self.assertEqual(r["entries"],4)
    def test_actual_lzma_deflate_and_copy(self):
        for method in ("lzma1","deflate","copy"):
            with self.subTest(method=method):
                path=self.make(compression=method);self.assertEqual(self.decode(path)["asar"],self.expected)
    def test_actual_reencoded_tamper(self):
        path=self.make(items=[("resources/app.asar",b"X"+self.raw[1:],0o100000)])
        with self.assertRaisesRegex(ValueError,"Independent embedded ASAR identity mismatch"):self.decode(path)
    def test_wrong_pin(self):
        path=self.make()
        with self.assertRaisesRegex(ValueError,"Libarchive library SHA256 mismatch"):
            decoder.decode(path,self.expected,LIBRARY,"0"*64)
    def test_missing_and_duplicate_candidate(self):
        for items in [[("other",b"x",0o100000)],
                      [("resources/app.asar",self.raw,0o100000),("other/resources/app.asar",self.raw,0o100000)]]:
            with self.assertRaisesRegex(ValueError,"exactly one container ASAR"):self.decode(self.make(items=items))
    def test_sidecar(self):
        path=self.make(items=[("resources/app.asar",self.raw,0o100000),("resources/app.asar.unpacked/x",b"x",0o100000)])
        with self.assertRaisesRegex(ValueError,"External ASAR content"):self.decode(path)
    def test_nonregular_entry(self):
        path=self.make(items=[("resources/app.asar",self.raw,0o100000),("another",b"elsewhere",0o120000)])
        with self.assertRaisesRegex(ValueError,"Linked, encrypted|Nonregular"):self.decode(path)
    def test_case_collision(self):
        path=self.make(items=[("resources/app.asar",self.raw,0o100000),("Resources/APP.ASAR",self.raw,0o100000)])
        with self.assertRaisesRegex(ValueError,"Duplicate/colliding"):self.decode(path)
    def test_bad_path(self):
        path=self.make(items=[("../bad",b"x",0o100000),("resources/app.asar",self.raw,0o100000)])
        with self.assertRaisesRegex(ValueError,"Unsafe archive member path"):self.decode(path)
    def test_truncated_real_7z(self):
        path=self.make();path.write_bytes(path.read_bytes()[:-8])
        with self.assertRaises(ValueError):self.decode(path)
    def test_independent_crosscheck_requires_same_member(self):
        from native_container import crosscheck_7z
        archive=self.make()
        result=crosscheck_7z(archive,self.expected,LIBRARY,PIN,self.root,10)
        self.assertEqual(result["member"],"resources/app.asar")
        self.assertEqual(result["asar"],self.expected)
    def test_real_7z_inside_synthetic_nsis_protocol(self):
        # Only the outer NSIS/7-Zip command channel is simulated. The
        # libarchive worker actually decodes the real nested archive.
        fixture=module("native-container-test")
        case=fixture.NativeContainers("test_all_five_targets_protocol_and_hashes")
        case.setUp()
        try:
            from native_container import verify_container
            outer=b"MZ SYNTHETIC NSIS PROTOCOL ONLY"
            archive=self.make();inner=archive.read_bytes()
            case.register(outer,"Nsis",{"$PLUGINSDIR\\app-64.7z":inner})
            case.register(inner,"7z",{"resources\\app.asar":self.raw})
            exe=case.root/"synthetic.exe";exe.write_bytes(outer)
            result=verify_container(exe,self.expected,case.reader,"windows",nested_7z=(LIBRARY,PIN))
            self.assertEqual(result["containerChain"][0]["independent7z"]["asar"],self.expected)
            transfer=qa.module("release-transfer")
            transfer.validate_native_evidence("synthetic.exe",result,self.expected)
            invalid=json.loads(json.dumps(result))
            invalid["containerChain"][0]["independent7z"]["archive"]["sha256"]="0"*64
            with self.assertRaisesRegex(ValueError,"Invalid independent nested 7z evidence"):
                transfer.validate_native_evidence("synthetic.exe",invalid,self.expected)
            # A fabricated main reader can claim the expected bytes even
            # if the real nested archive contains different bytes.
            inner=self.make(items=[("resources/app.asar",b"X"+self.raw[1:],0o100000)]).read_bytes()
            case.register(outer,"Nsis",{"$PLUGINSDIR\\app-64.7z":inner})
            case.register(inner,"7z",{"resources\\app.asar":self.raw})
            self.assertTrue(verify_container(exe,self.expected,case.reader,"windows")["embeddedAsarVerified"])
            with self.assertRaisesRegex(ValueError,"Archive reader failed"):
                verify_container(exe,self.expected,case.reader,"windows",nested_7z=(LIBRARY,PIN))
        finally:case.doCleanups()
    def test_non_asar_crc_failure(self):
        # COPY mode allows locating a unique literal in a non-ASAR member.
        # Change only its packed data, leaving original header/CRC intact.
        unique=b"WINFISH-NON-ASAR-CRC-CONTROL-2026"*32
        path=self.make(items=[("resources/app.asar",self.raw,0o100000),("other.bin",unique,0o100000)],compression="copy")
        raw=path.read_bytes();i=raw.find(unique);self.assertGreaterEqual(i,0)
        path.write_bytes(raw[:i]+bytes([raw[i]^1])+raw[i+1:])
        with self.assertRaisesRegex(ValueError,"Read 7z data|Read 7z header"):self.decode(path)
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--library",type=P,required=True);p.add_argument("--library-sha256",required=True)
    a=p.parse_args();LIBRARY=a.library;PIN=a.library_sha256
    if record(LIBRARY,256*1024*1024)["sha256"]!=PIN:raise SystemExit("Wrong library identity")
    unittest.main(argv=[sys.argv[0]],verbosity=2)
