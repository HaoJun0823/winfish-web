# v0.22.0 — Adventure records, trophies, help, shell transfer

This checkpoint extends the previous classic game and the three
JSON language catalogs. PopLib Web v0.5.0 remains unchanged.

## Source anchors

| Feature | Native source |
|---|---|
| 21 Adventure lists, one regular leader, top 3 boss survivors | HighScoreMgr.cpp MakeDefaultHighScores, RecordAdventureHighScore, AddScoreToList |
| Native level index | WinFishCommon.cpp GetLevelIndex |
| Personal best lower time / higher survivor count | ProfileMgr.cpp UserProfile::WriteAdventureScore |
| Record score on egg completion | Board.cpp 3293–3323, 716–734 |
| Native record clock | Board.cpp Unk01/Unk02 |
| Four pages of Hall of Fame | HighScoreScreen.cpp DrawGameModePage, DrawPersonalRecordsPage |
| Silver/gold display | GameSelector.cpp 228–243 |
| Gold preview after all first 32 stories | BonusScreen.cpp DrawMisc1, around 367–371 |
| Final story and gold unlock after all six bonus items | WinFishApp.cpp 2437–2497 |
| Instructions plus 8 help topics | HelpScreen.cpp Draw, DrawInstructionsPage, DrawTheBasicsPage through DrawCreditsPage |
| Transfer gate and wallet mutation | WinFishApp.cpp DoGiveDialog, ApplyGiveShells; ProfileMgr.cpp AddShells |

## Records and save semantics

`AdventureRecords.ts` stores 21 independent lists. Four regular
tanks have five levels each. A normal level retains the fastest
one record (including the original default name and time). The
final boss stores the three highest survivor counts and starts
with an empty list. Strict comparison means ties do not displace
an equal single regular record; the boss list can contain ties
when there is room. Repeated completions can enter the boss list,
as in the native implementation.

A player's optional `adventureScores` array holds 21 personal
bests, initialized to -1 only when a first result is recorded.
The regular score uses the existing model's elapsed whole logical
seconds (28ms per update); the boss uses its surviving-pet count,
not elapsed time. Only a completed Adventure/Bonus Adventure
board contributes. Challenge and Time Trial still record their
own scores. The regular board result is recorded at egg
completion, before any Bonus Adventure shell round. It is not
credited again on that shell round's completion.

The model clock is source-guided but no byte-exact comparison
of native timer origins and pauses has been established. The
new record field does not manufacture prior results for old
profiles. The local Adventure leaderboard has a separate
storage key and is optional in the existing v1 JSON backup.
A newer backup containing it validates all 21 lists and restores
them along with the two previous shared leaderboards. An older
backup without the field does not erase a newer shared Adventure
leaderboard; its own missing personal history remains missing.
All writes follow the existing browser-local storage failure
policy, not a cross-tab transactional database.

The Hall of Fame adds the Adventure tab at the original first
button slot. It uses a two-column, four-tank layout and a
completed-profile boss survivor section. The personal page now
contains all 20 ordinary level times, boss survivor best and the
four Time Trial/four Challenge records. The previous initial
Time Trial tab is retained for continuity with the Web port.
User names and stored numeric scores remain unmodified by
localization.

## Trophies

`earnedTrophy` derives the selector trophy from the existing
six-item bonus shop progress and final story ID 32. No separate
redundant save flag is needed for the Web representation.
Silver appears only after all six purchases. Completing the first
32 story entries and all six purchases makes the final story
eligible on the next Challenge story grant. The gold trophy
appears once that story is actually unlocked. The bonus results
screen follows the native preview rule and shows a gold trophy
when all first 32 stories have been collected and no bonus items
remain. The existing story group/purchase progression is kept.
The selector uses the original trophy images and localized hover
message; native randomized sparkle animation is not added here.

## Help

The selector's Help button opens a real screen. It follows the
native page order: instructions, basics, upgrades, pets, game
modes, virtual tank, virtual fish, virtual tank configuration,
and credits. The new layout uses concise independently authored
summaries and original local sprite resources, rather than
redistributing original manual text. Previous/Next and an
Instructions shortcut navigate the pages. The current page is
retained within a game controller. All displayed instructional
text and headings use the three language dictionaries. Credit
names remain unchanged.

This is a source-guided help presentation, not a frame-for-frame
reimplementation of the native bubble, wave and three-column
animated instruction page. The first Adventure can still start
directly (the optional instructions page is accessible through
Help), and the original OS screensaver entry is explained as
the Web port's isolated observation preview. Help from the
in-game native Options dialog remains a UI parity follow-up.

## Transfers

The browser setup page includes a local player-to-player shell
transfer panel, with explicit source and recipient and a positive
integer amount. The source must have completed the first tank or
the full Adventure, as in DoGiveDialog. The operation reloads
validated source and target profiles, rejects self-transfers,
missing recipients, insufficient balance or invalid amounts.
Unlike the native clamping behavior, a transfer that would
overflow the recipient's 9,999,999-shell cap is rejected instead
of destroying shells. Two wallet writes roll back on failure
where storage permits. The confirmation can be cancelled without
writes. Before a confirmed transfer the host flushes the active
checkpoint; on success it disposes the game without re-saving
the stale wallet, so the next load uses the transferred balance.
Progress, names, pets, virtual inventory and mode snapshots are
not transferred. LocalStorage is not crash-atomic across two keys
or coordinated across tabs; simultaneous edits are not guaranteed.

The native .dat format remains out of scope. No new original
assets or copyrighted source files are distributed.

## Final verification

PopLib Web 38/38 and WinFish Web 245/245 automated tests passed
(9 additional game tests). Each of the three locale dictionaries
contains 760 keys and matching numbered placeholders.

The full actual-resource recording-renderer audit completed with
326 resource definitions, 15 AU decodes and all 1,277 existing
snapshot round trips. The normal-action cumulative Adventure
path produced all 21 personal results, including 15 surviving
pets at the final boss. All 21 shared lists contain a result.
A separate collector fixture with all six bonus purchases and
32 stories displayed the silver image, then received story 32
(zero-based) and displayed the gold image. The results preview
rule was independently verified. This fixture does not represent
33 organic Challenge wins or a full repeated Bonus Adventure.

Both Chinese widget scenarios exercised all nine help pages,
the Adventure Hall of Fame tab, and the previous screens.
Each recorded 607 text calls, using 743 simplified / 742
traditional synthetic glyph-cache entries across 11 font
definitions. The actual system-font and GPU pixels are not tested.

Relative to v0.21.0, only the expected evidence fields changed:
backup size (+803 bytes in the Adventure and Virtual Tank fixtures
for new records) and expanded localization coverage. All recorded
gameplay, progression, economy and prior snapshot outcomes are
identical. See `verification/v0.22.0-resource-audit.json`.

Known remaining work includes a full repeated Bonus Adventure
cycle, native timing and pet behavior parity, in-game help entry,
browser GPU/Unicode appearance and audible music acceptance.
