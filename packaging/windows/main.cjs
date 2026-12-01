// SPDX-License-Identifier: AGPL-3.0-only
const {app,BrowserWindow,protocol,session,shell}=require('electron');
const {readFile,realpath}=require('node:fs/promises');
const path=require('node:path');
const PROJECT='https://github.com/HaoJun0823/winfish-web',ORIGIN='winfish://app',GAME_STORE='https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.wasm':'application/wasm','.svg':'image/svg+xml','.json':'application/json','.map':'application/json','.css':'text/css; charset=utf-8','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
protocol.registerSchemesAsPrivileged([{scheme:'winfish',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
function externalLink(url){
 if(url===PROJECT||url===PROJECT+'/')return PROJECT;
 if(url===GAME_STORE||url===GAME_STORE.slice(0,-1))return GAME_STORE;
 return null;
}
function openAllowedLink(url){const allowed=externalLink(url);if(allowed)void shell.openExternal(allowed);}
async function handle(request){
 try{
  const u=new URL(request.url);if(u.protocol!=='winfish:'||u.host!=='app'||request.method!=='GET')return new Response('Forbidden',{status:403});
  const raw=decodeURIComponent(u.pathname),parts=raw.split('/').filter(Boolean);
  if(parts.some(p=>p==='.'||p==='..'||p.includes('\\')||p.includes('\0')))return new Response('Forbidden',{status:403});
  const name=parts.length?parts.join('/'):'index.html';
  if(name!=='index.html'&&name!=='bundle-info.json'&&!/^(examples\/(?:classic|resources)\/|dist\/|framework\/|vendor\/|licenses\/)/.test(name))return new Response('Not found',{status:404});
  const root=await realpath(path.join(app.getAppPath(),'web')),file=await realpath(path.resolve(root,name));
  if(!file.startsWith(root+path.sep)||!types[path.extname(file)])return new Response('Forbidden',{status:403});
  return new Response(await readFile(file),{headers:{'Content-Type':types[path.extname(file)],'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}});
 }catch{return new Response('Not found',{status:404});}
}
let win;
function createWindow(){
 win=new BrowserWindow({width:1120,height:850,minWidth:480,minHeight:500,backgroundColor:'#081f31',autoHideMenuBar:true,show:false,
  webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false}});
 win.webContents.setWindowOpenHandler(({url})=>{openAllowedLink(url);return {action:'deny'};});
 win.webContents.on('will-navigate',(event,url)=>{
  if(url.startsWith(ORIGIN+'/'))return;
  event.preventDefault();openAllowedLink(url);
 });
 win.webContents.on('will-attach-webview',e=>e.preventDefault());
 win.webContents.on('before-input-event',(e,input)=>{
  // Electron does not need browser chrome fullscreen. Let Alt+Enter remain
  // the in-page shortcut; F11 is reliable even when Chromium reserves it.
  if(input.type==='keyDown'&&input.key==='F11'&&!input.isAutoRepeat){
   e.preventDefault();const active=win;
   void active.webContents.executeJavaScript('Boolean(window.__winfishToggleFullscreen && window.__winfishToggleFullscreen())',true)
    .then(handled=>{if(!handled&&!active.isDestroyed())active.setFullScreen(!active.isFullScreen());})
    .catch(()=>{if(!active.isDestroyed())active.setFullScreen(!active.isFullScreen());});
  }
 });
 win.once('ready-to-show',()=>win.show());win.on('closed',()=>{win=null;});
 void win.loadURL(ORIGIN+'/');
}
if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
 app.whenReady().then(()=>{
  protocol.handle('winfish',handle);
  const local=url=>typeof url==='string'&&url.startsWith(ORIGIN+'/');
  // Restrict permission and requests to the bundled local origin. The
  // renderer uses native file inputs, not an arbitrary filesystem bridge.
  session.defaultSession.setPermissionRequestHandler((wc,permission,callback,details)=>callback(local(wc?.getURL())&&['fullscreen','fileSystem'].includes(permission)));
  session.defaultSession.setPermissionCheckHandler((wc,permission,origin)=>local(wc?.getURL())&&['fullscreen','fileSystem'].includes(permission));
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,callback)=>callback({cancel:true}));
  createWindow();
  app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow();});
 });
 app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
}
