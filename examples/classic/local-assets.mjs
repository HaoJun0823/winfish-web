// SPDX-License-Identifier: AGPL-3.0-only
// A directory handle is an origin-scoped, revocable permission, not an
// absolute filesystem path. No game resource is copied to persistent storage.
export const FOLDER_LABEL_KEY='winfish-web:last-folder-name:v1';
export function folderLabel(files){return files[0]?.webkitRelativePath?.split('/')[0]||'';}
export function isBackgrounded(doc){return !!doc.hidden||typeof doc.hasFocus==='function'&&!doc.hasFocus();}
export async function directoryEntries(handle){
 const files=[],paths=new Map();
 const walk=async(dir,prefix)=>{
  for await(const [name,entry] of dir.entries()){
   if(entry.kind==='directory')await walk(entry,prefix+name+'/');
   else if(entry.kind==='file'){
    const file=await entry.getFile();files.push(file);paths.set(file,prefix+name);
    if(files.length>25000)throw Error('Too many files in the selected directory.');
   }
  }
 };
 await walk(handle,handle.name+'/');return {files,paths,label:handle.name,handle};
}
export async function readAuthorizedDirectory(handle){
 if(!handle||handle.kind!=='directory')throw Error('Choose the game directory again.');
 if(typeof handle.queryPermission==='function'&&await handle.queryPermission({mode:'read'})!=='granted'){
  if(typeof handle.requestPermission!=='function'||await handle.requestPermission({mode:'read'})!=='granted')throw Error('Folder access requires your permission.');
 }
 return directoryEntries(handle);
}
function folderDB(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('Directory memory unavailable'));return;}
  const req=indexedDB.open('winfish-web-directory',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('preferences');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Directory memory is blocked'));
 });
}
export async function storedDirectory(){
 const db=await folderDB();try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('preferences','readonly'),req=tx.objectStore('preferences').get('last-successful');
  req.onsuccess=()=>resolve(req.result??null);req.onerror=()=>reject(req.error);
 });}finally{db.close();}
}
export async function rememberDirectory(handle){
 const db=await folderDB();try{await new Promise((resolve,reject)=>{
  const tx=db.transaction('preferences','readwrite'),store=tx.objectStore('preferences');
  if(handle)store.put(handle,'last-successful');else store.delete('last-successful');
  tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(tx.error??Error('Could not save folder permission'));
 });}finally{db.close();}
}
export function cursorKind(custom,over,drag){
 if(!custom)return over?'pointer':'default';
 return drag?'dragging':over?'hand':'pointer';
}
/** Cursor files use the same alpha mask loader as game textures. */
export async function originalCursors(source,ImageLoader,Image){
 const values={};
 const loader=new ImageLoader(source,p=>{
  const canvas=document.createElement('canvas');canvas.width=p.width;canvas.height=p.height;
  const ctx=canvas.getContext('2d');ctx.putImageData(new ImageData(p.data,p.width,p.height),0,0);
  return new Image(p.width,p.height,canvas);
 });
 for(const type of ['pointer','hand','dragging','text']){
  const im=await loader.load('images/cursor_'+type);
  const x=type==='text'?Math.floor(im.mWidth/2):Math.floor(im.mWidth/2),y=Math.floor(im.mHeight/2);
  values[type]=`url("${im.source.toDataURL('image/png')}") ${x} ${y}, ${type==='text'?'text':type==='hand'?'pointer':type==='dragging'?'grabbing':'default'}`;
 }
 return values;
}
