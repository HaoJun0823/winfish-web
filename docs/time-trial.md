# v0.13.0 — Time Trial

This checkpoint adds the classic Time Trial mode to the existing first
Adventure, repeat Adventure, 24-pet core behavior, and sequential bonus
shop. The game remains a source-guided partial preservation port.
PopLib is independently versioned at v0.3.1.

## Source references

All references below point to the user's supplied WinFish archive,
`source/WinFish/`.

| Feature | Original source |
|---|---|
| Unlock Time Trial when the first Adventure aquarium has been completed | GameSelector.cpp:409–422 |
| Tank chooser unlocks aquarium i when profile tank >= i+1 (or finished game); 2x2 position layout and thumbnail indices 1,2,4,5 | TankScreen.cpp constructor, AddedToManager, Draw |
| Non-Adventure modes use level 5, initial cash 200 and invasion timer 3000 | Board.cpp:2686–2711 |
| Two initial guppies in tanks 1–3, one breeder in tank 4 | Board.cpp:2192–2220 |
| Time limit 300 seconds in tank 1; 600 in tanks 2–4 | Board.cpp:2229–2235 |
| Native active-time source uses frame time multiplied by game update count | Board.cpp Unk01 |
| End when integer elapsed seconds exceed the duration; settle in-flight pickups, record score | Board.cpp:700–710; Unk04, Unk10 |
| Time Trial egg initial $100; random unlocked absent pet excluding Presto; price doubles; maxes out if none remain | Board.cpp:4071–4074,3238–3261,4704–4720 |
| HUD mode label and countdown | Board.cpp:1235–1263 |
| Standard game over if livestock die | Board.cpp:1113–1125 |
| Time's Up dialog and result transition | WinFishApp.cpp DoTimesUpDialog, DIALOG_TIMES_UP |
| Score is remaining cash; shell reward floor(score*5/100), display best | BonusScreen.cpp:609–617,640 |
| Personal best uses strictly greater score | ProfileMgr.cpp WriteTimeTrialScore |
| Four descending local top-five lists; native default names and scores | HighScoreMgr.cpp MakeDefaultHighScores, RecordTimeTrialHighScore, FindInsertionPos |
| Hall of Fame page layout and personal record pages | HighScoreScreen.cpp |
| Correct Adventure/Time Trial background IDs are 1,2,4,5 and 6 for Cyrax | Board.cpp:4081–4090 |

## Implementation

- A mode parameter on the existing model and Board selects Time Trial.
  It reuses level-five economies and enemy patterns without editing the
  established ordinary Adventure logic. Time Trial cannot enter the
  final boss or trigger the Adventure beginner rescues and hatch flow.
- The clock advances only during simulation updates, not while paused.
  At 28 ms per update, the native strict integer-seconds comparison
  produces the terminal tick 10750 for tank 1 and 21465 for tanks 2–4.
  This includes the final displayed 0:00 second. The test deliberately
  follows that source behavior rather than a different rounded deadline.
- At timeout, the model credits picked-up, not-yet-settled coins, clamps
  cash and emits one terminal event. Uncollected coins are excluded.
  The board freezes. Death before timeout is a game over, not a reward.
- Random pet eggs reuse the pet factory and existing per-pet tick/render
  paths. The pool excludes locked pets, Presto and already-present
  forms. There is no three/four-pet cap on egg purchases; the cap applies
  to initial selection. A maxed-out egg cannot debit cash. Purchased
  pets remain in the current tank and do not alter permanent ownership.
- A source-layout TankScreen selects unlocked aquariums and starts the
  existing PetsScreen. The Time's Up notice leads to the bonus results
  widget, displaying score, personal best and the 5% reward. Its
  existing six-item shop is available; continuing returns to the mode
  selector instead of advancing Adventure.
- A validated optional four-score array extends v1 profile JSON.
  A separate browser-local leaderboard JSON record stores the original
  top-five lists and subsequent scores (strict descending insertion,
  ties after earlier equal scores). The Hall of Fame includes Time Trial
  and its personal records; Challenge/Adventure record pages are not
  implemented in this milestone. First Adventure and repeat checkpoints
  remain backward compatible.
- This release also corrects the background index mapping of Tank 3
  and Tank 4 in Board and shell bonuses to the actual native 4 and 5.
  Prior audits mistakenly expected 3 and 4. No economy or enemy changes
  are required for that art correction.

## Independent verification

Framework: 31/31. Game: 133/133 (12 new).
Tests isolate unlock gates, clock boundary and pause, pending coin
settlement, random egg exclusion/price/max, defeat, scoring, leaderboard
and profile persistence. Four full ordinary-action model runs completed
using the actual 28ms ticks and a seeded substitute RNG, not accelerated
timers or injected resources. These used a test roster with all 24 pets
unlocked, and a normal starting selection of Niko/Prego/Blip.

| Tank | Updates | Final cash | Random eggs |
|---|---:|---:|---:|
| 1 | 10750 | 48525 | 3 |
| 2 | 21465 | 18225 | 3 |
| 3 | 21465 | 1545 | 3 |
| 4 | 21465 | 92466 | 3 |

The identical ordinary-action strategy is also used through the actual
WidgetManager input and source resource renderer. That test starts from
a completed 20-pet profile rather than the all-24-pet isolated model
fixture. Scores need not match because the eligible pet pool and input
path differ.

## Remaining scope and fidelity

The timed mode deliberately shares the reduced native fish, pet,
collision and battle states from Adventure. Random streams, exact
widget update order, motion, effects, native audio and source pixel
parity remain unresolved. The original chooser crease/bolt decoration,
timer typography, result animation and Hall of Fame visuals are
source-guided, not frame-identical. The original high-score manager
uses binary userdata files; the Web version uses local JSON, not
native save compatibility or an online leaderboard. The two storage
writes (profile and shared records) are not a transactional database.
The result award is committed at the terminal event, before the
player clicks through the notice; this is a deliberate Web checkpoint
decision to avoid losing/repeating the reward during the result UI.

Exiting or reloading a live Time Trial currently discards that attempt;
native mid-level snapshots and resume remain pending. The actual browser
PixiJS GPU output, sound/music playback and touch controls are not
verified in this environment. The cumulative CPU/RecordingRenderer
audit is not a manual or native-equivalence test. Challenge, Virtual
Tank, full high-score pages, native profile/settings and complete
classic acceptance remain the next tasks before v1.0.0-classic.

## Full resource-backed verification

The cumulative audit completed successfully. All recorded v0.12.0
outcomes are unchanged; all 326 resource definitions load and all 15 AU
files decode. The earlier Adventure, boss, ending, Bonus Adventure and
shop checks pass before the new mode. From the actual cumulative player's
finished profile, the test selects each Time Trial tank and its initial
Niko/Prego/Blip roster, opens the actual pause menu, verifies sixty
paused updates do not advance the game clock, resumes, buys three random
pets via the egg slot, and finishes through normal simulated mouse input.
Each timed aquarium passes on its first attempt.

| Tank | Updates | Final cash | 5% shells | Cumulative shells |
|---|---:|---:|---:|---:|
| 1 | 10750 | 2505 | 125 | 8186 |
| 2 | 21465 | 5625 | 281 | 8467 |
| 3 | 21465 | 1695 | 84 | 8551 |
| 4 | 21465 | 52920 | 2646 | 11197 |

The audit verifies the Time's Up dialog, results and reward persistence,
personal bests, correct source backdrop IDs, top-five score persistence,
the Hall of Fame and personal record screens, and return to the selector.
It confirms the Time Trial runs do not alter Adventure progress, unlocked
pets or finished-game status. The cumulative player receives real
simulated earnings, not an injected test balance. The separate earlier
funded shop fixture remains unchanged. Machine-readable evidence:
`verification/v0.13.0-resource-audit.json`.

All results are CPU and RecordingRenderer verification, not an actual
PixiJS framebuffer or sound comparison.

## v0.14.0 follow-up
Challenge, story collection and portable checkpoint UI are implemented; see challenge-and-backup.md. Virtual Tank remains pending.
