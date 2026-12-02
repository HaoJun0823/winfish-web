// SPDX-License-Identifier: AGPL-3.0-only
import {createHash} from 'node:crypto';
const uint=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;
export const nextAuditState=state=>(Math.imul(state,1664525)+1013904223)>>>0;
export function assertAuditState(state){
 if(!uint(state))throw new Error('Expected a uint32 audit RNG state');
 return state;
}
export const snapshotDigest=snapshot=>createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
// Records the first/last sixteen raw draws in each phase and counts
// external reseeds. No additional random draws; no unbounded draw tape.
export class CampaignRandomTrace{
 constructor(initial=2026){
  this.previous=assertAuditState(initial);this.records=[];this.total=0;
  this.segment=this.empty();
 }
 empty(){return {draws:0,first:[],last:[],reseeds:0,reseedSamples:[]};}
 reseed(state){
  assertAuditState(state);
  if(this.previous===state)return;
  this.segment.reseeds++;
  if(this.segment.reseedSamples.length<16)this.segment.reseedSamples.push({draw:this.total,from:this.previous,to:state});
  this.previous=state;
 }
 record(before,after){
  assertAuditState(before);assertAuditState(after);
  if(nextAuditState(before)!==after)throw new Error('Unexpected audit RNG transition');
  this.reseed(before);
  const s=this.segment;s.draws++;this.total++;
  if(s.first.length<16)s.first.push(after);
  s.last.push(after);if(s.last.length>16)s.last.shift();
  this.previous=after;
 }
 mark(label,state,details={}){
  this.reseed(state);
  this.records.push({label,state,totalDraws:this.total,...this.segment,details});
  this.segment=this.empty();
 }
}
export function compareCampaignBoundaries(a,b){
 const byLabel=new Map(),seen=new Map();
 for(const row of b){
  const i=seen.get(row.label)??0;seen.set(row.label,i+1);
  byLabel.set(JSON.stringify([row.label,i]),row);
 }
 seen.clear();
 return a.map(row=>{
  const i=seen.get(row.label)??0;seen.set(row.label,i+1);
  const other=byLabel.get(JSON.stringify([row.label,i]));
  return {label:row.label,occurrence:i,matched:!!other,
   ...(other?{before:row.state,after:other.state,stateEqual:row.state===other.state,
    drawDelta:other.totalDraws-row.totalDraws,phaseDrawDelta:other.draws-row.draws}: {})};
 });
}
