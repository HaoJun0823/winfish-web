# v0.10.0 — Tank 4 completion and the Cyrax checkpoint

Classic-first partial port. All twenty regular levels in aquariums 1–4
and the first three shell bonus stages now have a connected core
gameplay path. The special reveal after 4-5 advances to Tank 5-1.
The boss fight and victory ending are still explicitly pending.
There are nineteen unlocked ordinary pets at this checkpoint. Presto
must not be unlocked until the actual final boss victory.

## Original source references

References point to `source/WinFish/` in the supplied WinFish archive.

| Feature | Original reference |
|---|---|
| 4-3/4-4/4-5 egg prices $50000/$75000/$99999, initial enemies Gus/Bilaterus/Bilaterus | Board.cpp:4000–4011 |
| 4-3 subsequent Gus or combination 10; 4-4 Bilaterus or combination 11; 4-5 combination 10/11/Bilaterus with probabilities 2/5, 2/5, 1/5 | Board.cpp:1067–1086 |
| Combined type 10 = Psychosquid + Balrog; type 11 = Destructor + Ulysees | Board.cpp:5397–5406 |
| Amp width 160, charge threshold 3000, initial counter 300, speed .5 | FishTypePet.cpp:110–119 |
| Pet production timers run outside invasion; Amp ready sound and input activation | FishTypePet.cpp:340–342,635–644 |
| Amp requires three clicks; converts eligible guppies to rising diamonds; diamond count capped at max(20,trunc((n-5)/2)+20); fallback guppy if no livestock; threshold grows by 200, counter resets -20 | FishTypePet.cpp:1703–1776 |
| Amp atlas 160×60 and charge overlay | FishTypePet.cpp:2132–2169 |
| Gash initial counter -1550, threshold 1570; hunts guppies or active enemies | FishTypePet.cpp:121–126,631–634,711–718,896–923,1088–1134 |
| Gash attacks at 20px distance, damage 3 to ordinary enemies/Bilaterus active head, .5 to Destructor/Gus, excludes healing Psychosquid | FishTypePet.cpp:1276–1351,1951–1959 |
| Angie seeks recent corpses with remaining lifetime >95; contact starts 10-tick resurrection | FishTypePet.cpp:676–680,937–971,1164–1180,1353–1376 |
| Corpses begin with lifetime 125; fade and floor behavior; resurrect matching fish species | DeadFish.cpp constructor, Update, Draw; Board.cpp RessurectFish and species-specific functions |
| Amp's fish death creates a recoverable corpse | Fish.cpp:1477–1484 |
| 4-5 increments to Tank 5-1, with hatch ID 999 rather than new pet; Presto and 5000 shells awarded on final victory | ProfileMgr.cpp:581–600; Board.cpp:3341–3360 |
| Gash/Angie hatch text and Evil Alien Mastermind | HatchScreen.cpp:301–306,382–385,402–403,528–536,562–596,600–611 |

## Implementation

- `Amp`, `Gash` and `Angie` are independently selectable with original
  resource identifiers, charge/halo overlays, and pet picker/hatch
  descriptions. Amp acts through ordinary player clicks, not an
  automatic periodic conversion.
- Amp converts ordinary guppies, leaves breeder/Oscar/Ultra intact,
  produces rising diamonds under the original cap and increases the next
  charge threshold. The tests verify the emergency replacement guppy.
- Gash uses the active head for Bilaterus, ignores the healing form of
  Psychosquid and can occasionally consume ordinary guppies between
  attacks. Angie uses typed corpse records and restores species and size
  through fresh construction after its resurrection timer. The existing
  no-live-fish game-over rule is retained.
- All three later Tank 4 levels use the original initial enemy and
  source-specific subsequent invasion choices; the two paired invasion
  types create separate simultaneous enemies and support the existing
  missile and reflection gates.
- The 4-5 checkpoint advances directly to 5-1 and a special hatch
  screen displays the mastermind with original `IMAGE_BOSS` art.
  `completeLevel` returns the sentinel 999 without adding a pet.
  No fourth shell bonus or early Presto reward is invented.
- Version-1 checkpoint compatibility is preserved for prior releases;
  the 5-1 checkpoint validates exactly nineteen pets and unfinished game.

## Verification

- PopLib 31/31; game 99/99 (11 new).
- Independent ordinary-action test results:

| Stage | Updates | Notable observations |
|---|---:|---|
| 4-3 | 46761 | Amp discharged once, 86 treasures, 134 Gus food drops |
| 4-4 | 28422 | 315 observed Gash damage ticks, 6 reflected balls |
| 4-5 | 33992 | 11 resurrection events, all three subsequent invasion types observed |

An initial 4-3 test player exhausted its livestock after using Amp
twice. The successful test strategy establishes breeder reserves and
the advanced economy before a single deliberate discharge. No production
game rules were modified to make the player win.

The full original-resource audit loaded all 326 resource definitions,
decoded all 15 AU files, and used the normal WidgetManager mouse path
from a fresh profile through 4-5. All earlier stage outcomes remained
unchanged, including the two recorded game-over retries in 2-3.
The new stages succeeded on their first attempts:

| Stage | Updates | Outcome |
|---|---:|---|
| 4-3 | 51152 | One Amp discharge, 80 treasures, 139 Gus food drops, Gash hatch |
| 4-4 | 31976 | 280 Gash damage ticks, 81 treasures, paired ground enemies, Angie hatch |
| 4-5 | 36165 | 8 resurrections, 110 treasures, mastermind reveal and Tank 5-1 checkpoint |

The initial wrapper invocation exceeded the 45-second subprocess budget.
The same original ZIP was decoded into a local temporary fixture and
the full Node audit subsequently ran to exit code zero. Its complete
machine-readable output is retained in `verification/v0.10.0-resource-audit.json`.
The audit itself makes no direct balance/growth adjustments; targeted
unit tests may set state to isolate behavior. The wrapper has no internal
45-second timeout when run by a developer on their own computer.

## Remaining differences

The pets use the existing reduced motion integration. Amp click overlap
priority, exact electricity effect, native animation and bonus-pet
interactions are incomplete. Gash's native movement and prey ordering
need comparison. Angie's corpse lifetime and drift approximate native
behavior; not every native death path or visual effect is implemented,
and corpse motion is not a byte-for-byte translation. The 4-5 mastermind
hatch uses a simplified fixed-position reveal rather than the full
native rising animation. Bilaterus's reduced body and collision behavior
from v0.9.0 remain unchanged. All original art/audio/executable assets
stay outside the distributed repository.

Tests establish core rules and drawing commands, not pixel-perfect
rendering, native random sequence parity or actual sound playback.
Previous npm/network and browser validation constraints remain unresolved.
The final boss, Presto, bonus pets/shop, original profile/settings,
mid-level saves, actual module music, Time Trial, Challenge and Virtual
Tank remain pending. No intermediate user playtest is required.

Next: Tank 5-1 with Cyrax and the nineteen-pet final battle, its
reinforcement and projectile rules, survival/defeat handling, the native
victory egg, Presto and ending/finished-game progression. The eventual
v1.0.0-classic tag remains reserved for consolidated validation of all
classic modes; Overhaul is a separate future project.

## v0.11.0 follow-up
Tank 5-1 has now been implemented. See adventure-complete.md for the new scope.
