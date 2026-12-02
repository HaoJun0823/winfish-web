// SPDX-License-Identifier: AGPL-3.0-only
// Shared hunger steering from Fish.cpp, Oscar.cpp and Ultra.cpp.
// Inputs are raw velocity and the caller's species-specific mouth offset.
export type FeedingSpecies='guppy'|'oscar'|'ultra';
export function steerFeedingFish(f:{vx:number;vy:number;hunger:number},species:FeedingSpecies,dx:number,dy:number){
 if(species==='guppy'){
  const very=f.hunger<301;
  if(dx!==0){
   const inc=Math.abs(dx)>8?(very?1.3:1):Math.abs(dx)>4?(very?.2:.1):.05;
   const dir=Math.sign(dx),cap=very?4:3;
   if(dir*f.vx<cap)f.vx+=dir*inc;
  }
  if(dy<0&&f.vy>-(very?3:2))f.vy-=Math.abs(dy)>6?(very?1:.6):(very?.5:.3);
  if(dy>0&&f.vy<(very?4:3))f.vy+=dy>6?(very?1.3:1):(very?.7:.5);
 }else if(species==='oscar'){
  const very=f.hunger<=300,inc=Math.abs(dx)>8?1.5:Math.abs(dx)>4?.2:very?.05:.1;
  if(dx&&Math.sign(dx)*f.vx<(very?5:4))f.vx+=Math.sign(dx)*inc;
  if(dy<0&&f.vy>-3)f.vy-=Math.abs(dy)>6?(very?1.3:.8):(very?.5:.3);
  if(dy>0&&f.vy<4)f.vy+=Math.abs(dy)>6?(very?1.5:1.3):(very?.7:.5);
 }else{
  const very=f.hunger<=300;
  if(dx&&Math.sign(dx)*f.vx<(very?5:4))
   f.vx+=Math.sign(dx)*(Math.abs(dx)>4?1.5:Math.abs(dx)>2?.2:very?.05:.1);
  if(dy<0&&f.vy>-3)f.vy-=very?1.3:Math.abs(dy)>3?.8:.3;
  else if(dy>0&&f.vy<4)f.vy+=very||dy>3?1.3:.5;
 }
}
