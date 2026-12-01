// SPDX-License-Identifier: AGPL-3.0-only
package io.github.haojun0823.winfishweb;

import android.app.Activity;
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
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final String HOME="https://"+HOST+"/";
    private static final String PROJECT="https://github.com/HaoJun0823/winfish-web";
    private static final String GAME_STORE="https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/";
    private static final int PICK=10, SAVE=11, MAX_BACKUP=1024*1024;
    private FrameLayout root;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private byte[] pendingBackup;
    private boolean chooserActive;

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
                if(chooserActive||pendingBackup!=null){callback.onReceiveValue(null);return true;}
                chooser=callback;chooserActive=true;
                try{
                    Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("*/*");
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivityForResult(intent,PICK);
                }catch(Exception e){finishChooser(null);}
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
        chooserActive=false;ValueCallback<Uri[]> cb=chooser;chooser=null;if(cb!=null)cb.onReceiveValue(result);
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
            if(json==null||json.length()>MAX_BACKUP||filename==null||filename.length()>160||!filename.matches("winfish-[^\\\\/:*?\"<>|\\p{Cntrl}]+-save\\.json")){
                runOnUiThread(()->event("winfish-backup-failed"));return;
            }
            byte[] bytes=json.getBytes(StandardCharsets.UTF_8);
            if(bytes.length>MAX_BACKUP){runOnUiThread(()->event("winfish-backup-failed"));return;}
            runOnUiThread(()->{
                if(pendingBackup!=null||chooserActive){event("winfish-backup-failed");return;}
                pendingBackup=bytes;
                try{
                    Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("application/json");
                    intent.putExtra(Intent.EXTRA_TITLE,filename);intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    startActivityForResult(intent,SAVE);
                }catch(Exception e){pendingBackup=null;event("winfish-backup-failed");}
            });
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(uri!=null&&!"content".equals(uri.getScheme()))uri=null;
        if(request==PICK){finishChooser(uri==null?null:new Uri[]{uri});return;}
        if(request==SAVE){
            byte[] bytes=pendingBackup;pendingBackup=null;
            if(uri==null||bytes==null){event("winfish-backup-cancelled");return;}
            try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                if(out==null)throw new java.io.IOException("No stream");out.write(bytes);out.flush();event("winfish-backup-saved");
            }catch(Exception e){event("winfish-backup-failed");}
        }
    }
    @Override protected void onPause(){event("winfish-native-background");if(web!=null)web.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();if(web!=null){web.onResume();event("winfish-native-foreground");}}
    @Override public void onBackPressed(){
        if(fullscreenView!=null){hideFullscreen();return;}
        if(web!=null)web.evaluateJavascript("Boolean(window.__winfishHandleBack && window.__winfishHandleBack())",value->{if(!"true".equals(value))finish();});
        else finish();
    }
    @Override protected void onDestroy(){
        finishChooser(null);pendingBackup=null;hideFullscreen();
        if(web!=null){web.removeJavascriptInterface("WinFishNative");web.stopLoading();root.removeView(web);web.destroy();web=null;}
        super.onDestroy();
    }
}
