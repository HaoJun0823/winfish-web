// SPDX-License-Identifier: AGPL-3.0-only
// Run after extracting local original packs with the two existing Python tools.
// Reports counts, layout and hashes only; never includes source prose.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {StoryScreen,VirtualFishScreen,VirtualTankModel,newProfile,parseStoryText,parseFishBiographyCatalog,fishBiography,bindLocale,Localizer} from '../dist/index.js';
import {Graphics,Image,Font} from 'poplib-web';
assert.equal(process.argv.length,4,'Pass story-text.json and fish-bios.json');
const read=i=>readFileSync(process.argv[i],'utf8');
const storyPack=read(2),bioPack=read(3),stories=parseStoryText(storyPack),catalog=parseFishBiographyCatalog(bioPack);
const hash=s=>createHash('sha256').update(s).digest('hex'),norm=s=>s.replace(/\s+/g,'').trim();
const resources=(language,width=7)=>{
 const font=new Font();font.mHeight=14;font.mAscent=11;font.StringWidth=s=>Array.from(s).reduce((n,c)=>n+(/[^\x00-\x7f]/.test(c)?12:width),0);
 const images=new Map(),res={GetFontThrow:()=>font,GetImageThrow:id=>{if(!images.has(id)){
  const im=new Image(800,800);im.mNumCols=10;im.mNumRows=10;images.set(id,im);
 }return images.get(id);}};
 bindLocale(res,language);return {res,font};
};
const ids=Array.from({length:33},(_,i)=>i);
let originalPages=0,largeFontPages=0,maxPages=0,originalCharacters=0;
for(const width of [7,14]){
 const {res,font}=resources('en',width),screen=new StoryScreen(res,ids,0,()=>{},()=>{},stories);
 for(let i=0;i<33;i++){
  assert.equal(screen.storyId,i);assert.equal(screen.textPage,0);
  const text=[];
  for(let p=0;p<screen.textPageCount;p++){
   const g=new Graphics(640,480);screen.Draw(g);
   const lines=screen.visibleStoryLines();assert.ok(lines.length<=7&&lines.every(s=>font.StringWidth(s)<=540));
   text.push(...lines);if(p+1<screen.textPageCount)screen.ButtonDepress(4);
  }
  assert.ok(norm(text.join(''))===norm(stories[i]),`Original story ${i+1} differs`);
  if(width===7){originalPages+=screen.textPageCount;originalCharacters+=stories[i].length;}
  else largeFontPages+=screen.textPageCount;
  maxPages=Math.max(maxPages,screen.textPageCount);screen.ButtonDepress(2);
 }
 assert.equal(screen.storyId,0);
}
for(const locale of ['en','zh-CN','zh-TW']){
 const {res,font}=resources(locale),screen=new StoryScreen(res,ids,0,()=>{},()=>{});
 for(const i of ids){
  assert.equal(screen.storyId,i);for(let j=0;j<screen.textPageCount;j++){
   screen.Draw(new Graphics(640,480));assert.ok(screen.visibleStoryLines().every(l=>font.StringWidth(l)<=540));screen.ButtonDepress(4);
  }
  screen.ButtonDepress(2);
 }
}
const p={...newProfile('LocalContentQA'),shells:200000,finishedGame:true,unlockedPets:ids.slice(0,24),bonusItemId:6},m=new VirtualTankModel(p,()=>{},undefined,()=>new Date(2026,0,15,12).getTime());
assert.ok(m.purchase(0,'QA'));
const f=m.data.fish[0],{res,font}=resources('en');
const screen=new VirtualFishScreen(res,m,()=>{},()=>{},()=>{},()=>{},catalog);
screen.ButtonDepress(104);
let townCoverage=0,interestCoverage=0,maxBioPages=0;
for(let i=0;i<375;i++){
 const j=i%331;f.bio={town:i,likes:[j,(j+1)%331,(j+2)%331],happiest:i%1000};screen.Update();
 const info=fishBiography(f,catalog);
 assert.ok(info.town===catalog.hometowns[i],`Town mismatch ${i}`);
 assert.ok(info.notes===`Likes ${catalog.likes[j]}, ${catalog.likes[(j+1)%331]}, and ${catalog.likes[(j+2)%331]}.`,`Interest mismatch ${i}`);
 const lines=[];
 for(let page=0;page<screen.biographyPageCount;page++){
  screen.Draw(new Graphics(640,480));lines.push(...screen.visibleBiographyLines());
  assert.ok(screen.visibleBiographyLines().every(l=>font.StringWidth(l)<=258));
  screen.ButtonDepress(106);
 }
 const expect=font.StringWidth(`Hometown: ${info.town}`)>258?`Hometown: ${info.town}`+info.notes:info.notes;
 assert.ok(norm(lines.join(''))===norm(expect),`Biography layout mismatch ${i}`);
 maxBioPages=Math.max(maxBioPages,screen.biographyPageCount);
 screen.ButtonDepress(104);screen.ButtonDepress(104);townCoverage++;if(i<331)interestCoverage++;
}
console.log(JSON.stringify({status:'passed',scope:'Actual local extracted original text packs, real StoryScreen and VirtualFishScreen command generation, synthetic fonts/images. Counts/hashes only; no original text output.',
 stories:stories.length,originalCharacters,originalPages,largeFontPages,maxPages,
 synopsisLocales:3,synopsisScreens:99,townCoverage,interestCoverage,maxBioPages,
 storyPackSha256:hash(storyPack),biographyPackSha256:hash(bioPack)}));
