#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
import io,json,pathlib,subprocess,sys,tempfile,unittest,zipfile
ROOT=pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"scripts"))
from client_source import committed_sources,archive_bytes,verify_archive,write_new_or_identical,IDENTITY,canonical,safe_name
P=pathlib.Path
def git(repo,*args):
    return subprocess.check_output(["git","-c","user.name=QA","-c","user.email=qa@example.invalid",*args],cwd=repo,stderr=subprocess.STDOUT).decode().strip()
def put(repo,name,text):
    p=repo/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(text,encoding="utf-8")
def commit(repo):
    git(repo,"add","-A");git(repo,"commit","-qm","fixture");return git(repo,"rev-parse","HEAD")
class SourceProof(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix="winfish-source-test-")
        self.addCleanup(self.tmp.cleanup)
        self.root=P(self.tmp.name)/"game";self.root.mkdir()
        git(self.root,"init","-q")
        self.sub=self.root/"poplib-web";self.sub.mkdir();git(self.sub,"init","-q")
        put(self.sub,"package.json",'{"version":"0.6.2"}');put(self.sub,"code.ts","export const sample=1;\n")
        self.pop=commit(self.sub)
        put(self.root,"package.json",'{"version":"0.25.43"}')
        put(self.root,".gitattributes","hidden.txt export-ignore\nversion.txt export-subst\n")
        put(self.root,"hidden.txt","committed\n");put(self.root,"version.txt","$Format:%H$\n")
        self.head=commit(self.root)
    def sources(self):return committed_sources(self.root,self.head,self.pop)
    def test_exact_git_blobs_not_checkout_or_export_filters(self):
        put(self.root,"package.json",'{"version":"9.9.9"}');put(self.root,"hidden.txt","dirty\n")
        put(self.root,"untracked.txt","ignored")
        identity,files=self.sources()
        self.assertEqual(identity["gameVersion"],"0.25.43")
        self.assertEqual(files["winfish-web/hidden.txt"],b"committed\n")
        self.assertEqual(files["winfish-web/version.txt"],b"$Format:%H$\n")
        self.assertNotIn("winfish-web/untracked.txt",files)
    def test_independent_archives_are_byte_identical(self):
        i,f=self.sources();a=archive_bytes(i,f);j,g=self.sources();b=archive_bytes(j,g)
        self.assertEqual(a,b);self.assertEqual(verify_archive(a,i,f)["sourceFiles"],len(f))
    def test_wrong_expected_commit_rejected(self):
        with self.assertRaisesRegex(ValueError,"WinFish commit mismatch"):committed_sources(self.root,"0"*40)
    def test_wrong_framework_commit_rejected(self):
        put(self.sub,"code.ts","export const sample=2;\n");commit(self.sub)
        with self.assertRaisesRegex(ValueError,"gitlink"):committed_sources(self.root)
    def test_changed_blob_rejected_even_with_matching_size(self):
        i,f=self.sources();bad=dict(f);bad["winfish-web/hidden.txt"]=b"COMMITTED\n"
        with self.assertRaisesRegex(ValueError,"content mismatch"):verify_archive(archive_bytes(i,bad),i,f)
    def test_wrong_embedded_source_identity_rejected(self):
        i,f=self.sources();bad={**i,"winfish":{**i["winfish"],"commit":"0"*40}}
        with self.assertRaisesRegex(ValueError,"content mismatch"):verify_archive(archive_bytes(bad,f),i,f)
    def test_missing_source_rejected(self):
        i,f=self.sources();bad=dict(f);del bad["winfish-web/hidden.txt"]
        with self.assertRaisesRegex(ValueError,"inventory mismatch"):verify_archive(archive_bytes(i,bad),i,f)
    def test_duplicate_archive_member_rejected(self):
        i,f=self.sources();raw=io.BytesIO(archive_bytes(i,f))
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            with zipfile.ZipFile(raw,"a") as z:z.writestr("winfish-web/hidden.txt","duplicate")
        with self.assertRaisesRegex(ValueError,"inventory mismatch"):verify_archive(raw.getvalue(),i,f)
    def test_existing_different_artifact_not_overwritten(self):
        path=P(self.tmp.name)/"out.zip";write_new_or_identical(path,b"old");write_new_or_identical(path,b"old")
        with self.assertRaisesRegex(ValueError,"Different output"):write_new_or_identical(path,b"new")
        self.assertEqual(path.read_bytes(),b"old")
    def test_git_replace_ref_cannot_change_committed_source(self):
        original,files=self.sources()
        put(self.root,"hidden.txt","replacement\\n");replacement=commit(self.root)
        git(self.root,"checkout","--detach",self.head)
        git(self.root,"replace",self.head,replacement)
        actual,blobs=self.sources()
        self.assertEqual(actual,original);self.assertEqual(blobs,files)
    def test_nonportable_source_paths_rejected(self):
        for name in ["../a","/root","foo\\\\bar","winfish-web/.git/config","dist/x:stream","dir/aux.txt","dir/trailing.","dir/space "]:
            self.assertFalse(safe_name(name),name)
        self.assertTrue(safe_name("docs/中文说明.md"))
    def test_nonregular_git_source_rejected(self):
        git(self.root,"update-index","--add","--cacheinfo","120000,"+git(self.root,"rev-parse","HEAD:hidden.txt")+",link.txt")
        git(self.root,"commit","-qm","nonregular")
        with self.assertRaisesRegex(ValueError,"Unsupported source entry"):committed_sources(self.root)
if __name__=="__main__":unittest.main(verbosity=2)
