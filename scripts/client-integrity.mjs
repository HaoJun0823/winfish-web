// SPDX-License-Identifier: AGPL-3.0-only
import {lstat,readdir,readFile} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,extname} from 'node:path';

export const MANIFEST='bundle-info.json';
export const MANIFEST_VERSION=2;
const MAX_ENTRIES=8192,MAX_MANIFEST=8*1024*1024,MAX_FILE=512*1024*1024,MAX_TOTAL=1024*1024*1024;
const shaPattern=/^[a-f0-9]{64}$/;
const extensions=new Set(['.js','.mjs','.map','.wasm','.svg','.html','.json','.txt','.md','.css']);
export const REQUIRED_CLIENT_FILES=[
 'index.html','examples/classic/index.html','examples/classic/main.mjs','examples/resources/index.html',
 'dist/index.js','framework/index.js','framework/assets/libopenmpt/libopenmpt.js','framework/assets/libopenmpt/libopenmpt.wasm',
 'vendor/pixi.mjs','licenses/WinFish-LICENSE.txt','licenses/PopCapFramework.txt','licenses/PopLib-LICENSE.txt','licenses/PixiJS-LICENSE.txt'
];
export function validClientPath(name){
 if(typeof name!=='string'||name.length>1024||name.split('/').some(p=>!p||p.length>255||! /^[A-Za-z0-9_.@+-]+$/.test(p)||p==='.'||p==='..'||p.endsWith('.')||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)))return false;
 if(name==='index.html')return true;
 if(!/^(examples\/(?:classic|resources)\/|dist\/|framework\/|vendor\/|licenses\/)/.test(name))return false;
 return extensions.has(extname(name).toLowerCase())&&!/^(?:QA-|.*-save\.json$|story-text\.json$|fish-bios\.json$)/i.test(name.split('/').at(-1));
}
async function digest(path){
 const hash=createHash('sha256');let bytes=0;
 for await(const chunk of createReadStream(path)){
  bytes+=chunk.length;if(bytes>MAX_FILE)throw Error('Client file exceeds integrity limit: '+path);
  hash.update(chunk);
 }
 return {bytes,sha256:hash.digest('hex')};
}
export async function inventoryClient(root){
 root=resolve(root);
 const st=await lstat(root);if(!st.isDirectory()||st.isSymbolicLink())throw Error('Invalid client root');
 const entries=[],seen=new Set();let total=0;
 async function walk(dir,prefix=''){
  for(const entry of await readdir(dir,{withFileTypes:true})){
   const name=prefix+entry.name,full=resolve(dir,entry.name);
   if(seen.has(name.toLowerCase()))throw Error('Case-insensitive client path collision: '+name);
   seen.add(name.toLowerCase());
   if(entry.isSymbolicLink())throw Error('Unexpected client symlink: '+name);
   if(entry.isDirectory()){await walk(full,name+'/');continue;}
   if(!entry.isFile())throw Error('Unexpected client entry: '+name);
   if(name===MANIFEST)continue;
   if(!validClientPath(name))throw Error('Unexpected client path: '+name);
   if(entries.length>=MAX_ENTRIES)throw Error('Client file count exceeds integrity limit');
   const data=await digest(full);total+=data.bytes;
   if(total>MAX_TOTAL)throw Error('Client bundle exceeds integrity limit');
   entries.push({path:name,...data});
  }
 }
 await walk(root);
 entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 const present=new Set(entries.map(e=>e.path));
 for(const name of REQUIRED_CLIENT_FILES)if(!present.has(name))throw Error('Missing client file: '+name);
 return entries;
}
export async function createClientManifest(root,version){
 if(typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version))throw Error('Invalid client version');
 const entries=await inventoryClient(root);
 return {manifestVersion:MANIFEST_VERSION,version,files:entries.length,originalAssets:false,
  sha256Wasm:entries.find(e=>e.path==='framework/assets/libopenmpt/libopenmpt.wasm').sha256,entries};
}
export async function verifyClientTree(root,{version,manifestSha256}={}){
 root=resolve(root);const path=resolve(root,MANIFEST),st=await lstat(path);
 if(!st.isFile()||st.isSymbolicLink()||st.size>MAX_MANIFEST)throw Error('Invalid client manifest file');
 const raw=await readFile(path),hash=createHash('sha256').update(raw).digest('hex');
 if(manifestSha256!==undefined&&hash!==manifestSha256)throw Error('Client manifest SHA256 mismatch');
 const manifest=JSON.parse(raw.toString('utf8'));
 if(manifest?.manifestVersion!==MANIFEST_VERSION||manifest.originalAssets!==false||typeof manifest.version!=='string'||!/^\d+\.\d+\.\d+$/.test(manifest.version)||
    !Array.isArray(manifest.entries)||manifest.entries.length>MAX_ENTRIES||manifest.files!==manifest.entries.length||
    (version!==undefined&&manifest.version!==version))throw Error('Invalid client manifest or version');
 const expected=new Map(),seen=new Set();
 for(const e of manifest.entries){
  if(!e||!validClientPath(e.path)||seen.has(e.path.toLowerCase())||!Number.isSafeInteger(e.bytes)||e.bytes<0||e.bytes>MAX_FILE||typeof e.sha256!=='string'||!shaPattern.test(e.sha256))throw Error('Invalid client manifest entry');
  seen.add(e.path.toLowerCase());expected.set(e.path,e);
 }
 const actual=await inventoryClient(root);
 if(actual.length!==expected.size)throw Error('Client file inventory mismatch');
 for(const e of actual){
  const want=expected.get(e.path);
  if(!want||want.bytes!==e.bytes||want.sha256!==e.sha256)throw Error('Client file integrity mismatch: '+e.path);
 }
 const wasm=expected.get('framework/assets/libopenmpt/libopenmpt.wasm');
 if(!wasm||manifest.sha256Wasm!==wasm.sha256)throw Error('Client WASM identity mismatch');
 if(expected.get('index.html').sha256!==expected.get('examples/classic/index.html').sha256)throw Error('Client entry HTML mismatch');
 return {version:manifest.version,files:actual.length,bytes:actual.reduce((n,e)=>n+e.bytes,0),manifestSha256:hash,identityBound:manifestSha256!==undefined};
}
