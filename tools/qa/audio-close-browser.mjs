// SPDX-License-Identifier: AGPL-3.0-only
// Real Web Audio decoder and node lifecycle; no audible output claim.
import {WebAudioSoundManager} from '../../../poplib-web/dist/resources/web-audio.js';
const check=(ok,message)=>{if(!ok)throw Error(message);};
const wav=()=>{
 const samples=800,rate=8000,b=new ArrayBuffer(44+2*samples),d=new DataView(b);
 const tag=(i,s)=>{for(let j=0;j<s.length;j++)d.setUint8(i+j,s.charCodeAt(j));};
 tag(0,'RIFF');d.setUint32(4,b.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');
 d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);
 d.setUint32(28,2*rate,true);d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,samples*2,true);
 // Low-amplitude deterministic synthetic waveform; master gain muted below.
 for(let i=0;i<samples;i++)d.setInt16(44+2*i,Math.round(500*Math.sin(2*Math.PI*i*440/rate)),true);
 return b;
};
const spec={kind:'Sound',id:'TEST',group:'G',path:'test.wav',attributes:{}};
export async function resourceBrowser(){
 const cases=[];
 {
  const context=new AudioContext(),errors=[],file=new File([wav()],'test.wav',{type:'audio/wav'});
  const manager=new WebAudioSoundManager({getFile:()=>file},e=>errors.push(String(e)),context);
  try{
   const id=await manager.LoadSound(spec);
   check(id===0&&manager.samples[0].buffer instanceof AudioBuffer,'real decode');
   const buffer=manager.samples[0].buffer;
   check(buffer.numberOfChannels===1&&Math.abs(buffer.duration-.1)<.001,'decoded duration');
   // Keep playback muted independently from the adapter's logical volume.
   manager.master.gain.value=0;
   const unlock=await Promise.race([manager.Unlock(),new Promise(r=>setTimeout(()=>r(false),2000))]);
   check(unlock,'AudioContext resume unavailable');
   const nodes=[],create=context.createBufferSource.bind(context);
   context.createBufferSource=()=>{const node=create(),disconnect=node.disconnect.bind(node),entry={node,disconnects:0};nodes.push(entry);
    node.disconnect=(...a)=>{entry.disconnects++;return disconnect(...a);};return node;};
   manager.PlaySample(id);
   for(let i=0;i<200&&manager.voices.size;i++)await new Promise(r=>setTimeout(r,10));
   check(nodes.length===1&&manager.voices.size===0&&nodes[0].disconnects===1,'natural end cleanup');
   manager.PlaySample(id,{delayMs:500,group:'pending'});manager.StopGroup('pending');
   check(manager.voices.size===0&&nodes[1].disconnects===1,'scheduled voice cleanup');
   manager.Dispose();check(nodes.every(n=>n.disconnects===1),'double disconnect');
   check(errors.length===0,'audio error');
   cases.push({case:'native-web-audio-decode-and-release',duration:buffer.duration,sampleRate:buffer.sampleRate,voices:nodes.length,
    released:nodes.filter(n=>n.disconnects===1).length,finalVoices:manager.voices.size,errors});
  }finally{manager.Dispose();}
 }
 {
  const context=new AudioContext();let release,decodeCalls=0;
  const native=context.decodeAudioData.bind(context);context.decodeAudioData=(...a)=>{decodeCalls++;return native(...a);};
  const pendingFile={arrayBuffer:()=>new Promise(r=>release=r)};
  const manager=new WebAudioSoundManager({getFile:()=>pendingFile},undefined,context);
  const pending=manager.LoadSound(spec).then(()=>null,e=>String(e));
  manager.Dispose();release(wav());const error=await pending;
  check(error?.includes('disposed')&&decodeCalls===0&&manager.samples.length===0,'late decode started');
  cases.push({case:'dispose-during-read',decodeCalls,finalSamples:manager.samples.length,error});
 }
 return {cases,scenarios:[],optOutUnchanged:null,userAgent:navigator.userAgent};
}
