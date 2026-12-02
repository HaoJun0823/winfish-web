// MT19937, based on SexyAppFramework/MTRand.cpp.
// Copyright (C) 1997 - 2002, Makoto Matsumoto and Takuji Nishimura.
// BSD-3-Clause: full notice in LICENSES/MT19937.txt.
// The native implementation masks the tempered output to 31 bits.
export class StoreRandom{
 private readonly mt=new Uint32Array(624);private index=624;
 constructor(seed:number){
  this.mt[0]=(seed>>>0)||4357;
  for(let i=1;i<624;i++){const v=this.mt[i-1];this.mt[i]=(Math.imul(1812433253,v^(v>>>30))+i)>>>0;}
 }
 next(){
  if(this.index>=624){
   for(let i=0;i<624;i++){
    const y=(this.mt[i]&0x80000000)|(this.mt[(i+1)%624]&0x7fffffff);
    this.mt[i]=this.mt[(i+397)%624]^(y>>>1)^((y&1)?0x9908b0df:0);
   }
   this.index=0;
  }
  let y=this.mt[this.index++];y^=y>>>11;y^=(y<<7)&0x9d2c5680;y^=(y<<15)&0xefc60000;y^=y>>>18;
  return y&0x7fffffff;
 }
 pick(n:number){if(!Number.isInteger(n)||n<1)throw Error('Invalid store random range');return this.next()%n;}
}
export function legacyStoreSeed(name:string){
 // Stable migration from the old Web profile identity, not the native
 // executable's unavailable per-profile m0x98 value.
 let h=2166136261;
 for(const c of name)h=Math.imul(h^c.codePointAt(0)!,16777619);
 return h>>>0;
}
