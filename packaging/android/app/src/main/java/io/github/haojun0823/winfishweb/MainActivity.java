// SPDX-License-Identifier: AGPL-3.0-only
package io.github.haojun0823.winfishweb;

import android.app.Activity;
import android.graphics.Bitmap;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final String HOME="https://"+HOST+"/";
    private static final String PROJECT="https://github.com/HaoJun0823/winfish-web";
    private static final String GAME_STORE="https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/";
    private static final String NEXT_FILE_CODE="winfish.nextFileCode";
    private FrameLayout root;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private FileOperationGate files;
    private final ExecutorService exportWorker=Executors.newSingleThreadExecutor();
    private boolean destroyed;

    private boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) &&
            (uri.getPort()==-1 || uri.getPort()==443);
    }
    private static WebResourceResponse reject(int code, String reason) {
        return new WebResourceResponse("text/plain","UTF-8",code,reason,
            Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    private WebResourceResponse asset(String path) {
        if(path.isEmpty())path="index.html";
        if(path.startsWith("/") || path.contains("\\") || path.contains("\0"))return reject(403,"Forbidden");
        for(String part:path.split("/"))if(part.equals(".")||part.equals("..")||part.isEmpty())return reject(403,"Forbidden");
        if(!path.equals("index.html")&&!path.equals("bundle-info.json")&&
           !path.matches("^(examples/(classic|resources)/|dist/|framework/|vendor/|licenses/).+"))return reject(404,"Not Found");
        String type;
        if(path.endsWith(".js")||path.endsWith(".mjs"))type="text/javascript";
        else if(path.endsWith(".wasm"))type="application/wasm";
        else if(path.endsWith(".html"))type="text/html";
        else if(path.endsWith(".json")||path.endsWith(".map"))type="application/json";
        else if(path.endsWith(".svg"))type="image/svg+xml";
        else if(path.endsWith(".css"))type="text/css";
        else if(path.endsWith(".txt")||path.endsWith(".md"))type="text/plain";
        else return reject(403,"Forbidden");
        try {
            InputStream input=getAssets().open("web/"+path);
            Map<String,String> headers=new HashMap<>();headers.put("X-Content-Type-Options","nosniff");headers.put("Cache-Control","no-store");
            return new WebResourceResponse(type,type.equals("application/wasm")?null:"UTF-8",200,"OK",headers,input);
        } catch(Exception e){return reject(404,"Not Found");}
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        files=new FileOperationGate(state==null?FileOperationGate.FIRST_CODE:state.getInt(NEXT_FILE_CODE,FileOperationGate.FIRST_CODE));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root=new FrameLayout(this);web=new WebView(this);root.addView(web,new FrameLayout.LayoutParams(-1,-1));setContentView(root);
        // Avoid rebuilding the WebView on rotation; viewport CSS adapts.
        if(android.os.Build.VERSION.SDK_INT>=35) {
            root.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;
            });
        }
        final WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/",this::asset).build();
        WebSettings cfg=web.getSettings();cfg.setJavaScriptEnabled(true);cfg.setDomStorageEnabled(true);
        cfg.setAllowFileAccess(false);cfg.setAllowContentAccess(true); // file input selected by user
        cfg.setAllowFileAccessFromFileURLs(false);cfg.setAllowUniversalAccessFromFileURLs(false);
        cfg.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        cfg.setMediaPlaybackRequiresUserGesture(true);cfg.setSupportMultipleWindows(false);
        cfg.setBuiltInZoomControls(false);cfg.setDisplayZoomControls(false);
        WebView.setWebContentsDebuggingEnabled(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView view,String url,Bitmap favicon){
                // An old chooser still occupies the gate until its result
                // arrives, but cannot deliver data into the next document.
                files.documentChanged();finishChooser(null);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                if(!local(req.getUrl())||!"GET".equals(req.getMethod()))return reject(403,"Forbidden");
                WebResourceResponse response=loader.shouldInterceptRequest(req.getUrl());
                return response!=null?response:reject(404,"Not Found");
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                Uri uri=req.getUrl();if(local(uri)&&req.isForMainFrame())return false;
                if(req.isForMainFrame()){
                    String target=uri.toString();
                    if(PROJECT.equals(target)||(PROJECT+"/").equals(target))openProject();
                    else if(GAME_STORE.equals(target)||GAME_STORE.substring(0,GAME_STORE.length()-1).equals(target))openGameStore();
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
                FileOperationGate.Request request=files.beginPick(files.documentEpoch());
                if(request==null){callback.onReceiveValue(null);return true;}
                chooser=callback;
                try{
                    Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("*/*");
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivityForResult(intent,request.code);
                }catch(Exception e){files.finish(request);finishChooser(null);}
                return true;
            }
            @Override public void onShowCustomView(View view,CustomViewCallback callback){
                if(fullscreenView!=null){callback.onCustomViewHidden();return;}
                fullscreenView=view;fullscreenCallback=callback;
                web.setVisibility(View.GONE);root.addView(view,new FrameLayout.LayoutParams(-1,-1));immersive(true);
            }
            @Override public void onHideCustomView(){hideFullscreen();}
        });
        // Only the save/export action and two fixed external links are exposed.
        // No arbitrary path access, shell, or remote URL bridge.
        web.addJavascriptInterface(new Bridge(),"WinFishNative");
        web.loadUrl(HOME);
    }
    private void immersive(boolean on){
        getWindow().getDecorView().setSystemUiVisibility(on?
            View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY:0);
    }
    private void hideFullscreen(){
        if(fullscreenView==null)return;
        root.removeView(fullscreenView);fullscreenView=null;web.setVisibility(View.VISIBLE);immersive(false);
        WebChromeClient.CustomViewCallback cb=fullscreenCallback;fullscreenCallback=null;if(cb!=null)cb.onCustomViewHidden();
    }
    private void finishChooser(Uri[] result){
        ValueCallback<Uri[]> cb=chooser;chooser=null;
        if(cb!=null)try{cb.onReceiveValue(result);}catch(RuntimeException ignored){}
    }
    private void openProject(){
        try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(PROJECT)));}
        catch(Exception e){Toast.makeText(this,PROJECT,Toast.LENGTH_LONG).show();}
    }
    private void openGameStore(){
        try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(GAME_STORE)));}
        catch(Exception e){Toast.makeText(this,GAME_STORE,Toast.LENGTH_LONG).show();}
    }
    private void event(String type){
        if(web!=null)web.evaluateJavascript("window.dispatchEvent(new Event('"+type+"'));",null);
    }
    public final class Bridge {
        @JavascriptInterface public void openProject(){runOnUiThread(()->MainActivity.this.openProject());}
        @JavascriptInterface public void openGameStore(){runOnUiThread(()->MainActivity.this.openGameStore());}
        @JavascriptInterface public void saveBackup(String filename,String json){
            submitExport(null,"legacy",filename,json,false);
        }
        @JavascriptInterface public void saveBackupRequest(String id,String filename,String json){
            if(ExportPayload.validRecoveryId(id))submitExport(id,"backup",filename,json,false);
        }
        @JavascriptInterface public void saveRecoveryData(String id,String filename,String json){
            if(ExportPayload.validRecoveryId(id))submitExport(id,"recovery",filename,json,true);
        }
    }
    private void submitExport(String id,String channel,String filename,String json,boolean recovery){
        // Capture origin document before validation/encoding on the bridge
        // thread. A queued operation cannot adopt a later document.
        final long epoch=files.documentEpoch();
        try{
            ExportPayload payload=recovery?ExportPayload.recovery(id,filename,json):ExportPayload.backup(filename,json);
            runOnUiThread(()->beginExport(epoch,payload,id,channel));
        }catch(IllegalArgumentException e){
            runOnUiThread(()->{if(files.isCurrent(epoch))exportResult(id,channel,"failed");});
        }
    }
    private void exportResult(String id,String channel,String status){
        if(destroyed||web==null)return;
        if("legacy".equals(channel)){event("winfish-backup-"+status);return;}
        // id is bounded ASCII; channel and status are fixed internal values.
        String type="recovery".equals(channel)?"winfish-recovery-result":"winfish-export-result";
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('"+type+"',{detail:{id:'"+id+"',status:'"+status+"'}}));",null);
    }
    private void beginExport(long epoch,ExportPayload payload,String id,String channel){
        if(!files.isCurrent(epoch))return;
        FileOperationGate.Request request=files.beginExport(epoch,payload,id,channel);
        if(request==null){exportResult(id,channel,"failed");return;}
        try{
            Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_TITLE,payload.filename);intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(intent,request.code);
        }catch(Exception e){finishExport(request,"failed");}
    }
    private void finishExport(FileOperationGate.Request request,String status){
        if(files.finish(request))exportResult(request.id,request.channel,status);
    }
    @Override protected void onSaveInstanceState(Bundle state){
        // Do not persist private payloads or replay a lost chooser. Reserve
        // already issued codes so a restored Activity ignores old results.
        state.putInt(NEXT_FILE_CODE,files.nextCode());
        super.onSaveInstanceState(state);
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        FileOperationGate.Request request=files.result(code);
        if(request==null)return;
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(uri!=null&&!"content".equals(uri.getScheme()))uri=null;
        if(request.kind==FileOperationGate.Kind.PICK){
            boolean deliver=files.finish(request);
            finishChooser(deliver&&uri!=null?new Uri[]{uri}:null);return;
        }
        if(!files.isCurrent(request)){files.finish(request);return;}
        if(result!=RESULT_OK){finishExport(request,"cancelled");return;}
        if(uri==null){finishExport(request,"failed");return;}
        if(!files.startWrite(request))return;
        final Uri target=uri;
        try{
            exportWorker.execute(()->{
                String outcome;
                try{request.payload.writeTo(getContentResolver().openOutputStream(target,"wt"));outcome="saved";}
                catch(Exception e){outcome="failed";}
                final String status=outcome;
                runOnUiThread(()->finishExport(request,status));
            });
        }catch(RuntimeException e){finishExport(request,"failed");}
    }
    @Override protected void onPause(){event("winfish-native-background");if(web!=null)web.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();if(web!=null){web.onResume();event("winfish-native-foreground");}}
    @Override public void onBackPressed(){
        if(fullscreenView!=null){hideFullscreen();return;}
        if(web!=null)web.evaluateJavascript("Boolean(window.__winfishHandleBack && window.__winfishHandleBack())",value->{if(!"true".equals(value))finish();});
        else finish();
    }
    @Override protected void onDestroy(){
        destroyed=true;files.destroy();finishChooser(null);exportWorker.shutdown();hideFullscreen();
        if(web!=null){web.removeJavascriptInterface("WinFishNative");web.stopLoading();root.removeView(web);web.destroy();web=null;}
        super.onDestroy();
    }
}
