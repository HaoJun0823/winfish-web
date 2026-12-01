# v0.17.0 — Special fish, named fish and original color layers

This checkpoint extends Virtual Tank with the native special-fish
categories, named identity, original color-mask layers and the
associated persistent state. It retains the independent PopLib
v0.3.1 repository and the classic-first port strategy.

## Source references

All references are in `source/WinFish/` of the supplied WinFish archive.

| Feature | Original source |
|---|---|
| Eight-slot daily shop, special slots 5/6 and item slot 2 | StoreScreen.cpp:402–514 |
| Weighted special species and attribute restrictions | StoreScreen.cpp:539–653 |
| Native 100-day attribute schedule, including named-offer days | StoreScreen.cpp:655–689 |
| Named fish candidate exclusion and fixed identities | StoreScreen.cpp:724–809 |
| Invisible/voracious/speedy/singing/backward and exotic diets | StoreScreen.cpp:811–994 |
| Special price categories 25000/30000/40000/50000 | GameObject.cpp:900–1012 |
| Cookie's food ID 6 maps to ordinary pellets | GameObject.cpp:353–380 |
| Cookie provides a missing special food at >540 updates | Gekko.cpp:93–126 |
| Santa and 1SingingFish purchase-name hooks | WinFishApp.cpp:1711–1734,1764–1789 |
| Rocky prevents growth; Rocky/Santa treasure production | Fish.cpp:679–692,1304–1342 |
| Kilgore hungry singing gate and feeding stops song | Ultra.cpp:47–69,118–141 |
| Invisibility reveal/fade and song counters | GameObject.cpp:212–236,285–301,463–483,650–705 |
| Speedy motion, backward mirror and nearby-food scream | Fish.cpp:522–574,1202–1233 |
| Native color tables, base/additive guppy masks, hue offsets | Fish.cpp:1–65,869–885,1060–1092,1412–1462,1563–1577 |
| Carnivore base and three additive mask layers | Oscar.cpp DrawFish |
| Breeder offspring inherits traits and diet | GameObject.cpp:1100–1116 |

## Special offers and named identities

The daily special slot uses the source attribute schedule (the modulo
100 table). Trait categories carry the source fixed price. Species and
diet eligibility are checked against the source restrictions. Named
days offer Rocky, Ludwig, Johnny V. or Kilgore if not already owned.
Cookie appears in slot 2 after the three device/food upgrades, unless
Cookie's stable identity is already owned. A common guppy named Santa
on purchase gets the source singing and colored-fish properties and
growth threshold 1 at the common purchase price. Only one Santa may
exist in the owned aquarium. The 1SingingFish purchase-name hook adds
singing without changing the paid price.

The Web implementation retains its existing deterministic profile/day
seed and independent attribute random stream. It is not a byte-for-byte
native MTRand/shop generator: fallback species/trait selection and
multi-trait distributions are simplified. Johnny V. uses a deterministic
initial rainbow palette rather than native random initial colors.

`specialId` is independent from the editable display name. The model
rejects repeated named purchases even after a player renames the fish.
The user can rename a named fish; the original named identity and
behavior remain. The Santa hook applies only on purchase, not an
ordinary rename. Unique named fish cost 50000 shells except the
purchase-name Santa transformation (ordinary 25-shell purchase).

Rocky consumes temporary Ultra food, retains its initial size, and
produces a twenty-shell treasure. Cookie eats ordinary pellets and
automatically provides one needed temporary special food when its
timer exceeds 540; it does not generate the normal Gekko pearl.
Cookie excludes guppy food when Prego is present. Johnny V. eats pizza
and has rainbow coloration. Ludwig sings; Kilgore uses the hungry
singing gate near 290 hunger rather than the ordinary after-meal
trigger. Santa grows rapidly and makes treasure when large. Named
fish share the existing reduced motion and feeding model.

Invisible fish reveal while feeding, producing or singing, with an
80-update fade state. The native background distortion image effect
is not reproduced yet. Speedy movement, backwards sprite orientation,
near-food voracious scream with cooldown, and a bounded singing
sequence are modeled. Singing freezes hunger while the song is active.
The current song is a short sequence of existing tone samples and a
text cue, not the original full song library, Beethoven/Christmas
melodies or precise Kilgore song sequence. The final song completion
test verifies Kilgore does not restart forever at the same hunger
threshold. Breeder-born juniors inherit the implemented traits and
diet, not the named identity.

## Native color masks

Instead of multiplying the entire fish sprite by one tint, colored
guppies use SIMSWIM1 as the base, then SIMSWIM2 and SIMSWIM3 with
additive blending. Carnivores use the original SIMCARNIVORE atlas
rows 3 (base), 1, 0 and 2 (colored masks). The underlying draw
commands are existing PopLib Graphics calls and work with the current
PixiJS and Canvas reference renderers. Original numeric color tables
are derived from the supplied Fish.cpp, including its green-as-blue
Oscar lookup. The rainbow palette advances the hue with the source
60 and 120 offsets, using a standard HSL conversion. Hungry fish use
the normal hungry art. Exact native HSL rounding, turn/eat mask
animations, invisibility distortion and GPU pixel matching remain
unverified. The user supplies all original image files locally; they
are not redistributed in the repository.

## Save compatibility

The outer v1 profile/backup format is unchanged. Optional special ID,
trait array, exotic diet, palette and visibility/speed/song/meal/scream
counters extend fish entries; special daily offers include the same
stable metadata and source price. The validator checks identity,
species, price for named purchases, expected named traits and
palettes, legal enum values, palette bounds, counters and uniqueness
before writing restored data. Old ordinary fish and offers remain
valid. Older colored fish lacking a full palette receive a rendering
fallback rather than a forced ownership change.

v0.16 incorrectly represented Cookie as a chicken-eating Gekko. The
migration recognizes a legacy 50000-shell Gekko with the old chicken
diet and records Cookie's stable ID and pellet diet, including renamed
legacy Cookie. If an old aquarium already contains multiple such fish,
one receives the unique identity; additional old purchases remain
owned ordinary Gekko entries. Legacy Cookie offers migrate to the new
canonical definition. The JSON backup includes the new fields and
the earlier combat, offspring, food, shell, position and pet state.

## Verification

Fourteen new tests cover source price categories and eligibility,
366 generated daily stocks, five named store offers, stable identity
through renaming, Santa and 1SingingFish hooks, Rocky, Cookie,
named candidate exclusion, fade/speed/song timers, inherited traits,
validated backup restore, old Cookie migration, native palette tables,
rainbow phase, and the Kilgore hunger/song ending boundary. Some
isolated rule tests set a species offer or timer to exercise the
specific path, rather than claiming an ordinary live-game sequence.

An additional real-resource widget fixture begins with a separate
explicitly funded 400000-shell profile. It purchases Santa via the
naming dialog, a colorful Oscar, all three upgrades, Cookie, Rocky
and Ludwig from the real deterministic daily shop; crosses calendar
days through the injected test clock; checks mask draw order and
source rectangle bounds; grows Santa through ordinary feeding;
observes Cookie's automatic food supply; renames Rocky through the
fish-management widget; and imports the resulting checkpoint into
separate storage. The test profile's funded balance is never added
to the cumulative Adventure/Time Trial/Challenge player's wallet.

## Remaining

Virtual Tank still needs the rest of its source-specific pet behaviors,
biographies, hide/show inventory, exact native motion, color/turn/eat
animation, full original song data playback, and a browser observation
mode. Actual browser GPU rendering, audible SFX/music, complete native
settings/profile management, live snapshots of nonvirtual modes,
repeat Adventure coverage and native-equivalence acceptance are
still required before the classic release. The CPU resource audit and
DOM/model tests do not certify an actual browser framebuffer or sound.

## Final cumulative verification

Framework: 31/31. Game: 190/190 (14 added). The complete cumulative
resource audit exited zero with all 326 definitions loaded and 15 AU
files decoded. All prior economic, progress and input scenario results
match v0.16.0. The only previous evidence field that changed is the
Virtual Tank backup size (3130 to 3247 bytes),
which now includes special offers and palettes.

The funded rare-fish fixture spent 241025 shells and ended with
158975. It purchased five fish and three upgrades. Santa grew to
size 2 using 2 ordinary pellet drops;
Cookie supplied temporary special food. The source mask order and
rectangle bounds passed. Rocky's renamed identity and all five fish
were retained after backup import and re-export; a malformed palette
was rejected without modifying the restored data. The separate
funded scenario is not evidence of organically earning 400000 shells.
See `verification/v0.17.0-resource-audit.json`.

The release contains no original art, audio, story pack, personal
backup or extracted fixture files. Actual browser/GPU and audible
verification remain outstanding.

## v0.18.0 follow-up
Fish visibility, original local biography catalog import, expanded pet interactions and a non-mutating browser observation preview are implemented. See [management and observation](virtual-tank-management.md) for limitations.
