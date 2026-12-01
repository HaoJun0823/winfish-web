# v0.18.0 — Fish management, pet interactions and observation

This is an incremental classic-first release. It builds on the prior
Virtual Tank source-guided simulation without changing PopLib v0.3.1.
The four major modes and prior adventure progression remain intact.

## Source anchors

All paths below refer to `source/WinFish/` in the supplied source ZIP.

| Behavior | Source |
|---|---|
| Fish details, purchase/birth date, hometown, mental state and notes | SimFishScreen.cpp:987–1086 |
| Individual hide/show and hide/show all controls | SimFishScreen.cpp:1146–1175,1283–1309 |
| Source visibility operation and linked breeder offspring | Board.cpp:5180–5206 |
| Selling mother preserves junior | SimFishScreen.cpp:1318–1343 |
| Random hometown (1–374), three unique likes (0–330) and happiest variant | GameObject.cpp:1042–1076 |
| Inherited breeder biography/diet/traits | GameObject.cpp:1100–1116 |
| Named hometowns, special interests and notes | SimFishScreen.cpp:1197–1262 and source arrays |
| Seven happiness categories | WinFishCommon.cpp:245–275 |
| Amp charge starts at 300, threshold 3000; three-click discharge; temporary guppy protection; 20+ cap | FishTypePet.cpp:110–120,635–644,1703–1775 |
| Walter punch input, attack duration and VT unlimited punches | FishTypePet.cpp:1779–1813; BoxingGlove.cpp:1–135 |
| Brinkley food pursuit, rest 108 and shell reward tiers | FishTypePet.cpp:702–709,1420–1449 |
| Nostradamus food and manual pickup | Board.cpp:4941–4947,3090–3105; Food.cpp:82–99,173–225 |
| Snot consumption does not count as care and reduces hunger to at most 30 | Fish.cpp:668–705,1579–1592 |
| Zorf assistance with Brinkley every fourth check | FishTypePet.cpp:567–614 |
| Shrapnel reward, only temporary-fish collision, bomb and sparks | Coin.cpp:177–229,525–531,749–754 |
| Gash only consumes temporary guppies in VT | FishTypePet.cpp:1088–1107,1325–1347 |
| Angie corpse eligibility and revival; Wadsworth and Gumbo behaviors | FishTypePet.cpp:674–744,1136–1170,1350–1376 |
| Stanley projectile prioritization | FishTypePet.cpp:646–670,1857–1930 |
| Nimbus cannot bounce a bomb or a previously bounced shell | FishTypePet.cpp:1378–1418 |
| Observation backdrop change every 10800 updates | Board.cpp:622–639 |
| Native observation letterbox, optional counter and dimming | Board.cpp:5573–5643 |

## Management and biography

The fish-management panel now offers individual Hide/Show, Hide All /
Show All, and Biography / Fish Details. Hidden owned fish remain in
the inventory and count toward capacity and named-fish uniqueness.
They do not move, feed, produce shells or breed while hidden. Daily
calendar bookkeeping still applies to owned inventory. Hidden fish can
be sold and renamed. Newly born juniors have a validated parent ID;
hiding/showing a linked mother also hides/shows her junior. Selling
the mother preserves the junior and removes the relationship. Older
juniors without a parent ID are retained; the port does not infer an
unverifiable mother from a mutable name.

New fish carry a stable biography seed (town index, three distinct
interest indexes, happiest mood variant). The separate deterministic
seed stream does not change the game RNG. Older fish without these
fields derive the same fallback on demand from their ID, purchase
timestamp and species. Juniors inherit the mother's biography seed;
this Web model keeps its own actual birth timestamp. Named fish have
their source hometown and short paraphrased notes. Mental-state labels
follow the seven source categories.

The optional original hometown/interest catalog is extracted locally:

    python3 tools/extract_fish_bios.py "/path/to/WinFish-master.zip" fish-bios.json

Select the resulting file in Save data & local story text. It is
validated as exactly 375 hometowns and 331 interests, with bounded
printable text. It is kept in the current browser session, not uploaded
or redistributed, and can be re-imported when needed. Reopen the fish
screen after importing. Without it, ordinary fish show "Not loaded"
for hometown and a prompt for the local catalog; the seed, mood,
dates and supported trait notes remain available. The full original
catalog is not in the Git archive. The user owns the local source/data.

## Virtual pet interaction checkpoint

`VirtualPetState.ts` stores bounded per-slot interaction counters and
positions. A Presto morph uses its own state slot and resets its
interaction state when switching form. Added behavior includes:

- Amp initial charge 300, threshold 3000, three input clicks, 20-tick
  discharge cooldown, charge overlay and five-shell pickups per
  temporary guppy. The permanent inventory is not traversed as prey.
- Walter clicks trigger a 40-update punch sequence, with a bounded
  nearby hit area, fish production timer advance, knockback, song stop,
  per-fish cooldown and source art. Eligible nearby producer pets also
  receive timer advance. No permanent fish is removed. This does not
  reproduce the full native glove collider or each species' hit animation.
- Brinkley seeks temporary food, rests 108 updates after eating and
  gives the source 3/5/10/20-shell reward tiers at multiples of 3/15/45/135.
  Zorf can provide additional pellets on every fourth otherwise
  unneeded check when Brinkley is selected.
- Nostradamus creates clickable snot using original food row 4. Manual
  pickup credits one shell; a hungry ordinary guppy eating it gets the
  reduced hunger effect without a care/growth meal.
- Shrapnel creates a real bomb pickup, with native MISCITEMS and SPARKS
  art, which auto-collecting pets cannot take. It can remove temporary
  prey on collision after 30 updates, or be manually collected for five
  shells. Permanent fish remain untouched.
- Angie seeks eligible fresh temporary corpses from Amp/bomb and
  completes a ten-update revival. Gash seeks temporary guppy prey
  when hungry and out of battle. Both use bounded target steering.
- Wadsworth shelters temporary guppy prey during an encounter; the
  sheltered flag removes it from the combat/feeding target path.
  Gumbo moves temporary guppies away from a hostile invader. Stanley
  prioritizes intercepting aged missiles or reflecting energy balls,
  otherwise providing reduced attack support. Nimbus only tosses each
  eligible non-bomb shell once.

The earlier simpler interactions (e.g., timed Niko, Vert, Stinky,
Clyde, Zorf, Meryl, Seymour, Rhubarb, Blip, other combat pets) are
retained. This release adds behavior for the remaining pet types
but **does not certify native pet fidelity**. Exact pet steering,
native cooldown randomness, full food-object lifecycles, actual
Glove collision sequence, Nostradamus invasion delay, special
temporary nose variants, original attack/animation timing and
full pet-specific effects are still reduced or pending. The model
continues to represent temporary edible fish as food records, not
as the full Adventure fish classes.

## Observation: Web-specific isolation policy

A browser Fullscreen API control appears while the live virtual
tank is active. The scene stays 640x480, with black letterbox bands
and no game menu buttons or name labels. Options include rotating
owned backdrops, periodic dimming, preview shell counter and sound.
The source update intervals are 10800 for backdrop rotation and a
3000-update dim cycle (1320..1680 fade interval).

This is intentionally **a separate non-mutating preview**, not a
native system screensaver and not an unattended earning mode.
`ClassicGame.BeginObservation` flushes the real checkpoint, then
creates an independent model from a JSON clone, with its own RNG,
fixed day, no storage callback and optional sound output. It disables
alien invasions in the preview; simulated feeding, collection,
growth, breeding and visual background changes only affect the
copy. Starting or stopping observation cannot credit real shells,
advance real tank ticks, or change real fish/ownership. Export
continues reading the actual saved checkpoint. Clicking the scene
or pressing Escape restores the same live model. Fullscreen denial
falls back to in-page observation. View options are current-session
controls; they are not exported as permanent profile settings.

The native screensaver can collect limited actual shells and supports
OS-specific power management. Those behaviors are deliberately not
emulated here. No Windows screensaver executable is bundled.

## Save compatibility and verification

Optional `hidden`, `parentId`, `bio`, `punchTicks`, `petRuntime`,
`corpses`, sheltered transient-food flag, and bomb/bounced shell flags
extend the v1 profile. Existing records without these fields remain
valid. Validation reconstructs known data and checks hidden booleans,
unique valid parent relationships, bounded bio indices, pet counters,
positions, temporary-corpse records and shell flags. Invalid imports
cannot overwrite a previously restored save.

Sixteen added tests (14 model/validation and two DOM-handler tests)
cover management, biography, inheritance, Amp, Presto, Walter,
Brinkley, Nostradamus, Shrapnel, Angie, temporary prey safety, Stanley
and state round trips, plus browser controls and local catalog import.
The original-source widget scenario uses a separately funded
200000-shell fixture with all pet unlocks. It purchases fish and a
backdrop, exercises hide/show and biography controls, chooses Amp,
Nostradamus and Walter, observes native charge/snot art, uses three
Amp clicks and collects a reward, and advances 10800 observation
updates. It verifies rotation, dimming, click exit, unchanged
original tick/profile, and backup round trip. This is not an
organically earned balance or a native visual capture.

Actual GPU browser rendering, real fullscreen browser permission
behavior, audible output and exact native-equivalence testing remain
unverified. Browser UI tests use event-handler doubles and resource
integration uses RecordingRenderer. Original resources and extracted
story/biography catalogs are not distributed.

## Final cumulative verification

Framework 31/31; game 206/206 (16 added). The final cumulative
resource audit exited zero, loading all 326 definitions and decoding
15 AU files. Every previous gameplay/economy/progression record
matches v0.17.0; only the Virtual Tank backup byte count changed
(3247 to 3301) to include biography state.

The separately funded management fixture retained 2 owned
fish, 1 hidden fish, loaded the actual original-local
375/331 biography catalog, selected Amp/Nostradamus/Walter, displayed
charge and snot art, collected 2 shells from snot and
5 from an Amp discharge. The observation scene ran
10800 updates with rotation and dimming; the
original model tick, profile, and exported JSON remained identical.
Backup restore and malformed pet-state rejection passed.

The initial standalone widget test used an overlength synthetic
profile name; the backup validator correctly rejected it. The test
fixture was renamed to fit the supported 15-character range and
passed. See `verification/v0.18.0-resource-audit.json`.
