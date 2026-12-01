# v0.14.0 — Challenge and portable save data

The classic-first port now includes the four Challenge tanks, the
existing Adventure and Time Trial paths, the sequential bonus shop,
story collection and a versioned portable checkpoint UI. The framework
remains v0.3.1. Virtual Tank and full native-fidelity acceptance are
still pending.

## Source references

All source locations refer to the user-supplied WinFish archive,
`source/WinFish/`.

| Rule | Original source |
|---|---|
| Challenge requires completed Adventure; next tank requires previous challenge clear | GameSelector.cpp:423–434; TankScreen.cpp AddedToManager |
| Level-five economy and enemy selections | Board.cpp:2686–2711,3843–4013 |
| Challenge base egg prices 5000/5000/10000/25000 | Board.cpp:3885–3888,4062–4070 |
| Price rise every 150/150/175/200 ticks after slot 0 or 1 unlock, only existing buttons, additive floor(base/100), cap 99999 | Board.cpp:744–798,2755–2757 |
| Price reset of non-egg slots and 500-update respite after egg purchase | Board.cpp:3273–3285,854–855 |
| Unlock any remaining slots after update 10800 | Board.cpp:643–647 |
| Extra enemy groups every 4/5/5/6 invasion waves; type-12 compensation | Board.cpp:1014–1035,1094 |
| Late tank-four special Balrog/Bilaterus pair | Board.cpp:1080–1085,5407–5411 |
| Three egg pieces; victory time; mark challenge cleared and record best | Board.cpp:3287–3303 |
| Fixed shell rewards 2000/5000/10000/20000 | BonusScreen.cpp:618–640 |
| Lower-is-better personal and local top-five records | ProfileMgr.cpp WriteChallengeScore; HighScoreMgr.cpp RecordChallengeHighScore |
| Story groups, locked bonus-pet stories skipped, final story 32 only after all other stories and all six bonus purchases | WinFishApp.cpp:2415–2489 |
| Story art, previous/next, title and narrative layout | StoryScreen.cpp |
| Continue from Challenge result to Story Time | BonusScreen.cpp:40–44,288–305 |

## Model and UI

- Challenge reuses the level-five fish and combat systems but has a
  separate mode-specific price table. Both the displayed and charged
  slot prices use that table, while food pellets keep their base $5
  charge. Pauses stop inflation and elapsed time. Existing slots rise
  by a fixed integer increment derived from the original base price,
  not compound interest. Buying an egg resets other slots and grants
  a 500-tick grace period; the egg's price is not reset.
- Extra enemy groups are copies of the primary group, including
  paired attacks. A late Balrog/Bilaterus attack gets the source
  compensation to its extra-group count. The existing reduced enemy
  behavior and group ordering remain approximations.
- The tank chooser locks later tanks until their predecessors are
  cleared. Challenge records use elapsed active seconds. Rewards
  are applied on the terminal event and persisted; the results
  screen displays the score and best time and reuses the bonus shop.
  A pending story marker preserves the next story if a player reloads
  before continuing. This is a deliberate Web-specific checkpoint
  decision. It does not resume the unfinished results-screen animation.
- Four groups of eight stories plus the final Cyrax story are
  represented. Story collection and previous/next navigation use
  unlocked IDs. The included text is a short synopsis rather than
  redistributed original long prose. A small Python extractor reads
  the user's own original source ZIP or StoryScreen.cpp and creates
  a separate story-text JSON, which the browser can import for that
  session. The original text extraction was exercised against all
  33 supplied stories. The bonus-egg art and native character frames
  are still loaded only from the player's resource folder.
- Hall of Fame now has both Time Trial and Challenge pages and
  corresponding personal records. Adventure records remain pending.

## Portable save UI and data schema

`SaveBackup.ts` defines `winfish-web-checkpoint`, version 1. A backup
contains a validated single-player profile (name, Adventure progress,
shells, unlocked pets, bonus item index, finished flag, boss fields,
repeat/bonus phase, personal scores, challenge flags and story IDs),
plus the two shared local top-five leaderboards.

`examples/classic/index.html` exposes a Save data & local story text
section, with Export save, Import save, preview, Confirm import and
Cancel import. The browser uses a Blob for download and File.text for
local file selection; nothing is uploaded. Import validates the
format/version, name, progression, ownership, integer limits and both
leaderboards before any write. It writes only the explicit profile
key and the two score-list keys. Other player checkpoints are
untouched. Failed writes attempt to roll back all three original
values; browser localStorage does not provide true atomic multi-key
transactions. A stale asynchronous file read cannot replace a later
preview. Confirmation deliberately stops the running session, and
the player reloads the game using their original assets.

The file is user-editable and not a signed anti-cheat format. The
backup contains committed checkpoints, not an in-progress game board,
fish positions, current challenge cash, or renderer state. The
Virtual Tank and its persistent fish inventory will need their own
schema extension. Full multi-user profile management, native binary
save compatibility and options are still pending.

## Verification before cumulative audit

- All four ordinary-action Challenge model runs completed from the
  normal initial cash with no injected balance, egg or growth state.
  The simulation used Niko, Prego and Blip.
- Independent actual-resource WidgetManager runs completed all four
  tanks using the original story text extracted locally, including
  locks, pause/resume, results, story selection, Hall of Fame, and a
  Brinkley purchase from actual cumulative simulated earnings.
- Save codec tests exercise round-trip, malformed version/progress,
  invalid record data, rollback on write failure, pending story
  persistence and optional story pack validation.
- Two tests execute the actual browser adapter event handlers against
  a minimal DOM/storage double: preview, cancellation, validation,
  confirmation, exported JSON, and stale asynchronous read rejection.
  They do not claim live browser integration or visual verification.

## Remaining scope and fidelity

All Challenge rules use the existing reduced simulation; exact native
movement, random sequence, physics, overlapping attack targeting,
update order, and effects remain unverified. Price flash animation
and difficulty notification are simplified, and the source story
layout, bubbles, Bilaterus multipart art and special Cyrax talk-show
background are not frame-identical. The story text pack is optional
and local, not included in the release. Challenge result records and
reward writes are browser checkpoints, not native binary files.

The save UI is tested at the codec, handler and recording-renderer
integration layers only. Actual browser file-picker/download behavior,
GPU output, audible playback, full native settings and mid-level
save/resume still require verification. No original game assets,
source archive, extracted full prose or personal player backup is
distributed. Next major feature: Virtual Tank (persistent fish,
shell economy, daily shop and upgrades), then consolidated fidelity,
audio, controls and end-to-end browser acceptance.

## Final cumulative verification

Framework 31/31; game 152/152 (19 new tests). The complete source-resource
audit exited zero, loading all 326 definitions and decoding all 15 AU files.
Every recorded v0.13.0 result is unchanged. The Challenge continuation
uses the actual completed cumulative profile with 11197 shells after
all four Time Trial runs, not a funded test profile. The four challenges
finished on their first attempts via actual WidgetManager mouse clicks.

| Tank | Updates | Active seconds | Egg prices paid | Waves | Peak aliens | Shell reward |
|---|---:|---:|---|---:|---:|---:|
| 1 | 31422 | 879 | 12550, 14000, 15100 | 10 | 6 | 2000 |
| 2 | 33317 | 932 | 12050, 14400, 15700 | 10 | 2 | 5000 |
| 3 | 49515 | 1386 | 28800, 32700, 37600 | 14 | 3 | 10000 |
| 4 | 27579 | 772 | 55000, 56500, 58000 | 8 | 4 | 20000 |

The player earned 37000 additional shells, purchased Brinkley for 20000,
and ended with 28197 shells, 21 pets and four unlocked stories. The
story reader was exercised using the original prose extracted into a
temporary local file. Story navigation and both Challenge leaderboard
and personal records passed. The 1682-byte compact test backup was
imported into a separate empty storage adapter, then re-exported with
identical data. A malformed negative-balance backup was rejected with
the restored data unchanged. Actual file-picker/download behavior still
needs a live browser check; the DOM handler tests use a test double.

Machine-readable evidence: `verification/v0.14.0-resource-audit.json`.
No original assets, original story pack or personal backup is included
in the repository archive.

## v0.15.0 follow-up
Virtual Tank ownership, store, care, management and portable persistent aquarium state are implemented. See virtual-tank.md for current scope and limitations.
