// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,writeFileSync,readdirSync,mkdirSync,existsSync} from 'node:fs';
import {dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const here=dirname(fileURLToPath(import.meta.url)),repo=resolve(here,'..');
const require=createRequire(import.meta.url);
let ts;
try{ts=require('typescript');}
catch{ts=require(join(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim(),'typescript'));}
const read=p=>readFileSync(join(repo,p),'utf8');
const modules=new Map();
function add(id,source){
 const result=ts.transpileModule(source,{fileName:id.replace(/\.(?:m?js)$/,'.ts'),compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true,removeComments:false}});
 modules.set(id,result.outputText);
}
function walk(base,prefix,dir=base){
 for(const entry of readdirSync(join(repo,dir),{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
  if(entry.name==='assets')continue;
  const path=join(dir,entry.name);
  if(entry.isDirectory())walk(base,prefix,path);
  else if(entry.isFile()&&entry.name.endsWith('.js'))add(prefix+'/'+relative(base,path).replaceAll('\\','/'),read(path));
 }
}
walk('dist','/dist');walk('poplib-web/dist','/framework');
// Resolve only public ESM exports from the exact bundled framework package.
// Validate every target now rather than fail at runtime in a portable file.
const frameworkExports=Object.fromEntries(Object.entries(JSON.parse(read('poplib-web/package.json')).exports).map(([key,value])=>{
 if(key!=='.'&&!/^\.\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(key))throw Error('Unsupported framework export: '+key);
 const target=typeof value==='string'?value:value.import;
 if(typeof target!=='string'||!target.startsWith('./dist/'))throw Error('Unsupported framework target: '+key);
 const id='/framework/'+target.slice('./dist/'.length);
 if(!modules.has(id))throw Error('Missing framework export: '+key+' -> '+id);
 return [key==='.'?'poplib-web':'poplib-web/'+key.slice(2),id];
}));
for(const name of readdirSync(join(repo,'examples/classic')).filter(n=>n.endsWith('.mjs')).sort())add('/examples/classic/'+name,read('examples/classic/'+name));
const vendor=readFileSync(join(repo,'poplib-web/dist/assets/libopenmpt/libopenmpt.js')).toString('base64');
const wasm=readFileSync(join(repo,'poplib-web/dist/assets/libopenmpt/libopenmpt.wasm')).toString('base64');
const esc=s=>s.replace(/<\/script/gi,'<\\/script');
const registry=[...modules].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([id,code])=>`${JSON.stringify(id)}:function(require,module,exports){\n${code}\n}`).join(',\n');
const script=`(function(){
"use strict";
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const scriptUrl=URL.createObjectURL(new Blob([decode(${JSON.stringify(vendor)})],{type:'text/javascript'}));
globalThis.__WINFISH_PORTABLE_AUDIO__={scriptUrl,wasmBytes:decode(${JSON.stringify(wasm)})};
const modules={${registry}},cache=new Map(),frameworkExports=${JSON.stringify(frameworkExports)};
function resolveId(from,id){
 if(Object.prototype.hasOwnProperty.call(frameworkExports,id))return frameworkExports[id];
 if(id==='pixi.js')throw Error('The standalone edition uses Canvas 2D');
 if(id.startsWith('/'))return id;
 if(!id.startsWith('.'))throw Error('Unsupported bundled module: '+id);
 const parts=(from.slice(0,from.lastIndexOf('/')+1)+id).split('/'),out=[];
 for(const p of parts){if(!p||p==='.')continue;if(p==='..')out.pop();else out.push(p);}
 return '/'+out.join('/');
}
function load(id){
 if(cache.has(id))return cache.get(id).exports;
 if(!Object.prototype.hasOwnProperty.call(modules,id))throw Error('Missing bundled module: '+id);
 const module={exports:{}};cache.set(id,module);
 modules[id](name=>load(resolveId(id,name)),module,module.exports);return module.exports;
}
load('/examples/classic/main.mjs');
window.addEventListener('pagehide',event=>{if(!event.persisted)URL.revokeObjectURL(scriptUrl);});
})();`;
let html=read('examples/classic/index.html');
html=html.replace(/<script type="importmap">[\s\S]*?<\/script>/,'')
 .replace(/<a href="\/examples\/resources\/index\.html"[^>]*>.*?<\/a>/,'')
 .replaceAll('/examples/classic/fish-mark.svg','data:image/svg+xml;base64,'+readFileSync(join(repo,'examples/classic/fish-mark.svg')).toString('base64'))
 .replace(/<script type="module" src="\/examples\/classic\/main\.mjs"><\/script>/,()=>'<script>\n'+esc(script)+'\n</script>');
if(html.includes('type="importmap"')||html.includes('src="/examples/classic/main.mjs"'))throw Error('Standalone entry replacement failed');
const licensePaths=['LICENSE','poplib-web/LICENSE','poplib-web/LICENSE.popcap','poplib-web/NOTICE','LICENSES/UPSTREAM.md'];
function licensesIn(dir){
 for(const e of readdirSync(join(repo,dir),{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
  const name=dir+'/'+e.name;
  if(e.isDirectory())licensesIn(name);else if(e.isFile()&&/\.(?:txt|md)$/i.test(name))licensePaths.push(name);
 }
}
licensesIn('poplib-web/LICENSES');
licensesIn('LICENSES');
const htmlEscape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const licenses=[...new Set(licensePaths)].sort().filter(p=>existsSync(join(repo,p))).map(p=>p+'\n'+read(p)).join('\n\n');
html=html.replace('</footer>',`</footer>\n<details><summary>Open-source licenses / 源码许可证</summary><pre style="white-space:pre-wrap">${htmlEscape(licenses)}</pre></details>`);
const version=JSON.parse(read('package.json')).version;
html=html.replace('</head>',`<meta name="winfish-version" content="${version}">\n</head>`);
const out=resolve(process.argv[2]??join(repo,'release',`WinFish-Web-${version}-portable.html`));mkdirSync(dirname(out),{recursive:true});
writeFileSync(out,html);
console.log(`Portable HTML: ${out} (${Buffer.byteLength(html)} bytes, ${modules.size} bundled modules)`);
