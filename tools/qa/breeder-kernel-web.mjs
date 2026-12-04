// SPDX-License-Identifier: AGPL-3.0-only
// Isolated oracle adapter for the real compiled runtime kernel.
import {initialize,tick,hunt,findNearestFood,collideWithFood,hungerLogic} from '../../dist/gameplay/BreederKernel.js';
export function runBreederCase(input) {
    const isCtor=input.family==="init"||input.family==="init-sized";
    const s=isCtor?Object.fromEntries(Object.keys(input.state).map(k=>[k,0])):{...input.state};
    const events=[];
    const emit=(...event)=>events.push(event);
    let seedCalls=0,randCalls=0;
    const take=(kind)=>{
        const tape=input[kind];
        const i=kind==="seed"?seedCalls++:randCalls++;
        if(i>=tape.length) throw new Error(`RNG tape exhausted: ${kind}`);
        const value=tape[i];
        if(!Number.isSafeInteger(value)||value<0) throw new Error("invalid RNG tape");
        emit(kind,value);
        return value;
    };
    const c={world:input.world, food:input.food.map(f=>({...f})), emit,
        seed:n=>take("seed")%n,rand:n=>take("rand")%n,
        shouldDie:()=>{emit("shouldDie",input.world.shouldDie);return Boolean(input.world.shouldDie);},
        meal:f=>emit("meal",f.id),
        remove(f){emit("remove",f.id);this.food.splice(this.food.indexOf(f),1);},
    };
    let ret=-1;
    switch(input.family) {
        case "init": initialize(s,c,false);break;
        case "init-sized": initialize(s,c,true);break;
        case "motion": tick(s,c);break;
        case "hunt": ret=+hunt(s,c);break;
        case "select": ret=findNearestFood(s,c)?.id??-1;break;
        case "contact": collideWithFood(s,c);break;
        case "hunger-gate": ret=+hungerLogic(s,c);break;
        default: throw new Error(`unknown case family: ${input.family}`);
    }
    return {id:input.id,family:input.family,return:ret,state:s,seedCalls,randCalls,
        remainingFood:c.food.map(f=>f.id),events};
}

import fs from "node:fs";
import readline from "node:readline";
import {once} from "node:events";

const [input,output]=process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node candidate-run.mjs inputs.jsonl output.jsonl");
const target=fs.createWriteStream(output,{flags:"wx"});
try {
    const lines=readline.createInterface({input:fs.createReadStream(input),crlfDelay:Infinity});
    let n=0;
    for await(const line of lines) {
        if(!line.trim())continue;
        const c=JSON.parse(line);
        if(c.id!==n) throw new Error("input ID order error: "+n);
        const r=runBreederCase(c);
        if(!target.write(JSON.stringify(r)+"\n"))await once(target,"drain");
        n++;
    }
    const finished=once(target,"finish");
    target.end();
    await finished;
    console.log(JSON.stringify({status:"kernel-generated",count:n,scope:"compiled production kernel; isolated fixture effects"}));
} catch(e) {
    target.destroy();
    throw e;
}
