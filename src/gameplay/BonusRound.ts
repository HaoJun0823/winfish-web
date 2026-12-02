// SPDX-License-Identifier: AGPL-3.0-only
// Board.cpp:716-741, InitBonusLevel, BonusRoundDropShell, Unk09;
// Coin.cpp:136-173,347-364,705-742.
export interface BonusNote{x:number;y:number;kind:number;age:number;multiplier:number;}
export type BonusSound=(name:string,options?:{semitones?:number;delayMs?:number})=>void;
export const SHELL_VALUES=[1,2,5,10,20] as const;
export class BonusShell{
  age=0;fade=0;removed=false;collected=false;combo=1;flight=0;duration=15;fromX=0;fromY=0;
  constructor(public x:number,public y:number,readonly kind:number,readonly speed:number){}
  get value(){return SHELL_VALUES[this.kind]*this.combo;}
  hit(x:number,y:number){return !this.removed&&!this.collected&&x>=this.x&&x<this.x+72&&y>=this.y&&y<this.y+72;}
  collect(combo:number){
    this.collected=true;this.fade=0;this.combo=combo;this.fromX=this.x;this.fromY=this.y;
    this.duration=(this.x-290)**2+(this.y-315)**2<22501?5:15;
  }
  tick():number{
    if(this.removed)return 0;
    this.age++;
    if(this.collected){
      const t=Math.min(1,++this.flight/this.duration);this.x=this.fromX+(290-this.fromX)*t;this.y=this.fromY+(315-this.fromY)*t;
      if(t===1){this.removed=true;return this.value;}
    }else if(this.fade){if(--this.fade===0)this.removed=true;}
    else {this.y+=this.speed;if(this.y>370){this.y=370;this.fade=5;}}
    return 0;
  }
}
export class BonusRound{
  readonly seconds:number;tickCount=0;startedAt:number|null=null;finished=false;
  shells:BonusShell[]=[];notes?:BonusNote[];reward=0;lastKind=-1;chain=0;emptyTicks=0;
  constructor(private readonly random:()=>number=Math.random,private readonly sound:BonusSound=()=>{},readonly tank:1|2|3|4=1,readonly level=6){this.seconds=5+5*tank+Math.max(1,Math.min(6,level))-1;}
  private rand(n:number){return Math.max(0,Math.min(n-1,Math.floor(this.random()*n)));}
  get elapsed(){return this.startedAt===null?0:Math.floor((this.tickCount-this.startedAt)*28/1000);}
  get remaining(){return Math.max(0,this.seconds-this.elapsed);}
  start(){if(this.startedAt===null)this.startedAt=this.tickCount;}
  get orderedShells(){
    return this.lastKind<0?this.shells:[...this.shells.filter(s=>s.kind!==this.lastKind),...this.shells.filter(s=>s.kind===this.lastKind)];
  }
  click(x:number,y:number){
    if(this.finished)return;
    if(this.startedAt===null){this.start();return;}
    const shell=[...this.orderedShells].reverse().find(s=>s.hit(x,y));if(!shell)return;
    if(shell.kind!==this.lastKind){this.lastKind=shell.kind;this.chain=0;}
    this.chain++;const multiplier=this.chain<10?this.chain:25;
    shell.collect(multiplier);
    (this.notes??=[]).push({x:shell.x,y:shell.y,kind:shell.kind,age:0,multiplier});
    if(this.notes.length>512)this.notes.shift();
    // The 10th pickup pays 25x. Native text shows +10 (MAX CHAIN!!),
    // not the actual credited value; display retains that original wording.
    const sample=shell.kind===4?'BONUSCOLLECT':shell.kind===3?'PEARL':shell.kind===2?'DIAMOND':'POINTS';
    if(this.chain>=10){
      for(let i=0;i<5;i++)this.sound(sample,{semitones:9,delayMs:i*200});
      this.chain=1;this.lastKind=-1;
    }else this.sound(sample,{semitones:this.chain-1});

  }
  tick(){
    if(this.finished)return;
    this.tickCount++;
    if(this.startedAt===null){if(this.tickCount>159)this.start();return;}
    if(this.elapsed<=this.seconds&&this.tickCount%10===0){
      const count=this.rand(2)+1;
      for(let i=0;i<count;i++){
        const p=this.rand(100),kind=p>=80?1:p>=50?2:p>=30?3:p>=20?4:0;
        this.shells.push(new BonusShell(this.rand(520)+20,this.rand(10)+50,kind,this.rand(10)*.3+1));
      }
    }
    if(this.notes){
      for(const n of this.notes){n.age++;n.y--;}
      this.notes=this.notes.filter(n=>n.age<51&&n.y>=-50);
      if(!this.notes.length)delete this.notes;
    }
    for(const s of this.shells)this.reward+=s.tick();
    this.shells=this.shells.filter(s=>!s.removed);
    if(this.elapsed>this.seconds&&!this.shells.length&&++this.emptyTicks>100)this.finished=true;
  }
}
