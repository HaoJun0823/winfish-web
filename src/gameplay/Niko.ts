// SPDX-License-Identifier: AGPL-3.0-only
// OtherTypePet.cpp:395-436,604-634,1004-1032; Coin.cpp:112-119,606-616,743-747.
export class Niko{
  readonly x:number;readonly y:number;timer=0;age=0;pearlTaken=false;
  constructor(tank:1|2|3|4|5=1,position?:readonly [number,number]){this.x=position?.[0]??[95,175,65,145,160][tank-1];this.y=position?.[1]??[253,163,156,260,176][tank-1];}
  get row(){return this.timer<1224?0:this.timer<1234?1:this.pearlTaken?2:1;}
  get frame(){
    if(this.timer<1224)return Math.abs(this.age%19-9);
    if(this.timer<1234)return this.timer-1224;
    return this.timer<1440?9:Math.max(0,1449-this.timer);
  }
  tick(rand:(n:number)=>number,spawnPearl:()=>void,sound:(name:string)=>void){
    this.age++;this.timer++;
    if(this.timer===1224)sound('NIKOOPEN');
    if(this.timer===1233){this.pearlTaken=false;spawnPearl();}
    if(this.timer===1440)sound('NIKOCLOSE');
    if(this.timer===1450)this.timer=rand(50);
  }
}
