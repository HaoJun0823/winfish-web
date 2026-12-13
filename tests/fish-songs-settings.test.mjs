import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNoteDuration,parseFishSong,FishSongLibrary,loadFishSongs,toneEvents,classicMusicCue,boardMusic,CLASSIC_MUSIC_NAMES,defaultClassicSettings,validateClassicSettings,VirtualTankModel,newProfile,saveProfile,loadProfile,exportBackup,importBackup,validateVirtualTank} from '../dist/index.js';
const start=new Date(2026,0,15,12).getTime();
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
test('Native duration notation: dots, triplets, tied durations, numeric zero and permissive suffixes',()=>{
 assert.equal(parseNoteDuration('w'),192);assert.equal(parseNoteDuration('qd'),72);assert.equal(parseNoteDuration('qdd'),84);assert.equal(parseNoteDuration('et'),16);
 assert.equal(parseNoteDuration('q+s+ed'),96);assert.equal(parseNoteDuration('0k'),0);assert.equal(parseNoteDuration('127'),127);assert.throws(()=>parseNoteDuration('qx'));
});
test('FishSong parser supports three lines, chord zero durations, rest alignment, volume and pitch shifts',()=>{
 const song=parseFishSong('*attrib title = Test\n*speed 2\n*shift 1\nc4 0,e4 q,r e\n*line 2\n*localshift -12\n*volume .5\ng3 q\n*rest 1\n*line 3\nc#5 h\n*off\ninvalid ignored\n*on\nr e','unit_short.txt');
 assert.equal(song.properties.title,'Test');assert.equal(song.properties.short,'unit');assert.equal(song.duration,240);
 assert.deepEqual(song.lines[0].map(n=>[n.at,n.duration,n.pitch]),[[0,0,1],[0,96,5],[96,48,null]]);
 assert.equal(song.lines[1][0].pitch,-16);assert.equal(song.lines[1][0].volume,.5);assert.equal(song.lines[1][1].duration,48);
 assert.equal(song.lines[2][0].pitch,14);
 const events=toneEvents(song,0,28);assert.equal(events.length,4);
 assert.deepEqual(events.map(e=>[e.sample,e.semitones,e.delayMs]),[['TONE',1,0],['TONE',5,0],['TONELO',-4,0],['TONEHI',2,0]]);
 assert.deepEqual(toneEvents(song,28,96),[]);
});
test('Source parser tolerates native spelling quirks without accepting arbitrary commands',()=>{
 const s=parseFishSong('*speed 1\n*localshift 0;\nbbe 0,an3 0,d#$ e,c4 0k,c4 q');
 assert.deepEqual(s.lines[0].map(n=>n.pitch),[10,0,3,0,0]);assert.equal(s.duration,72);
 assert.throws(()=>parseFishSong('*arbitrary x\nc4 q'));assert.throws(()=>parseFishSong('*line 4\nc4 q'));assert.throws(()=>parseFishSong('r w'));
});
test('Library categories, source short/long variants, Kilgore selection and local file loader',async()=>{
 const files={'fishsongs/normal_short.txt':'c4 q','fishsongs/normal_long.txt':'d4 h','fishsongs/ludwig.txt':'*attrib beethovenrare\nc4 h','fishsongs/santa.txt':'*attrib santarare\nc4 e','fishsongs/kilgore.txt':'*attrib kilgore\nc4 w','fishsongs/bad.txt':'bad','elsewhere.txt':'c4 e'};
 const errors=[];const lib=await loadFishSongs({paths:Object.keys(files),readText:async p=>files[p]},e=>errors.push(e));
 assert.equal(lib.size,5);assert.equal(errors.length,1);assert.equal(lib.choose('ludwig',1,0).file,'ludwig.txt');assert.equal(lib.choose('santa',1,0).file,'santa.txt');assert.equal(lib.choose('kilgore',1,0).file,'kilgore.txt');
 assert.equal(lib.choose(undefined,5,0).file,'normal_long.txt');
});
test('Music source remaps tracker orders for tank/menu/hatch/story/bonus and silent Virtual Tank',()=>{
 assert.deepEqual(classicMusicCue('tank1'),{intro:'music/web/insaniq2-0.wav',loop:'music/web/insaniq2-2.wav'});
 assert.equal(classicMusicCue('tank2').intro,'music/web/insaniq2-12.wav');assert.equal(classicMusicCue('hatch').intro,'music/web/insaniq2-49.wav');
 assert.equal(boardMusic(4,false,false),'tank4');assert.equal(boardMusic(4,true,false),'warning');assert.equal(boardMusic(4,false,true),'battle');assert.equal(boardMusic(0,false,false,true),null);
 assert.equal(CLASSIC_MUSIC_NAMES.length,12);
});
test('Settings remain optional for old profile, validated and included in portable JSON',()=>{
 const a=storage(),b=storage(),p=newProfile('Player');saveProfile(p,a);assert.equal(loadProfile('Player',a).settings,undefined);
 p.settings={...defaultClassicSettings(),musicVolume:.37,sfxVolume:.52,customCursors:false};saveProfile(p,a);
 const backup=exportBackup('Player',a);importBackup(JSON.stringify(backup),b);assert.deepEqual(exportBackup('Player',b),backup);
 for(const patch of [{musicVolume:1.1},{sfxVolume:-1},{customCursors:'yes'},{pauseOnBlur:3}]){
  const bad=structuredClone(backup);Object.assign(bad.profile.settings,patch);assert.throws(()=>importBackup(JSON.stringify(bad),b));assert.deepEqual(exportBackup('Player',b),backup);
 }
 assert.throws(()=>validateClassicSettings({musicVolume:NaN}));
});
test('Actual song schedule runs on virtual update clock, one singer at a time, and preserves playback cursor across backup',()=>{
 const song=parseFishSong('*speed 2\nc4 0,e4 q,g4 q,r e','custom.txt'),library=new FishSongLibrary([song]),notes=[],stops=[];
 const p=newProfile('Player');p.shells=1000;
 const audio={library,note:(id,n)=>notes.push([id,n]),stop:id=>stops.push(id)};
 const m=new VirtualTankModel(p,()=>{},()=>.5,()=>start,()=>{},audio);
 assert.ok(m.purchase(0,'1SingingFish'));const a=m.data.fish[0];m.feedFish(a);assert.equal(a.songFile,'custom.txt');assert.equal(a.songElapsed,0);
 m.tick();assert.equal(notes.length,2);assert.equal(a.songElapsed,1);
 assert.ok(m.purchase(1,'1SingingFish'));const second=m.data.fish[1];m.feedFish(second);assert.equal(second.songFile,undefined);
 const backup=structuredClone(m.data);const restored={...p,virtualTank:validateVirtualTank(backup,p)},events=[];
 const n=new VirtualTankModel(restored,()=>{},()=>.5,()=>start,()=>{},{library,note:(id,n)=>events.push(n),stop:()=>{}});
 for(let i=0;i<10;i++)n.tick();assert.equal(events.length,1);assert.equal(events[0].semitones,7);assert.equal(n.data.fish[0].songFile,undefined);
 m.setFishShown(a.id,false);assert.equal(a.songFile,undefined);assert.equal(a.songTicks,0);assert.ok(stops.includes(a.id));
});
test('Actual-song backup validates path and elapsed state; old saves without a local catalog remain usable',()=>{
 const p=newProfile('Player'),library=new FishSongLibrary([parseFishSong('c4 w','song.txt')]),m=new VirtualTankModel(p,()=>{},()=>.5,()=>start,()=>{},{library,note(){},stop(){}});
 m.purchase(0,'1SingingFish');m.feedFish(m.data.fish[0]);m.tick();
 const a=storage(),b=storage();saveProfile(p,a);const saved=exportBackup('Player',a);importBackup(JSON.stringify(saved),b);assert.deepEqual(exportBackup('Player',b),saved);
 for(const patch of [{songFile:'../bad.txt'},{songElapsed:-1},{songTicks:0}]){
  const bad=structuredClone(saved);Object.assign(bad.profile.virtualTank.fish[0],patch);assert.throws(()=>importBackup(JSON.stringify(bad),b));
 }
 const q=loadProfile('Player',b),without=new VirtualTankModel(q,()=>{},()=>.5,()=>start);
 for(let i=0;i<40;i++)without.tick();assert.equal(q.virtualTank.fish[0].songFile,undefined);
});

test('Cancelled fish-song reader stops after the pending file, without treating abort as a parse error',async()=>{
 const c=new AbortController(),reads=[],errors=[];let finish;
 const source={paths:['fishsongs/a.txt','fishsongs/b.txt'],readText:p=>{reads.push(p);return reads.length===1?new Promise(r=>finish=r):Promise.resolve('c4 q');}};
 const pending=loadFishSongs(source,e=>errors.push(e),c.signal);
 assert.deepEqual(reads,['fishsongs/a.txt']);c.abort();finish('c4 q');
 await assert.rejects(pending,e=>e.name==='AbortError');
 assert.deepEqual(reads,['fishsongs/a.txt']);assert.deepEqual(errors,[]);
 await assert.rejects(loadFishSongs(source,undefined,c.signal),e=>e.name==='AbortError');
 assert.equal(reads.length,1);
});
