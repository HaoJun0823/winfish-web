import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {newProfile,saveProfile,loadProfile,exportBackup,parseBackup,importBackup,parseStoryText} from '../dist/index.js';
const script=readFileSync(new URL('../examples/classic/main.mjs',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
function fixture(){
 const map=new Map(),elements=new Map(),download={};
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const element=id=>{
  if(!elements.has(id))elements.set(id,{id,handlers:{},value:id==='name'?'Player':'',files:[],disabled:true,textContent:'',
   addEventListener(event,fn){this.handlers[event]=fn;},replaceChildren(){},open:false,showModal(){this.open=true;},close(){this.open=false;},focus(){},select(){},
   async dispatch(event){return this.handlers[event]?.({target:this,preventDefault(){}});}});
  return elements.get(id);
 };
 const context=vm.createContext({document:{getElementById:element,createElement:()=>({click(){download.name=this.download;download.url=this.href;}})},
   window:{localStorage:storage,addEventListener(){}},localStorage:storage,
   exportBackup,parseBackup,importBackup,parseStoryText,Blob,
   URL:{createObjectURL(blob){download.blob=blob;return 'blob:fixture';},revokeObjectURL(){}},
   setTimeout(fn){fn();},console});
 vm.runInContext(script,context);
 return {element,storage,download,context};
}
test('Save UI previews and cancels before writes, confirms a valid backup and exports restored JSON',async()=>{
 const {element,storage,download}=fixture();
 saveProfile({...newProfile('Player'),shells:200},storage);
 const b=exportBackup('Player',storage);b.profile.shells=1234;
 const select=async text=>{element('import-save').files=[{size:Buffer.byteLength(text),text:async()=>text}];await element('import-save').dispatch('change');};
 await select(JSON.stringify(b));
 assert.match(element('save-preview').textContent,/Shells: 1234/);
 assert.equal(element('apply-save').disabled,false);assert.equal(loadProfile('Player',storage).shells,200);
 await element('cancel-save').dispatch('click');assert.equal(element('apply-save').disabled,true);
 assert.equal(loadProfile('Player',storage).shells,200);
 await select(JSON.stringify({...b,profile:{...b.profile,shells:-1}}));
 assert.match(element('data-status').textContent,/Import rejected/);assert.equal(element('apply-save').disabled,true);
 await select(JSON.stringify(b));await element('apply-save').dispatch('click');
 assert.equal(loadProfile('Player',storage).shells,1234);assert.equal(element('apply-save').disabled,true);
 await element('export-save').dispatch('click');
 assert.equal(download.name,'winfish-Player-save.json');
 assert.deepEqual(parseBackup(await download.blob.text()),b);
});
test('Save UI ignores stale asynchronous reads after a newer selection',async()=>{
 const {element,storage}=fixture(),file=element('import-save'),b=exportBackup('Player',storage);
 let resolve;file.files=[{size:100,text:()=>new Promise(r=>{resolve=r;})}];const old=file.dispatch('change');
 file.files=[{size:100,text:async()=>JSON.stringify({...b,profile:{...b.profile,shells:444}})}];await file.dispatch('change');
 resolve(JSON.stringify({...b,profile:{...b.profile,shells:111}}));await old;
 assert.match(element('save-preview').textContent,/Shells: 444/);
 await element('apply-save').dispatch('click');assert.equal(loadProfile('Player',storage).shells,444);
});

test('Fish name dialog submits valid Latin text and cancellation changes no name',async()=>{
 const {element,context}=fixture(),results=[];
 context.recordName=value=>results.push(value);
 vm.runInContext("requestFishName('Guppy', recordName)",context);
 assert.equal(element('fish-name-dialog').open,true);
 element('fish-name-input').value='  Goldie  ';
 await element('fish-name-form').dispatch('submit');
 assert.deepEqual(results,['Goldie']);assert.equal(element('fish-name-dialog').open,false);
 vm.runInContext("requestFishName('Goldie', recordName)",context);
 await element('fish-name-cancel').dispatch('click');assert.deepEqual(results,['Goldie',null]);
});
