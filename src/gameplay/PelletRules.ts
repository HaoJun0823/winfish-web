// SPDX-License-Identifier: AGPL-3.0-only
// Fish.cpp::CanEatFood and ordinary non-exotic Breeder diet.
// A fading pellet stays in the native food list until Food::Remove.
// In Adventure, the picked-up state is the snot collection flight.
export function ordinaryPelletEligible(food:{removed:boolean;pickedUp:boolean;delay:number;snot:boolean},snotEligible:boolean){
 return !food.removed&&!food.pickedUp&&food.delay===0&&(!food.snot||snotEligible);
}
