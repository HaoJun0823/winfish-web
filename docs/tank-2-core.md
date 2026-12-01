# v0.5.0 — Tank 2 core gameplay and cross-tank progression

Classic-first partial port: Tank 1 regular levels and bonus, then Tank 2-1,
2-2 and 2-3. The next checkpoint is Tank 2-4. No modernized UI or original
asset redistribution. PopLib remains v0.3.1.

## Source evidence (WinFish source/WinFish)

| Feature | Original reference |
|---|---|
| Tank 2 shop IDs, positions, $250 potion, $750 Starcatcher, eggs $750/$3000/$5000/$7500/$10000 | Board.cpp:3891–3930,4520–4523 |
| First three opponents strong Sylv, Balrog, Gus | Board.cpp:3908–3921 |
| Two starting guppies; select pets after four unlocked | Board.cpp:2177–2220 |
| Large guppy unlocks food upgrades and potion; egg directly in 2-1, otherwise Starcatcher | Fish.cpp:1718–1729 |
| Purchase arms potion; next manual drop; blocked drop retains purchase | Board.cpp:4167–4181,4891–4932 |
| Potion kills small/medium guppies; large becomes star size 3, hunger +1100 capped 1400 | Fish.cpp:736–777 |
| Star guppy produces star, worth $40; may grow to crowned fish | Fish.cpp:796–813,1297–1342; Coin.cpp:719–724 |
| Star guppy glow uses normal large sprite with alpha and additive pass | Fish.cpp:986–1056 |
| Potion expires below y=400 | Food.cpp:146–169 |
| Starcatcher purchase unlocks weapon and egg, spawns at y=65 | Board.cpp:4183–4191,5324–5336 |
| Starcatcher starts with hunger 900–1099, 2.5–2.7 speed modifier; hungry below 900 | Penta.cpp:244–349 |
| Starcatcher eats stars, adds 900 hunger capped 1300, immediately produces diamond worth $200 | Penta.cpp:167–182,421–519; Coin.cpp:725–729 |
| Penta diamond rises to y<120 then falls | Coin.cpp:136–143,308–324 |
| Zorf speed modifier 3; drops food quality 1 if guppy hunger <300; timer 65, reset -10; suspended in battle | FishTypePet.cpp:67–71,340–342,567–615; Board.cpp:4909–4912 |
| Clyde speed modifier 1.5, coin pursuit and collection; leaves stars for Starcatchers | OtherTypePet.cpp:66–67,480–489,639–650,715–741,1058–1079 |
| Vert gold every 216 updates, suspended in battle | FishTypePet.cpp:82–88,340–342,538–546 |
| Niko position for second aquarium (175,163) | OtherTypePet.cpp UpdateNikoPosition |
| Gus health 100, speed modifier 1.6, feeding instead of shooting | Alien.cpp:93–97; Board.cpp:1534–1544 |
| Gus eats food, damage type*2+4 or 20 for potion, hit timer 10; fish eaten causes 15 damage | Alien.cpp:457–465,797–825,875–885,923–969 |
| Gus tutorial warning; Type-G warning | Board.cpp:961–976 |
| Hatching and pet progression | Board.cpp HandleBuyEgg; HatchScreen.cpp |

## Implementation

- New `AdventureConfig` separates per-tank/level prices, opponent and shop
  locations. The config includes later Tank 2 prices as source data, but
  the model explicitly rejects unimplemented levels 2-4 and 2-5.
- `AdventureModel` is a backward-compatible alias of the expanded
  `Tank1Model`; existing API and first-tank tests still work.
- Added `Penta`, `Gus`, `Zorf`, `Clyde`, `Vert`, star guppy size, potion
  purchase and drop, star and rising diamond coins, second aquarium
  background and shop, first eight hatch definitions and pet picker
  support for implemented pets.
- Version-1 browser checkpoints now include Tank 2-1 through 2-4,
  with corresponding unlocked pet IDs. Older checkpoints still load.
- Tank 2-4 reports an explicit pending-level notice. Destructor, missiles,
  Rufus AI and subsequent levels are not silently simulated as Sylv.
- Gus battles use free player food; Starcatchers can consume star coins
  rather than having them taken by collection pets. The ordinary game
  simulation and resource-backed WidgetManager audit exercise the new economy.

## Verification

`npm test`: 44 game tests (previous 33 plus 11); PopLib: 31 tests.
Independent normal-action simulations: Tank 2-1 8349 updates, 2-2 21877,
2-3 35401. The latter used 195 food drops during Gus battles and defeated
11 invaders. All three tests use ordinary purchases, feeding and collection.

Cumulative resource audit: 326/326 definitions and 15 AU conversions.
First aquarium and bonus results unchanged from v0.4.0. The continued
WidgetManager audit completed:

| Tank | Successful attempt | Updates | New pet |
|---|---:|---:|---|
| 2-1 | 1 | 9272 | Clyde |
| 2-2 | 1 | 34061 | Vert |
| 2-3 | 3 | 52725 | Rufus |

Tank 2-3 attempts 1 and 2 ended in game-over at 18003 and 3157 updates.
The audit explicitly records these retries, returns to the selector and
re-enters the unchanged checkpoint using normal widget inputs. It caps
retries at four. The successful run made 224 Gus-battle food drops.
The audit verifies new background, Gus and Starcatcher draw commands,
star creation and Penta diamond production, hatch and checkpoint reload
through Tank 2-4. These are seeded test strategies, not a guarantee that
all player strategies or random seeds win.

## Limits

Source-guided movement remains approximate: Penta's ground motion, Gus
food-vs-fish target selection, Zorf food trajectory, Clyde/Vert movement,
animation, death/warp/potion effects, and native object ordering need more
fidelity work. Gus damage and potion rules have direct unit tests, but not
native executable trace comparisons. Full original tutorial text/timing,
native bonus results/purchases, native mid-tank saves, full profile/options,
scores, music and exact visual compositing remain incomplete. Rufus hatches
but is not active in the pending 2-4.

The first two Tank 2-3 integration attempts failed as noted above; the
model-level test and third widget-input attempt completed without forced
state. No live PixiJS or Canvas2D rendering/audio playback test was
performed in this release. RecordingRenderer verifies drawing commands,
not pixels. Prior network/browser limits remain unresolved.

Next: Tank 2-4/2-5, Destructor and homing missiles, Rufus, Meryl, Wadsworth,
and second shell bonus. Continue cumulative tests, then Tank 3.

## v0.6.0 follow-up
Tank 2-4 and 2-5 and the second bonus now follow Rufus hatching. See tank-2-complete.md for current scope; earlier results describe v0.5.0.
