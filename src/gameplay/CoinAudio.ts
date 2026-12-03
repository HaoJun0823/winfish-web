// SPDX-License-Identifier: AGPL-3.0-only
import type {CoinKind} from './Tank1Model.js';
// Coin.cpp::MouseDown and PetCollected. Larva::MouseDown uses points.
// BonusRound has its own combo/pitch audio rules and is not routed here.
export function classicCoinPickupSound(kind:CoinKind):string{
 switch(kind){
  case 'diamond':case 'penta-diamond':return 'DIAMOND';
  case 'pearl':case 'gekko-pearl':return 'PEARL';
  case 'treasure':return 'TREASURE';
  case 'bonus-shell2':return 'DIAMOND';
  case 'bonus-shell3':return 'PEARL';
  case 'bonus-shell4':return 'BONUSCOLLECT';
  default:return 'POINTS';
 }
}
