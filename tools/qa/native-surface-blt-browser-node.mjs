// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync,writeFileSync} from 'node:fs';
import {runBltFixtures} from './native-surface-blt-browser-fixture.mjs';
const r=runBltFixtures(JSON.parse(readFileSync(process.argv[2],'utf8')));
writeFileSync(process.argv[3]+'.rgba',r.pixels);delete r.pixels;
writeFileSync(process.argv[3]+'.json',JSON.stringify(r));console.log(JSON.stringify({...r,rows:undefined}));
