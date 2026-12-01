# v0.9.0 — Tank 4 core gameplay

Classic-first partial port. The cumulative gameplay path now reaches
Tank 4-2 and the Tank 4-3 checkpoint. No proprietary original artwork,
audio, executables or original C++ files are distributed. The independent
PopLib repository remains v0.3.1.

## Original source references

References are to `source/WinFish/` in the supplied WinFish archive.

| Feature | Source evidence |
|---|---|
| Fourth aquarium slot layout, breeder $200, Oscar $1000, Ultra $10000, weapon $5000, eggs $3000/$25000/$50000/$75000/$99999 | Board.cpp:3973–4012 |
| One initial breeder with food-growth count 2 instead of two guppies | Board.cpp:2192–2199 |
| Breeder hunger 400–599, growth threshold 4–5, medium birth interval 1000–1399 | Breeder.cpp:21–26,697–736 |
| Medium growth sets birth counter 900 and next growth threshold 5–9; large birth interval 500–699 | Breeder.cpp:531–599 |
| Breeder gives birth to small guppy at x+5,y+10, no ordinary coin drop; paused during invasion | Breeder.cpp:344–345,860–898 |
| Guppy reaching large unlocks food and Oscar in Tank 4 | Fish.cpp:1740–1742 |
| Oscar purchase unlocks egg; on 4-2 onward unlocks weapon and Ultra | Board.cpp:4152–4165 |
| Ultra purchase unlocks weapon and egg | Board.cpp:4213–4221 |
| Ultra dimensions 160×160, hunger 600–799, treasure interval 200–449 | Ultra.cpp:485–498 |
| Ultra hunts Oscar below 500 hunger; eating adds 900 capped at 1300 | Ultra.cpp:47–60,118–140,209–400 |
| Treasure production at x+40,y+90; value $2000 | Ultra.cpp:107–115; Coin.cpp:737–742 |
| Bilaterus has two heads, six bones, initial 15-tick warp, changes heads after 1000 active updates | Bilaterus.cpp constructor, Update, ChangeHead |
| Each head has 100 HP, speed modifier .8, active head receives weapon*2+2 damage and hit cooldown 10 | BilaterusHead.cpp:20–57,389–431 |
| First defeated head is replaced by the other, second removes the whole enemy and awards a diamond | BilaterusHead.cpp:519–540; Bilaterus.cpp Remove |
| Bone atlas rows alternate 6/7 according to segment index | BilaterusBone.cpp DrawBone |
| Reflected energy ball hits active Bilaterus head for 30 | Missle.cpp:605–618 |
| Rhubarb floor y=355, low fish thresholds 260/270, 20-tick snap and impulse -20 or -30 at timer 5 | OtherTypePet.cpp:49–50,757–770,1122–1164 |
| Nimbus speed modifier .5, minimum y=320, tosses eligible coins and food upward | FishTypePet.cpp:105–109,1182–1217,1378–1416 |
| Niko position in aquarium four (145,260) | OtherTypePet.cpp:416–420 |
| Nimbus and Amp hatch | HatchScreen.cpp:293–299,375–380,518–527 |

## Implementation

- The fourth aquarium has source-specific shop positions, prices and
  unlock conditions. The two new regular stages use the original initial
  breeder and the breeder-to-guppy-to-Oscar-to-Ultra food chain.
- `Breeder` and `Ultra` participate in normal livestock updates, hunger,
  enemy target selection and game-over checks. Ultra is distinguished from
  smaller fish by its 160-pixel sprite/collision geometry.
- `Bilaterus.ts` models the active and passive heads independently and
  carries a six-segment body. Head switches preserve HP. The first head
  defeat does not end the invasion or pay a diamond. Laser and reflected
  energy-ball damage support active-head-only health changes.
- `Rhubarb` and `Nimbus` are selectable pets. Rhubarb's snap applies
  upward velocity to nearby low fish. Nimbus's reduced tossing model
  gives eligible coins and pellets a second ascent, preserves their
  value and excludes bombs. Food and money share the original object's
  identity in the Web implementation instead of being removed and
  recreated as in the original C++.
- Original aquarium, breeder, hungry breeder, Ultra, treasure, Bilaterus,
  and pet images are drawn using resource-backed commands; Amp's hatch
  uses its actual 160×60 atlas cell.
- Local version-1 checkpoints remain backward compatible. The first
  seventeen pets can be hatched; Nimbus is active in Tank 4-2. Amp is
  unlocked at the pending Tank 4-3 checkpoint, but is not yet playable.

## Verification

- Framework: 31 tests, unchanged. Game: 88 tests (13 new).
- Independent normal-action simulations:
  - 4-1: 11951 updates, 42 birth events, 3 enemy defeats.
  - 4-2: 27052 updates, 161 birth events, 25 collected treasures,
    8 first-head defeats and 8 completed Bilaterus defeats.
- The cumulative audit starts at the title with the actual original
  resources and a new profile, then proceeds through every supported
  stage by normal mouse input. It preserves the previous first three
  aquarium outcomes, including two recorded retries at 2-3. Both new
  stages pass on their first attempts.

| Stage | Updates | Result |
|---|---:|---|
| 4-1 | 14553 | Breeder economy, Oscar purchase, Nimbus hatch |
| 4-2 | 22402 | Ultra economy, 30 treasures, 6 first-head defeats, Nimbus toss observed, Amp hatch |

The audit reloads the checkpoint at each hatch, confirms seventeen
unlocked pets at Tank 4-3, and verifies the explicit pending notice.
All 326 resource definitions load and all 15 AU files convert.
Targeted tests separately cover breeder growth and birth, native shop
gates, Oscar-only Ultra diet, independent head HP, timed head switches,
first/second defeat, reflection, Rhubarb, Nimbus, and checkpoint reload.

## Known differences and next steps

The Bilaterus body is a reduced segment-following model, not a port of
the entire native bone physics state machine. Active-head collision is
implemented; native body-segment collision and attack behavior,
segment/head detachment effects and full native motion/animation
remain incomplete. Breeder and Ultra reuse the existing reduced movement
integration, and Ultra target and large-fish collision geometry needs
native trace comparison. Nimbus uses a simplified one-time toss curve;
its exact eligibility, lifetime, food and coin respawn behavior still
need comparison. Rhubarb's chase and animation are likewise approximate.
The current artifact includes native prices for all five Tank 4 levels,
but only implements 4-1 and 4-2; 4-3 through 4-5 and Cyrax are not playable
yet. Amp hatches but has no active behavior. No new game modes or
Overhaul changes were added.

Automated tests exercise the CPU model and original-resource recording
renderer, not the actual PixiJS browser framebuffer or SFX/music playback.
Native random streams, update order, exact visual comparison, profile and
mid-level saves, bonus shop and all later game modes remain pending.
The earlier environment restrictions on dependency installation and
browser validation remain unresolved. Intermediate releases are not
final playtest candidates.

Next: Tank 4-3 through 4-5, Amp, Gash, Angie and the original mixed-invasion
rules; then Cyrax and the Adventure ending. Keep the complete cumulative
regression test.

## v0.10.0 follow-up
Tank 4-3 through 4-5, Amp, Gash, Angie and the mastermind reveal are now connected in v0.10.0. See tank-4-complete.md.
