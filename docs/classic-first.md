# Classic-first development decision

Keep winfish-web as the faithful browser port of the supplied WinFish source.
Keep poplib-web a separate AGPLv3 compatibility framework. Once the classic
gameplay, rules, timing, progression and saves have been verified, derive
InsaniquariumOverhaul as a separate modernization project from a stable classic
tag. Do not start the overhaul or rename this reference port yet.

## Current milestone

- 640×480 logical viewport and 28 ms fixed updates.
- Original asset file loading from the user-selected game root.
- TitleScreen: loading bar, Stinky, mask, ready fade and Play transition.
  Source: WinFish/TitleScreen.cpp; WinFishApp.cpp:438–445, LoadingThreadProc.
- GameSelector: bitmap background, mode buttons, original coordinates and
  labels, mermaid blink/tail animation, hover speech and fresh-profile locks.
  Source: WinFish/GameSelector.cpp; WinFishCommon.cpp MakeDialogButton2 and
  DefaultDialogButtonSettings.
- Basic NoticeDialog renders an original-style panel for lock messages, with
  a simplified layout. It is not a complete port of Dialog.
- Profile is temporary and only used to test the selector. Player selection,
  real profiles, save formats, mode transitions, game entities and progression
  are not ported. Adventure and other unfinished actions show a preview notice.
- Windows-specific executable, DRM, purchasing and registration flows are not
  ported. The title displays an explicit web preview label rather than claiming
  the original executable version. Original bitmap Latin text is retained for
  this milestone; modern Unicode and i18n are deferred to the overhaul.

## Verification

- Framework tests: 31/31.
- Game integration tests: 3/3.
- Real game resource audit: Init 14, Register 16, LoadingThread 296;
  326 definitions loaded, no failures. Images/fonts decoded using Pillow
  and loaded by the core; sound existence checked; all 15 AU payloads converted.
- Actual title and menu command generation, Play transition and mode-lock
  dialog verified using RecordingRenderer, not a browser GPU.
- Browser PixiJS runtime could not be installed in the offline environment
  (npm cache does not contain pixi.js). No npm lockfile or real browser rendering
  / audio playback verification is claimed.

Run the optional audit locally, after building both repositories and installing
Pillow:

```sh
python3 tools/check_game_resources.py "../Insaniquarium Deluxe.zip"
```

This creates temporary decoded assets outside the repositories, deletes them
on exit, and never adds them to Git.

## Next classic milestone

Implement original profile selection and settings/dialog semantics, then
Board and the minimal Adventure Tank 1-1 gameplay path. Audit exact update
order, RNG, initial fish/food/coin rules and original coordinates before adding
new features. Reuse original asset IDs rather than redesigning the UI.

## v0.1.0 follow-up
Tank 1-1 is now implemented as a first gameplay milestone; see tank-1-1.md for the exact scope, source evidence, tests and remaining differences. Earlier status statements in this document describe v0.0.3.

## v0.2.0 follow-up
See tank-1-2.md for the consecutive-level milestone, both hatch screens, local progression checkpoints and remaining differences. Earlier status sections are historical.

## v0.3.0 follow-up
Tank 1-3 and Itchy hatch are implemented as a partial classic port. See tank-1-3.md and classic-acceptance.md. Intermediate versions do not require individual manual user playtests.

## v0.4.0 follow-up
The first aquarium now has a continuous five-level and shell-bonus gameplay path through the Tank 2-1 checkpoint. See tank-1-complete.md and classic-acceptance.md for test scope and remaining differences.

## v0.5.0 follow-up
Tank 2-1 through 2-3 are connected with cross-tank progression, first-eight hatches and new mechanics. See tank-2-core.md and classic-acceptance.md.

## v0.6.0 follow-up
The first two aquariums now have a cumulative core-gameplay path through Tank 3-1, including both shell bonuses. See tank-2-complete.md.

## v0.7.0 follow-up
Tank 3-1 through 3-3 are connected, including the Grubber/Gekko economy, new pets, Psychosquid and thirteen-pet checkpoint. See tank-3-core.md.

## v0.8.0 follow-up
The first three aquariums now have a connected core-gameplay path and three bonus rounds, advancing to Tank 4-1. See tank-3-complete.md.

## v0.9.0 follow-up
Tank 4-1 and 4-2 now implement the breeder/Ultra economy, Bilaterus, Rhubarb and Nimbus. See tank-4-core.md.

## v0.10.0 follow-up
All regular levels 1-1 through 4-5 and three bonus rounds are connected; the mastermind reveal advances to Tank 5-1. See tank-4-complete.md.

## v0.11.0 follow-up
Tank 5-1, Presto hatch, finished profile and rolling ending are connected in v0.11.0. The classic release still requires all other modes, bonus pets, parity and actual browser validation. See adventure-complete.md.

## v0.12.0 follow-up
See postgame.md for the repeat Adventure loop, Presto morphing and sequential bonus shop implementation.

## v0.13.0 follow-up
Time Trial and its local records are implemented; see time-trial.md. Challenge and Virtual Tank remain pending.

## v0.14.0 follow-up
Challenge, story collection and portable checkpoint UI are implemented; see challenge-and-backup.md. Virtual Tank remains pending.

## v0.15.0 follow-up
Virtual Tank ownership, store, care, management and portable persistent aquarium state are implemented. See virtual-tank.md for current scope and limitations.
