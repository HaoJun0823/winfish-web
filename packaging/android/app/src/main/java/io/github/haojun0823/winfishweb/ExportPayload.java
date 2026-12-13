// SPDX-License-Identifier: AGPL-3.0-only
package io.github.haojun0823.winfishweb;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Bounded, opaque JSON document bytes. No filesystem path or URI access. */
final class ExportPayload {
    static final int BACKUP_LIMIT=1024*1024, RECOVERY_LIMIT=16*1024*1024;
    final String filename;
    final String recoveryId; // null for the existing playable backup API
    private final byte[] bytes;

    private ExportPayload(String filename,String recoveryId,String json,int limit) {
        if(json==null||json.length()>limit)throw new IllegalArgumentException("Export exceeds limit");
        int length=0;
        for(int i=0;i<json.length();i++){
            char ch=json.charAt(i);
            if(ch<0x80)length++;
            else if(ch<0x800)length+=2;
            else if(Character.isHighSurrogate(ch)){
                if(++i>=json.length()||!Character.isLowSurrogate(json.charAt(i)))throw new IllegalArgumentException("Invalid UTF-16");
                length+=4;
            }else if(Character.isLowSurrogate(ch))throw new IllegalArgumentException("Invalid UTF-16");
            else length+=3;
            if(length>limit)throw new IllegalArgumentException("Export exceeds limit");
        }
        this.filename=filename;this.recoveryId=recoveryId;this.bytes=json.getBytes(StandardCharsets.UTF_8);
    }
    static boolean validRecoveryId(String id){
        return id!=null&&id.matches("[A-Za-z0-9_-]{1,80}");
    }
    static ExportPayload backup(String filename,String json){
        if(filename==null||filename.length()>160||!filename.matches("winfish-[^\\\\/:*?\"<>|\\p{Cntrl}]+-save\\.json"))
            throw new IllegalArgumentException("Invalid backup filename");
        return new ExportPayload(filename,null,json,BACKUP_LIMIT);
    }
    static ExportPayload recovery(String id,String filename,String json){
        if(!validRecoveryId(id)||!("winfish-recovery-journal-save.json".equals(filename)||"winfish-recovery-diagnostic-save.json".equals(filename)))
            throw new IllegalArgumentException("Invalid recovery export");
        return new ExportPayload(filename,id,json,RECOVERY_LIMIT);
    }
    int size(){return bytes.length;}
    /** Completion is reported by the caller only after write, flush AND
     * close succeed. A provider can still leave a partial document on error. */
    void writeTo(OutputStream target)throws IOException{
        if(target==null)throw new IOException("No stream");
        try(OutputStream out=target){out.write(bytes);out.flush();}
    }
}
