# v0.4.0 — Tank 1 gameplay and progression milestone

The first aquarium's five regular Adventure levels and its separate level-6
shell bonus round are connected. This is a source-guided partial preservation
port, not a claim of exact reproduction or a finished game. PopLib remains
v0.3.1 and the future InsaniquariumOverhaul remains separate.

## Original source references

All references below refer to the supplied WinFish source ZIP under
`source/WinFish/`.

| Feature | Source evidence |
|---|---|
| Egg prices $3000 and $5000 in levels 4 and 5 | Board.cpp:3881–3888 |
| Balrog initial health 130 and speed modifier 1.2 | Alien.cpp:78–82 |
| Level 5 starts with Balrog; after each spawn choose Balrog or type 9 | Board.cpp:1044–1045 |
| Type 9 expands to weak Sylv and Balrog | Board.cpp SpawnAlien |
| Multi-invader laser loop and 36-tick feeding delay after last enemy | Board.cpp:1550–1565, Unk12 |
| Alien countdown pauses while invaders remain | Board.cpp:916–923 |
| Itchy tracks aliens, acceleration and contact collision | FishTypePet.cpp:696–700,879–895,1033–1086,1245–1274 |
| Itchy ordinary alien contact damage 1 and attack sprite rows | FishTypePet.cpp:1941–1950,1963–1981 |
| Prego initial 930 ticks, 1230 for >5 guppies, 2000 for >10 | FishTypePet.cpp:62–65,511–537 |
| Prego reproduction pauses in battle; birth at x+7,y+25 | FishTypePet.cpp:340–342,524–535 |
| Prego pregnancy and turn sprite rows | FishTypePet.cpp:1983–2010 |
| Automatically spawn all unlocked pets when count <4, otherwise selected pets | Board.cpp:2177–2190 |
| Pet picker from the fourth unlocked pet, except bonus | WinFishApp.cpp SwitchToBoard |
| Default maximum 3 pets, 24 slot positions, original sprites and confirmation | ProfileMgr.cpp:391; PetsScreen.cpp; PetButtonWidget.cpp |
| Prego and Zorf hatch | HatchScreen.cpp:256–261,459–467; Board.cpp HandleBuyEgg |
| Bonus is level 6; tank 1 timer base 10 + level - 1 = 15 sec | WinFishApp.cpp IsBonusLevel; Board.cpp InitBonusLevel |
| Auto-start after 159 updates; shell drops every 10 updates; wait for shells to clear | Board.cpp:716–741 |
| Shell probabilities and 1–3.7 px/tick fall speed | Board.cpp BonusRoundDropShell; Coin.cpp:136–173 |
| Shell values 1,2,5,10,20; tenth in same-kind chain gets x25 | Board.cpp Unk09; Coin.cpp:705–742 |
| Collection flight to (290,315) over 5 or 15 ticks | Coin.cpp:347–364 |
| Profile progression to next tank, bonus adds reward | ProfileMgr.cpp NextLevel, AddShells; BonusScreen.cpp Init |

## Changes

- `Tank1Pets.ts`: Itchy and Prego simulation, selection validation and
  default three-pet set. Prego's breeding timer is suspended during combat.
- `Tank1Model.ts`: five level variants and multi-invader state. `alien`
  remains a backward-compatible first-alien accessor; `aliens` is the
  authoritative list. Removing one invader cannot resume feeding or reset
  the next-invasion countdown while another is active.
- `PetsScreen.ts`: original 24-slot coordinates, button artwork, selected/
  disabled states, first-five pet previews and a yes/no prompt for fewer
  than three selections. Only unlocked pets can be selected.
- `BonusRound.ts` and `BonusRoundScreen.ts`: original shell probability
  distribution, timed fall/expiry, collection flight, combo multiplier,
  countdown, reward and one-time progression to Tank 2-1.
- `Profile.ts`: version-1 records continue to load; accepts Tank 1-6 and
  Tank 2-1, with five pets unlocked. Reward applied once at progression.
- `ClassicGame.ts`: title/menu, five tanks and hatch transitions, selection,
  bonus, and explicit pending state for Tank 2-1.

## Verification

Framework tests 31/31; game tests 33/33. Nine new tests cover level
setup, pet limits, double invasion, pet attacks, reproduction, shell timer
and combo, checkpoint compatibility and two normal-action full-level runs.

Standalone level 4: 24,529 updates, 7 kills, 4 weapon upgrades.
Standalone level 5: 16,363 updates, 7 kills, 4 weapon upgrades, 16 births.

The optional original-resource audit (326/326 definitions and 15 AU
conversions) ran the entire first aquarium in one deterministic sequence
through WidgetManager, without forcing money, growth or victory:

| Level | Updates | Outcome |
|---|---:|---|
| 1-1 | 5167 | Stinky hatch |
| 1-2 | 6557 | Niko hatch |
| 1-3 | 12767 | Itchy hatch |
| 1-4 | 16980 | Prego hatch; Balrog and Itchy drawn |
| 1-5 | 18337 | Zorf hatch; dual battle and Prego drawn |
| 1-6 | 686 | 439 shells earned; 639 total; saved Tank 2-1 |

The audit also verifies the under-three-pet confirmation can be cancelled,
a fourth selection is refused, unlocked scaled pet art and shell art emit
draw commands, and final checkpoint reload is correct. No original game
assets are distributed; input ZIP is read into temporary fixtures.

## Remaining differences

- Native movement, random stream, collision/priority ordering, exact
  hitboxes and battle visuals are still approximate or unverified. The
  Balrog implementation shares common Sylv movement; Itchy and Prego
  wandering uses a reduced movement state machine.
- Pet button holes, hover transitions, and exact compositing are not
  pixel-identical. Original HelpScreen, full profile management, options,
  native saves, scores, bubbles, shadows, floor lighting, module music,
  and other visual effects remain incomplete.
- Bonus scoring and progression are implemented, but the bonus intro,
  combo floating notes, bucket animation, SFX pitch variations, native
  results screen, bonus purchase transactions and pet-limit upgrades
  are incomplete. The result uses an interim original-art notice.
- Zorf hatches but has no gameplay AI yet. Tank 2-1 is a checkpoint,
  not a playable second aquarium.
- Browser-local level checkpoints do not save the running tank or
  native binary data.
- All tests are CPU/recording-renderer checks; no live browser GPU or
  sound playback was verified. The previous npm/network/local browser
  constraints remain. The user does not need to manually test each
  intermediate tag, but consolidated final browser and native comparison
  tests remain essential.

Next: refactor level config and aquarium backgrounds to support Tank 2;
implement Zorf, star potion, Starcatcher and Gus; then complete the second
aquarium and later content. See classic-acceptance.md.

## v0.5.0 follow-up
The Tank 2-1 checkpoint now enters the second aquarium. Zorf and new tank mechanics are connected through 2-3; see tank-2-core.md.
