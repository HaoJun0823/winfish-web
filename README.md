# WinFish Web

An unofficial browser preservation project based on the WinFish interface
and timing audit. It depends on the separate `poplib-web` repository.

## Provenance and upstream

- **This archive:** `winfish-web` v0.24.0, development continuation of the uploaded local checkout; project at
  https://github.com/HaoJun0823/winfish-web.
- **Upstream reference:** [Vindirect/WinFish](https://github.com/Vindirect/WinFish) —
  the reverse-engineered WinFish source used as the interface and timing audit
  reference. Upstream marks its modifications MIT-licensed; this does not grant
  rights to redistribute the original game or its assets.
- **Bundled dependency:** `poplib-web` is vendored as a git submodule at
  `poplib-web/` → https://github.com/HaoJun0823/poplib-web (v0.6.0), whose own
  upstream is [teampopwork/PopLib](https://github.com/teampopwork/PopLib).
- **License:** AGPL-3.0-only for newly authored port code (`LICENSE`). Full
  provenance and rights caveats are in `LICENSES/UPSTREAM.md`. No original game
  source or assets are distributed.

This release includes the first complete core Adventure path through Tank 5-1, including three shell bonus rounds, twenty pet hatches, Cyrax, Presto, the ending interlude, pet selection, and local progress checkpoints (work in progress). Modernization is reserved for a later InsaniquariumOverhaul project.

## Layout

`poplib-web` is included as a git submodule at `poplib-web/`. Clone with submodules:

```sh
git clone --recurse-submodules https://github.com/HaoJun0823/winfish-web.git
cd winfish-web
```

Or, in an existing clone:

```sh
git submodule update --init --recursive
```

From a machine with Node 20+ and npm:

```sh
npm ci
npm test
npm run dev
```

Open http://127.0.0.1:5174/ and select your own extracted game installation directory
containing `properties/resources.xml`. Load the classic title screen, wait for Play,
and enter the original-style mode selector. Choose Start Adventure to enter Tank 1-1. Feed fish, collect money, buy guppies, and buy three egg pieces. Hatch Stinky to continue into Tank 1-2. Upgrade food, defeat Sylv, and complete the next egg to hatch Niko. Tank 1-3 adds Niko pearls, Oscar carnivores, weapon upgrades and strong Sylv. Complete it to hatch Itchy. Tank 1-4 adds Itchy and Balrog; Tank 1-5 adds pet selection, Prego and possible dual invaders. After hatching Zorf, finish the shell bonus round to checkpoint Tank 2-1. Tank 2-1 through 2-3 add star potions, starcatchers, Zorf/Clyde/Vert and Gus. Tank 2-4 and 2-5 add Destructor, homing missiles, Rufus and Meryl. The second shell bonus advances to Tank 3-1. Tank 3-1 through 3-3 add Grubber, larva, Gekko, Wadsworth, Seymour, Shrapnel and Psychosquid. Tank 3-4 and 3-5 add Ulysees, reflectable energy balls, Gumbo and Blip. Hatch Rhubarb and complete the third shell bonus to advance to Tank 4-1. Tank 4-1 and 4-2 add breeders, Ultravore, Bilaterus, Rhubarb and Nimbus. Tank 4-3 through 4-5 add Amp, Gash, Angie and the native paired invasions. Complete 4-5 to reveal the Evil Alien Mastermind and checkpoint Tank 5-1. Tank 5-1 features the eighteen-pet final battle, Cyrax and its reinforcements. Defeat Cyrax, click the free egg, hatch Presto, receive 5000 shells, and watch the source-guided ending/credits. The finished profile opens the selector with Challenge unlocked. Choose Bonus Adventure to start again with unlocked pets; each ordinary level now leads to a shell bonus and results/purchase screen. Right-click Presto (or its current form) to open the original-style morph picker. The six sequential bonus purchases unlock four extra pets and the four-/seven-pet caps. Time Trial now has all four tank choices, original active-time limits, randomized pet-egg purchases, 5% shell awards, personal bests and a local Hall of Fame page. Challenge now has all four sequential tank choices, rising slot prices, egg resets, escalating enemy groups, time records, shell rewards and a story collection. Virtual Tank now has a persistent aquarium, eight-slot daily store, common and special fish purchase, care, shell collection, rename/sale, backgrounds, capacity upgrade and pet selection. Virtual Tank also includes source-guided Attractor encounters, permanent breeder offspring and persistent Presto forms. Virtual Tank includes Rocky, Ludwig, Cookie, Johnny V., Kilgore, Santa, special diets and traits, and original layered color-mask drawing. Virtual Tank also includes fish visibility and biography management, additional pet interactions and an isolated observation preview. Exact native pet/combat/animation behavior, song playback and native OS screensaver behavior remain incomplete.
The Resource Lab link previews individual images, sprite cels and supported fonts. Game files are read only by your browser;
they are not served from the local development server or uploaded.

No proprietary game assets or original C++ sources are included.

## Status

- WinFishApp derives from AppBase and configures the original 28 ms tick.
- The reference viewport is 640×480; see Board.cpp lines 5950–5951.
- A recording-renderer integration test verifies the independent game layer.
- `tools/audit_winfish.py` analyzes a locally supplied WinFish ZIP, with no extraction
  and no network access. Reproduce the audit:

```sh
python3 tools/audit_winfish.py ../WinFish-master.zip
```

- See `docs/api-audit.md` for API frequency and migration priorities.
- See `LICENSES/UPSTREAM.md` for the license scope.
- Original resource initialization path and Init group entry point are wired.
- Resource Lab loads individual images and supported single-layer fonts.
- The original installation ZIP was tested locally; no original assets are included here.
- Original asset audit passed all 326 resource definitions and 15 AU conversions.
- TitleScreen, GameSelector and a simple notice dialog are implemented.
- Tank 1-1 economy, feeding, growth, coin collection and victory are connected.
- Tank 1-2 economy, Stinky, weak Sylv, laser combat, food upgrades, both hatching screens and versioned local progression checkpoints are connected.
- The browser stores completed progress and unfinished Adventure, Time Trial, Challenge and bonus runs per local player. New players start fresh. Resume from the selector; saves use the validated Web JSON format, not the native binary save.
- Tank 1-3 economy, Niko, Oscar, strong Sylv, weapon upgrades and Itchy hatching are connected.
- Tank 1-4 and 1-5 gameplay, five pet hatches, original-art pet selection, multiple invaders, and Tank 1-6 bonus scoring and progression are connected.
- Bonus results use original artwork and the sequential purchase flow. The native animation and precise UI parity remain pending.
- Tank 2-1 through 2-3 gameplay and cross-tank progress are connected. Direct browser-native MO3 decoding is implemented via the official libopenmpt WebAssembly runtime; exact Presto and bonus-pet behavior, original profile management and save formats, full browser/GPU validation and full controls remain pending.
- See [Tank 2 core mechanics](docs/tank-2-core.md) and [Tank 2 completion](docs/tank-2-complete.md).
- See [Tank 1 completion milestone](docs/tank-1-complete.md).
- See [third-level source audit](docs/tank-1-3.md) and [consolidated acceptance checklist](docs/classic-acceptance.md).
- See [second-tank audit and results](docs/tank-1-2.md).
- See [first-tank source audit and test results](docs/tank-1-1.md).
- See [classic-first plan](docs/classic-first.md).
- Do not publish translated proprietary game code or original assets without verifying rights.

## Offline reference preview

PixiJS remains the default renderer. If you already have the built archives
and cannot install npm dependencies, start the local server directly:

```sh
node scripts/serve.mjs
```

Open http://127.0.0.1:5174/?renderer=canvas for the optional Canvas2D reference
backend. The default URL still uses PixiJS. This fallback is for visual
inspection and has not been live-browser-validated in the build environment.

See [Tank 3 core gameplay](docs/tank-3-core.md) for source references, cumulative test results and known fidelity gaps.

See [Tank 3 completion](docs/tank-3-complete.md) for the new battle mechanics and cumulative verification.

See [Tank 4 core gameplay](docs/tank-4-core.md) for current scope and regression evidence.

See [Tank 4 completion](docs/tank-4-complete.md) and `docs/verification/v0.10.0-resource-audit.json` for the final regular-level milestone.

See [Adventure completion](docs/adventure-complete.md) for final battle rules and limitations.

See [postgame progression](docs/postgame.md) for Bonus Adventure, Presto and bonus shop rules, tests and known differences.

See [Time Trial](docs/time-trial.md) for the timed-mode rules, persistent records and verification.


## Portable save checkpoints

Open **Save data & local story text** under the browser game's setup controls.
Export writes a versioned JSON backup of the selected player's persisted
checkpoint and the two local score lists. Import previews the player,
Adventure progress, shell balance, pets, cleared challenges and stories;
confirm replaces only that profile plus the shared local leaderboards,
and stops the current session. Load the game again with your own resources.
Keep an exported backup before replacing data.

Virtual Tank ownership, active food/shell objects, position and care data are included. The optional liveRuns field also serializes unfinished Adventure, Time Trial, Challenge and shell bonus boards. Original game binaries are not included. The JSON format is validated but is not a
signed or cheat-proof online account format.

To use the original story prose rather than the included short synopses,
extract it from your own WinFish source archive locally:

```sh
python3 tools/extract_story_text.py "../WinFish-master.zip" story-text.json
```

Select that JSON in the optional story-text file input before loading the
game. The original long story text and original game assets are not bundled.
See [Challenge and save backups](docs/challenge-and-backup.md).


## Virtual Tank

Choose Virtual Tank on the selector (available with a fresh profile).
Visit Store to buy fish; choose a name in the local naming dialog.
Click inside the aquarium to feed or collect shells. FEED supplies
temporary food for purchased special-diet fish. FISH opens ownership,
rename and sale. PETS respects the currently purchased pet cap. TANK
manages owned backgrounds and name display. BACK saves and returns
to the selector.

The store refreshes by local calendar day. Bubbulator costs 20000 shells
and expands capacity from 10 to 20. The core care model counts a maximum
of three growth/mental-state feedings per fish per day, while additional
feeding still satisfies hunger. Purchased fish do not die from hunger.
Ordinary small guppies need to grow before shell production.

Virtual Tank is an engineering checkpoint. The attractor now enables seven reduced encounter types, permanent breeders can produce juniors, and right-clicking Presto opens the morph picker. The persistent backup includes active combat. See [Virtual Tank combat and breeding](docs/virtual-tank-combat.md) and the preceding [Virtual Tank source notes](docs/virtual-tank.md).


## Special fish

The daily special shop includes the original attribute price categories
and named rare fish. After the three equipment/food upgrades, Cookie
can appear in the equipment slot. Rare named identities persist even
if their player-facing names change. Colored fish use the original
local guppy and carnivore mask images, and rainbow fish advance their
color hues. Special traits, palettes and runtime counters are included
in the portable JSON checkpoint.

See [Special fish and source color layers](docs/virtual-tank-special-fish.md)
for the rules, old Cookie migration and remaining fidelity differences.


## Fish biographies, pet interaction and observation

The FISH screen supports Hide/Show, Hide All/Show All and Biography.
Hidden fish remain owned and retain their save state. Newly bred
juniors retain a parent link and inherited biography seed. Import
the optional original hometown and interest catalog locally:

```sh
python3 tools/extract_fish_bios.py "/path/to/WinFish-master.zip" fish-bios.json
```

Choose the generated JSON in the local data tools; it is not bundled.
The live aquarium supports Amp charge/discharge, Walter's punch,
Brinkley rewards, snot, bombs, temporary prey protection and revival,
and Stanley's projectile defense, with source-guided reduced behavior.

While in the aquarium, the browser observation controls can open a
fullscreen classic-ratio preview. The preview runs on an isolated
copy, does not earn real shells or advance real fish, and can rotate
owned backdrops or dim periodically. Click or Escape to restore the
original live aquarium. If fullscreen is denied, it works in-page.

See [Fish management and observation](docs/virtual-tank-management.md)
for the current behavior, migration and fidelity limits.


## Original music, songs and settings (v0.19.0)

The original `fishsongs` folder is automatically read from the
selected local installation. The full three-line score parser,
tone scheduler and portable singing state now use those local
files. Music and SFX have separate controls in the original-style
Options dialog, and settings are included in player JSON backups.

Original background music now plays directly from the three `.mo3`
modules in the selected game root. The official libopenmpt 0.8.10
WebAssembly runtime is vendored in the `poplib-web` submodule and
decodes the modules in the browser; no Python, shared library or
audio conversion is required. The decoder streams short PCM blocks
into Web Audio and follows the original order table (intro segment,
then loop segment). Nothing is uploaded or shipped: the WASM runtime
is the only bundled binary, and the player's modules stay local.

`tools/prepare_music.py` remains as a fallback path: if the three
MO3 modules are missing from the selected folder, the game looks for
pre-rendered `music/web/*.wav` clips instead. To create them on a
machine with libopenmpt installed:

```sh
python3 tools/prepare_music.py "/path/to/Insaniquarium Deluxe"
```

Press Enable audio if browser autoplay is blocked. See
[Audio and settings](docs/audio-settings.md) for the 12 cue
mappings, source references and remaining fidelity limitations.


## Player profiles and live runs (v0.20.0)

The setup page lists existing local players, and provides create,
rename and delete controls. Player progress, settings, Virtual
Tank and unfinished modes are separate per player; the local
leaderboards remain shared. Selecting another player first saves
the current game. The browser's Save now and Export save controls
include the current unfinished board, and the game also saves every
180 updates and when returning to the main menu.

Choose Adventure, Time Trial or Challenge to resume its saved run
or explicitly start over. Adventure includes Bonus Adventure and
shell bonus rounds. JSON backup includes stable entity references
and the serializable Web RNG for exact continuation of the modeled
simulation. This is not a native WinFish binary save importer.

See [Player profiles and live runs](docs/live-runs-profiles.md)
for format, lifecycle, validation, compatibility and limits.


## Language / 本地化 (v0.21.0)

Choose English, 简体中文 or 繁體中文 in the setup page. Language
is saved per player in the existing JSON backup. Changing it
saves the current checkpoint and returns to setup; load again
to rebuild the game widgets in the new language.

Translations are flat UTF-8 `locales/en.json`, `zh-CN.json` and
`zh-TW.json` dictionaries with numbered placeholders. Edit JSON
and run `npm run build`; the build checks matching keys and
placeholders. The original Latin bitmap fonts are retained.
Chinese uses the local system font through PopLib's Unicode
fallback; no font files are distributed. Full original story
and biography packs are optional local imports and must declare
the matching language if translated. See
[localization guide](docs/localization.md).

Native WinFish `.dat` compatibility is not a requirement for
the Classic release; the validated Web JSON format is retained.


## Records, trophies, help and shell transfer (v0.22.0)

Adventure records now cover all 20 regular levels and final boss
survivor counts. The Hall of Fame includes Adventure and expanded
personal records; JSON backups carry these optional new fields.
The main selector displays the original silver or gold trophy
as the bonus-item and story collection is completed.

The Help menu opens the eight native help topics and an optional
instructions page with translated summaries and local game art.
The setup page can transfer shells between existing local
players after the first tank is cleared. Transfers require
confirmation, validate both wallets, conserve shells and save the
current game first. See [implementation notes](docs/records-trophies-help.md).


## Verification-only checkpoint (v0.22.1)

Run `node tools/check-bonus-adventure.mjs` for the complete repeat cycle
(20 ordinary levels, 20 shell rounds and the second boss). See
`docs/verification/v0.22.1-repeat-cycle.json` for the verified result.
Run `node tools/create-qa-fixtures.mjs qa-fixtures` to generate disposable
test saves that can jump directly to advanced modes, the final boss, and
a live saved run. Import these only into a separate browser profile;
backup import can replace shared leaderboards.
See [local browser smoke test (Chinese)](docs/browser-smoke-test.zh-CN.md).

## v0.23.0 — First browser feedback

See [feedback implementation (Chinese)](docs/feedback-20261202.zh-CN.md) and [native bug audit, no fixes](docs/native-bug-audit.zh-CN.md). The user-provided direct libopenmpt WASM path remains the default for local MO3 music. The launcher supports directory-handle memory where authorized by the browser. English bitmap text is retained; Unicode names are supported through the shared fallback font. This is an engineering release, not a claim of exact native parity.


## v0.24.0 — Display, mobile layout and native clients

The launcher offers a local ZIP import, optional animated aquarium
background, four presentation modes (smooth, nearest, Scale2x and
adaptive sharpening), grouped display settings, fullscreen shortcuts
and touch secondary action. Game logic remains 640x480. The new native
packaging project builds an unsigned Windows x64 portable EXE and an
Android APK in GitHub Actions. A release tag publishes a release with each
successfully built platform and matching source; failed platforms are omitted
and no original game assets are shipped. See
[display/mobile and CI guide (Chinese)](docs/client-packaging.zh-CN.md)
for local commands, signing configuration, limitations and acceptance.
