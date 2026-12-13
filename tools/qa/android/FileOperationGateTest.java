// SPDX-License-Identifier: AGPL-3.0-only
package io.github.haojun0823.winfishweb;

public final class FileOperationGateTest {
    interface Checked {void run() throws Exception;}
    static int passed;
    static final String ID="qa-1",NAME="winfish-Alice-save.json";
    static void require(boolean b){if(!b)throw new AssertionError();}
    static void test(String name,Checked action)throws Exception{action.run();passed++;System.out.println("PASS "+name);}
    static FileOperationGate fresh(){return new FileOperationGate(FileOperationGate.FIRST_CODE);}
    static FileOperationGate.Request export(FileOperationGate g){return g.beginExport(g.documentEpoch(),ExportPayload.backup(NAME,"{}"),ID,"backup");}
    public static void main(String[] args)throws Exception{
        test("pick excludes export and second picker",()->{
            var g=fresh();var r=g.beginPick(g.documentEpoch());
            require(r.kind==FileOperationGate.Kind.PICK&&g.busy()&&export(g)==null&&g.beginPick(g.documentEpoch())==null);
            require(g.result(r.code)==r&&g.finish(r)&&!g.busy());
            require(export(g)!=null);
        });
        test("export excludes pick through actual write completion",()->{
            var g=fresh();var r=export(g);
            require(g.startWrite(r)&&g.result(r.code)==null&&g.beginPick(g.documentEpoch())==null&&export(g)==null);
            require(g.finish(r)&&!g.busy());
        });
        test("duplicate old chooser result cannot adopt next request",()->{
            var g=fresh();var old=export(g);require(g.finish(old));
            var next=export(g);require(next.code!=old.code&&g.result(old.code)==null&&g.result(next.code)==next);
            require(!g.finish(old)&&g.busy()&&g.finish(next));
        });
        test("duplicate write transition rejected",()->{
            var g=fresh();var r=export(g);require(g.startWrite(r)&&!g.startWrite(r)&&g.result(r.code)==null);
            require(g.finish(r)&&!g.finish(r));
        });
        test("document navigation invalidates queued bridge work",()->{
            var g=fresh();long epoch=g.documentEpoch();g.documentChanged();
            require(g.beginPick(epoch)==null&&g.beginExport(epoch,ExportPayload.backup(NAME,"{}"),ID,"backup")==null&&!g.busy());
            require(export(g)!=null);
        });
        test("obsolete export chooser holds gate but cannot start writing",()->{
            var g=fresh();var old=export(g);g.documentChanged();
            require(g.busy()&&export(g)==null&&g.result(old.code)==old&&!g.startWrite(old));
            require(!g.finish(old)&&!g.busy()&&export(g)!=null);
        });
        test("obsolete file selection cannot deliver into new document",()->{
            var g=fresh();var old=g.beginPick(g.documentEpoch());g.documentChanged();
            require(g.result(old.code)==old&&!g.isCurrent(old)&&g.beginPick(g.documentEpoch())==null);
            require(!g.finish(old)&&g.beginPick(g.documentEpoch())!=null);
        });
        test("navigation during writing suppresses result but holds gate",()->{
            var g=fresh();var r=export(g);require(g.startWrite(r));g.documentChanged();
            require(g.busy()&&export(g)==null&&g.result(r.code)==null);
            require(!g.finish(r)&&!g.busy()&&export(g)!=null);
        });
        test("destroy during chooser rejects all results and new work",()->{
            var g=fresh();var r=g.beginPick(g.documentEpoch());g.destroy();
            require(g.result(r.code)==null&&!g.finish(r)&&!g.busy()&&export(g)==null&&g.beginPick(g.documentEpoch())==null);
        });
        test("destroy during write suppresses late worker completion",()->{
            var g=fresh();var r=export(g);require(g.startWrite(r));g.destroy();
            require(!g.finish(r)&&!g.busy()&&export(g)==null);
        });
        test("restored counter skips earlier Activity requests",()->{
            var g=fresh();var old=export(g);int next=g.nextCode();g.destroy();
            var restored=new FileOperationGate(next);var r=restored.beginPick(restored.documentEpoch());
            require(r.code==next&&restored.result(old.code)==null&&restored.result(r.code)==r);
        });
        test("request code exhaustion fails closed without wrap",()->{
            var g=new FileOperationGate(FileOperationGate.LAST_CODE);var r=export(g);
            require(r.code==FileOperationGate.LAST_CODE&&g.finish(r)&&g.nextCode()==FileOperationGate.LAST_CODE+1);
            require(export(g)==null&&g.beginPick(g.documentEpoch())==null&&!g.busy());
        });
        test("wrong request type and unrelated result do not release gate",()->{
            var g=fresh();var r=g.beginPick(g.documentEpoch());
            require(!g.startWrite(r)&&g.result(r.code+1)==null&&g.busy()&&g.finish(r));
        });
        test("completion releases ownership before next request",()->{
            var g=fresh();var a=export(g);require(g.finish(a));var b=export(g);
            require(b!=null&&!g.finish(a)&&g.finish(b)&&!g.busy());
        });
        System.out.println("RESULT "+passed+" passed");
    }
}
