// SPDX-License-Identifier: AGPL-3.0-only
// FishTypePet.cpp:110–119; Widget::GetInsetRect.
// The native widget is 160x80 with a 25px bottom inset. Its published
// position is integer, even when its continuous movement is fractional.
export function ampPointerHit(px:number,py:number,x:number,y:number):boolean{
 const left=Math.trunc(px),top=Math.trunc(py);
 return x>=left&&x<left+160&&y>=top&&y<top+55;
}
