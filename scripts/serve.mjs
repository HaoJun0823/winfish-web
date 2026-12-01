import {createServer} from 'node:http';
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=process.cwd();
const framework=resolve(root,'poplib-web/dist');
const vendor=resolve(root,'node_modules/pixi.js/dist/pixi.mjs');
try{await stat(resolve(framework,'index.js'));}
catch{console.error('Build poplib-web/ first (git submodule).');process.exit(1);}
try{await stat(vendor);}catch{console.warn('PixiJS not installed. For local reference rendering only, open /?renderer=canvas.');}
const roots=[['/examples/classic/',resolve(root,'examples/classic')],['/examples/resources/',resolve(root,'examples/resources')],['/dist/',resolve(root,'dist')],['/framework/',framework]];
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.map':'application/json','.svg':'image/svg+xml','.wasm':'application/wasm'};
createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file,dir;
  if(pathname==='/'){dir=resolve(root,'examples/classic');file=resolve(dir,'index.html');}
  else if(pathname==='/vendor/pixi.mjs'){file=vendor;dir=resolve(root,'node_modules/pixi.js/dist');}
  else{
   const match=roots.find(([prefix])=>pathname.startsWith(prefix));
   if(!match){res.writeHead(404);res.end();return;}
   dir=match[1];file=resolve(dir,pathname.slice(match[0].length));
  }
  const canonical=await realpath(file),allowed=await realpath(dir);
  if(!canonical.startsWith(allowed+sep)||!types[extname(canonical)]){res.writeHead(403);res.end();return;}
  const bytes=await readFile(canonical);res.writeHead(200,{'Content-Type':types[extname(canonical)],
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(bytes);
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(5174,'127.0.0.1',()=>console.log('WinFish Classic: http://127.0.0.1:5174/'));
