# v0.11.0 — First Adventure completion

This engineering checkpoint connects all twenty regular levels in Tanks
1–4, all three shell bonuses, the special mastermind hatch, and the
first Tank 5-1 final battle, Presto reward and ending interlude. It is
not the complete classic release. PopLib remains independently versioned
at v0.3.1. No original proprietary artwork, audio, executables or
original C++ archives are distributed.

## Source evidence

References are to `source/WinFish/` in the supplied WinFish archive.

| Rule | Original source |
|---|---|
| Tank 5 starts with a 300-tick invasion timer; Stinky through Gash (18 pets), no Angie or initial fish | Board.cpp:2200–2207 |
| Only egg slot in final battle, price 0, original egg counter 3 (one remaining piece) | Board.cpp:4014–4019 |
| Final background ID 6; Cyrax warp and weapon level 10 | Board.cpp:4089–4090,5420–5429 |
| Initial boss HP 5000; reduction of up to 2500 based on qualifying losses | Alien.cpp:83–92 |
| Cyrax has no direct prey chase; normal reinforcements after 300 empty-enemy updates, choose types 4–9, minis every 75 active updates | Alien.cpp:668–705 |
| Mini Sylv at boss x+40,y+40, 80px body, one HP, 30-tick hit protection, 40-tick chase delay, speed divisor .8–1.2 | Board.cpp:561–568; Alien.cpp:70–77 |
| Ordinary target pursuit and missile target set include pets while Cyrax is alive | Alien.cpp:742–866,916–1015 |
| Final-battle laser sequence handles mini aliens, Cyrax, other aliens and missiles; Gus is laser-vulnerable and healing Psychosquid no longer gains shot health | Board.cpp:1495–1559; Alien.cpp:526–557 |
| Reflected ball damages Cyrax for 30; may kill pets on its path | Missle.cpp:621–655 |
| Cyrax health bar always displayed | Alien.cpp:1129–1139 |
| Defeat all pets = loss; increment difficulty counter only if boss damage >1000 | Board.cpp:1127–1137 |
| Boss defeat clears remaining enemy/projectile state, makes victory egg available | Alien.cpp:707–739; Board.cpp:910–913,1163–1165 |
| Record casualties among IDs 0–17; Presto hatch and +5000 shells | Board.cpp:3307–3322,3341–3360 |
| Finished flag and progression to Tank 5-2 | ProfileMgr.cpp:581–600 |
| Final hatch hides Menu and continues to InterludeScreen | HatchScreen.cpp:35–38,580–583,630–640 |
| Angie stayed out to restore fallen pets; ending cast, credits and Back To Main Menu | InterludeScreen.cpp Draw, DrawOverlay, ButtonDepress |

## Implementation decisions

- The final stage uses a dedicated branch of `AdventureModel`, not
  ordinary fish survival or the normal shop. All eighteen source-defined
  pets are instantiated automatically. Angie is unlocked at 4-4 but
  deliberately absent in combat. Stable pet target adapters reuse
  ordinary enemy/projectile classes without modifying the earlier
  aquarium simulation paths. Pet removal clears both the adapter and
  its actual rendered/updated pet instance.
- `Cyrax.ts` separates non-predatory boss motion, reinforcement timers,
  mini-Sylv chase, and the 80-pixel mini hit box. Reinforcement types
  include Gus, Destructor, Ulysees, Psychosquid, Bilaterus, and the
  weak-Sylv/Balrog pair. The ordinary attacks target surviving pets and
  any guppies that Prego produces.
- During the final battle Gus accepts laser shots, healing Psychosquid
  ignores shot damage without restoring health, and reflected energy
  balls can damage Cyrax. No ordinary food purchases are permitted.
  Remaining enemies/projectiles clear when the boss dies; exactly one
  zero-cost egg click completes the level.
- The version-1 profile schema accepts a finished 5-2 checkpoint with
  exactly twenty unlocked pet IDs and optional validated boss loss and
  casualty records. Earlier saves retain their previous shape. The
  first boss reward is applied once and cannot be earned again by
  reloading the completed profile. Qualifying losses are saved for the
  original boss health-reduction formula.
- The Presto hatch uses original art and source text, with the 5000-shell
  reward notice. A rolling interlude uses original bitmap fonts, cast
  art and credits, a source-guided Angie restoration montage and a
  return-to-menu hyperlink. The selector recognizes the finished game;
  Challenge and Bonus Adventure remain pending actual gameplay.

## Independent verification

All 109 game tests and 31 framework tests pass. The 10 new tests cover
initial roster, warning delay, HP formula, reinforcement timing and
types, mini hit protection, Gus/Psychosquid final battle rules, pet
death, all-pet defeat, reflected damage, free egg and one-time reward
with save/reload. Normal-action simulation (seed 2026) defeated Cyrax
after 1961 updates, with 167 boss-shot attempts, 21 mini-shot attempts,
17 surviving pets, and Amp lost. It observed Destructor and
Psychosquid reinforcements. This run ended before any missile
interception was needed; targeted tests cover projectile kills/reflection.

## Remaining fidelity and scope

The existing shared movement/collision states are still approximations.
The boss uses reduced native wander integration rather than exact
random streams and widget ordering. Pet target adapters approximate
Amp's non-square bounds. Some pet attack, collection, hiding, special
effect and death-path behaviors are incomplete; Amp activation and
full native click priority are not supported in the final battle.
The cleanup deliberately clears Bilaterus and all projectiles rather
than reproducing the source's separate object-list cleanup edge cases.
The interlude has condensed restoration motion and a rearranged cast
layout; it is not a frame-identical native credits sequence. Original
bubble animation, music crossfade and native scoring/high-score
storage remain pending.

The first Adventure path is now implemented, but the released
`v1.0.0-classic` milestone is still reserved for the complete classic
feature set and final verification. Presto can hatch and unlock, but
its morph ability, the bonus-pet purchase system, Bonus Adventure,
Time Trial, Challenge, Virtual Tank, native profiles/options/saves,
original music, complete effects and other modes remain to be ported.
Browser dependency/network restrictions persist. The recording
renderer checks draw commands and resource loading, not actual
PixiJS or Canvas2D browser pixels or audible playback. Do not treat
these tests as a completed native-equivalence or manual-playtest claim.

## Full resource-backed Adventure integration result

The original ZIP was decoded into temporary private fixtures. All 326
resource definitions loaded, all 15 AU files converted, and the cumulative
WidgetManager audit passed from title and fresh profile to the end of the
first Adventure. Every previously recorded stage result in the v0.10.0
audit matches exactly, including the two historical 2-3 retries.

The final boss completed on attempt 1: 1962 updates,
167 boss-shot attempts, 21 mini-shot attempts,
15 survivors and casualty IDs [2, 13, 17] (Itchy, Blip,
Gash). Observed reinforcements: Gus, Bilaterus, Psychosquid. This run did not
require projectile interceptions. The test clicked the actual free egg
button, verified Presto art and the 5000-shell reward, reloaded the
finished Tank 5-2 profile with 7561 shells and twenty unlocked
pets, and ran 7735 updates of the ending through its
last scroll position. The ending emitted Angie, Cyrax, Presto and bonus
egg art commands and returned to the selector by ordinary mouse input.
Challenge was no longer blocked by the completion prerequisite, though
its gameplay remains a pending notice.

The raw successful audit is retained at
`verification/v0.11.0-resource-audit.json`. No original resource files
are included. This is CPU and RecordingRenderer integration verification,
not live browser pixel or sound playback verification.

## v0.12.0 follow-up
See postgame.md for the repeat Adventure loop, Presto morphing and sequential bonus shop implementation.
