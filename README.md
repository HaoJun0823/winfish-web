# WinFish Web

An unofficial, open-source port of **Insaniquarium Deluxe** for modern browsers and native app shells. The goal is **Classic First**: preserve the original game's rules, timing, artwork and progression before introducing any modernization in a separate project.

[简体中文](README.zh-CN.md) · [Releases](https://github.com/HaoJun0823/winfish-web/releases) · [PopLib Web](https://github.com/HaoJun0823/poplib-web) · [Classic compatibility checklist](docs/classic-acceptance.md)

![WinFish Web guppy mark](examples/classic/fish-mark.svg)

> **Original game required.** This repository and its releases contain no original game assets or executables. Use your own legally acquired copy of [Insaniquarium Deluxe](https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/). The game reads its resources locally; it does not upload them.

## Play

Download a build from [Releases](https://github.com/HaoJun0823/winfish-web/releases), open the app, select your original game folder (containing `properties/resources.xml`) or ZIP, then create/select a player and start the game.

| Edition | Platform / format |
| --- | --- |
| Web | PixiJS with Canvas 2D fallback; HTTP(S) static hosting |
| Portable HTML | Single offline `.html` file; Canvas 2D, embedded JS and MO3 WASM runtime |
| Windows | x64 portable `.exe` |
| Linux | x64 / ARM64 AppImage or `.tar.gz` |
| macOS | Intel / Apple Silicon `.dmg` or `.zip` |
| Android | `.apk` (debug unless release signing is configured) |

These are configured build targets, not a guarantee that every platform has a successful build. Releases only include artifacts produced successfully by CI. macOS builds are ad-hoc signed and not notarized by default; Windows portable builds are unsigned. The portable HTML uses the same game model and launcher but omits the separate Resource Lab. GPU filters need WebGL2; unsupported filters fall back to smooth scaling.

**Controls:** click/tap to feed or collect, right-click for Presto, or use **Pet ability** on touch devices. F11 or Alt+Enter toggles fullscreen (browser shortcuts may take precedence). Use display settings for scaling, sharpening, and animated background preferences.

**Saves:** profiles, settings and unfinished runs are browser/device-local. Export a JSON backup before changing browser, HTML file location, or platform. When persistent storage is denied, the app uses session memory and shows a warning. Native `.dat` saves are not supported.

## Current scope

See the [local consistency QA guide](docs/qa/local-consistency.zh-CN.md) for fixed-driver regression and compiled reference-method comparisons. Full native runtime capture is not yet implemented.

**v0.25.43 local verification baseline.** The maintainer has already published the project. Classic-first fidelity and reliability work continue; this local checkpoint is not a claim that all devices have been verified or that the latest local commit is published. See the [maintenance roadmap](docs/maintenance-roadmap.zh-CN.md) and [real-device smoke checklist](docs/browser-smoke-test.zh-CN.md).

- Adventure through Tank 5-1, bonus rounds, pet hatches and the Cyrax finale.
- Bonus Adventure, all Time Trial and Challenge tanks, records, stories and trophies.
- Persistent Virtual Tank: daily shop, special fish and traits, pet selection, breeding, shell economy, Attractor encounters and isolated observation mode.
- Original local sound effects and MO3 music via libopenmpt WebAssembly; fish songs, Unicode names, and English / 简体中文 / 繁體中文.
- Original 640 × 480 gameplay coordinates and 28 ms updates; responsive launcher, smooth/nearest/Scale2x/adaptive-sharpening presentation.
- Source-guided warp/chomp/death effects, tank lighting, shadows, temporary live prey and Niko's pearl behavior.

The core modes are implemented, but **native parity remains a work in progress**. Exact pet/alien state machines and real-device acceptance are not complete. The Web save format is intentionally independent of the native format. See the [fidelity review](docs/native-visual-fidelity-review.md), [v0.25.2 food selector review](docs/native-consistency-review-v0.25.2.zh-CN.md), and [v0.25.3 pet and economy review](docs/native-consistency-review-v0.25.3.zh-CN.md), and [v0.25.4 combat review](docs/native-consistency-review-v0.25.4.zh-CN.md), and [v0.25.5 store and care review](docs/native-consistency-review-v0.25.5.zh-CN.md), and [v0.25.6 bonus and animation review](docs/native-consistency-review-v0.25.6.zh-CN.md), and [v0.25.7 pet combat review](docs/native-consistency-review-v0.25.7.zh-CN.md), and [v0.25.8 movement and pet cycles review](docs/native-consistency-review-v0.25.8.zh-CN.md), and [v0.25.9 setup and special fish review](docs/native-consistency-review-v0.25.9.zh-CN.md), and [v0.25.10 combat motion and effects review](docs/native-consistency-review-v0.25.10.zh-CN.md), and [v0.25.11 ordinary alien motion review](docs/native-consistency-review-v0.25.11.zh-CN.md), and [v0.25.12 cross-mode combat indicators review](docs/native-consistency-review-v0.25.12.zh-CN.md), and [v0.25.13 Stanley and Wadsworth review](docs/native-consistency-review-v0.25.13.zh-CN.md), and [v0.25.14 alien pose and projectile lifecycle review](docs/native-consistency-review-v0.25.14.zh-CN.md), and [v0.25.15 swimmer position integration review](docs/native-consistency-review-v0.25.15.zh-CN.md), and [v0.25.16 virtual dual-position and Gus review](docs/native-consistency-review-v0.25.16.zh-CN.md), and [v0.25.17 cross-mode Gus and launch order review](docs/native-consistency-review-v0.25.17.zh-CN.md), and [v0.25.18 Psychosquid phase and motion review](docs/native-consistency-review-v0.25.18.zh-CN.md), and [v0.25.19 birth protection and ground launch review](docs/native-consistency-review-v0.25.19.zh-CN.md), and [v0.25.20 pet prey contact and battle matrix review](docs/native-consistency-review-v0.25.20.zh-CN.md), and [v0.25.21 fish integration and independent level review](docs/native-consistency-review-v0.25.21.zh-CN.md), and [v0.25.22 Ultra feeding and ground encounter review](docs/native-consistency-review-v0.25.22.zh-CN.md), and [v0.25.23 Oscar feeding and breeder clock review](docs/native-consistency-review-v0.25.23.zh-CN.md), and [v0.25.24 breeder pursuit and pellet experiments](docs/native-consistency-review-v0.25.24.zh-CN.md), and [v0.25.25 food lifecycle and first-meal diagnosis](docs/native-consistency-review-v0.25.25.zh-CN.md), and [v0.25.26 widget order and Gekko visual review](docs/native-consistency-review-v0.25.26.zh-CN.md), and [v0.25.27 campaign RNG trace and Bonus replay](docs/native-consistency-review-v0.25.27.zh-CN.md), and [v0.25.28 feeding diagnosis and swimmer pose review](docs/native-consistency-review-v0.25.28.zh-CN.md), and [v0.25.29 breeder pose and feeding experiments](docs/native-consistency-review-v0.25.29.zh-CN.md), and [v0.25.30 split feeding experiments and Ultra tint](docs/native-consistency-review-v0.25.30.zh-CN.md), and [v0.25.31 coin input priority and Amp coverage](docs/native-consistency-review-v0.25.31.zh-CN.md), and [v0.25.32 Amp input and converted Nose mechanics](docs/native-consistency-review-v0.25.32.zh-CN.md), and [v0.25.33 final tank replay and birth diagnosis](docs/native-consistency-review-v0.25.33.zh-CN.md), and [v0.25.34 widget cursor and newborn ordering](docs/native-consistency-review-v0.25.34.zh-CN.md), and [v0.25.35 live livestock phase and pickup audio](docs/native-consistency-review-v0.25.35.zh-CN.md), and [v0.25.36 split update order and canonical snapshots](docs/native-consistency-review-v0.25.36.zh-CN.md), and [v0.25.37 campaign retry replay and food-delay experiment](docs/native-consistency-review-v0.25.37.zh-CN.md), and [v0.25.38 Tank 4-2 replay and first RNG divergence](docs/native-consistency-review-v0.25.38.zh-CN.md), and [v0.25.39 Gekko hunger transition and feeding contact](docs/native-consistency-review-v0.25.39.zh-CN.md), and [v0.25.40 pellet eligibility and combined feeding experiments](docs/native-consistency-review-v0.25.40.zh-CN.md), and [v0.25.41 release-candidate acceptance](docs/native-consistency-review-v0.25.41.zh-CN.md), and [v0.25.42 ground-fish animation and maintenance](docs/native-consistency-review-v0.25.42.zh-CN.md), and [v0.25.43 local consistency QA](docs/native-consistency-review-v0.25.43.zh-CN.md).

## Current acceptance policy

The Web game must be internally consistent, stable and playable. Small differences
from Windows versions are acceptable. Full first/repeat Adventure and backup
continuation checks are required alongside the effective automated test suite.
Standalone HTML and the static website are independent package jobs after
common source and gameplay verification. Real assets and target-device
acceptance remain separate from automated model/build tests.
See [campaign continuity](docs/web-campaign-continuity.zh-CN.md) and
[release delivery](docs/web-portable-release.zh-CN.md). See also the [Classic First memo](docs/classic-first-memo.zh-CN.md) and [Sandbox controls](docs/sandbox.zh-CN.md). Sandbox unlocks after six bonus purchases and never settles normal progress or records. The [classic hidden commands](docs/classic-extras.zh-CN.md) preserve the normal simulation and save graph. See [full collection and shell transfer acceptance](docs/full-collection.zh-CN.md) for the complete postgame path. [Virtual Tank continuity](docs/virtual-continuity.zh-CN.md) covers the default saved RNG and a normal-action 30-day care trajectory. [Special-fish and pet combinations](docs/virtual-pet-combos.zh-CN.md) records the full-capacity extension. [Local story, biography and song content](docs/local-content-completeness.zh-CN.md) describes complete text pagination and local asset boundaries. [Combat checkpoint pressure](docs/virtual-combat-checkpoints.zh-CN.md) records the completed-frame save contract and full-capacity battle coverage.

## Develop

Node.js 20+ (22 in CI), Git and npm. Clone with the pinned framework submodule, build it first, then build/test the game:

```sh
git clone --recurse-submodules https://github.com/HaoJun0823/winfish-web.git
cd winfish-web
npm ci --prefix poplib-web
npm run build --prefix poplib-web
npm ci
npm test
npm run dev
```

Open <http://127.0.0.1:5174/>. The optional `?renderer=canvas` query forces the reference backend. On an existing clone, run `git submodule update --init --recursive` first. The dev server serves application code, not the player's game files.

```sh
npm test --prefix poplib-web   # Framework regression tests
npm test                      # Game, launcher, packaging and portable HTML tests
npm run build:html            # release/WinFish-Web-<version>-portable.html
```

For the real-resource regression audit, supply your own original installation ZIP and install Python 3 + Pillow:

```sh
python3 tools/check_game_resources.py /path/to/Insaniquarium.zip
```

The audit decodes resources into a temporary directory and runs CPU/recording-renderer checks. Passing those checks is not the same as passing browser/GPU/audio or native-client acceptance.

## Build and publish

See [client packaging (中文)](docs/client-packaging.zh-CN.md) for Windows, Android, Linux, macOS and the two Web editions. The desktop targets share the existing Electron wrapper in `packaging/windows/` (historical directory name), app ID and local origin. Android uses the existing WebView shell.

The tag workflow checks the game and framework, creates corresponding source, builds each platform independently, and publishes only successful artifacts plus SHA-256 checksums. The version tag must match the root `package.json`; desktop wrapper version must also match. Push the framework commit before pushing the game commit that references it. Manual workflow dispatch produces artifacts without publishing a release.

## Repository map

| Path | Responsibility |
| --- | --- |
| `src/gameplay/` | Source-guided game models, simulation and save validation |
| `src/screens/` | Classic screens and drawing helpers |
| `src/i18n/`, `locales/` | Generated runtime catalogs and three editable JSON dictionaries |
| `examples/classic/` | Browser launcher, display filters, local resource import |
| `examples/resources/` | Resource Lab |
| `poplib-web/` | Pinned compatibility framework submodule |
| `packaging/`, `scripts/` | Shared client staging, native wrappers, HTML and source builds |
| `tests/`, `tools/`, `docs/verification/` | Regression tests, local audits and historical evidence |

## Documentation

- [Classic-first plan](docs/classic-first.md) · [API audit](docs/api-audit.md) · [Adventure completion](docs/adventure-complete.md)
- [Postgame](docs/postgame.md) · [Time Trial](docs/time-trial.md) · [Challenge and backup](docs/challenge-and-backup.md)
- [Virtual Tank](docs/virtual-tank.md) · [Special fish](docs/virtual-tank-special-fish.md) · [Combat](docs/virtual-tank-combat.md) · [Fish and pet management](docs/virtual-tank-management.md)
- [Profiles and live runs](docs/live-runs-profiles.md) · [Audio](docs/audio-settings.md) · [Localization](docs/localization.md)
- [Browser acceptance](docs/browser-smoke-test.zh-CN.md) · [Native bug audit](docs/native-bug-audit.zh-CN.md)

## Provenance and license

Newly authored port code is licensed **AGPL-3.0-only** ([LICENSE](LICENSE)). The interface/timing reference is [Vindirect/WinFish](https://github.com/Vindirect/WinFish); its modifications are marked MIT, which does not grant rights to distribute the original game. The compatibility framework is [HaoJun0823/poplib-web](https://github.com/HaoJun0823/poplib-web), derived from [teampopwork/PopLib](https://github.com/teampopwork/PopLib). See [upstream notices](LICENSES/UPSTREAM.md) and the framework's license files. Original artwork, audio and game intellectual property belong to their respective rights holders; this project is unofficial and unaffiliated with PopCap.

This product includes portions of the PopCap Games Framework, © 2005–2009 PopCap Games, Inc. All rights reserved. (<http://popcapframework.sourceforge.net/>).
