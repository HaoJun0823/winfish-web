// Same MT19937 implementation shared with the native RNG experiment.
// BSD-3-Clause: see LICENSES/MT19937.txt and NativeRandom.ts.
import {NativeMTRand} from './NativeRandom.js';
export class StoreRandom extends NativeMTRand{
 constructor(seed:number){super(seed>>>0);}
 override pick(n:number){if(!Number.isInteger(n)||n<1)throw Error('Invalid store random range');return this.next()%n;}
}
export function legacyStoreSeed(name:string){
 // Stable migration from the old Web profile identity, not the native
 // executable's unavailable per-profile m0x98 value.
 let h=2166136261;
 for(const c of name)h=Math.imul(h^c.codePointAt(0)!,16777619);
 return h>>>0;
}
