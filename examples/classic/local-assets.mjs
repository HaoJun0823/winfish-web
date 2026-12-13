// SPDX-License-Identifier: AGPL-3.0-only
// A directory handle is an origin-scoped, revocable permission, not an
// absolute filesystem path. No game resource is copied to persistent storage.
export const FOLDER_LABEL_KEY='winfish-web:last-folder-name:v1';
export function folderLabel(files){return files[0]?.webkitRelativePath?.split('/')[0]||'';}
export function isBackgrounded(doc){return !!doc.hidden||typeof doc.hasFocus==='function'&&!doc.hasFocus();}
export async function directoryEntries(handle,signal){
 signal?.throwIfAborted();
 const files=[],paths=new Map();
 const walk=async(dir,prefix)=>{
  signal?.throwIfAborted();
  for await(const [name,entry] of dir.entries()){
   signal?.throwIfAborted();
   if(entry.kind==='directory')await walk(entry,prefix+name+'/');
   else if(entry.kind==='file'){
    const file=await entry.getFile();signal?.throwIfAborted();files.push(file);paths.set(file,prefix+name);
    if(files.length>25000)throw Error('Too many files in the selected directory.');
   }
  }
 };
 await walk(handle,handle.name+'/');signal?.throwIfAborted();return {files,paths,label:handle.name,handle};
}
export async function readAuthorizedDirectory(handle,signal){
 signal?.throwIfAborted();
 if(!handle||handle.kind!=='directory')throw Error('Choose the game directory again.');
 if(typeof handle.queryPermission==='function'){
  const granted=await handle.queryPermission({mode:'read'});signal?.throwIfAborted();
  if(granted!=='granted'){
   if(typeof handle.requestPermission!=='function')throw Error('Folder access requires your permission.');
   const permission=await handle.requestPermission({mode:'read'});signal?.throwIfAborted();
   if(permission!=='granted')throw Error('Folder access requires your permission.');
  }
 }
 return directoryEntries(handle,signal);
}
// IDBOpenDBRequest cannot be aborted directly. Retire the wait, but
// leave terminal handlers installed so any late connection is closed.
function folderDB(signal){
 return new Promise((resolve,reject)=>{
  signal?.throwIfAborted();
  if(!globalThis.indexedDB){reject(Error('Directory memory unavailable'));return;}
  const req=indexedDB.open('winfish-web-directory',1);
  let settled=false;
  const finish=(ok,value)=>{
   if(settled)return;
   settled=true;signal?.removeEventListener('abort',cancel);
   if(ok)resolve(value);else reject(value);
  };
  const cancel=()=>finish(false,signal.reason);
  signal?.addEventListener('abort',cancel,{once:true});
  req.onupgradeneeded=()=>{
   // A blocked/cancelled open can still reach versionchange later.
   // Do not publish a schema on behalf of an abandoned request.
   if(settled||signal?.aborted){req.transaction.abort();return;}
   try{req.result.createObjectStore('preferences');}
   catch(error){try{req.transaction.abort();}finally{finish(false,error);}}
  };
  req.onsuccess=()=>{
   const db=req.result;
   if(settled||signal?.aborted){
    db.close();
    if(!settled)cancel();
   }else finish(true,db);
  };
  req.onerror=()=>finish(false,req.error??Error('Directory memory open failed'));
  req.onblocked=()=>finish(false,Error('Directory memory is blocked'));
  if(signal?.aborted)cancel();
 });
}

/** A request's success/error is not a transaction's commit/rollback.
 * Once a transaction exists, cancellation requests abort but waits for
 * its real terminal event. A transaction already committing may win.
 */
async function directoryMemory(mode,operation,signal){
 const db=await folderDB(signal);
 try{
  signal?.throwIfAborted();
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('preferences',mode);
   let result,failed=false,failure;
   const record=error=>{if(!failed){failed=true;failure=error;}};
   const finish=(ok,value)=>{
    signal?.removeEventListener('abort',cancel);
    if(ok)resolve(value);else reject(value);
   };
   const cancel=()=>{
    try{tx.abort();}
    catch(error){
     // Inactive/committing transactions cannot be undone. Do not
     // report a rollback or unlock another writer before completion.
     if(error?.name!=='InvalidStateError')record(error);
    }
   };
   tx.oncomplete=()=>finish(!failed,failed?failure:result);
   tx.onabort=()=>finish(false,failed?failure:signal?.aborted?signal.reason:tx.error??Error('Directory memory transaction aborted'));
   tx.onerror=event=>record(event.target?.error??tx.error??Error('Directory memory transaction failed'));
   signal?.addEventListener('abort',cancel,{once:true});
   try{
    const request=operation(tx.objectStore('preferences'));
    request.onsuccess=()=>{result=request.result;};
   }catch(error){record(error);cancel();}
   if(signal?.aborted)cancel();
  });
 }finally{db.close();}
}
export async function storedDirectory(signal){
 const handle=await directoryMemory('readonly',store=>store.get('last-successful'),signal);
 signal?.throwIfAborted();
 return handle??null;
}
export async function rememberDirectory(handle,signal){
 // Preserve the existing structured-cloned handle / absent-key format.
 // No speculative success before the browser's transaction terminal event.
 await directoryMemory('readwrite',store=>handle?store.put(handle,'last-successful'):store.delete('last-successful'),signal);
}
export function cursorKind(custom,over,drag){
 if(!custom)return over?'pointer':'default';
 return drag?'dragging':over?'hand':'pointer';
}
/** Cursor files use the same alpha mask loader as game textures. */
export async function originalCursors(source,ImageLoader,Image,signal){
 signal?.throwIfAborted();
 const values={};
 const loader=new ImageLoader(source,p=>{
  const canvas=document.createElement('canvas');canvas.width=p.width;canvas.height=p.height;
  const ctx=canvas.getContext('2d');ctx.putImageData(new ImageData(p.data,p.width,p.height),0,0);
  return new Image(p.width,p.height,canvas);
 });
 for(const type of ['pointer','hand','dragging','text']){
  signal?.throwIfAborted();
  const im=await loader.load('images/cursor_'+type);signal?.throwIfAborted();
  const x=type==='text'?Math.floor(im.mWidth/2):Math.floor(im.mWidth/2),y=Math.floor(im.mHeight/2);
  values[type]=`url("${im.source.toDataURL('image/png')}") ${x} ${y}, ${type==='text'?'text':type==='hand'?'pointer':type==='dragging'?'grabbing':'default'}`;
 }
 return values;
}
