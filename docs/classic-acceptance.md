# Classic-first cumulative acceptance checklist

Intermediate Git tags are engineering checkpoints, not release candidates.
No manual user playtest is required for each tag. Keep all tests executable
and expand the cumulative scenarios whenever a level is added.

## Reproduce automated checks

Build both sibling repositories, then in winfish-web:

```sh
npm test
python3 tools/check_game_resources.py "../Insaniquarium Deluxe.zip"
# Optional original text extracted locally with the two extraction scripts:
python3 tools/check_game_resources.py "../Insaniquarium Deluxe.zip" --story-text story-text.json --fish-bios fish-bios.json
```

The optional resource audit requires Pillow. It reads the user's original
game ZIP and writes only temporary decoded fixtures, removed on exit.
The tests use a seeded substitute RNG, not a proven identical native stream.
Targeted state setup in unit tests isolates rules; normal-action full-level
and input tests do not force balances or growth.

| Check | Status at v0.24.0 |
|---|---|
| Resource manifest, actual images/fonts, AU decoding | 326 definitions / 15 AU passed |
| Framework automated tests | 41 passed |
| Game automated tests | 264 passed |
| Consecutive Tank 1-1 through 5-1 and completed 5-2 checkpoint | Passed recording-renderer input audit (2-3 required two retries) |
| Twenty pet hatches / mastermind reveal / progress reload / implemented pet selection | Passed |
| Tank 5-1 final Adventure boss and ending | Passed model, real-resource input, Presto hatch, save/reload, full interlude and menu return |
| Presto morphing, bonus pets, Bonus Adventure and extended progression | Passed 20-level profile transitions and 1-1 bonus repeat input path; full 20-board / 20-bonus / repeat-boss model cycle passed in v0.22.1; widget-level repeat cycle and exact parity pending |
| Native BonusScreen and bonus-purchase flow | Passed actual-resource input, insufficient funds, cancel/confirm and all six purchase reloads in funded fixture |
| Local player directory, live Adventure/bonus/Time Trial/Challenge slots and backup | 16 added tests; separate live resource widget fixture and 1277 cumulative snapshot round trips passed |
| Full pet selection parity | Pending |
| Adventure records / boss survivors, silver/gold trophies, local shell transfer and nine Help pages | 9 added tests; cumulative all 21 Adventure records, trophy transitions and both nine-page Chinese help fixtures passed |
| Native `.dat` profile/save import/export | Out of scope (accepted Web JSON format) |
| English, Simplified Chinese, Traditional Chinese | 846 JSON keys per locale, two resource-widget locale fixtures expanded to Help and Adventure records; actual browser CJK appearance pending |
| Time Trial four tanks, pause/timeout, random eggs, results and records | Passed full normal-action model and cumulative input audit in all four tanks; personal/local scores persist |
| Challenge four tanks, inflation, group scaling, rewards, records and stories | Passed all four normal-action model and cumulative resource-input scenarios, including story progression and records |
| Portable JSON checkpoint UI and backup validation | Codec and DOM-handler tests passed; real browser pending |
| Virtual Tank ownership, daily store, care, shell economy, management and backup | Passed unit, normal eight-day care, cumulative store/feeding/rename/sale, daily reset and portable backup scenario |
| Virtual Tank attractor encounters, offspring, Presto and active combat snapshot | Seven encounter model scenarios, breeder tests and full cumulative funded resource-widget fixture passed |
| Virtual Tank special fish, named IDs, traits, source mask layers and backup migration | Fourteen new tests and full cumulative daily-shop, mask draw, care, rename and backup fixture passed |
| Virtual Tank visibility, biographies, expanded pet interactions and isolated fullscreen observation | 16 added tests; full cumulative resource-widget and 10800-update isolated observation scenario passed |
| Virtual Tank exact native combat/pet movement, effects and song parity | Pending |
| Native seeded trace comparison and update order | Pending |
| PixiJS browser GPU output, texture filtering and blend correctness | Pending |
| Original MO3 local conversion, cue mapping, full local FishSong parser, options, pause and backup | 18 decoded clips, 72 parsed scores / 45900 scheduled notes, 12 added tests and full cumulative audio/options widget scenario passed |
| Actual browser audible output, autoplay and direct MO3/WASM, crossfade fidelity | Pending |
| Full classic end-to-end manual playtest | Deferred until implemented |
| InsaniquariumOverhaul | Separate future project |

## Final consolidated validation

Once all classic features are implemented, compare with the original game:
fixed seed and recorded mouse inputs, entity positions and counters,
currency transactions, level transitions, frame sequences, screenshots,
audio events, save/reload behavior and the progression through every mode.
Source-based unit tests do not establish visual equivalence or confirm all
native execution paths. Preserve a separate list of known differences and
decide which can remain in a preservation port before tagging v1.0.0-classic.

## First local browser feedback

See [feedback changes](feedback-20261202.zh-CN.md) and [native bug audit](native-bug-audit.zh-CN.md). The uploaded baseline was tested by the user, including direct WASM music. This checkpoint passes the new full RecordingRenderer regression but requires focused real-browser retesting of UI, Unicode glyph pixels, directory permissions, cursor, focus and audible WASM resume. Native BUG findings are source-only; no gameplay fix is made in response to that audit.

## Client display and distribution

See [client packaging](client-packaging.zh-CN.md). New display modes, mobile layout and ZIP import have unit/adapter tests. The cumulative original-resource evidence matches v0.23.0. Windows and Android native build source plus CI are provided; real GPU shader compilation, device UI and actual EXE/APK build/launch remain unverified.

## Release candidate milestone (v0.25.41)

See [the current release gate](release-acceptance.zh-CN.md) and [manual smoke runbook](browser-smoke-test.zh-CN.md). This is a proposed functional-public-beta gate, not a declaration of exact native parity or a completed v1.0.0-classic.

## Maintenance clarification (v0.25.42)

The maintainer confirms the project is already published. The proposed first-release framing above is historical, not the current milestone. Reuse its quality gates for ongoing releases and see [the maintenance roadmap](maintenance-roadmap.zh-CN.md).
