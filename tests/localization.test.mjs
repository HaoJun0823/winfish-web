import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Localizer,LOCALES,browserLocale,resolveLocale,bindLocale,localizer,lt,tr,wrapLines,validateClassicSettings,defaultClassicSettings,newProfile,saveProfile,loadProfile,exportBackup,importBackup,parseStoryText,parseFishBiographyCatalog} from '../dist/index.js';
import {AtlasFont,Image,Rect,UnicodeFallbackFont} from 'poplib-web';
const get=lang=>JSON.parse(readFileSync(new URL(`../locales/${lang}.json`,import.meta.url),'utf8'));
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
test('Three flat JSON dictionaries share all keys and placeholder sets',()=>{
 const en=get('en');assert.ok(Object.keys(en).length>=679);
 const vars=s=>[...s.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort();
 for(const lang of LOCALES){const d=get(lang);assert.deepEqual(Object.keys(d).sort(),Object.keys(en).sort());
  for(const k of Object.keys(en)){assert.equal(typeof d[k],'string');assert.ok(d[k]);assert.deepEqual(vars(d[k]),vars(en[k]));}}
 assert.equal(get('zh-CN')['Virtual Tank'],'虚拟水族箱');
 assert.equal(get('zh-TW')['Virtual Tank'],'虛擬水族箱');
});
test('Locale detection, substitutions, English fallback, and distinct simplified/traditional rendering',()=>{
 assert.equal(browserLocale('zh-Hans-CN'),'zh-CN');assert.equal(browserLocale('zh-Hant-HK'),'zh-TW');assert.equal(browserLocale('zh-TW'),'zh-TW');assert.equal(browserLocale('en-GB'),'en');assert.equal(browserLocale('ja'),'en');
 assert.equal(resolveLocale('unsupported'),'en');assert.equal(resolveLocale(undefined,'zh-TW'),'zh-TW');
 const cn=new Localizer('zh-CN'),tw=new Localizer('zh-TW'),en=new Localizer('en');
 assert.equal(cn.t('Tank {0}-{1}',3,2),'水族箱 3-2');
 assert.equal(cn.text('Your Score: 1,200'),'你的得分：1,200');
 assert.equal(tw.text('Welcome to Challenge mode!'),'歡迎來到挑戰模式！');
 assert.equal(en.text('Welcome to Challenge mode!'),'Welcome to Challenge mode!');
 assert.equal(cn.t('untranslated.key'),'untranslated.key');
 assert.equal(cn.t('Welcome, {0}!','Menu'),'欢迎，Menu！');
 assert.equal(cn.t('Sell {0} for {1} shells?','Fish',100),'出售 Fish 换取 100 贝壳？');
});
test('Independent resource contexts, CJK wrap and mixed Latin alignment',()=>{
 const a={},b={};bindLocale(a,'zh-CN');bindLocale(b,'zh-TW');
 assert.equal(tr(a,'Options'),'设置');assert.equal(tr(b,'Options'),'設置');assert.equal(localizer({}).locale,'en');
 const base=new AtlasFont(new Image(10,10),new Map([['A',{rect:new Rect(0,0,6,10),advance:6}]]),{height:14,ascent:10});
 const f=new UnicodeFallbackFont(base,{glyph:()=>({image:new Image(12,12),advance:12,offsetX:0,offsetY:-12})});
 const text='欢迎来到怪怪水族馆！\nAAA简体中文';
 const lines=wrapLines(f,text,48);
 assert.ok(lines.every(l=>f.StringWidth(l)<=48));assert.equal(lines.join(''),text.replace('\n',''));
});
test('Language preference is optional in old saves and persists across portable import',()=>{
 const a=storage(),b=storage(),p=newProfile('Player');saveProfile(p,a);
 assert.equal(loadProfile('Player',a).settings,undefined);
 p.settings={...defaultClassicSettings(),language:'zh-TW'};saveProfile(p,a);
 const backup=exportBackup('Player',a);importBackup(JSON.stringify(backup),b);
 assert.equal(loadProfile('Player',b).settings.language,'zh-TW');
 assert.deepEqual(exportBackup('Player',b),backup);
 assert.throws(()=>validateClassicSettings({...defaultClassicSettings(),language:'zh'}));
 const bad=structuredClone(backup);bad.profile.settings.language='ar';assert.throws(()=>importBackup(JSON.stringify(bad),b));
 assert.equal(loadProfile('Player',b).settings.language,'zh-TW');
});
test('Optional story and biography packs can declare a Chinese locale; invalid locale is rejected',()=>{
 const story={format:'winfish-story-text',version:1,language:'zh-CN',stories:Array.from({length:33},(_,i)=>`故事 ${i+1}`)};
 assert.equal(parseStoryText(JSON.stringify(story)).length,33);
 assert.throws(()=>parseStoryText(JSON.stringify({...story,language:'invalid'})));
 const bios={format:'winfish-fish-bios',version:1,language:'zh-TW',hometowns:Array(375).fill('海邊'),likes:Array(331).fill('游泳')};
 const b=parseFishBiographyCatalog(JSON.stringify(bios));assert.equal(b.language,'zh-TW');assert.equal(b.hometowns[0],'海邊');
 assert.throws(()=>parseFishBiographyCatalog(JSON.stringify({...bios,language:'invalid'})));
});
