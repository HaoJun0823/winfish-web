// SPDX-License-Identifier: AGPL-3.0-only
// Shared geometry for the classic and persistent aquarium adapters.
// The segment constraint is the existing Web approximation; the frame and
// hit-zone rules are from BilaterusBone.cpp and Missle.cpp.
export type CombatPoint={x:number;y:number};
export function followSegment(part:CombatPoint,previous:CombatPoint,maxDistance:number){
 const dx=previous.x-part.x,dy=previous.y-part.y,dist=Math.hypot(dx,dy);
 if(dist>maxDistance){part.x+=dx*(dist-maxDistance)/dist;part.y+=dy*(dist-maxDistance)/dist;}
}
export function bilaterusBoneFrame(x:number,previousX:number){
 const dx=x-previousX;return dx>-30&&dx<36?5-Math.trunc(dx/6):0;
}
export function missileSteer(v:number,delta:number,vertical=false,large=false){
 if(delta>(large?120:40)&&v<1.8)return v+.2;
 if(delta< -(large?120:40)&&v> -1.8)return v-.2;
 if(delta>(large?30:20)&&v<1.4)return v+.2;
 if(delta< -(large?30:20)&&v> -1.4)return v-.2;
 const cap=vertical?.2:.6,inc=vertical?.1:.2;
 if(delta>0&&v<cap)return v+inc;
 if(delta<0&&v> -cap)return v-inc;
 return v;
}
export function bilaterusKnockback(v:{vx:number;vy:number},dx:number,dy:number){
 if(dx<30||dx>50)v.vx=(dx<30?1:-1)*.8*(dy<30||dy>50?3.5:4);
 if(dy<30||dy>50)v.vy=(dy<30?1:-1)*.8*(dx<30||dx>50?3.5:4);
}

/** Missle.cpp::UpdateAnimations, for the 16-direction classic missile. */
export function missileFrame(vx:number,vy:number){
 if(Math.abs(vx)<.8)return vy<=0?4:12;
 if(vy<=-2.5)return 4;
 if(vy>2.5)return 12;
 const off=Math.abs(vy)>2?3:Math.abs(vy)>1.5?2:Math.abs(vy)>1?1:0;
 return vx<0?8+(vy>=0?off:-off):(vy>=0?(16-off)%16:off);
}
