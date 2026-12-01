# v0.15.0 — Persistent Virtual Tank core

This release introduces the fourth main game mode's aquarium ownership,
care, daily store and management loop. It is an engineering checkpoint,
not the complete Virtual Tank or v1.0.0-classic. The framework remains
v0.3.1. All original art and audio are loaded only from the player's
original local resource directory.

## Source reference

Paths refer to `source/WinFish/` in the supplied WinFish source archive.

| Rule | Original source |
|---|---|
| Virtual Tank is available without completing Adventure | GameSelector.cpp:389 |
| Purchased virtual fish are permanent; care and special food | VirtualDialog.cpp Draw; GameObject.cpp:324–350,514–534; Board.cpp:472–502 |
| Eight daily shop positions and common/colorful/special/item slots | StoreScreen.cpp:35–68,399–513 |
| Base common and special species costs; colorful/rainbow prices | GameObject.cpp:944–1013 |
| Daily stock seeded from profile/day; purchased flags reset on day change | StoreScreen.cpp:399–424; ProfileMgr.cpp:331–336 |
| Capacity 10, or 20 with Bubbulator | Board.cpp:3196–3213 |
| Upgrades in order: Bubbulator 20000, Alien Attractor 50000, food 20000; then special fish | StoreScreen.cpp:463–488 |
| Backdrops cost 15000; background 6 is rarer | StoreScreen.cpp:490–513 |
| A purchased fish may be refunded at full price on the purchase day; later resale generally half | GameObject.cpp:97–110; SimFishScreen.cpp:1078–1085,1318–1343 |
| Ball and Sylvester fish size-related resale multipliers | BallFish.cpp GetShellPrice; SylvesterFish.cpp GetShellPrice |
| Background resale 10000, cannot sell the last backdrop | SimSetupScreen.cpp:274–302 |
| Daily feeding counted at most three times; third feed increases mood to max 6; missed days reduce mood | GameObject.cpp:485–534 |
| Guppy growth threshold 12–20; native VT upgraded food adds 2 growth; crowned threshold 8 times base | Fish.cpp:679–692,723–814,1526–1529 |
| VT coin interval 4320–4519, mood reduces by 540 per point; hungry fish do not produce | GameObject.cpp:243–270,1093–1098 |
| Ordinary purchased guppy small/no coins, medium/silver, large/gold, crowned/diamond. Breeder-born mVirtualFish uses different high-value tiers | Fish.cpp:1297–1342; Breeder.cpp:1050–1078 |
| Virtual shell values 1/2/3/5/10/20; credit persistent shell balance | Coin.cpp:698–768; Board.cpp:2925–2934 |
| Special feeding counts required diet and temporary food | Board.cpp:3365–3391; species CountRequiredFood methods |
| Seven-pet cap upgrade and original six menu slots | PetsScreen.cpp; Board.cpp:4261–4327,4366–4424 |

## Implemented

- A separate `VirtualTankModel` owns the permanent aquarium. It does not
  invoke Adventure's fish death, loan, egg-victory or dollar economy
  branches. An unfed fish remains owned; hunger stops production.
- The original eight shop positions offer common fish, colorful/rainbow
  guppies and carnivores, source-weighted special species, the item
  progression and a backdrop. The generated inventory and sold flags
  are stored. A local-day change generates new offers. A backward
  clock change does not refresh sold stock. Transactions check the
  current offer, available capacity, wallet and purchase flag before
  debit. A pending naming/confirmation dialog cannot purchase a
  different next-day offer. Store randomness is deterministic for
  this Web port, not an exact reproduction of native MTRand.
- Ten fish species have a shared swimming/feeding model and source
  art. Pellet-fed guppy growth and daily care, changing Ball/Sylvester
  diets, free temporary special food, shell collection and mood-adjusted
  intervals are modeled. Purchased carnivores consume temporary
  feeding items, not permanent owned fish. Ordinary small guppies
  cannot generate shells until they grow. The test clock can cross
  days without granting unattended shells.
- The 640x480 board uses original aquarium, menu, pet, fish, food,
  shell and decoration assets. Store uses original Fish Emporium
  artwork and eight slots. Fish management includes selection, name,
  diet, size, daily feeds, mood, purchase price and resale, with
  rename and confirmed sale. Tank options cycle owned backgrounds,
  sell the active background, toggle names and the owned attractor
  visual state. The existing pet picker preserves selected pets and
  respects the purchased 3/4/7 cap.
- A browser HTML dialog requests names, using the classic Latin
  bitmap-font character range. Cancellation is non-mutating. All
  purchases, sales, settings, growth/care, collection and daily
  refreshes write the profile checkpoint. The simulation also
  saves every 180 active updates and on leaving the tank. Management
  screens do not advance the aquarium.
- `ClassicProfile.virtualTank` is an optional, versioned payload.
  It includes fish IDs, names, species, price, color/tint, diet,
  purchase timestamps, mood, feeding and growth, hunger, position,
  velocity, animation and production counters; selected pet IDs
  and timers; background IDs and flags; day, stock and sold flags;
  active transient food and uncollected shells. It is validated
  and reconstructed on load, including ownership, capacity,
  bounds, unique IDs, legal prices, timers and array limits.
  Existing v1 checkpoints and backup files without Virtual Tank
  data remain valid. Import uses the same validation and rollback
  as the earlier backup codec. Export flushes the live virtual
  checkpoint before reading it. Import stops the previous session
  without flushing that previous session over the restored save.

## Explicitly incomplete

This is the ownership/store/care foundation, not full native Virtual
Tank equivalence. Alien Attractor purchase and visual toggle are
implemented, but its combat is **not** connected yet. The purchase
confirmation and options screen explicitly say so. All 24 pets can
be selected according to ownership, but only a subset of their
virtual behavior is currently wired (Niko, Vert, Shrapnel, Stinky,
Clyde, Zorf and Seymour); their movement and collection cadence
are approximations. Native pet morphing within Virtual Tank,
permanent breeder offspring and its special economy, collectible
larva, exact species-specific motion/growth/reward behavior, rare
named fish (except a limited Cookie offer), special abilities,
true native color-mask processing, biographies and fish hide/show
storage, exact native daily inventory seed, shell pickup animation,
native attractor encounters, and screensaver setup remain pending.
The reduced common simulation does not silently claim those
features are complete.

No OS screensaver executable is distributed. A browser display
mode can be added later without replacing the classic game view.
Offline day rollover changes daily care/stock only; it does not
simulate unattended feeding, production or grant passive currency.
Browser storage writes can fail (e.g. quota); previous backup UI
still offers portable user-controlled JSON, not an atomic database.

## Verification

The new unit tests cover common shop prices, deterministic daily
stock and backwards clock protection, purchase/naming, insufficient
funds and capacity, full/half resale, upgrades and backgrounds, daily
care and permanent fish survival, safe special feeding, source
guppy shell cadence, pet cap and backup validation. An ordinary
feeding/collection simulation crosses eight injected local calendar
days using actual feeding actions, with no balance or growth
injection. A DOM-handler test verifies name submission/cancel.
Tests use a controllable clock for repeatability, not wall-clock
waiting. The existing 152 game tests are retained.

The cumulative resource audit adds the actual widget path from the
previous completed Challenge profile to the virtual aquarium:
store, named purchases, sold-out handling, cancel/confirm Bubbulator,
three selected pets, visible food and shells, normal feeding and
collection, fish rename and confirmed resale, name toggle, return
to selector, next-day refresh, and backup round trip into separate
storage. It uses original resource fixtures from the user's local
archive. Final results are recorded separately below after the run
completes. No original assets, personal backups or decoded fixtures
are included in the release.

## Final cumulative verification

Framework 31/31; game 166/166 (14 new tests). All 326 original resource
definitions loaded and all 15 AU files decoded. All prior v0.14.0
recorded results match exactly. The actual cumulative player enters
Virtual Tank with 28197 shells. Through widget input,
the player buys a 25-shell guppy and 100-shell carnivore, cancels and
then confirms the 20000-shell Bubbulator, selects Niko/Zorf/Vert,
and completes 6504 virtual updates with 17 manual
pellet drops and 8 special-food requests. Manual shell
collection earns 70 shells. The player renames the guppy
Goldie, sells the carnivore for its same-day 100-shell refund, and
ends with 8242 shells, one fish and 20-fish capacity.
The name toggle, daily reset, sold-stock refresh and selected pets
persist when returning to the selector and re-entering the aquarium.

The 3025-byte compact checkpoint backup is restored into
separate storage and re-exported identically; an invalid fish ID is
rejected without modifying the restored data. The full audit is
retained at `verification/v0.15.0-resource-audit.json`.

During development, the initial widget test fed directly at a fish's
center, so food was consumed before a drawing command was emitted.
The input strategy was corrected to drop food slightly ahead of the
fish. The final run also corrects the guppy reward distinction found
during source review: ordinary purchased small guppies earn no
shells, unlike breeder-born special guppies. The superseded audit
was stopped and the corrected full run passed. These results are
model and RecordingRenderer input verification, not actual browser
GPU, file-picker, audible playback or native frame-equivalence tests.

## v0.16.0 follow-up
The earlier missing Attractor combat, permanent breeder offspring and Presto morph are now implemented in a reduced source-guided form. See [Virtual Tank combat and breeding](virtual-tank-combat.md) for exact scope, migration and remaining differences.
