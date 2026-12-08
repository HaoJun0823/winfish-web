// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {NativeSharedImageCache} from 'poplib-web';
const cases=JSON.parse(readFileSync(join(process.argv[2],'cases.json'),'utf8'));
for(const [id,ops] of cases.entries()){
 let loads=0,next=0;const destroyed=[],cache=new NativeSharedImageCache(v=>destroyed.push(v.id)),slots=Array(4).fill(null),steps=[];
 for(const [op,slot,arg,file,variant] of ops){
  let isNew=-1;
  if(op===0){
   const q=await cache.acquire(file,variant==='~'?'':variant,()=>{
    if(!file.startsWith('!')){loads++;if(file.toUpperCase().includes('MISSING'))return null;}
    return {id:++next};
   });
   slots[slot]?.release();slots[slot]=q.ref;isNew=+q.isNew;
  }else if(op===1){slots[slot]?.release();slots[slot]=slots[arg]?.copy()??null;}
  else if(op===2){slots[slot]?.release();slots[slot]=null;}
  else if(op===3)cache.clean();
  const q=cache.state;
  steps.push({isNew,loads,cleanup:+q.cleanupPending,slots:slots.map(r=>r?.value?.id??0),refs:slots.map(r=>r?.refCount??0),
   map:q.entries.map(e=>[e.file,e.variant,e.refs,e.value?.id??0]),destroyed:[...destroyed]});
 }
 for(const r of slots)r?.release();cache.clean();if(cache.state.entries.length)throw Error('Cache leak');
 console.log(JSON.stringify({case:id,steps}));
}
