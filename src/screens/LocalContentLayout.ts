// SPDX-License-Identifier: AGPL-3.0-only
import type {Font} from 'poplib-web';
import {wrapLines} from './GameSelector.js';
/** Local authored packs may contain long words or CJK paragraphs.
 * Split any overlong row by Unicode code point; preserve all content. */
export function wrapLocalContent(font:Font,text:string,width:number):string[]{
 const lines:string[]=[];
 for(const row of wrapLines(font,text,width)){
  if(font.StringWidth(row)<=width){lines.push(row);continue;}
  let part='';
  for(const ch of row){if(part&&font.StringWidth(part+ch)>width){lines.push(part);part='';}part+=ch;}
  lines.push(part);
 }
 return lines;
}
