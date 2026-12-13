// SPDX-License-Identifier: AGPL-3.0-only
// Real embedded libopenmpt WASM initialization, no game music assets.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {makeRuntimeFixture} from '../../poplib-web/tests/helpers/openmpt-runtime-fixture.mjs';
const f=makeRuntimeFixture(pathToFileURL(resolve(process.argv[2]??'poplib-web/dist')+'/'));
const cancelled=f.create(),live=f.create(),pending=cancelled.Prepare();cancelled.Dispose();
await Promise.all([pending,live.Prepare()]);
assert.equal(cancelled.runtime,null,'disposed player adopted late runtime');
assert.ok(live.runtime.memory instanceof WebAssembly.Memory);
assert.equal(typeof live.runtime.api._openmpt_module_create_from_memory,'function');
assert.equal(f.scriptLoads,1);assert.equal(f.fetches,0);live.Dispose();
console.log(JSON.stringify({status:'passed',runtimeLoads:f.scriptLoads,externalFetches:f.fetches,
 cancelledAdoptedRuntime:false,liveRuntimeReady:true,wasmSha256:createHash('sha256').update(f.wasm).digest('hex'),
 scope:'Actual embedded runtime startup only; no MO3 decode or audio playback claim'},null,2));
