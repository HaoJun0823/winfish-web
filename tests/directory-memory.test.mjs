// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberDirectory,storedDirectory} from '../examples/classic/local-assets.mjs';
const turn=()=>new Promise(setImmediate);
function fixture(){
 const prior=globalThis.indexedDB,opens=[],txs=[],dbs=[];
 let stored={kind:'directory',name:'Existing'};
 globalThis.indexedDB={open(){const r={};opens.push(r);return r;}};
 const completeOpen=(index=0)=>{
  const req=opens[index],db={closes:0,close(){this.closes++;},transaction(store,mode){
   const tx={mode,aborts:0,error:null,request:null,value:stored,operation:null,
    objectStore(){return {
     get:()=>{tx.operation='get';return tx.request={result:stored};},
     put:value=>{tx.operation='put';tx.value=value;return tx.request={result:undefined};},
     delete:()=>{tx.operation='delete';tx.value=null;return tx.request={result:undefined};}
    };},
    abort(){this.aborts++;if(this.committing)throw Object.assign(Error('committing'),{name:'InvalidStateError'});},
    succeed(){this.request?.onsuccess?.();},
    complete(){if(this.operation==='put'||this.operation==='delete')stored=this.value;this.oncomplete?.();},
    aborted(){this.onabort?.();}
   };txs.push(tx);return tx;
  }};
  dbs.push(db);req.result=db;req.onsuccess?.();return db;
 };
 return {opens,txs,dbs,completeOpen,stored:()=>stored,restore:()=>{globalThis.indexedDB=prior;}};
}
const outcome=p=>{const state={done:false};state.promise=p.then(value=>{state.done=true;state.value=value;},error=>{state.done=true;state.error=error;});return state;};
test('Already aborted memory operations do not open a database',async()=>{
 const f=fixture();try{
  const c=new AbortController();c.abort();
  const a=outcome(rememberDirectory({name:'New'},c.signal)),b=outcome(storedDirectory(c.signal));
  await turn();const count=f.opens.length;
  // Complete negative controls if an obsolete implementation opened DBs.
  for(let i=0;i<f.opens.length;i++)f.completeOpen(i);
  await turn();for(const tx of f.txs){tx.succeed();tx.complete();}
  await Promise.all([a.promise,b.promise]);
  assert.equal(count,0);assert.equal(a.error?.name,'AbortError');assert.equal(b.error?.name,'AbortError');
 }finally{f.restore();}
});
test('Cancelled database open settles before native completion; late success closes without a transaction',async()=>{
 const f=fixture();try{
  const c=new AbortController(),o=outcome(rememberDirectory({name:'Obsolete'},c.signal));
  c.abort();await turn();const early=o.done;
  const db=f.completeOpen();await turn();
  for(const tx of f.txs){tx.succeed();tx.complete();}
  await o.promise;
  assert.equal(early,true);assert.equal(o.error?.name,'AbortError');
  assert.equal(f.txs.length,0);assert.equal(db.closes,1);assert.equal(f.stored().name,'Existing');
 }finally{f.restore();}
});
test('Blocked open rejects, then a late native success releases its connection',async()=>{
 const f=fixture();try{
  const o=outcome(storedDirectory());f.opens[0].onblocked();await o.promise;
  const db=f.completeOpen();await turn();
  assert.match(o.error.message,/blocked/);assert.equal(db.closes,1);assert.equal(f.txs.length,0);
 }finally{f.restore();}
});
test('Cancelled upgrade does not create a stale object store',async()=>{
 const f=fixture();try{
  const c=new AbortController(),o=outcome(rememberDirectory({name:'Obsolete'},c.signal));c.abort();
  let creates=0,aborts=0;
  const req=f.opens[0];req.result={createObjectStore(){creates++;},close(){}};
  req.transaction={abort(){aborts++;}};req.onupgradeneeded();
  req.error=Object.assign(Error('aborted'),{name:'AbortError'});req.onerror();await o.promise;
  assert.equal(creates,0);assert.equal(aborts,1);assert.equal(o.error?.name,'AbortError');
 }finally{f.restore();}
});
test('Directory write abort requests rollback and does not release its connection before transaction abort',async()=>{
 const f=fixture();try{
  const c=new AbortController(),o=outcome(rememberDirectory({name:'Obsolete'},c.signal));
  const db=f.completeOpen();await turn();const tx=f.txs[0];tx.succeed();c.abort();await turn();
  const before={done:o.done,closed:db.closes,aborts:tx.aborts};tx.aborted();await o.promise;
  assert.deepEqual(before,{done:false,closed:0,aborts:1});assert.equal(o.error?.name,'AbortError');
  assert.equal(db.closes,1);assert.equal(f.stored().name,'Existing');
 }finally{f.restore();}
});
test('Commit already underway wins cancellation; wait for complete and preserve the real committed result',async()=>{
 const f=fixture();try{
  const c=new AbortController(),o=outcome(rememberDirectory({name:'Committed'},c.signal));
  const db=f.completeOpen();await turn();const tx=f.txs[0];tx.succeed();tx.committing=true;c.abort();await turn();
  const before={done:o.done,closed:db.closes,aborts:tx.aborts};tx.complete();await o.promise;
  assert.deepEqual(before,{done:false,closed:0,aborts:1});assert.equal(o.error,undefined);
  assert.equal(db.closes,1);assert.equal(f.stored().name,'Committed');
 }finally{f.restore();}
});
test('Read request success alone does not retire database before the transaction finishes',async()=>{
 const f=fixture();try{
  const o=outcome(storedDirectory()),db=f.completeOpen();await turn();const tx=f.txs[0];tx.succeed();await turn();
  const before={done:o.done,closed:db.closes};tx.complete();await o.promise;
  assert.deepEqual(before,{done:false,closed:0});assert.equal(o.value.name,'Existing');assert.equal(db.closes,1);
 }finally{f.restore();}
});
test('Write request error still waits for terminal abort before releasing database',async()=>{
 const f=fixture();try{
  const o=outcome(rememberDirectory({name:'Failed'})),db=f.completeOpen();await turn();const tx=f.txs[0];
  tx.error=Error('write failed');tx.onerror?.({target:{error:tx.error}});await turn();
  const before={done:o.done,closed:db.closes};tx.aborted();await o.promise;
  assert.deepEqual(before,{done:false,closed:0});assert.match(o.error.message,/write failed/);assert.equal(db.closes,1);
 }finally{f.restore();}
});
test('A cancelled read transaction returns no stale directory handle',async()=>{
 const f=fixture();try{
  const c=new AbortController(),o=outcome(storedDirectory(c.signal)),db=f.completeOpen();await turn();
  const tx=f.txs[0];tx.succeed();c.abort();await turn();tx.aborted();await o.promise;
  assert.equal(o.error?.name,'AbortError');assert.equal(tx.aborts,1);assert.equal(db.closes,1);
 }finally{f.restore();}
});
test('Successful normal memory write, read and clear keep the existing handle format',async()=>{
 const f=fixture();try{
  const h={kind:'directory',name:'New'};
  const write=rememberDirectory(h);f.completeOpen(0);await turn();f.txs[0].succeed();f.txs[0].complete();await write;
  const read=storedDirectory();f.completeOpen(1);await turn();f.txs[1].succeed();f.txs[1].complete();assert.equal(await read,h);
  const clear=rememberDirectory(null);f.completeOpen(2);await turn();f.txs[2].succeed();f.txs[2].complete();await clear;
  assert.equal(f.stored(),null);assert.ok(f.dbs.every(db=>db.closes===1));
 }finally{f.restore();}
});

test('Cancellation between open success and transaction creation closes connection without writing',async()=>{
 const f=fixture();try{
  const c=new AbortController(),o=outcome(rememberDirectory({name:'Obsolete'},c.signal));
  const db=f.completeOpen();c.abort();await turn();
  for(const tx of f.txs){tx.succeed();tx.complete();}
  await o.promise;
  assert.equal(o.error?.name,'AbortError');assert.equal(f.txs.length,0);assert.equal(db.closes,1);
 }finally{f.restore();}
});
