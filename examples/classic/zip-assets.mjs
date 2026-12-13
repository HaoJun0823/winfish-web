// SPDX-License-Identifier: AGPL-3.0-only
// Read user-selected ZIPs in memory. No external extraction, no execution,
// no path writes, no uploading. Only game resource directories are retained.
const MAX_ZIP=128*1024*1024,MAX_TOTAL=256*1024*1024,MAX_ENTRY=32*1024*1024,MAX_ENTRIES=12000;
const signatures={end:0x06054b50,central:0x02014b50,local:0x04034b50};
const decoder=new TextDecoder('utf-8',{fatal:true}),legacy=new TextDecoder('windows-1252');
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0;});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=(c>>>8)^crcTable[(c^b)&255];return (c^0xffffffff)>>>0;}
function zipError(){return Error('Invalid or unsupported ZIP archive.');}
function pathName(bytes,utf8){
 let path=(utf8?decoder:legacy).decode(bytes);
 // Windows ZIPs may use backslashes. Normalize before validation.
 path=path.replace(/\\/g,'/');
 if(!path||path.length>1024||path.startsWith('/')||/[:\x00-\x1f\x7f]/.test(path))throw zipError();
 const parts=path.split('/');if(parts.some((p,i)=>p==='.'||p==='..'||!p&&i!==parts.length-1))throw zipError();
 return path;
}
async function inflate(blob,expected,signal){
 signal?.throwIfAborted();
 let stream;try{stream=blob.stream().pipeThrough(new DecompressionStream('deflate-raw'));}
 catch{throw Error('ZIP decompression is unavailable in this browser.');}
 const reader=stream.getReader(),out=new Uint8Array(expected);let offset=0;
 try{for(;;){const {done,value}=await reader.read();signal?.throwIfAborted();if(done)break;
  if(offset+value.length>expected){await reader.cancel();throw zipError();}out.set(value,offset);offset+=value.length;}
 }finally{if(signal?.aborted)try{await reader.cancel();}catch{}reader.releaseLock();}
 if(offset!==expected)throw zipError();return out;
}
const allowed=new Set(['images','data','sounds','properties','fishsongs','music']);
const extensions=/\.(?:gif|jpg|jpeg|png|webp|txt|xml|au|ogg|wav|mp3|mo3|tga|j2k|jp2)$/i;
const mime=path=>({gif:'image/gif',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',xml:'text/xml',txt:'text/plain',ogg:'audio/ogg',wav:'audio/wav',mp3:'audio/mpeg'}[path.split('.').pop().toLowerCase()]??'application/octet-stream');
export async function readGameZip(file,signal){
 signal?.throwIfAborted();
 const read=async blob=>{signal?.throwIfAborted();const data=await blob.arrayBuffer();signal?.throwIfAborted();return data;};
 if(!file||file.size<22||file.size>MAX_ZIP)throw Error('Game ZIP must be smaller than 128 MiB.');
 const tailStart=Math.max(0,file.size-65557),tail=new DataView(await read(file.slice(tailStart)));let end=-1;
 for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===signatures.end&&i+22+tail.getUint16(i+20,true)===tail.byteLength){end=i;break;}
 if(end<0||tail.getUint16(end+4,true)||tail.getUint16(end+6,true))throw zipError();
 const count=tail.getUint16(end+10,true),cdSize=tail.getUint32(end+12,true),cdOffset=tail.getUint32(end+16,true);
 if(!count||count>MAX_ENTRIES||count!==tail.getUint16(end+8,true)||cdSize>8*1024*1024||cdOffset+cdSize!==tailStart+end)throw zipError();
 const cd=new Uint8Array(await read(file.slice(cdOffset,cdOffset+cdSize))),view=new DataView(cd.buffer),entries=[];
 let off=0;
 for(let i=0;i<count;i++){
  if(off+46>cd.length||view.getUint32(off,true)!==signatures.central)throw zipError();
  const flags=view.getUint16(off+8,true),method=view.getUint16(off+10,true),crc=view.getUint32(off+16,true),compressed=view.getUint32(off+20,true),size=view.getUint32(off+24,true);
  const nameLen=view.getUint16(off+28,true),extra=view.getUint16(off+30,true),comment=view.getUint16(off+32,true),disk=view.getUint16(off+34,true),local=view.getUint32(off+42,true);
  const next=off+46+nameLen+extra+comment;
  if(!nameLen||next>cd.length||disk||local>=cdOffset||compressed===0xffffffff||size===0xffffffff)throw zipError();
  const path=pathName(cd.subarray(off+46,off+46+nameLen),!!(flags&0x800));
  entries.push({path,flags,method,crc,compressed,size,local});off=next;
 }
 if(off!==cd.length)throw zipError();
 const roots=entries.filter(e=>/(^|\/)properties\/resources\.xml$/i.test(e.path));
 if(roots.length!==1)throw Error('ZIP must contain one game folder with properties/resources.xml.');
 const root=roots[0].path.slice(0,-'properties/resources.xml'.length),seen=new Set(),files=[],paths=new Map();let total=0;
 for(const e of entries){
  signal?.throwIfAborted();
  if(!e.path.startsWith(root)||e.path.endsWith('/'))continue;
  const relative=e.path.slice(root.length),lower=relative.toLowerCase();
  if(!allowed.has(lower.split('/')[0])||!extensions.test(relative))continue;
  if(seen.has(lower)||e.flags&1||![0,8].includes(e.method)||e.size>MAX_ENTRY||e.compressed>MAX_ENTRY||total+e.size>MAX_TOTAL)throw zipError();
  seen.add(lower);total+=e.size;
  const header=new DataView(await read(file.slice(e.local,e.local+30)));
  if(header.byteLength!==30||header.getUint32(0,true)!==signatures.local||header.getUint16(8,true)!==e.method||header.getUint16(6,true)!==e.flags)throw zipError();
  const localName=header.getUint16(26,true),start=e.local+30+localName+header.getUint16(28,true);
  if(start+e.compressed>cdOffset)throw zipError();
  const actualName=pathName(new Uint8Array(await read(file.slice(e.local+30,e.local+30+localName))),!!(e.flags&0x800));
  if(actualName!==e.path)throw zipError();
  const blob=file.slice(start,start+e.compressed);
  const bytes=e.method===0?new Uint8Array(await read(blob)):await inflate(blob,e.size,signal);
  signal?.throwIfAborted();
  if(bytes.length!==e.size||crc32(bytes)!==e.crc)throw zipError();
  const asset=new File([bytes],relative.split('/').at(-1),{type:mime(relative)});
  files.push(asset);paths.set(asset,'ImportedGame/'+relative);
 }
 signal?.throwIfAborted();
 if(!seen.has('properties/resources.xml'))throw zipError();
 return {files,paths,label:file.name||'Game ZIP',handle:null,archive:true};
}
