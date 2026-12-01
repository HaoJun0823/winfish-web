// SPDX-License-Identifier: AGPL-3.0-only
// GameObject.cpp GetStoreDescription/GetAttribute; StoreScreen.cpp Draw.
import type {VirtualOffer} from './VirtualTank.js';
import type {Localizer} from '../i18n/Localizer.js';
export function storeDescription(l:Localizer,offer:VirtualOffer|null,sold=false):string{
 if(sold)return l.t('Sold out. Check back tomorrow!');
 if(!offer)return l.t('Welcome to the Fish Emporium!');
 if(offer.kind!=='fish')return l.t({
  bubbulator:'More room for your friends! Raise your tank capacity to twenty fish.',
  background:'Give your aquarium a fresh look with this beautiful backdrop.',
  attractor:'Looking for a little excitement? Invite aliens into your aquarium!',
  'food-upgrade':'Give your fish better food and help them grow faster.'
 }[offer.kind]);
 if(offer.specialId==='cookie')return l.t('Meet Cookie! This helpful fish feeds your exotic fish.');
 if(offer.name)return l.t('Meet {0}! A very special addition to your aquarium.',offer.name);
 const traits=offer.traits??[];
 if(traits.length>1)return l.t('A rare combination of traits. We hardly ever get these!');
 if(traits.includes('invisible'))return l.t('Now you see it, now you do not! A wonderfully unusual fish.');
 if(traits.includes('voracious'))return l.t('This little fish has an enormous appetite!');
 if(traits.includes('speedy'))return l.t('A speedy swimmer that is always in a hurry.');
 if(traits.includes('singing'))return l.t('A talented little singer, ready to serenade your tank.');
 if(traits.includes('backward'))return l.t('It likes swimming backwards. A different way to see the world!');
 if(offer.exoticDiet)return l.t('An unusual fish with a very special appetite.');
 if(offer.color==='rainbow')return l.t('A dazzling swimmer in all the colors of the rainbow!');
 if(offer.color==='colored')return l.t('A splash of color for any aquarium.');
 return l.t({
  guppy:'A friendly little guppy. A lovely first fish for your aquarium!',
  oscar:'A trained carnivore that leaves your purchased guppies alone.',
  penta:'An adorable little star collector. Give it stars to eat!',
  grubber:'It leaves your permanent guppies alone, but watch those teeth!',
  gekko:'A hungry beetlemuncher with a taste for larvae.',
  breeder:'Take good care of her and she may reward you with baby fish!',
  ultra:'The heavyweight of the aquarium. A very big appetite!',
  bi:'Two heads, one lively swimmer. A rare find!',
  ball:'A wonderfully round fish with a taste for ice cream.',
  sylvester:'A domesticated alien! A surprisingly friendly addition.'
 }[offer.species]);
}
