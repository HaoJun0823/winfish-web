// SPDX-License-Identifier: AGPL-3.0-only
package io.github.haojun0823.winfishweb;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.charset.StandardCharsets;
/** JVM transport verification only; not a ContentResolver or SAF test. */
public final class ExportRoundTrip {
    public static void main(String[] args)throws Exception{
        if(args.length!=3)throw new IllegalArgumentException("Usage: ExportRoundTrip <journal|diagnostic|backup> <input> <new-output>");
        Path input=Path.of(args[1]),output=Path.of(args[2]);
        if(Files.size(input)>ExportPayload.RECOVERY_LIMIT)throw new IllegalArgumentException("Input too large");
        String raw=Files.readString(input,StandardCharsets.UTF_8);
        ExportPayload p;
        switch(args[0]){
            case "journal":p=ExportPayload.recovery("roundtrip-1","winfish-recovery-journal-save.json",raw);break;
            case "diagnostic":p=ExportPayload.recovery("roundtrip-1","winfish-recovery-diagnostic-save.json",raw);break;
            case "backup":p=ExportPayload.backup("winfish-roundtrip-save.json",raw);break;
            default:throw new IllegalArgumentException("Unknown export type");
        }
        p.writeTo(Files.newOutputStream(output,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE));
        System.out.println("BYTES "+p.size());
    }
}
