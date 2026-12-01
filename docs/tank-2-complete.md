# v0.6.0 — Tank 2 completion

Classic-first source-guided preservation port: five regular levels and a
shell bonus in each of the first two aquariums. The next playable feature
milestone is Tank 3-1, currently an explicit pending checkpoint.

## Source references (supplied WinFish ZIP, source/WinFish)

| Feature | Original reference |
|---|---|
| Tank 2-4 Destructor, egg $7500; 2-5 egg $10000 | Board.cpp:3922–3929 |
| Initial 2-5 Gus/Destructor choice; subsequent 1-in-10 switch, else 1-in-20 combined invasion | Board.cpp:3926–3929,1046–1054 |
| Combined type 9 = weak Sylv and Balrog | Board.cpp:5390–5396 |
| Destructor health 150, speed modifier 1.2, y=280 | Alien.cpp:98–107 |
| Initial reload 75; subsequent 150–199; up to three targeted missiles | Alien.cpp:52–54,304–350 |
| Select farthest available distinct fish, no already-targeted fish | Alien.cpp FindObjectToShoot |
| Destructor shot damage = weapon level*2+2, horizontal knockback | Alien.cpp:526–567 |
| Classic missile speed modifier .8, protection 15 ticks | Missle.cpp constructor |
| Target-relative pursuit, animation and collision | Missle.cpp ChaseTarget, UpdateAnimations, CheckCollision |
| One valid click destroys a classic missile after protection | Missle.cpp Shot |
| Clear battle feeding delay only once enemies and missiles are gone | Board.cpp:1532–1596,3107–3117 |
| Rufus floor y=365, speed modifier 2; ground pursuit | OtherTypePet.cpp:51–63,742–756 |
| Rufus damage: Destructor .25, Gus .5, other implemented enemies 2 | OtherTypePet.cpp:1100–1119 |
| Itchy damage .25 vs Gus/Destructor, otherwise 1 | FishTypePet.cpp:1941–1949 |
| Meryl singing cycle 4320, starts 100 ticks before reset | FishTypePet.cpp:73–76,616–629 |
| Guppy coin interval 35 while Meryl active; Oscar unaffected | Fish.cpp:1297–1305; Oscar.cpp:143–152 |
| Tank 2 bonus duration = 15+6-1 = 20 sec | Board.cpp:2765–2804 |
| Meryl and Wadsworth hatches | HatchScreen.cpp:272–278,354–360,483–492 |

## Changes and implementation decisions

- `Destructor.ts`: separate ground opponent and homing missile class.
  Missiles track actual fish references, remain after the enemy dies,
  have a 15-tick shot-protection timer, and kill the target on contact.
  Missiles whose target died are removed; clearing the last missile
  activates the 36-tick food cooldown. Subsequent invasion countdown is
  held until the last outstanding missile is gone.
- `Tank1Model.ts`: support all five Tank 2 levels. The model retains the
  previous public API and source-derived config. The next enemy changes
  according to the original probabilities, including the original
  weak-Sylv/Balrog pair. Earlier aquarium sequences are retained.
- `Tank1Pets.ts`: Rufus ground attack, Meryl singing cycle and ordinary
  guppy production acceleration. Their swimming/ground movement and
  exact animation are still source-guided reduced state machines.
- `Board.ts`: original Destructor and missile atlas, additive crosshair,
  Rufus and Meryl draw commands. Meryl's floating note object is pending.
- `HatchScreen`/`PetsScreen`: Meryl and Wadsworth hatch, selection of the
  newly active Rufus and Meryl. Wadsworth is unlocked but its protection
  logic is not yet implemented (first selectable in Tank 3).
- `BonusRound`: tank-specific 15/20-second timer and aquarium background.
  Same interim results notice as the previous release, not native
  BonusScreen. Rewards and checkpoint advance exactly once.
- Version-1 local progression checkpoint extends through Tank 3-1 with
  ten pets unlocked. Earlier checkpoint schema is preserved.

## Verification

- PopLib 31/31 tests; game 53/53 tests (nine new tests).
- Independent normal-action simulations: 2-4 won at 50992 updates,
  16 enemies defeated, 23 intercepted missiles; 2-5 won at 52329
  updates, 16 enemies defeated, 278 Gus-battle food drops.
- Targeted unit tests separately verify launch/reload, unique targets,
  weapon formula, missile steering/protection/contact, remaining-missile
  gate, combined invasion, pet damage, Meryl interval, second bonus
  and one-time checkpoint advancement.
- Original-resource audit: 326/326 resources, 15 AU conversions.
  Cumulative WidgetManager run begins at the title and finishes Tank 2-6.
  First aquarium results and first three Tank 2 successful runs unchanged.
  Tank 2-3 retains its two game-over/restart retries; both new regular
  levels pass on their first attempt.

| New stage | Updates | Result |
|---|---:|---|
| 2-4 | 45575 | 25 missile interceptions; Meryl hatch |
| 2-5 | 31189 | 24 missile interceptions; Wadsworth hatch |
| 2-6 | 865 | 790 shells; total 1429; Tank 3-1 checkpoint |

Integration test confirms new resource-backed draw commands for Destructor
and missiles, pet selection, both hatches, second bonus, checkpoint reload,
and explicit pending Tank 3-1 behavior. The archive ships no original
game artwork, audio or executables.

## Remaining differences

This release does not assert exact native timing, movement, update ordering
or pixel equivalence. Destructor uses the shared basic motion integration
and reduced launch/animation states; launch timing relative to the native
warp, collision ordering, target eligibility edge cases, smoke/explosion
effects, native audio variations, Meryl note sprite and pet movement need
further comparisons. The next invasion timer is held for residual missiles
as a conservative port behavior; the native Board::AliensInTank only
counts aliens/Bilaterus, so countdown timing with lingering missiles needs
separate parity work. Wadsworth protection, Tank 3, the later modes, native
bonus shop, complete saves, RNG and actual visual/audio verification remain
pending. All automated checks are CPU/recording-renderer checks, not a
successful browser GPU or sound test. Earlier environment constraints
remain unresolved. No intermediate user playtest is required.

Next: Tank 3-1 onward, Wadsworth, Seymour, Shrapnel, Guppycruncher (Grubber),
Beetlemuncher (Gekko), Ulysees energy balls and Psychosquid healing, then
Tank 4 and the finale. Preserve the first two aquariums' cumulative audit.

## v0.7.0 follow-up
Tank 3-1 is now playable and progression reaches Tank 3-4. See tank-3-core.md; earlier limits describe v0.6.0.
