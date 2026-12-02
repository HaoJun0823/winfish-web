// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs';
import {compareCampaignBoundaries} from './campaign-random-trace.mjs';
const paths=process.argv.slice(2);
if(paths.length!==2)throw Error('Usage: node tools/compare-campaign-random.mjs baseline.json candidate.json');
const [a,b]=paths.map(p=>JSON.parse(readFileSync(p,'utf8')));
if(a.schema!==1||b.schema!==1||!Array.isArray(a.records)||!Array.isArray(b.records))throw Error('Expected campaign trace schema 1');
const boundaries=compareCampaignBoundaries(a.records,b.records);
const firstMismatch=boundaries.find(r=>!r.matched||!r.stateEqual)??null;
console.log(JSON.stringify({schema:1,firstMismatch,boundaries},null,2));
