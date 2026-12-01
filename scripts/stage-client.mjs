// SPDX-License-Identifier: AGPL-3.0-only
import {mkdir,readFile,readdir,copyFile,writeFile,rm,stat} from 'node:fs/promises';
import {resolve,relative,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
export const CLIENT_CSP="default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
const root=fileURLToPath(new URL('..',import.meta.url));
const codeExt=new Set(['.js','.mjs','.map','.wasm','.svg','.html','.json','.txt','.md','.css','.d.ts']);
const validCode=n=>codeExt.has(extname(n).toLowerCase())&&!/^(?:QA-|.*-save\.json$|story-text\.json$|fish-bios\.json$)/i.test(n);
export async function stageClient(repo,destination){
 repo=resolve(repo);destination=resolve(destination);
 // Only permit these exact disposable build directories. A caller
 // cannot use the cleanup step to erase a different directory.
 const targets=['packaging/windows/web','packaging/android/app/src/main/assets/web','release/static-site'].map(p=>resolve(repo,p));
 if(!targets.includes(destination))throw Error('Unsupported staging destination');
 const framework=resolve(repo,'poplib-web/dist'),vendor=resolve(repo,'node_modules/pixi.js/dist');
 for(const file of [
  resolve(repo,'dist/index.js'),resolve(framework,'index.js'),
  resolve(framework,'assets/libopenmpt/libopenmpt.js'),resolve(framework,'assets/libopenmpt/libopenmpt.wasm'),
  resolve(vendor,'pixi.mjs'),resolve(repo,'examples/classic/index.html')
 ])if(!(await stat(file)).isFile())throw Error('Missing build input: '+file);
 await rm(destination,{recursive:true,force:true});await mkdir(destination,{recursive:true});
 const copied=[];
 const copy=async(src,dst)=>{
  if(!validCode(dst.split(sep).at(-1)))throw Error('Unexpected staged extension: '+src);
  await mkdir(dirname(dst),{recursive:true});await copyFile(src,dst);copied.push(relative(destination,dst).replaceAll(sep,'/'));
 };
 const tree=async(src,dst,allow=validCode)=>{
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
  catch(e){if(e.code!=='ENOENT')throw e;if(src.endsWith('/LICENSE')||src==='LICENSE')throw Error('Missing license: '+src);}
 }
 for(const dir of ['LICENSES','poplib-web/LICENSES']){
  try{await stat(resolve(repo,dir));await tree(resolve(repo,dir),resolve(destination,'licenses',dir.replace('/','-')));}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 const index=await readFile(resolve(repo,'examples/classic/index.html'),'utf8');
 const html=index.replace('<head>',`<head>\n<meta http-equiv="Content-Security-Policy" content="${CLIENT_CSP}">`);
 await writeFile(resolve(destination,'index.html'),html,'utf8');
 await writeFile(resolve(destination,'examples/classic/index.html'),html,'utf8');
 if(copied.some(n=>/\.(?:gif|jpe?g|png|ogg|au|wav|mp3|mo3|exe|dll|ttf|otf|woff2?)$/i.test(n)))throw Error('Unexpected original asset');
 const version=JSON.parse(await readFile(resolve(repo,'package.json'),'utf8')).version;
 const manifest={version,files:copied.length+1,originalAssets:false,sha256Wasm:createHash('sha256').update(await readFile(resolve(destination,'framework/assets/libopenmpt/libopenmpt.wasm'))).digest('hex')};
 await writeFile(resolve(destination,'bundle-info.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log(JSON.stringify(manifest));return manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(!process.argv[2])throw Error('Usage: node scripts/stage-client.mjs packaging/windows/web|packaging/android/app/src/main/assets/web|release/static-site');
 await stageClient(root,resolve(root,process.argv[2]));
}
