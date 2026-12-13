// SPDX-License-Identifier: AGPL-3.0-only
// Compare the extracted original terminal branch to the actual model method.
// Only mapped fields are compared; no native WidgetManager execution claim.
import {readFileSync,writeFileSync} from 'node:fs';
import {Tank1Model,Coin} from '../../dist/gameplay/Tank1Model.js';
import {makeNativeGuppyRandom} from '../../dist/gameplay/NativeRandom.js';
const [input,output]=process.argv.slice(2);
const rows=readFileSync(input,'utf8').trim().split('\n').map(JSON.parse);
const names=['fish','oscars','pentas','ultras','grubbers','gekkos','breeders'];
const results=[];let matched=0;
for(const r of rows){
 const m=new Tank1Model(makeNativeGuppyRandom(17,17),r.level,[],4);
 for(const [i,k] of names.entries())m[k]=r.mask&(1<<i)?[{dead:false}]:[];
 m.money=r.initialMoney;
 m.coins=[new Coin(200,100,'silver'),new Coin(200,100,'pearl'),new Coin(200,100,'larva')];
 m.coins.forEach((c,i)=>c.collected=!!(r.selected&(1<<i)));
 m.checkNativeBoardGameOver();
 const got={paused:+m.paused,money:m.money,gameover:+m.drainEvents().some(e=>e.kind==='gameover')};
 const expected={paused:r.paused,money:r.money,gameover:r.gameover};
 const ok=Object.keys(expected).every(k=>expected[k]===got[k]);matched+=+ok;
 results.push({id:r.id,ok,got,expected});
}
writeFileSync(output,JSON.stringify({scope:'Actual Web model terminal method vs original extracted Board branch and helper functions; native objects and dialog are stubbed; mapped state only',rows:rows.length,matched,mismatches:results.filter(r=>!r.ok)},null,2));
console.log(`${matched}/${rows.length} matched`);
if(matched!==rows.length)process.exitCode=1;
