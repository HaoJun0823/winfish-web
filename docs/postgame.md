# v0.12.0 — Postgame progression, Presto and reward shop

This checkpoint continues the classic-first port. It introduces the
repeat Adventure loop, results screen, sequential bonus purchases,
Presto and four bonus pet behaviors. It does not add the modernized
Overhaul project or distribute original proprietary game resources.

## Source references

References are to `source/WinFish/` in the supplied WinFish archive.

| Feature | Original source |
|---|---|
| Finished Adventure resets to Tank 1-1, preserves unlocked pets and shells | GameSelector.cpp:88–94,568–585 |
| Finished regular level leads to bonus round instead of hatch; repeat boss leads to results | Board.cpp:3325–3338 |
| Bonus completion advances profile, finished game skips level 6 | Board.cpp:716–741; ProfileMgr.cpp:581–599 |
| Bonus timer: tank 1/2/3/4 base 10/15/20/25 plus clamp(level,1,6)-1 | Board.cpp:2767–2812 |
| Sequential bonus prices (item+4)*5000; six items | BonusScreen.cpp:66–76 |
| Purchase confirmation, pet unlocks, limit 4 then 7, deduct shells and save | BonusScreen.cpp ButtonDepress, ConfirmPurchase |
| Selection cap is min(owned pets, profile limit), max 4 outside Virtual Tank | PetsScreen.cpp:122–125 |
| Repeat boss reward max(1,cyraxWins-1)*5000 capped at 25000 | BonusScreen.cpp Init |
| Native morph via right-click, 360-tick recharge, normal Presto no recharge | FishTypePet.cpp:26–41,452–473,1688–1701; OtherTypePet.cpp:27–42; GameObject.cpp:784–811 |
| Presto dialog slots and unlocked forms | PetDialog.cpp constructor, Draw and MouseAtHandle |
| Brinkley eats pellets, reward every third, special tiers every 15/45/135; Adventure cash 40/200/500/2000 | FishTypePet.cpp:1420–1449; Coin.cpp:705–742 |
| Nostradamus food timer 300–599; falling snot pickup pays 1 cash, hungry small/medium/large guppy transforms; replacement if no livestock | FishTypePet.cpp:89–96,548–556; Food.cpp:90–117,219–227; Fish.cpp:695–719,1579–1593 |
| Nostradamus 50% sneeze at invasion timer 30, postpones to 635 | Board.cpp:916–925, NostradamusSneezeEffect |
| Stanley shoots at eligible enemies after >100 ticks; ball damage 15 (normal four variants), intercepts incoming missiles | FishTypePet.cpp:646–670,1037–1086,StanleyFunction; Missle.cpp:48,791–839 |
| Walter punch animation 40 ticks; five uses then recharge 360; accelerates target production and knocks fish sideways | FishTypePet.cpp:16,1779–1813; BoxingGlove.cpp Update, HandleFishHit |

## Implementation

- Backward-compatible v1 checkpoint fields store repeat-boss wins,
  bonus item index and a pending shell-round flag. Previously unlocked
  ordinary and purchased pets coexist in sorted ID order. All six shop
  prices and both caps are centralized. Purchases cannot skip an item,
  overdraw the wallet, or repeat an already-committed transaction.
- The first completed 5-2 checkpoint is intentionally retained until
  the player selects Bonus Adventure. This preserves the previous
  release's finished-profile behavior and permits loading it without
  migration. The repeat loop begins at 1-1 and awards shells after all
  twenty regular levels, then returns to Cyrax. Only the first boss
  hatches Presto; subsequent boss victories grant the repeat reward.
- The results widget uses original bonus eggs, buttons, reflection,
  bitmap fonts, count-up, insufficient-funds and confirmation dialogs.
  A completed purchase is saved immediately. Each results screen
  permits one purchase, as in the original; the next result offers the
  next item.
- Presto has a separate form instance, even if another copy of the
  target pet was selected. All regular pet update/render paths process
  both originals and the transformed instance. The 360-tick cooldown
  runs on the 28ms game clock; normal Presto has zero cooldown.
  A source-layout border picker opens via browser context-menu input.
  Returning to tadpole form retains the separate selected pet.
- Brinkley consumes pellets and creates tiered cash objects in Adventure.
  These native shell-type coins must NOT be credited as shells in
  ordinary Adventure. Nostradamus produces collectible snot, which
  can convert hungry guppies into independent additional noses; the
  last-fish replacement is preserved. Stanley has homing ball and
  missile-intercept behavior. Walter clicks accelerate nearby money
  producers and apply a short push and cooldown.
- The existing PixiJS-independent framework is unchanged at v0.3.1.
  New pet picker and results UI use its existing resource and widget API.

## Scope and known differences

The repeat loop uses the same reduced native movement and combat model
as the initial Adventure. The first and repeat level progression rules
are implemented; full repeat-cycle normal-action integration is not
claimed merely from state-machine tests. The original bonus-result
layout, purchase hatching, particle effects, animation timing,
record/best-score fields and music transitions remain simplified.
The final trophy art is drawn but no complete native trophy
achievement system is implemented.

All twenty-four pets have core selectable behaviors in normal
Adventure, but exact interactions remain incomplete. Presto morph
movement, original morph particles, the pass-through center of the
nonmodal native picker, all Walter/Presto knockback and cooldown edge
cases, and some special pet interactions need further source and
trace comparison. The browser right-click adapter is mouse-oriented;
touch input needs an equivalent. Stanley's missile interception uses
a simplified homing-ball implementation rather than the original
target-redirection effect. Walter's glove geometry and collision
animation are reduced; there is no separate native BoxingGlove
widget. Nostradamus sneeze and conversion effects are simplified.
The seven-pet entitlement is stored and queryable, not playable
in Virtual Tank until that mode exists.

Other game modes, native mid-level serialization, profile manager,
settings, actual module music, exact visual comparisons and real
browser testing are still pending. Unit and resource-recording tests
do not establish frame-identical parity. The v1.0.0-classic tag remains
reserved for consolidated acceptance of all classic modes.

## Verification

Framework tests: 31/31. Game tests: 121/121 (12 new).
The new tests cover all six purchases and profile reloads, early bonus
pet ownership, every repeat-level profile transition, native bonus
durations, four/seven pet cap validation, independent Presto duplicates
and recharge, the unlocked-form menu layout, Brinkley reward tiers,
Nostradamus collection/conversion, Stanley damage, Walter recharge and
a normal-action Bonus Adventure 1-1 win.

The complete actual-resource RecordingRenderer input audit exited zero.
All 326 definitions loaded and all 15 AU files converted. Every previous
v0.11.0 recorded stage result is identical, including the two 2-3 retries.
From the actual completed first-Adventure profile, the test selected
Bonus Adventure, chose Niko, Vert and Presto, opened the actual Presto
dialog by the right-click adapter and chose the already selected Vert.
It then completed 1-1 with 4344 updates and 52 food drops,
collected 500 shells in the 10-second bonus,
and reloaded Tank 1-2 with 8061 shells. The unaffordable purchase
dialog preserved that balance.

In a separate explicitly funded integration fixture (195000 shells),
the test used the actual bonus-results widget, cancellation, confirmation
and storage reload for all six purchases. Its remaining balances were
175000, 150000, 120000, 85000, 45000, 0. The actual cumulative player
was not given these shells. The earlier combined audit reached this
fixture but initially failed because the test adapter called `set`
instead of `setItem`; that harness bug was corrected and both the
isolated purchase fixture and the complete rerun passed.

The complete output is retained at
`verification/v0.12.0-resource-audit.json`. No original game assets or
temporary resource fixtures are included in the archive. These are CPU
simulation and recording-renderer tests, not actual browser playback.

## v0.13.0 follow-up
Time Trial and its local records are implemented; see time-trial.md. Challenge and Virtual Tank remain pending.
