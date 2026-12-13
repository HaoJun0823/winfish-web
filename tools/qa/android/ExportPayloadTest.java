// SPDX-License-Identifier: AGPL-3.0-only
package io.github.haojun0823.winfishweb;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public final class ExportPayloadTest {
    interface Checked {void run() throws Exception;}
    static int passed;
    static final String BACKUP="winfish-Alice-save.json",JOURNAL="winfish-recovery-journal-save.json",REPORT="winfish-recovery-diagnostic-save.json",ID="qa-123";
    static void require(boolean b){if(!b)throw new AssertionError();}
    static void test(String name,Checked action)throws Exception{action.run();passed++;System.out.println("PASS "+name);}
    static void denied(Checked action)throws Exception{
        try{action.run();throw new AssertionError("expected rejection");}catch(IllegalArgumentException expected){}
    }
    static void ioDenied(Checked action)throws Exception{
        try{action.run();throw new AssertionError("expected IOException");}catch(IOException expected){}
    }
    static final class Probe extends OutputStream {
        final String fault; final ByteArrayOutputStream data=new ByteArrayOutputStream();
        int flushes,closes,writes;
        Probe(String fault){this.fault=fault;}
        @Override public void write(int v)throws IOException{writes++;data.write(v);}
        @Override public void write(byte[] b,int off,int len)throws IOException{
            writes++;
            if("write".equals(fault)){data.write(b,off,Math.min(3,len));throw new IOException("write failed");}
            data.write(b,off,len);
        }
        @Override public void flush()throws IOException{flushes++;if("flush".equals(fault))throw new IOException("flush failed");}
        @Override public void close()throws IOException{closes++;if("close".equals(fault))throw new IOException("close failed");}
    }
    public static void main(String[] args)throws Exception{
        test("backup exact 1 MiB limit",()->require(ExportPayload.backup(BACKUP,"a".repeat(ExportPayload.BACKUP_LIMIT)).size()==ExportPayload.BACKUP_LIMIT));
        test("backup one byte over rejected",()->denied(()->ExportPayload.backup(BACKUP,"a".repeat(ExportPayload.BACKUP_LIMIT+1))));
        test("recovery above backup cap",()->require(ExportPayload.recovery(ID,JOURNAL,"中".repeat(400000)).size()==1200000));
        test("recovery exact 16 MiB",()->require(ExportPayload.recovery(ID,REPORT,"a".repeat(ExportPayload.RECOVERY_LIMIT)).size()==ExportPayload.RECOVERY_LIMIT));
        test("recovery one byte over rejected",()->denied(()->ExportPayload.recovery(ID,REPORT,"a".repeat(ExportPayload.RECOVERY_LIMIT+1))));
        test("multibyte cap checked before allocation",()->{
            String max="中".repeat(ExportPayload.RECOVERY_LIMIT/3)+"a";
            require(ExportPayload.recovery(ID,REPORT,max).size()==ExportPayload.RECOVERY_LIMIT);
            denied(()->ExportPayload.recovery(ID,REPORT,max+"a"));
        });
        test("supplementary Unicode exact bytes",()->{
            String value="{\"value\":\"鱼🐠\\n\"}";
            Probe p=new Probe(null);ExportPayload.recovery(ID,JOURNAL,value).writeTo(p);
            require(Arrays.equals(p.data.toByteArray(),value.getBytes(StandardCharsets.UTF_8)));
            require(p.closes==1&&p.flushes==1&&p.writes==1);
        });
        test("malformed UTF-16 not silently replaced",()->{
            denied(()->ExportPayload.recovery(ID,JOURNAL,"\ud800"));denied(()->ExportPayload.recovery(ID,JOURNAL,"\udc00"));
        });
        test("normal backup filename and ID semantics",()->{
            ExportPayload p=ExportPayload.backup(BACKUP,"{}");require(p.recoveryId==null&&p.filename.equals(BACKUP));
            p=ExportPayload.recovery(ID,JOURNAL,"{}");require(ID.equals(p.recoveryId)&&JOURNAL.equals(p.filename));
        });
        test("arbitrary recovery filename rejected",()->{
            for(String name:new String[]{BACKUP,"../"+JOURNAL,"/sdcard/"+JOURNAL,"winfish-other-save.json",null})
                denied(()->ExportPayload.recovery(ID,name,"{}"));
        });
        test("invalid legacy backup names rejected",()->{
            for(String name:new String[]{"../"+BACKUP,"winfish-a/b-save.json","winfish-\n-save.json","winfish-a.txt",null})
                denied(()->ExportPayload.backup(name,"{}"));
        });
        test("invalid correlation ID rejected",()->{
            for(String id:new String[]{"'","a\\b","a\nb","",null,"x".repeat(81)})
                denied(()->ExportPayload.recovery(id,JOURNAL,"{}"));
        });
        test("null payload denied",()->denied(()->ExportPayload.recovery(ID,JOURNAL,null)));
        test("null output denied",()->ioDenied(()->ExportPayload.backup(BACKUP,"{}").writeTo(null)));
        for(String phase:new String[]{"write","flush","close"})test(phase+" failure propagated and stream closed",()->{
            Probe p=new Probe(phase);
            ioDenied(()->ExportPayload.recovery(ID,REPORT,"{\"value\":\"abcdef\"}").writeTo(p));
            require(p.closes==1&&p.writes==1);
            require(p.flushes==("write".equals(phase)?0:1));
        });
        System.out.println("RESULT "+passed+" passed");
    }
}
