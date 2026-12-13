// SPDX-License-Identifier: AGPL-3.0-only
import {mkdir,readFile,readdir,copyFile,writeFile,rm,stat,lstat,realpath,mkdtemp,rename} from 'node:fs/promises';
import {resolve,relative,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createClientManifest,verifyClientTree} from './client-integrity.mjs';
export const CLIENT_CSP="default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
const root=fileURLToPath(new URL('..',import.meta.url));
const codeExt=new Set(['.js','.mjs','.map','.wasm','.svg','.html','.json','.txt','.md','.css','.d.ts']);
const validCode=n=>codeExt.has(extname(n).toLowerCase())&&!/^(?:QA-|.*-save\.json$|story-text\.json$|fish-bios\.json$)/i.test(n);
// The lexical allowlist alone cannot stop a symlinked parent from
// redirecting recursive cleanup outside the repository.
async function checkedDirectory(root,path,{create=false}={}){
 let at=root;
 for(const part of relative(root,path).split(sep)){
  at=resolve(at,part);
  let st;
  try{st=await lstat(at);}catch(error){
   if(error.code!=='ENOENT')throw error;
   if(!create)return false;
   await mkdir(at);st=await lstat(at);
  }
  if(st.isSymbolicLink()||!st.isDirectory())throw Error('Unsafe staging directory: '+at);
 }
 return true;
}
export async function stageClient(repo,destination){
 repo=resolve(repo);destination=resolve(destination);
 // Only permit these exact disposable build directories. A caller
 // cannot use the cleanup step to erase a different directory.
 const targets=['packaging/windows/web','packaging/android/app/src/main/assets/web','release/static-site'].map(p=>resolve(repo,p));
 if(!targets.includes(destination))throw Error('Unsupported staging destination');
 // Canonicalize the repository, then check all destination components.
 destination=resolve(await realpath(repo),relative(repo,destination));
 repo=await realpath(repo);
 const framework=resolve(repo,'poplib-web/dist'),vendor=resolve(repo,'node_modules/pixi.js/dist');
 for(const file of [
  resolve(repo,'dist/index.js'),resolve(framework,'index.js'),
  resolve(framework,'assets/libopenmpt/libopenmpt.js'),resolve(framework,'assets/libopenmpt/libopenmpt.wasm'),
  resolve(vendor,'pixi.mjs'),resolve(repo,'examples/classic/index.html')
 ]){
  try{if(!(await lstat(file)).isFile())throw Error('Not a regular file');}
  catch(error){throw Error('Missing or invalid build input: '+file,{cause:error});}
 }
 await checkedDirectory(repo,dirname(destination),{create:true});
 await checkedDirectory(repo,destination);
 const target=destination,workspace=await mkdtemp(resolve(dirname(target),'.winfish-stage-'));
 const previous=resolve(workspace,'previous');
 destination=resolve(workspace,'candidate');
 let preserveWorkspace=false;
 try{
 await mkdir(destination);
 const copied=[];
 const copy=async(src,dst)=>{
  if(!(await lstat(src)).isFile())throw Error('Unexpected staged input: '+src);
  if(!validCode(dst.split(sep).at(-1)))throw Error('Unexpected staged extension: '+src);
  await mkdir(dirname(dst),{recursive:true});await copyFile(src,dst);copied.push(relative(destination,dst).replaceAll(sep,'/'));
 };
 const tree=async(src,dst,allow=validCode)=>{
  if(!(await lstat(src)).isDirectory())throw Error('Unexpected staged input directory: '+src);
  for(const entry of await readdir(src,{withFileTypes:true})){
   if(entry.isSymbolicLink())throw Error('Unexpected symlink in staged input');
   if(entry.isDirectory())await tree(resolve(src,entry.name),resolve(dst,entry.name),allow);
   else if(entry.isFile()&&allow(entry.name))await copy(resolve(src,entry.name),resolve(dst,entry.name));
  }
 };
 await tree(resolve(repo,'examples/classic'),resolve(destination,'examples/classic'),n=>validCode(n));
 await tree(resolve(repo,'examples/resources'),resolve(destination,'examples/resources'),n=>validCode(n));
 await tree(resolve(repo,'dist'),resolve(destination,'dist'));
 await tree(framework,resolve(destination,'framework'));
 // pixi.mjs is the existing standalone ESM distribution. Include any
 // companion JS chunks and WASM, not node_modules or type declarations.
 await tree(vendor,resolve(destination,'vendor'),n=>/\.(?:mjs|js|wasm)$/i.test(n));
 // Original title remains copyright holder's logo; all original game media
 // are supplied by the end user at runtime, never in this bundle.
 for(const [src,dst] of [
  ['LICENSE','licenses/WinFish-LICENSE.txt'],['poplib-web/LICENSE.popcap','licenses/PopCapFramework.txt'],
  ['poplib-web/LICENSE','licenses/PopLib-LICENSE.txt'],
  ['node_modules/pixi.js/LICENSE','licenses/PixiJS-LICENSE.txt']
 ]){
  try{await stat(resolve(repo,src));await copy(resolve(repo,src),resolve(destination,dst));}
  catch(e){if(e.code!=='ENOENT')throw e;throw Error('Missing license: '+src);}
 }
 for(const dir of ['LICENSES','poplib-web/LICENSES']){
  try{await stat(resolve(repo,dir));await tree(resolve(repo,dir),resolve(destination,'licenses',dir.replace('/','-')));}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 const index=await readFile(resolve(repo,'examples/classic/index.html'),'utf8');
 if(index.split('<head>').length!==2)throw Error('Cannot inject client CSP: expected one head tag');
 const html=index.replace('<head>',`<head>\n<meta http-equiv="Content-Security-Policy" content="${CLIENT_CSP}">`);
 await writeFile(resolve(destination,'index.html'),html,'utf8');
 await writeFile(resolve(destination,'examples/classic/index.html'),html,'utf8');
 if(copied.some(n=>/\.(?:gif|jpe?g|png|ogg|au|wav|mp3|mo3|exe|dll|ttf|otf|woff2?)$/i.test(n)))throw Error('Unexpected original asset');
 const version=JSON.parse(await readFile(resolve(repo,'package.json'),'utf8')).version;
 const manifest=await createClientManifest(destination,version);
 await writeFile(resolve(destination,'bundle-info.json'),JSON.stringify(manifest,null,2)+'\n');
 const verified=await verifyClientTree(destination,{version});
 // Replace only a fully validated candidate. Preserve the previous tree
 // if installation fails; if rollback also fails, leave its location
 // visible instead of deleting the only remaining copy.
 await checkedDirectory(repo,dirname(target));
 const existed=await checkedDirectory(repo,target);
 if(existed)await rename(target,previous);
 try{await rename(destination,target);}
 catch(error){
  if(existed)try{await rename(previous,target);}catch(rollback){
   preserveWorkspace=true;throw new AggregateError([error,rollback],'Staging rollback failed; previous deployment retained at '+previous);
  }
  throw error;
 }
 console.log(JSON.stringify(verified));return manifest;
 }finally{
  if(!preserveWorkspace)await rm(workspace,{recursive:true,force:true});
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(!process.argv[2])throw Error('Usage: node scripts/stage-client.mjs packaging/windows/web|packaging/android/app/src/main/assets/web|release/static-site');
 await stageClient(root,resolve(root,process.argv[2]));
}
