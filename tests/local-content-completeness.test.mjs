// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {StoryScreen,VirtualFishScreen,VirtualTankModel,newProfile,fishBiography,Localizer,bindLocale,FishSongLibrary,parseFishSong,loadFishSongs} from '../dist/index.js';
import {Graphics,Image,Font} from 'poplib-web';
const now=()=>new Date(2026,0,15,12).getTime();
const fixture=()=>{
 const p={...newProfile('ContentQA'),shells:200000,unlockedPets:Array.from({length:24},(_,i)=>i),finishedGame:true,bonusItemId:6};
 return {p,m:new VirtualTankModel(p,()=>{},undefined,now)};
};
function resources(locale='en'){
 const images=new Map(),font=new Font();font.mHeight=14;font.mAscent=11;
 font.StringWidth=s=>Array.from(s).reduce((n,c)=>n+(/[^\x00-\x7f]/.test(c)?12:7),0);
 const res={GetFontThrow:()=>font,GetImageThrow:id=>{if(!images.has(id)){const im=new Image(800,800);im.mNumCols=10;im.mNumRows=10;images.set(id,im);}return images.get(id);}};
 bindLocale(res,locale);return res;
}
const storyText=Array.from({length:33},(_,i)=>`Story ${i} `+('A long local sentence, with no omitted words. ').repeat(50));
test('Every line of an imported story can be reached without leaving the text panel',()=>{
 const res=resources(),s=new StoryScreen(res,[0,1],0,()=>{},()=>{},storyText);
 assert.ok(s.textPageCount>1);const seen=[];
 for(let i=0;i<s.textPageCount;i++){
  const g=new Graphics(640,480);s.Draw(g);
  const lines=s.visibleStoryLines();assert.ok(lines.length<=7&&lines.every(l=>res.GetFontThrow().StringWidth(l)<=540));
  seen.push(...lines);if(i+1<s.textPageCount)s.ButtonDepress(4);
 }
 assert.equal(seen.join(' ').replace(/\s+/g,' ').trim(),storyText[0].replace(/\s+/g,' ').trim());
 s.ButtonDepress(4);assert.equal(s.textPage,s.textPageCount-1);
 s.ButtonDepress(2);assert.equal(s.storyId,1);assert.equal(s.textPage,0);
 s.ButtonDepress(1);assert.equal(s.storyId,0);assert.equal(s.textPage,0);
});
test('Unbroken and CJK text stays inside story width, all characters remain readable',()=>{
 const res=resources('zh-CN'),text=Array(33).fill('长'.repeat(1000)+'\n'+'X'.repeat(1000));
 const s=new StoryScreen(res,[0],0,()=>{},()=>{},text),lines=[];
 for(let i=0;i<s.textPageCount;i++){lines.push(...s.visibleStoryLines());s.ButtonDepress(4);}
 assert.equal(lines.join(''),text[0].replace('\n',''));
 assert.ok(lines.every(l=>res.GetFontThrow().StringWidth(l)<=540));
});
test('Biography templates localize built-in trait labels but preserve locally authored interest strings',()=>{
 const {m}=fixture();m.purchase(0,'Nemo');const f=m.data.fish[0];f.traits=['speedy'];
 const l=new Localizer('zh-CN'),catalog={format:'winfish-fish-bios',version:1,language:'zh-CN',hometowns:Array(375).fill('Town'),likes:Array(331).fill('Options')};
 const info=fishBiography(f,catalog,l);
 assert.equal(info.notes,l.t('Likes {0}, {1}, and {2}.','Options','Options',l.t('quickness')));
 assert.equal(info.town,'Town');
 const fallback=fishBiography(f,undefined,l);
 assert.equal(fallback.notes,l.t('Likes {0}. Original interests require the local biography catalog.',l.t('quickness')));
});
test('Biography notes paginate instead of silently truncating long valid local catalog entries',()=>{
 const {m}=fixture();m.purchase(0,'Nemo');
 const catalog={format:'winfish-fish-bios',version:1,hometowns:Array(375).fill('A very long hometown '.repeat(7).trim()),likes:Array(331).fill('Interest '.repeat(15).trim())};
 const s=new VirtualFishScreen(resources(),m,()=>{},()=>{},()=>{},()=>{},catalog);s.ButtonDepress(104);
 assert.ok(s.biographyPageCount>1);const lines=[];
 for(let i=0;i<s.biographyPageCount;i++){lines.push(...s.visibleBiographyLines());s.ButtonDepress(106);}
 assert.equal(lines.join(' ').replace(/\s+/g,' ').trim(),('Hometown: '+fishBiography(m.data.fish[0],catalog).town+' '+fishBiography(m.data.fish[0],catalog).notes).replace(/\s+/g,' ').trim());
 s.ButtonDepress(104);s.ButtonDepress(104);assert.equal(s.biographyPage,0);
});
test('Fallback tones enforce the same single-singer rule as loaded song scores',()=>{
 const {m}=fixture();m.purchase(0,'1SingingFish');m.purchase(1,'1SingingFish');
 const [a,b]=m.data.fish;m.feedFish(a);m.feedFish(b);
 assert.ok(a.songTicks>0);assert.ok(!b.songTicks);
});
test('Missing song scores retire stale playback at the next update',()=>{
 const p=fixture().p;const audio={library:new FishSongLibrary([parseFishSong('c4 w','local.txt')]),note(){},stop(){}};
 const m=new VirtualTankModel(p,()=>{},undefined,now,()=>{},audio);m.purchase(0,'1SingingFish');
 const f=m.data.fish[0];m.feedFish(f);assert.ok(f.songFile);
 const q=structuredClone(p),without=new VirtualTankModel(q,()=>{},undefined,now);
 without.tick();assert.equal(q.virtualTank.fish[0].songFile,undefined);assert.equal(q.virtualTank.fish[0].songTicks,0);
});
test('Exclusive Kilgore song is never selected by ordinary singers',()=>{
 const library=new FishSongLibrary([parseFishSong('*attrib kilgore\nc4 q','kilgore.txt')]);
 assert.equal(library.choose(undefined,1,0),undefined);assert.equal(library.choose('kilgore',1,0).file,'kilgore.txt');
});
