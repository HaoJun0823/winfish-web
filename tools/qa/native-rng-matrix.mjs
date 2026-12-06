// SPDX-License-Identifier: AGPL-3.0-only
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runLevelMatrix,levelSeeds} from '../compare-level-matrix.mjs';
import {breederCases} from '../compare-breeder-feeding.mjs';
const dir=resolve(process.argv[2]??fileURLToPath(new URL('../..',import.meta.url)));
const out=process.argv[3];if(!out)throw Error('Usage: node tools/qa/native-rng-matrix.mjs <built repo> <report.json>');
const work=mkdtempSync(join(tmpdir(),'winfish-rng-'));
const results={};
try{
 for(const mode of (process.argv.includes('--capture-only')?['capture-rtl','capture-ltr']:process.argv.includes('--visibility-only')?['visibility-rtl','visibility-ltr']:process.argv.includes('--settlement-only')?['settlement-rtl','settlement-ltr']:process.argv.includes('--board-ui-only')?['board-ui-rtl','board-ui-ltr']:process.argv.includes('--board-clock-only')?['board-clock-rtl','board-clock-ltr']:process.argv.includes('--warp-only')?['warp-rtl','warp-ltr']:process.argv.includes('--deadfish-only')?['deadfish-rtl','deadfish-ltr']:process.argv.includes('--shot-only')?['shot-rtl','shot-ltr']:process.argv.includes('--input-only')?['input-rtl','input-ltr']:process.argv.includes('--protection-only')?['protection-rtl','protection-ltr']:process.argv.includes('--bilaterus-rtl-only')?['bilaterus-rtl']:process.argv.includes('--bilaterus-ltr-only')?['bilaterus-ltr']:process.argv.includes('--bilaterus-only')?['bilaterus-rtl','bilaterus-ltr']:process.argv.includes('--ground-rtl-only')?['ground-rtl']:process.argv.includes('--ground-ltr-only')?['ground-ltr']:process.argv.includes('--grounds-only')?['ground-rtl','ground-ltr']:process.argv.includes('--swimmer-rtl-only')?['swimmer-rtl']:process.argv.includes('--swimmer-ltr-only')?['swimmer-ltr']:process.argv.includes('--swimmers-only')?['swimmer-rtl','swimmer-ltr']:process.argv.includes('--gus-rtl-only')?['gus-rtl']:process.argv.includes('--gus-ltr-only')?['gus-ltr']:process.argv.includes('--gus-only')?['gus-rtl','gus-ltr']:process.argv.includes('--invasion-rtl-only')?['invasion-rtl']:process.argv.includes('--invasion-ltr-only')?['invasion-ltr']:process.argv.includes('--invasions-only')?['invasion-rtl','invasion-ltr']:process.argv.includes('--coin-rtl-only')?['coin-rtl']:process.argv.includes('--coin-ltr-only')?['coin-ltr']:process.argv.includes('--coins-only')?['coin-rtl','coin-ltr']:process.argv.includes('--ultra-rtl-only')?['ultra-rtl']:process.argv.includes('--ultra-ltr-only')?['ultra-ltr']:process.argv.includes('--ultras-only')?['ultra-rtl','ultra-ltr']:process.argv.includes('--oscar-rtl-only')?['oscar-rtl']:process.argv.includes('--oscar-ltr-only')?['oscar-ltr']:process.argv.includes('--oscars-only')?['oscar-rtl','oscar-ltr']:process.argv.includes('--guppy-rtl-only')?['guppy-rtl']:process.argv.includes('--guppy-ltr-only')?['guppy-ltr']:process.argv.includes('--guppies-only')?['guppy-rtl','guppy-ltr']:process.argv.includes('--guppies')?['default','rtl','ltr','runtime-rtl','runtime-ltr','widget-rtl','widget-ltr','pet-rtl','pet-ltr','guppy-rtl','guppy-ltr']:process.argv.includes('--pet-rtl-only')?['pet-rtl']:process.argv.includes('--pet-ltr-only')?['pet-ltr']:process.argv.includes('--pets-only')?['pet-rtl','pet-ltr']:process.argv.includes('--pets')?['default','rtl','ltr','runtime-rtl','runtime-ltr','widget-rtl','widget-ltr','pet-rtl','pet-ltr']:process.argv.includes('--widget-rtl-only')?['widget-rtl']:process.argv.includes('--widget-ltr-only')?['widget-ltr']:process.argv.includes('--widgets-only')?['widget-rtl','widget-ltr']:process.argv.includes('--widgets')?['default','rtl','ltr','runtime-rtl','runtime-ltr','widget-rtl','widget-ltr']:process.argv.includes('--runtime')?['default','rtl','ltr','runtime-rtl','runtime-ltr']:['default','rtl','ltr'])){
  let target=dir;
  if(mode!=='default'){
   target=join(work,mode);
   const {mkdirSync}=await import('node:fs');mkdirSync(join(target,'dist'),{recursive:true});
   const barrel=pathToFileURL(join(dir,'dist','index.js')).href;
   writeFileSync(join(target,'package.json'),'{"type":"module"}');
   writeFileSync(join(target,'dist','index.js'),`export * from ${JSON.stringify(barrel)};
import {makeNativeRunRandom,makeNativeRuntimeRandom,makeNativeWidgetRandom,makeNativePetRandom,makeNativeGuppyRandom,makeNativeOscarRandom,makeNativeUltraRandom,makeNativeCoinRandom,makeNativeInvasionRandom,makeNativeGusRandom,makeNativeSwimmerRandom,makeNativeGroundRandom,makeNativeBilaterusRandom,makeNativeProtectionRandom,makeNativeInputRandom,makeNativeShotRandom,makeNativeDeadFishRandom,makeNativeWarpRandom,makeNativeBoardClockRandom,makeNativeBoardUIRandom,makeNativeSettlementRandom,makeNativeVisibilityRandom,makeNativeCaptureRandom} from ${JSON.stringify(barrel)};
export const makeRunRandom=seed=>${mode.startsWith('capture-')?'makeNativeCaptureRandom':mode.startsWith('visibility-')?'makeNativeVisibilityRandom':mode.startsWith('settlement-')?'makeNativeSettlementRandom':mode.startsWith('board-ui-')?'makeNativeBoardUIRandom':mode.startsWith('board-clock-')?'makeNativeBoardClockRandom':mode.startsWith('warp-')?'makeNativeWarpRandom':mode.startsWith('deadfish-')?'makeNativeDeadFishRandom':mode.startsWith('shot-')?'makeNativeShotRandom':mode.startsWith('input-')?'makeNativeInputRandom':mode.startsWith('protection-')?'makeNativeProtectionRandom':mode.startsWith('bilaterus-')?'makeNativeBilaterusRandom':mode.startsWith('ground-')?'makeNativeGroundRandom':mode.startsWith('swimmer-')?'makeNativeSwimmerRandom':mode.startsWith('gus-')?'makeNativeGusRandom':mode.startsWith('invasion-')?'makeNativeInvasionRandom':mode.startsWith('coin-')?'makeNativeCoinRandom':mode.startsWith('ultra-')?'makeNativeUltraRandom':mode.startsWith('oscar-')?'makeNativeOscarRandom':mode.startsWith('guppy-')?'makeNativeGuppyRandom':mode.startsWith('pet-')?'makeNativePetRandom':mode.startsWith('widget-')?'makeNativeWidgetRandom':mode.startsWith('runtime-')?'makeNativeRuntimeRandom':'makeNativeRunRandom'}(seed,seed,${JSON.stringify(mode.replace(/^(runtime|widget|pet|guppy|oscar|ultra|coin|invasion|gus|swimmer|ground|bilaterus|protection|input|shot|deadfish|warp|board-clock|board-ui|settlement|visibility|capture)-/,''))});`);
  }
  results[mode]={};
  for(const feedingPolicy of ['legacy','above']){
   const rows=[];results[mode][feedingPolicy]={results:rows};
   for(const spec of breederCases)for(const seed of levelSeeds){
    const batch=await runLevelMatrix(target,[spec],[seed],{feedingPolicy});
    rows.push(...batch);
    console.log(mode,feedingPolicy,batch.map(r=>[r.case,r.seed,r.outcome,r.ticks]));
    writeFileSync(out,JSON.stringify({seedConvention:'Both streams freshly seeded with each case seed at Board ctor entry; not native session seed recovery.',results},null,2));
   }
  }
 }
}finally{rmSync(work,{recursive:true,force:true});}
