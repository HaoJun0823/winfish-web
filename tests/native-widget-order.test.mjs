// SPDX-License-Identifier: AGPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeOrderCases,runOrderCase,NativeFlatOrder,SnapshotFlatOrder} from '../tools/native-widget-order.mjs';
const cases=id=>nativeOrderCases.find(s=>s.id===id);
test('Native equal-z list visits appended siblings in the same frame unlike a snapshot',()=>{
 const n=runOrderCase(cases('append')),s=runOrderCase(cases('append'),SnapshotFlatOrder);
 assert.deepEqual(n.first.updated,['a','b','c','d']);assert.deepEqual(s.first.updated,['a','b','c']);
 assert.deepEqual(n.second.updated,s.second.updated);
});
test('A node inserted before the live cursor is deferred until the following frame',()=>{
 const r=runOrderCase(cases('insert-before-cursor'));
 assert.deepEqual(r.first.updated,['a','b','c']);assert.deepEqual(r.second.updated,['d','a','b','c']);
});
test('Removing the live cursor advances to its old successor and can still visit appended nodes',()=>{
 const r=runOrderCase(cases('remove-current'));
 assert.deepEqual(r.first.updated,['a','b','c','d']);assert.deepEqual(r.second.updated,['b','c','d']);
});
test('Moving the current node to the front revisits it but the manager stamp prevents double update',()=>{
 const r=runOrderCase(cases('move-current-to-front'));
 assert.deepEqual(r.first.visited,['a','b','c','a']);
 assert.deepEqual(r.first.updated,['a','b','c']);assert.deepEqual(r.second.updated,['b','c','a']);
});
test('Moving an unvisited successor behind the cursor can defer its update',()=>{
 const r=runOrderCase(cases('move-successor-before-cursor'));
 assert.deepEqual(r.first.updated,['a','b']);assert.deepEqual(r.second.updated,['c','a','b']);
});
test('Removing the final current node leaves the end iterator even after append',()=>{
 const r=runOrderCase(cases('remove-last-append'));
 assert.deepEqual(r.first.updated,['a','b']);assert.deepEqual(r.second.updated,['a','d']);
});
test('Representative breeder birth plus full layer sort can update newborn in its birth frame',()=>{
 for(const id of ['birth-full-sort','birth-full-sort-with-unmoved-tail']){
  const n=runOrderCase(cases(id)),s=runOrderCase(cases(id),SnapshotFlatOrder);
  assert.equal(n.first.updated.filter(x=>x==='baby').length,1);
  assert.ok(n.first.updated.indexOf('baby')>n.first.updated.indexOf('breederA'));
  assert.ok(n.first.updated.indexOf('baby')<n.first.updated.indexOf('breederB'));
  assert.ok(!s.first.updated.includes('baby'));
  assert.equal(new Set(n.first.updated).size,n.first.updated.length);
  assert.deepEqual(n.second.updated,s.second.updated);
 }
});
test('Model rejects duplicate object identity and reentrant traversal',()=>{
 assert.throws(()=>new NativeFlatOrder(['a','a']),/Duplicate/);
 const n=new NativeFlatOrder(['a']);assert.throws(()=>n.frame(()=>n.frame(()=>{})),/Reentrant/);
 assert.deepEqual(n.frame(()=>{}).updated,['a']);
});
