# Tank 1-1 (first gameplay milestone)

The target is the classic WinFish browser port, not InsaniquariumOverhaul.
Do not add modernized UI or change the reference rules in this branch.

## Implemented scope

- `src/gameplay/Tank1Model.ts` owns the state of the first tank independently
  of the renderer. Fish, Food and Coin are separate simulation classes.
- `Board.ts` draws the original aquarium, surface waves, guppy sheets,
  food and money sprites, menu bar, price text, tutorial and shop slots.
- Adventure now opens Tank 1-1. The menu button pauses and offers Continue,
  Restart Tank or Main Menu using a provisional original-art dialog.
- Feeding, consumption, growth, hunger, coin drops, collection, store
  unlocking, buying guppies and egg fragments are connected.
- Buying three egg fragments completes the tank. The current port shows a
  temporary completion notice and returns to the selector; it does not
  claim to implement the original hatching ceremony or next level.
- The original first-level rescue fish and $100 emergency loan are supported.

## Source-derived rules

| Rule | Original source |
|---|---|
| $200; food price $5; one active food; alien expectation NONE | Board.cpp:2674–2714, 3843–3869 |
| Two guppies; two starting food-growth points each; beginner flag | Board.cpp:2208–2220 |
| Guppy price $100; egg fragment $150 | Board.cpp:3857–3869 |
| Three egg fragments finish | Board.cpp:3235–3295 |
| Medium fish unlocks guppy purchase, large fish unlocks egg | Fish.cpp:1658–1698 |
| Initial hunger 400–599, growth threshold 4–6 food, coin interval 150–349 updates | Fish.cpp:1487–1548 |
| Basic food adds 500 hunger + 200 beginner bonus, maximum 800 | Fish.cpp:723–729 |
| Growth resets eaten counter; large-to-crowned threshold = growth threshold ×15 | Fish.cpp:796–813 |
| Beginner death below -499; hunger decreases by one per update | Fish.cpp:936–981; GameObject.cpp UpdateHungerCounter |
| Food falls 1.5 px/update and fades for 15 ticks below y=410 | Food.cpp:78–82, 146–170 |
| Coin falls 1.5 px/update; bottom at y=370, stays 150 updates in first level, 5-tick fade | Coin.cpp:136–173 |
| Silver $15, gold $35, diamond $200 | Coin.cpp:705–729 |
| Collected coins approach (550,30) by 1/7 each step; credit after arrival | Coin.cpp:326–345 |
| Pending collected coins can cover purchases | Board.cpp:3064–3077, 4845–4879 |
| Last fish rescue and $100 loan | Board.cpp:1111–1125, 4866–4869; WinFishApp.cpp:878–892 |
| Menu slot coordinates and shop icons | Board.cpp:4520–4743; MenuButtonWidget.cpp |
| Mouse feeding bounds and fish-click food offset | Board.cpp:1587–1596; Fish.cpp:592–615 |

The original files were used as references. No original game resource files,
executables, DRM payloads or C++ source archives are included in this release.

## Verification

- `npm test`: 10 game tests, including a deterministic normal-action full
  tank run (3,832 updates), without changing money or growth in that test.
- Optional real-asset audit: 326/326 resource definitions; 15 AU conversions.
  Classic title -> menu -> first tank -> feeding -> pause/resume -> victory
  tested through WidgetManager input and RecordingRenderer using the
  original asset dimensions/metadata. The full widget-input run completed
  after 5,167 logic updates with a deterministic test RNG.
- Both TypeScript projects compile and their Git histories are retained.

Run after building the two sibling projects, with Python/Pillow installed:

```sh
python3 tools/check_game_resources.py "../Insaniquarium Deluxe.zip"
```

The audit reads your local ZIP, creates transient decoded pixel fixtures,
and removes them when finished.

## Known fidelity gaps (do not treat this as a finished classic port)

- The random generator is injectable, but not yet the exact C++ RNG stream.
  Normal swimming/food steering is a source-guided subset, not a complete
  port of every movement state. Mixed entity update order, native hit masks,
  hungry crossfades, death animation and tutorial scheduling need comparisons.
- Native sorting, shadows, bubbles, tank floor lighting, tooltip behavior,
  per-object audio, original dialog/menu/profile flows and save formats are
  unfinished. The pause and victory panels are explicitly temporary.
- Only Tank 1-1, no alien or pet simulation, no MO3 music, no hatching or
  Tank 1-2 progression. Restart and returning to the selector reset this
  temporary session; no claim of original save compatibility.
- npm installation failed due to DNS/network availability in the build
  environment. PixiJS rendering and audio playback were not verified.
  A new opt-in Canvas2D reference backend was added to make local inspection
  possible without Pixi. Chromium launch was attempted, but the environment
  blocked navigation to localhost. Neither real browser backend has passed
  a live rendering test in this environment.

Next: native deterministic RNG/behavior comparison, profile/save flow and
HatchScreen, then the Tank 1-2 alien and Stinky pet logic.

## v0.2.0 follow-up
The former completion notice was replaced by HatchScreen and progression to Tank 1-2; see tank-1-2.md for current status. The original limitations above describe v0.1.0.
