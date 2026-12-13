// SPDX-License-Identifier: AGPL-3.0-only
// FishSongMgr.cpp:278-367,372-475,477-617,199-260. No original song
// notation is bundled: parse the player's own local fishsongs/*.txt files.
export interface SongNote{at:number;duration:number;pitch:number|null;volume:number;}
export interface FishSongData{file:string;properties:Record<string,string>;lines:SongNote[][];duration:number;}
const pitches:Record<string,number>={c:0,d:2,e:4,f:5,g:7,a:9,b:11};
const durations:Record<string,number>={w:192,h:96,q:48,e:24,s:12,t:6,z:3};
const finite=(s:string,min:number,max:number)=>{const n=Number(s.replace(/;$/,''));if(!s||!Number.isFinite(n)||n<min||n>max)throw Error('Invalid song number: '+s);return n;};
export function parseNoteDuration(text:string){
 if(/^\d/.test(text))return finite(/^\d+/.exec(text)![0],0,60000);
 let i=0,total=0;
 text=text.toLowerCase();
 while(i<text.length){
  let n=durations[text[i++]];if(n===undefined)throw Error('Invalid note duration: '+text);
  if(text[i]==='t'){n=Math.floor(n*2/3);i++;}
  let add=n;while(text[i]==='d'){n=Math.floor(n/2);add+=n;i++;}
  total+=add;
  if(i<text.length&&text[i++]!=='+')throw Error('Invalid note duration: '+text);
  if(total>60000)throw Error('Note duration exceeds limit');
 }
 return total;
}
export function parseFishSong(text:string,file='local.txt'):FishSongData{
 if(text.length>262144||!/^[a-z0-9_-]+\.txt$/i.test(file))throw Error('Invalid song file');
 const lines:SongNote[][]=[[],[],[]],times=[0,0,0],vols=[1,1,1],shifts=[0,0,0],props:Record<string,string>=Object.create(null);
 let line=0,speed=3,shift=0,skip=false,count=0;
 const append=(pitch:number|null,duration:number,volume:number)=>{
  if(++count>30000||times[line]+duration>600000)throw Error('Song exceeds limits');
  lines[line].push({at:times[line],duration,pitch,volume});times[line]+=duration;
 };
 for(const [i,raw] of text.replace(/^\uFEFF/,'').split(/\r?\n/).entries()){
  const s=raw.trim();if(!s||s.startsWith('#'))continue;
  try{
   if(s.startsWith('*')){
    const m=/^\*(\S+)(?:\s+(.*))?$/.exec(s);if(!m)throw Error('Invalid command');
    const cmd=m[1].toLowerCase(),arg=(m[2]??'').trim();
    if(cmd==='on'){skip=false;continue;}if(cmd==='off'){skip=true;continue;}
    if(cmd==='skip'){skip=arg.toLowerCase()==='true';continue;}if(skip)continue;
    if(cmd==='line'||cmd==='rest'){
     const target=finite(arg,1,3)-1;if(!Number.isInteger(target))throw Error('Invalid song line');
     if(cmd==='line')line=target;else if(times[line]<times[target])append(null,times[target]-times[line],1);
    }else if(cmd==='speed')speed=finite(arg,.01,100);
    else if(cmd==='volume')vols[line]=finite(arg,0,4);
    else if(cmd==='shift')shift=finite(arg,-60,60);
    else if(cmd==='localshift')shifts[line]=finite(arg,-60,60);
    else if(cmd==='attrib'){const [key,...rest]=arg.split('=');const k=key.trim().toLowerCase();if(!/^[a-z0-9_-]{1,40}$/.test(k))throw Error('Invalid song attribute');props[k]=rest.join('=').trim();}
    else throw Error('Unrecognized command '+cmd);
    continue;
   }
   if(skip)continue;
   for(const token of s.split(',')){
    const value=token.trim();if(!value)continue;
    const m=/^([a-gr])(\S{0,12})\s+(\S+)$/i.exec(value);if(!m)throw Error('Invalid note: '+value);
    // Match the native NoteData's permissive accidental/octave and atol
    // rules, including a handful of typos in the shipped song files.
    const note=m[1].toLowerCase(),tail=m[2],accidental=tail[0]==='#'?1:tail[0]==='b'?-1:0;
    if(tail&&!/^\d/.test(tail)&&!accidental){append(shift+shifts[line],0,vols[line]);continue;}
    const oct=accidental?tail[1]:tail[0],octave=oct&&/^\d$/.test(oct)?Number(oct):4;
    const pitch=note==='r'?null:pitches[note]+accidental+(octave-4)*12+shift+shifts[line];
    append(pitch,Math.round(speed*parseNoteDuration(m[3])),vols[line]);
   }
  }catch(e){throw Error(`${file}:${i+1}: ${e instanceof Error?e.message:String(e)}`);}
 }
 const match=/^(.*)_(long|short)\.txt$/i.exec(file);if(match)props[match[2].toLowerCase()]=match[1].toLowerCase();
 const duration=Math.max(...times);if(!duration||!lines.some(l=>l.some(n=>n.pitch!==null)))throw Error('Empty song: '+file);
 return {file:file.toLowerCase(),properties:props,lines,duration};
}
const has=(s:FishSongData,k:string)=>Object.prototype.hasOwnProperty.call(s.properties,k);
export class FishSongLibrary{
 readonly songs:ReadonlyMap<string,FishSongData>;
 constructor(songs:readonly FishSongData[]){this.songs=new Map(songs.map(s=>[s.file,s]));}
 get size(){return this.songs.size;}
 choose(kind:string|undefined,ordinal:number,seed:number):FishSongData|undefined{
  const all=[...this.songs.values()].sort((a,b)=>a.file.localeCompare(b.file));
  if(kind==='kilgore')return all.find(s=>has(s,'kilgore'));
  const test=all.find(s=>has(s,'test'));if(test)return test;
  const pool=all.filter(s=>!has(s,'long')&&!has(s,'kilgore')&&(kind==='ludwig'?has(s,'beethoven')||has(s,'beethovenrare'):kind==='santa'?has(s,'santa')||has(s,'santarare'):!has(s,'beethovenrare')&&!has(s,'santarare')));
  if(!pool.length)return undefined;
  const chosen=pool[((seed+ordinal)%pool.length+pool.length)%pool.length];
  if(ordinal>0&&ordinal%5===0&&has(chosen,'short')&&(kind==='ludwig'||!has(chosen,'beethoven')))return this.songs.get(chosen.properties.short+'_long.txt')??chosen;
  return chosen;
 }
}
export async function loadFishSongs(source:{paths:readonly string[];readText(path:string):Promise<string|null>},onError?:(e:unknown)=>void,signal?:AbortSignal){
 signal?.throwIfAborted();
 const paths=source.paths.filter(p=>/^fishsongs\/[a-z0-9_-]+\.txt$/i.test(p)).slice(0,512);
 const songs:FishSongData[]=[];
 for(const path of paths){
  signal?.throwIfAborted();
  try{const text=await source.readText(path);signal?.throwIfAborted();if(text!==null)songs.push(parseFishSong(text,path.split('/').at(-1)!));}
  catch(e){signal?.throwIfAborted();onError?.(e);}
 }
 signal?.throwIfAborted();
 return new FishSongLibrary(songs);
}
export interface ToneEvent{sample:'TONE'|'TONEHI'|'TONESUPERHI'|'TONELO'|'APPLAUSE';semitones:number;volume:number;delayMs:number;}
export function toneEvents(song:FishSongData,fromMs:number,toMs:number):ToneEvent[]{
 const result:{at:number;event:ToneEvent}[]=[];
 for(const line of song.lines){
  // Binary search rather than scanning entire long songs each update.
  let lo=0,hi=line.length;while(lo<hi){const mid=(lo+hi)>>>1;if(line[mid].at<fromMs)lo=mid+1;else hi=mid;}
  for(let i=lo;i<line.length&&line[i].at<toMs;i++){
   const n=line[i];if(n.pitch===null)continue;
   const sample=n.pitch>24?'TONESUPERHI':n.pitch>=12?'TONEHI':n.pitch<=-12?'TONELO':'TONE',offset=sample==='TONESUPERHI'?-24:sample==='TONEHI'?-12:sample==='TONELO'?12:0;
   result.push({at:n.at,event:{sample,semitones:n.pitch+offset,volume:n.volume,delayMs:n.at-fromMs}});
  }
 }
 return result.sort((a,b)=>a.at-b.at).map(r=>r.event);
}
