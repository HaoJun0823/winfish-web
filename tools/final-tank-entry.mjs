// SPDX-License-Identifier: AGPL-3.0-only
// Select recorded Tank 4-2 or 4-3 attempts. Never fall back to another entry.
export function selectFinalTankEntry(campaign,attempt=1,level=3){
 if(!Number.isInteger(attempt)||attempt<1||attempt>5)throw Error('Expected final-tank attempt 1..5');
 if(level!==2&&level!==3)throw Error('Expected replay level 2 or 3');
 const entries=level===2?campaign?.breederTankEntries:campaign?.finalTankEntries;
 if(campaign?.schema!==1||!Array.isArray(entries))throw Error('Expected captured Tank 4-'+level+' campaign');
 const matches=entries.filter(e=>e?.tank===4&&e.level===level&&e.attempt===attempt);
 if(matches.length!==1)throw Error('Expected exactly one captured Tank 4-'+level+' attempt '+attempt);
 const entry=matches[0];
 if(!Number.isInteger(entry.pickerSeed)||entry.pickerSeed<0||entry.pickerSeed>0xffffffff||
    !Array.isArray(entry.storage)||entry.storage.some(pair=>!Array.isArray(pair)||pair.length!==2||pair.some(v=>typeof v!=='string'))||
    new Set(entry.storage.map(pair=>pair[0])).size!==entry.storage.length)throw Error('Invalid captured final-tank entry');
 return entry;
}
export function finalTankResult(result,level){
 const {m,defeated,oscarBought,ultraBought,treasures,heads,discharges,gashDamage,revivals,reflections,gusFood,dual,seen,petDrawn,abilityDrawn,dualDrawn,energyDrawn}=result;
 const common=!!(oscarBought&&ultraBought&&treasures&&petDrawn&&abilityDrawn);
 const specific=level===3?!!(discharges&&gusFood):level===4?!!(gashDamage&&dualDrawn&&energyDrawn):!!(dual&&dualDrawn&&revivals);
 return {outcome:m.won?'win':defeated?'gameover':'timeout',coverage:common&&specific,ticks:m.tickCount,treasures,heads,discharges,gashDamage,revivals,reflections,gusFood,dual,seen:[...seen],dualDrawn,energyDrawn};
}
