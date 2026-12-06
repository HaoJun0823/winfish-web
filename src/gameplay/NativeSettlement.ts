// SPDX-License-Identifier: AGPL-3.0-only
// Ordinary Adventure Tank 4 Board::Buy / Unk04 / Unk07 / Unk10,
// money label, and the ordinary terminal boundary. No VT, bonus, loan,
// relax, challenge, shell multipliers or OS save policy.
export interface NativeEconomy {label:string;flash:number;saveEligible:boolean}
export interface EconomyWorld {
 money:number;readonly pendingMoney:number;earned:number;economy:NativeEconomy;
 buzzer:()=>void;
}
export interface NativeBoardEnd {
 reason:'won'|'gameover';tick:number;scoreSeconds:number|null;
 cashBefore:number;pendingAtEnd:number;cashAfter:number;arrivedEarned:number;
}
const maxMoney=9999999;
export function initialNativeEconomy(money:number):NativeEconomy{
 return {label:String(money),flash:0,saveEligible:false};
}
export function refreshNativeMoneyLabel(w:EconomyWorld):void{
 w.economy.label=String(w.money);
}
export function nativeBoardBuy(w:EconomyWorld,cost:number,playBuzzer:boolean):boolean{
 if(w.money<cost&&w.money+w.pendingMoney<cost){
  if(playBuzzer){w.buzzer();w.economy.flash=70;}
  else if(w.economy.flash===0)w.economy.flash=70;
  return false;
 }
 // Pending value is buying power, not settled cash. Do not remove
 // coins or clamp negative money on this successful debit.
 w.money-=cost;refreshNativeMoneyLabel(w);return true;
}
export function nativeBoardReceipt(w:EconomyWorld,value:number):void{
 // Coin::ReceiveMoney marks save eligibility before Board::Unk07.
 w.economy.saveEligible=true;
 w.money+=value;w.earned+=value;
 if(w.money>maxMoney)w.money=maxMoney;
 refreshNativeMoneyLabel(w);
}
export function nativeBoardCapacityRefund(w:EconomyWorld,potion:boolean,aliens:boolean,price:number):void{
 if(!potion&&!aliens)w.money+=price;
 if(w.money>maxMoney)w.money=maxMoney;
 refreshNativeMoneyLabel(w);
}
export function tickNativeMoneyFlash(e:NativeEconomy):void{if(e.flash>0)e.flash--;}
export function nativeMoneyFlashVisible(e:NativeEconomy):boolean{return e.flash>0&&e.flash%20<10;}
export function settleNativeBoard(w:EconomyWorld,reason:NativeBoardEnd['reason'],tick:number):NativeBoardEnd{
 // Board::Unk02 uses the game update clock, not Widget time.
 // Ordinary StartGame resets m0x3b8 to zero. FrameTime is 28 ms.
 const scoreSeconds=reason==='won'?Math.trunc(tick*28/1000):null;
 w.economy.saveEligible=false;
 const cashBefore=w.money,pendingAtEnd=w.pendingMoney;
 // Unk04 does not ReceiveMoney, does not increment m0x460,
 // and does not remove collected coins. It is a terminal projection.
 w.money=Math.max(0,Math.min(maxMoney,w.money+pendingAtEnd));
 refreshNativeMoneyLabel(w);
 return {reason,tick,scoreSeconds,cashBefore,pendingAtEnd,cashAfter:w.money,arrivedEarned:w.earned};
}
export function nativeMoneyLabelPose(e:NativeEconomy,width:number,ascent:number){
 return {text:e.label,x:615-width,y:40+ascent,color:0xb4ff5a};
}
interface MoneyFont{StringWidth(text:string):number;GetAscent():number}
export function drawNativeMoneyLabel<F extends MoneyFont,C>(g:{
 SetFont(f:NoInfer<F>):void;SetColor(c:NoInfer<C>):void;DrawString(text:string,x:number,y:number):void;
},e:NativeEconomy,font:F,color:(rgb:number)=>C){
 const p=nativeMoneyLabelPose(e,font.StringWidth(e.label),font.GetAscent());
 g.SetFont(font);g.SetColor(color(p.color));g.DrawString(p.text,p.x,p.y);
}

export function drawNativeMoneyFlash<I>(g:{DrawImage(image:NoInfer<I>,x:number,y:number):void},e:NativeEconomy,image:()=>I){
 if(nativeMoneyFlashVisible(e))g.DrawImage(image(),545,39);
}
