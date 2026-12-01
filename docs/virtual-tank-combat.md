# v0.16.0 — Virtual Tank encounters, breeding and Presto

This checkpoint extends the persistent Virtual Tank from v0.15.0.
The existing four main mode foundations and the independent PopLib
v0.3.1 framework are retained. It is not the final classic release.

## Source references

References are to `source/WinFish/` in the user-supplied WinFish archive.

| Feature | Source |
|---|---|
| Seven possible virtual invaders | Board.cpp SetAlienExpectVT (4359–4364) |
| Attractor enable gate, warning and 3000-update interval | Board.cpp:901–924,968–1014,1040–1042,1095 |
| Background-specific attractor and spawn coordinates | Board.cpp:3180–3194,4801–4828 |
| Virtual Tank uses weapon level 8 | Board.cpp:4371 |
| Alien health and speeds; temporary virtual encounters expire after 4320 updates | Alien.cpp:75–143,403–418; Bilaterus.cpp:94 |
| Laser damage, Gus food-only damage, healing Psychosquid | Alien.cpp:535–547,935–958 |
| Exclusion of permanent virtual IDs from missile and contact prey | Alien.cpp:742–766,975–997; BilaterusHead.cpp:461,572 |
| Reflected Ulysees energy damage | Missle.cpp:595 |
| Adult breeder permanent child, one birth per breeder and free slot requirement | Breeder.cpp:1050–1080 |
| Breeder birth threshold, growth and temporary-food fallback | Breeder.cpp:21–45,579–599,860–898 |
| Inheritance of name, price and properties | GameObject.cpp:1100–1116 |
| Junior-specific resale and shell tiers | Fish.cpp:634–653,1297–1342 |
| Virtual pets, Presto morphing and Meryl/Prego intervals | FishTypePet.cpp:40–125,452–466,513–535,616–629; OtherTypePet.cpp:343 |

## Implementation

`VirtualCombat.ts` implements a small serializable state machine separated
from the Adventure economy. It selects from the original seven enemy types,
uses the level-eight laser damage (24 ordinary, 18 mechanical/Bilaterus),
275-update warning and 3000-update interval, and ends an encounter after
4320 active updates if not defeated. The Attractor purchase now starts the
countdown. Disabling the device prevents new encounters; a currently active
invader continues until defeated or timed out. The board renders native
attractor, warning, alien and projectile art. Defeat generates one
five-shell pickup. A timeout is not a victory reward.

Gus ignores laser clicks and takes food damage; Psychosquid has alternating
healing and attacking phases; Bilaterus has two sequential 100-HP heads.
Mechanical opponents launch projectiles only when temporary prey is present.
Missiles can be intercepted; energy balls can be reflected into aliens.
The prey list is constructed solely from temporary food objects. Permanent
fish are not in this list or the projectile target path. There is no
Adventure death, game-over, or ordinary cash modification in this mode.
Source-guided movement, projectile steering, and sequential head art are
reduced implementations, not a claim of frame-identical native AI.

Breeders now use an independent birth counter. When mature and a slot is
free, a breeder can create one permanent junior for no additional cost.
Its name has the JR. suffix, price basis is inherited from the parent,
and it has its own identity, diet and growth state. The persisted birth
flag prevents repeat permanent births after a junior is sold. Full tanks
can retry after capacity is freed. Junior guppies produce the distinct
2/5/10/20 shell tiers and use half the inherited price multiplied by the
growth-stage factor 1/2/3/5 for resale. Ordinary purchased guppies retain
the preceding release's normal tiers. The model inherits the implemented
diet and price, not native biographies or unimplemented special traits.
Mature breeders can also supply temporary guppy food when needed.

Virtual Tank Presto can now be right-clicked in any current form. The
existing original-style pet dialog pauses active updates while open and
accepts only unlocked forms. It persists its own form and timer separately
from any independently selected pet of the same species. Pet support
also adds the virtual Meryl song period, temporary Prego prey, simplified
Nimbus and Rhubarb assistance, Blip enemy health indicator, and bounded
damage support from Itchy, Rufus, Gash and Stanley. This is incremental
virtual-specific behavior, not a complete port of every native pet.

## Persistence and compatibility

The optional fields on individual fish represent junior ownership and
breeder counters. The aquarium gains a validated combat payload with
countdown, selected next enemy, active enemy health/form/position/timers,
projectile states, encounter counts and the Presto form. The v1 outer
checkpoint and backup format remain backward-compatible; a v0.15
aquarium missing the new fields receives an idle combat state and
unmorphed Presto. Import reconstructs only known fields and rejects
invalid enemy names, ranges and morph ownership before writes. Export
includes the active encounter and shows the win count in its preview.
Neither native binary saves nor unfinished Adventure boards are
introduced here.

A midnight store edge case found during widget testing was fixed:
refresh daily inventory before checking the old sold-out flag on click.

## Verification

The ten added tests cover the actual daily upgrade order, paused
countdown, all seven encounter types, Gus immunity, Psychosquid healing,
two-head defeat, projectile prey exclusion, missile interception,
energy reflection, encounter expiry, ordinary care-based breeder
maturation and birth, capacity and lifetime birth limits, junior
economy, Presto duplicate-form timer independence, old checkpoint
migration and active combat backup round-trip. Some isolated tests
explicitly set enemy kind or fish state to exercise edge conditions.
The full seven-kind model encounter test chooses each next enemy in a
controlled fixture, then advances the normal countdown and uses
ordinary shooting or food actions; it does not force the result.

A separate resource-backed funded test profile with 100000 shells
buys Bubbulator and Alien Attractor through the real store controls
across an injected day boundary, chooses pets, right-clicks Presto and
selects Vert, observes an actual countdown and Destructor missile
launch, backs up the live fight, defeats the alien via mouse clicks
and collects its reward. The fixture's starting funds are deliberately
not credited to the cumulative player's earned balance.

## Remaining fidelity and scope

Still pending: exact native encounter movement and missile target
identity/steering, independent Bilaterus head movement and damage
timing, authentic effect and hit animation, complete VT pet behaviors
(including detailed Walter, Amp, Brinkley and Cookie), rare fish and
special attributes, biographies, native color-mask compositing and
fish visibility/storage management. The Web fullscreen observation
mode, actual SFX/music, profile/options, other modes' in-progress
save/resume, full repeat Adventure and native-equivalence acceptance
remain tasks before v1.0.0-classic.

No original game assets, decoded fixtures, original story text or
personal backup are bundled. The cumulative CPU/RecordingRenderer
audit and DOM test doubles do not establish actual browser GPU,
file-picker or audible playback behavior.

## Final cumulative verification

Framework 31/31; game 176/176 (ten new tests). All 326 source resource
definitions loaded and all 15 AU files decoded. Every previous
Adventure, Time Trial, Challenge and Virtual Tank economic/behavioral
result matches v0.15.0. The sole changed prior result field is the
virtual backup byte count (3025 to 3130),
because combat and Presto state are now included.

The separate funded resource-widget fixture defeated destructor
with 9 direct laser actions, observed both warning and missile
art, collected 5 shells and retained both permanent fish.
The mid-encounter backup round-trip and Presto form persistence passed.
The full audit exited zero; machine-readable evidence is retained in
`verification/v0.16.0-resource-audit.json`.

## v0.17.0 follow-up
Special and named fish, source color mask layers, and portable special-fish state are implemented. See [Special fish](virtual-tank-special-fish.md) for exact scope and the Cookie diet migration.
