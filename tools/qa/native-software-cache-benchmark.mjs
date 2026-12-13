// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {restoreCommands} from './native-software-scene.mjs';
const [dist,prefix,out,count='25',budget]=process.argv.slice(2);
const {NativeSoftwareSurface}=await import(pathToFileURL(join(dist,'native-software-renderer.js')).href);
const input=JSON.parse(readFileSync(prefix+'.input.json','utf8'));
const {commands,images}=restoreCommands(input.commands,input.assets);
const expected=readFileSync(prefix+'.packed'),expectedRGBA=readFileSync(prefix+'.rgba');
const s=new NativeSoftwareSurface(input.width,input.height,input.format,budget===undefined?{}:{maxBytes:Number(budget)});
const sha=b=>createHash('sha256').update(b).digest('hex'),times=[];
for(let i=0;i<=Number(count);i++){
 const start=performance.now();s.render(commands);times.push(performance.now()-start);
 assert.equal(Buffer.compare(Buffer.from(s.target.data.buffer),expected),0,'packed mismatch frame '+i);
 assert.equal(Buffer.compare(Buffer.from(s.data.buffer),expectedRGBA),0,'RGBA mismatch frame '+i);
}
const warm=times.slice(1).sort((a,b)=>a-b);
const report={format:input.format,commands:commands.length,assets:images.size,frames:times.length,coldMs:times[0],
 warmMedianMs:warm[Math.floor(warm.length/2)],warmMeanMs:warm.reduce((a,b)=>a+b,0)/warm.length,warmP95Ms:warm[Math.ceil(warm.length*.95)-1],
 exact:true,packedSha256:sha(expected),rgbaSha256:sha(expectedRGBA),cache:s.cacheStats??null,
 rawBytes:[...images.values()].reduce((s,i)=>s+i.source.data.byteLength,0),memory:process.memoryUsage(),times};
writeFileSync(out,JSON.stringify(report,null,2));console.log(JSON.stringify({...report,times:undefined}));
