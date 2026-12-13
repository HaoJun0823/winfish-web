import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
test('Standalone HTML embeds the current launcher, icon, all module dependencies and WASM, and boots without network or storage',()=>{
 const dir=mkdtempSync(join(tmpdir(),'winfish-html-'));
 try{
  const path=join(dir,'portable.html');
  execFileSync(process.execPath,['scripts/build-portable-html.mjs',path],{cwd:new URL('..',import.meta.url)});
  const html=readFileSync(path,'utf8');
  assert.ok(!html.includes('type="importmap"'));assert.ok(!/<script\b[^>]*\bsrc=/i.test(html));
  assert.ok(html.includes('data:image/svg+xml;base64,'));
  for(const id of ['display-filter','zip-file','page-aquarium','touch-action','storage-notice'])assert.ok(html.includes('id="'+id+'"'),id);
  const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],nodes=new Map(),handlers={};
  const node=id=>{if(!nodes.has(id))nodes.set(id,{id,value:id==='name'?'Player':'',files:[],hidden:true,disabled:true,handlers:{},style:{},
    addEventListener(k,f){this.handlers[k]=f;},setAttribute(k,v){this[k]=v;},replaceChildren(){this.children=[];},appendChild(n){(this.children??=[]).push(n);}});
   return nodes.get(id);};
  const document={getElementById:node,addEventListener(k,f){handlers[k]=f;},createElement(){return {};},querySelectorAll(){return [];}};
  const window={get localStorage(){throw Error('blocked');},addEventListener(){}};
  const context=vm.createContext({document,window,URLSearchParams,location:{search:''},navigator:{language:'en'},Blob,URL:{createObjectURL:()=> 'blob:embedded-decoder',revokeObjectURL(){}},atob,console,TextDecoder,TextEncoder,setTimeout,clearTimeout,fetch(){throw Error('network forbidden');}});
  vm.runInContext(script,context,{timeout:8000});
  assert.equal(node('storage-notice').hidden,false);
  assert.equal(typeof node('boot').handlers.click,'function');assert.equal(typeof node('zip-file').handlers.change,'function');
  assert.equal(node('project-version').textContent,'v'+JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version);
  assert.ok(WebAssembly.validate(context.__WINFISH_PORTABLE_AUDIO__.wasmBytes));
 }finally{rmSync(dir,{recursive:true,force:true});}
});


test('Browser import maps expose every locked PopLib ESM entry including widget-order and pointer-capture',()=>{
 const pkg=JSON.parse(readFileSync(new URL('../poplib-web/package.json',import.meta.url),'utf8'));
 for(const page of ['classic','resources']){
  const html=readFileSync(new URL('../examples/'+page+'/index.html',import.meta.url),'utf8');
  const {imports}=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  for(const [key,entry] of Object.entries(pkg.exports)){
   const id=key==='.'?'poplib-web':'poplib-web/'+key.slice(2);
   const target=typeof entry==='string'?entry:entry.import;
   assert.ok(target.startsWith('./dist/'));
   assert.equal(imports[id],'/framework/'+target.slice(7),page+': '+id);
   assert.ok(existsSync(new URL('../poplib-web/'+target.slice(2),import.meta.url)),target);
  }
  assert.equal(imports['pixi.js'],page==='classic'?'/vendor/pixi.mjs':undefined);
 }
});
