# v0.8.0 — Tank 3 completion

Classic-first partial port. The first three aquariums now have a connected
core gameplay path: fifteen regular Adventure levels and three shell bonus
rounds. Tank 4-1 is the next explicit pending checkpoint. PopLib remains
v0.3.1. No original game assets or original C++ files are distributed.

## Source references

References are to the supplied WinFish archive, `source/WinFish/`.

| Rule | Source |
|---|---|
| 3-4 Ulysees, egg $10000; 3-5 Ulysees/Psychosquid, egg $15000 | Board.cpp:3963–3970 |
| 3-5 subsequent choice between the same two enemies | Board.cpp:1062–1065 |
| Ulysees initial health 220, speed modifier 3.5, floor y=280 | Alien.cpp:108–117 |
| Ground movement accelerates/decelerates by swim phase, slows during launch | Alien.cpp:270–294 |
| Initial reload 75, windup at reload-15, 40 tick animation, up to two distinct targets, later reload 150–199 | Alien.cpp:52–54,353–400,FindObjectToShoot |
| Destructor/Ulysees laser damage = weapon level*2+2 | Alien.cpp:539–567 |
| Energy ball launch protection 15, speed divisor .8, frame loop 5 | Missle.cpp:28–58,248–249 |
| Energy ball follows target before reflection, flies out of bounds afterward | Missle.cpp:112–141,402–581 |
| Shot direction = (center-click)/5, each component magnitude at least 1 | Missle.cpp:865–887 |
| Reflected ball does 30 damage and ignores healing Psychosquid | Missle.cpp:584–603 |
| Additive energy ball color and core pass | Missle.cpp:320–337 |
| Gumbo flees nearest non-healing enemy and pulses lantern in battle | FishTypePet.cpp:720–724,924–936,1136–1163,1586–1597,2114–2130 |
| Non-hungry guppies follow Gumbo in battle, Wadsworth has precedence | Fish.cpp:114–119,310–419 |
| Blip unlocks available shop slots after update 200 | FishTypePet.cpp:145–152; Board.cpp MakeAndUnlockMenuButton |
| Blip hunger marker checks hunger threshold and feeding count | GameObject.cpp IsHungryBlipPointer; Fish.cpp:1105 |
| Blip enemy health bar scaled to health/max health | Alien.cpp DrawAlien |
| Rufus damage .5 against Ulysees, Itchy damage 1 | OtherTypePet.cpp:1104–1115; FishTypePet.cpp:1941–1949 |
| Tank 3 shell bonus duration 20+6-1=25 seconds | Board.cpp:2788–2804 |
| Blip and Rhubarb hatch names and text | HatchScreen.cpp:369–374,508–517 |

## Implementation

- `EnergyBall` extends the existing projectile interface, preserving the
  previous ordinary missile behavior. Before reflection it pursues its
  fish target; after reflection, repeated shots may alter its direction,
  it can hit enemies for 30 damage, and eventually leaves the aquarium.
  A protected ball can emit a shot hit without changing direction.
- `Ulysees` extends the ground enemy interface, with separate movement,
  windup, reload, two-target launch and native sprite rows.
- `Gumbo` and `Blip` are independently selectable. Gumbo influences
  guppies and draws an additive lantern pass. Blip reveals permitted
  shop slots, draws enemy health bars and hunger markers. The feeding
  counter is scoped to the current simulated level, not native daily
  feeding history. Existing pickup and weapon cooldowns remain intact.
- The source-defined 3-5 random invasion set is connected; the third
  bonus uses the third aquarium background and a 25-second duration.
- The version-1 checkpoint now supports Tank 4-1 and fifteen unlocked
  pets. Rhubarb hatches after 3-5; its in-tank behavior is pending.

## Verification

- 75/75 game tests (10 new); 31/31 framework tests.
- Independent normal-action simulations:
  - 3-4: 25569 updates, 16 reflected balls, 13 reflected hits.
  - 3-5: 42767 updates, 10 reflected balls, 6 reflected hits.
- The resource-backed cumulative test loads all 326 definitions and
  decodes 15 AU files. It starts with the title and a fresh profile and
  uses ordinary mouse actions to complete every implemented level.
  Previous 1-1 through 3-3 outcomes remain unchanged, including the two
  recorded 2-3 retries. The new stages pass on their first attempts.

| Stage | Updates | Result |
|---|---:|---|
| 3-4 | 28366 | 16 reflections, 12 reflected hits, Blip hatch |
| 3-5 | 29251 | 14 reflections, 12 reflected hits, Rhubarb hatch |
| 3-6 | 1035 | 1132 shells; total 2561; Tank 4-1 checkpoint |

The integration test checks original Ulysees, energy ball, Gumbo lantern,
Blip health bar and hunger indicator draw commands, Gekko economy,
pet hatches, bonus and profile reload. Reflection and damage are checked
separately in targeted tests, including the 15-tick initial shield,
direction changes, damage, healing-form immunity, one-time reward and
last-projectile feeding gate.

## Remaining differences

The existing shared movement and collision state machines remain reduced
versions of the C++ originals. Ulysees launch windup and movement, reflected
ball lifetime when the original target disappears, native collision
priority, exact pet motion, shelter interactions, Blip's native daily
feeding history and all special effects still require executable
comparison. The current implementation continues to hold invasion timing
until remaining projectiles clear (a previously documented conservative
port decision). The third bonus result still uses an interim notice.
Native bonus purchases, complete profile/options, mid-level saves,
module music, later modes and pixel/audio validation remain pending.

All automated verification uses CPU simulation and RecordingRenderer;
it is not a live PixiJS or Canvas2D browser GPU/audio test. The earlier
dependency/network/browser restrictions remain unresolved. The cumulative
checklist explicitly reserves a final consolidated validation before
v1.0.0-classic. No individual user playtest is required at intermediate
tags.

Next: Tank 4, breeder and ultravore economy, Bilaterus and combined
invasions, Rhubarb and subsequent pets, then Tank 5/Cyrax. Overhaul remains
a separate future project.

## v0.9.0 follow-up
Tank 4-1 is now playable; the path continues through 4-2 and the Amp hatch. See tank-4-core.md for v0.9.0.
