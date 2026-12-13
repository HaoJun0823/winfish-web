// SPDX-License-Identifier: AGPL-3.0-only
package io.github.haojun0823.winfishweb;

/** Main-thread ownership for system document picker and export worker.
 * Only documentEpoch() is read on the Javascript bridge thread. */
final class FileOperationGate {
    enum Kind { PICK, EXPORT }
    static final int FIRST_CODE=1000, LAST_CODE=65534;
    static final class Request {
        final int code;
        final long epoch;
        final Kind kind;
        final ExportPayload payload;
        final String id,channel;
        private boolean writing;
        Request(int code,long epoch,Kind kind,ExportPayload payload,String id,String channel){
            this.code=code;this.epoch=epoch;this.kind=kind;this.payload=payload;this.id=id;this.channel=channel;
        }
    }
    private volatile long epoch;
    private boolean destroyed;
    private int nextCode;
    private Request active;
    FileOperationGate(int nextCode){
        this.nextCode=Math.max(FIRST_CODE,Math.min(LAST_CODE+1,nextCode));
    }
    long documentEpoch(){return epoch;}
    boolean isCurrent(long requestedEpoch){return !destroyed&&epoch==requestedEpoch;}
    boolean isCurrent(Request request){return request!=null&&isCurrent(request.epoch);}
    void documentChanged(){epoch++;}
    int nextCode(){return nextCode;}
    boolean busy(){return active!=null;}
    private Request begin(long requestedEpoch,Kind kind,ExportPayload payload,String id,String channel){
        if(!isCurrent(requestedEpoch)||busy()||nextCode>LAST_CODE)return null;
        return active=new Request(nextCode++,requestedEpoch,kind,payload,id,channel);
    }
    Request beginPick(long requestedEpoch){return begin(requestedEpoch,Kind.PICK,null,null,null);}
    Request beginExport(long requestedEpoch,ExportPayload payload,String id,String channel){
        if(payload==null)throw new IllegalArgumentException("Missing export payload");
        return begin(requestedEpoch,Kind.EXPORT,payload,id,channel);
    }
    Request result(int code){
        return active!=null&&active.code==code&&!active.writing?active:null;
    }
    boolean startWrite(Request request){
        if(request!=active||request==null||request.kind!=Kind.EXPORT||request.writing||!isCurrent(request))return false;
        request.writing=true;return true;
    }
    /** Release first; allow a reentrant completion handler to start a new
     * request. Only the active request can release its own gate. */
    boolean finish(Request request){
        if(request==null||request!=active)return false;
        active=null;return isCurrent(request);
    }
    void destroy(){destroyed=true;epoch++;active=null;}
}
