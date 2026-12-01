# v0.20.0 — Player directory and live run checkpoints

This is a classic-first engineering checkpoint paired with the
unchanged PopLib Web v0.4.0. No original resources are bundled.

## Source anchors

| Feature | WinFish source |
|---|---|
| Case-insensitive profile names | ProfileMgr.cpp InsertProfile, RenameUser, DeleteUser |
| Profile cap of 200 and old-profile eviction | ProfileMgr.cpp CapMaxUserCount |
| New-user starting wallet and unlock state | ProfileMgr.cpp UserProfile::Init |
| Per-user save paths by game mode | ProfileMgr.cpp UserProfile::GetSaveGameFilePath, lines 604–622 |
| Player selection, creation, rename and delete | UserDialog.cpp:36–66; WinFishApp.cpp RenameUser/DeleteUser |
| Persist/remove unfinished game | Board.cpp:2294–2305 |
| Board save version 54 and pointer fixups | Board.cpp:2307–2319, SyncGameData |
| Verify Adventure saved tank/level on read | Board.cpp:2327–2336 |
| Rebuild board on load | Board.cpp:2613–2667 |
| Restart discards previous save | WinFishApp.cpp:1960–1972 |

## Browser player directory

`ProfileManager` enumerates the existing `winfish-web:classic:v1:`
storage keys. No new user account, remote service or duplicate profile
index is required. Existing version-1 player saves remain discoverable.
A separate key remembers the selected profile. New names use the
existing Latin bitmap-font limit of 15 printable characters; name
collisions are checked case-insensitively. Older installations could
have created two case variants; the directory lists both exact keys
and requires an explicit selection or rename instead of merging them.

Create, rename, delete and select use bounded localStorage operations.
Rename moves the full validated profile, including all modes, fish,
settings and personal records, to its new key. Deletes require explicit
confirmation in the host UI. The 200-player cap is based on the native
source; unlike the native automatic least-recently-used deletion, the
Web port refuses new creation until the user exports/deletes a profile.
A malformed saved player is listed as unreadable and not overwritten
by ordinary selection. Profile operations roll back changed keys after
a storage write failure where the browser permits rollback.

The setup page offers a player list and create/rename/delete controls.
Selecting a player flushes the currently running checkpoint before
disposing its resources. A new or selected player loads when the
user clicks Load classic game with the local installation selected.
If the flush fails, switching is blocked. Delete intentionally does
not re-save the deleted player. The existing single-player export and
import UI includes live runs and validates before writes. Importing
a new case-colliding name is rejected. Imports replace the named
profile and the two shared local leaderboards, as before.

Personal achievements/settings/wallets are isolated per player.
The local Hall of Fame remains shared, and historical leaderboard
display names are not rewritten when a profile is renamed or removed.
No native users.dat/userN.dat import, native shell-transfer dialog,
Windows registry integration, or multi-profile archive format is
implemented yet.

## Unfinished run format

The optional `liveRuns` field extends the existing v1 profile.
It holds at most one unfinished run for each of:

- `adventure`: either the regular Adventure/Bonus Adventure board
  or the current shell bonus round.
- `time-trial`: its chosen tank and full active board state.
- `challenge`: its chosen tank and full active board state.

This mirrors the native per-mode file organization; the Web file
format is deliberately not the native binary version-54 DataSync
format. Virtual Tank retains its existing separate model snapshot.

`RunSnapshot.ts` uses explicit schemas for the board, bonus round
and approved entity types. Each entity has a numeric reference index
and an approved class tag. It preserves all modeled scalar state,
pet cooldowns and selected pets, unlocks, food and money, livestock
species and growth, corpse revival timers, bosses and casualties,
alien forms, Bilaterus heads/bones, missiles, reflected energy balls,
Stanley projectile targets, shell combos and collected-object flight.
Shared targets are restored as the same object, rather than repeated
copies. Class tags map only to known prototypes and exact fields;
no arbitrary constructor name, executable function or property can
be introduced by a JSON backup. The known configuration is rebuilt
from the tank and level. Number/type/size, reference, class,
progression, mode and pet-unlock checks run before accepting a save.

The live snapshot codec is a versioned allowlist: future new
simulation fields or entity classes must be deliberately added to
the schema, with appropriate migration. Normal input hold and
queued SFX/message events are intentionally not replayed. A pause
menu is not stored as a widget; restore returns to the playable
board. Pending loan/rescue/tutorial warning states recreate their
notice, with the board paused until the player acknowledges it.
Shop widgets are reconstructed from unlocked slots with the reveal
animation completed. Widget focus/hover, transient presentation,
background music position and exact animation state of the UI are
not part of the logical save.

The browser starts a new run with a dedicated serializable 32-bit
LCG state. Its state is captured and reattached to the model and
Psychosquid callbacks, so restoring does not consume a fresh
sequence. This is the Web RNG, not a claim of native MTRand parity.
Embedding/test callers can inject a random function; unless it has
a snapshotState method, it cannot be serialized and the restore
uses the supplied fallback. Existing cumulative source-guided
regression scenarios continue using their original injected RNG.

## Save lifecycle

The browser enables `persistRuns: true` on ClassicGame. A new
run saves immediately, and active runs save every 180 logical
updates (5.04 simulated seconds). A pause menu, return to selector,
hidden-tab entry, explicit Save now, export, profile switch and session shutdown
also flush the active state. Selecting a mode with an unfinished
run shows Continue Saved Game. Continue restores it; No discards
that mode's saved run and starts the normal selection flow. A
restart starts the current board again. Returning to the selector
retains the current board; other mode slots are unchanged.

The embedding option is opt-in to preserve the earlier model-only
and deterministic regression callers. When the browser captures
a snapshot, it validates it before writing the complete profile
as one localStorage value. If capture or write fails, the previously
saved snapshot is retained and the host reports the error.
The latest 180-update interval is the crash-loss window; abrupt
process termination or browser storage eviction cannot guarantee
a final flush.

Terminal `won`, `gameover`, or `times-up` events clear the matching
mode's saved slot before saving the reward/progression. Bonus
completion clears the Adventure bonus snapshot before crediting
shells. This prevents normal reload from replaying an already
committed result. A manual import of an older backup is explicitly
a restoration of earlier progress, not a server anti-cheat ledger.
Terminal snapshots themselves are not accepted. Profile settlement
and its cleared slot use the same JSON record; the shared
leaderboard remains separately stored as in prior releases.
If storage fails, the committed previous profile remains the
recovery point. This is not a fully transactional multi-tab system.

A single live run is bounded to 768 KiB, all slots to 850 KiB,
and the overall portable backup to 1 MiB. The model permits a
finite maximum number of records and bounds scalar values.
A temporarily negative settled cash balance is valid only when backed by collected coins still in flight to the money counter (the existing model spends pending money before collection flight ends). Unusually huge simulations may exceed the limits; the last
valid checkpoint is retained instead of silently truncating entities.
Malformed backups do not modify the previous stored data.

## Verification

Fourteen new model and directory tests and two DOM handler tests
cover legacy discovery, case collisions, cap behavior, corrupt
profiles, write rollback, rename/delete, selection safety, all
13 board family combinations (Adventure tanks 1–5 plus four tanks
each in Time Trial and Challenge), four bonus-round tank types,
all 24 selected pets, regular livestock types, active bosses,
in-flight coins, missiles and reference identity, pending notices,
serializable RNG, independent mode slots and portable restore.
A malformed graph, unknown class/field, invalid target, mismatched
progression and prototype-injection key are rejected before writing.

The separate original-resource widget scenario uses a fresh
200-shell player and a distinct completed-profile fixture (all pets
and challenge tanks unlocked, not organically earned in this
scenario). It feeds fish normally, verifies the first periodic
autosave at update 180, explicitly saves at update 250, constructs a
fresh controller with already loaded resources, restores exact
state and advances one matching update. It opens and saves all
three mode slots, exports/imports, continues through real selector
dialogs, declines an old Adventure save, restores a moving shell
in Bonus Adventure's bonus round, renames the player and checks
the other player's save is unchanged. Targeted terminal boundary
tests accelerate the Time Trial end and bonus transition to
verify slot clearing and single reward credit; they are not
additional organic full-mode playthroughs.

A separate probe is attached to the existing full resource
regression: at board transitions and every 600 updates, capture
and restore an unfinished board/bonus state without perturbing its
input or random stream. The actual original resource rendering
still uses RecordingRenderer, not a live browser framebuffer.
Full browser reload, real localStorage quota/eviction/multi-tab
behavior, audible playback, GPU output and exact native parity
remain pending. No original resource or personal checkpoint files
are distributed.

## Final cumulative verification

Framework 35/35, game 230/230 (16 added). The complete local
resource audit exited zero, loaded all 326 resource definitions,
decoded 15 AU files, and preserved every prior evidence field
from v0.19.0 exactly.

The cumulative normal-action regression performed 1277
snapshot round trips: {'adventure': 906, 'bonus': 7, 'time-trial': 126, 'challenge': 238}. It observed
39 distinct entity class tags and the
largest snapshot was 62492 bytes. The first run
of this probe found a legitimate negative settled-cash balance
at Tank 4-3 update 3000: the model permits spending money from
already-collected coins before their travel to the counter ends.
The validator now admits that state only if the pending money
covers the debit. A focused regression test verifies the
negative balance, reference graph and subsequent credit.
The final full probe run passed.

The separate widget fixture saved update 250,
confirmed periodic autosave at 180, saved
three mode slots ({'adventure': 400, 'trial': 260, 'challenge': 260}), and exported a
11228-byte backup. Profile switching, rename,
resume, discard, shell bonus restore and terminal slot clearing
passed. Terminal times and bonus completion were accelerated
in the targeted fixture. See
`verification/v0.20.0-resource-audit.json` for the exact records.

The prior intermediate fixture also exposed the existing
Time Trial finish condition: it ends when the elapsed whole
seconds exceed its configured duration, not at equality.
The snapshot validator and terminal test now follow that
condition, preserving the final subsecond interval. Actual
browser storage/renderer/audio behavior remains unverified.

## v0.21.0 scope update
Native `.dat` import/export is accepted out of scope. The portable Web JSON format is the supported checkpoint format. See [localization](localization.md) for the optional per-player language field.
