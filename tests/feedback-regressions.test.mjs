import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Localizer,LOCALES,validDisplayName,cleanDisplayName,ProfileManager,VirtualTankModel,newProfile,saveProfile,loadProfile,exportBackup,importBackup,storeDescription,PROJECT_URL,PROJECT_VERSION} from '../dist/index.js';
import {DirectoryAssetSource} from 'poplib-web';
import {directoryEntries,readAuthorizedDirectory,folderLabel,isBackgrounded,cursorKind} from '../examples/classic/local-assets.mjs';
const store=()=>{const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
test('Unicode fish and player names preserve UTF-8 in profile and portable backup',()=>{
 const s=store(),dest=store(),pm=new ProfileManager(s),p=pm.create('小魚的家');p.shells=1000;
 const m=new VirtualTankModel(p,()=>{},()=>.4,()=>Date.UTC(2026,11,1));
 assert.ok(m.purchase(0,'金色小魚'));const id=m.data.fish[0].id;assert.ok(m.rename(id,'藍海寶寶'));
 assert.equal(m.data.fish[0].name,'藍海寶寶');saveProfile(p,s);
 const b=exportBackup(p.name,s);importBackup(JSON.stringify(b),dest);
 assert.equal(loadProfile(p.name,dest).virtualTank.fish[0].name,'藍海寶寶');
 assert.equal(new ProfileManager(dest).names()[0],'小魚的家');
 assert.equal(cleanDisplayName(' 小鱼 '),'小鱼');assert.ok(validDisplayName('魚'.repeat(15)));
 assert.ok(!validDisplayName('魚'.repeat(16)));assert.ok(!validDisplayName('a\u202e'));assert.ok(!validDisplayName('\ud800'));
 assert.equal(cleanDisplayName('bad\nname'),'');
});
test('Directory handle recursively retains correct local relative paths and requires read permission',async()=>{
 const file={name:'resources.xml',arrayBuffer:async()=>new TextEncoder().encode('<ResourceManifest/>').buffer};
 const child={kind:'directory',async *entries(){yield ['resources.xml',{kind:'file',getFile:async()=>file}];}};
 let requested=0,granted=true;
 const root={kind:'directory',name:'Aquarium',queryPermission:async()=>'prompt',requestPermission:async()=>{requested++;return granted?'granted':'denied';},async *entries(){yield ['properties',child];}};
 const selection=await readAuthorizedDirectory(root);
 assert.equal(requested,1);assert.equal(selection.label,'Aquarium');assert.equal(selection.paths.get(file),'Aquarium/properties/resources.xml');
 const source=new DirectoryAssetSource(selection.files,selection.paths);assert.equal(source.getFile('properties/resources.xml'),file);
 granted=false;await assert.rejects(readAuthorizedDirectory(root),/permission/);
 assert.equal(folderLabel([{webkitRelativePath:'Game/images/a.gif'}]),'Game');
 assert.equal(folderLabel([]),'');
});
test('Window focus and tab visibility combine; cursor setting picks original assets or system defaults',()=>{
 assert.ok(isBackgrounded({hidden:false,hasFocus:()=>false}));
 assert.ok(isBackgrounded({hidden:true,hasFocus:()=>true}));
 assert.ok(!isBackgrounded({hidden:false,hasFocus:()=>true}));
 assert.equal(cursorKind(true,false,false),'pointer');assert.equal(cursorKind(true,true,false),'hand');assert.equal(cursorKind(true,false,true),'dragging');
 assert.equal(cursorKind(false,true,true),'pointer');assert.equal(cursorKind(false,false,false),'default');
});
test('Store descriptions cover all species, trait, name, color and utility branches in three languages',()=>{
 const types=['guppy','oscar','penta','grubber','gekko','breeder','ultra','bi','ball','sylvester'];
 const offers=types.map(species=>({kind:'fish',species,color:'normal',tint:0xffffff,price:100}));
 const base=offers[0];offers.push({...base,color:'rainbow'}, {...base,color:'colored'}, {...base,name:'我的魚'}, {...base,specialId:'cookie',name:'Cookie'}, {...base,traits:['invisible','singing']},...['invisible','voracious','speedy','singing','backward'].map(trait=>({...base,traits:[trait]})),{...base,exoticDiet:'pizza'},...['bubbulator','background','attractor','food-upgrade'].map(kind=>({kind,price:1})));
 for(const locale of LOCALES){
  const l=new Localizer(locale),text=offers.map(o=>storeDescription(l,o));
  assert.ok(text.every(s=>typeof s==='string'&&s.length>5));
  assert.equal(new Set(text).size,text.length);
  assert.ok(text.some(s=>s.includes('我的魚')));
  if(locale!=='en')assert.ok(text.every(s=>/[\u3400-\u9fff]/u.test(s)));
  assert.equal(storeDescription(l,null,true),l.t('Sold out. Check back tomorrow!'));
 }
});
test('Launcher uses real project version, repository and a single DOM instance per required ID',()=>{
 assert.equal(PROJECT_URL,'https://github.com/HaoJun0823/winfish-web');
 assert.equal(PROJECT_VERSION,JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version);
 const html=readFileSync(new URL('../examples/classic/index.html',import.meta.url),'utf8'),js=readFileSync(new URL('../examples/classic/main.mjs',import.meta.url),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const m of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),m[1]);
});
