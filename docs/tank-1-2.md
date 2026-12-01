# v0.2.0 — consecutive classic Adventure levels

This is still the classic port. No Overhaul-specific UI or gameplay changes
are introduced. It depends on the unchanged poplib-web v0.3.1.

## Source evidence

| Area | WinFish source |
|---|---|
| Start with two guppies, $200, two eaten-food points | Board.cpp:2167–2220, 2674–2714 |
| Level 1-2 weak Sylv, first countdown 1750, egg $500 | Board.cpp:3843–3876 |
| Food quality $200; quantity $300; quantity/egg unlock after quality purchase | Board.cpp:3857–3859, 4121–4150; Fish.cpp:1700–1709 |
| Food quality restores 500/700/1100 hunger and adds 1/2/3 growth points | Fish.cpp:723–735, 779–813 |
| No beginner starvation grace in level 1-2; normal game-over | Fish.cpp:936–981; GameObject.cpp ShouldDie; Board.cpp:1111–1125 |
| Warning dialogs, spawn coordinates, 3000-tick subsequent countdown | Board.cpp:945–1013, 1094–1095 |
| Weak Sylv health 50; damage 6 per valid shot; hit flash 10 | Alien.cpp constructor, 526–659 |
| Chase and fish collision | Alien.cpp:869–914, 970–1014 |
| Diamond reward and feeding delay after battle | Alien.cpp:1271–1277; Board.cpp Unk12 |
| Hunger and coin timer pause during alien presence | Fish.cpp:430–432, 936–940 |
| Stinky ground y=360, speed modifier 1.2, chase/collision, shell animation | OtherTypePet.cpp:47–78, 180–284, 438–475, 604–617, 669–711, CollideWithObject |
| Coin collection by pet immediately credits money | Coin.cpp:770 onward |
| First-level bottom coin lifetime 150 vs later 20 ticks | Coin.cpp:148–173 |
| Egg crack animation, skip, hatch at 141 and continue unlock at 170 | HatchScreen.cpp constructor, Update, Draw, DrawOverlay |
| Advance and unlock Stinky/Niko | Board.cpp:3341–3360; ProfileMgr.cpp UnlockPet, NextLevel |
| Fresh profile has 200 shells | ProfileMgr.cpp UserProfile::Init |

## Implementation

- `Profile.ts`: validated version-1 progression records, keyed by exact player
  name. The initial profile has 200 shells; completed tanks advance the level
  and unlock Stinky (ID 0), then Niko (ID 1). No native binary .dat compatibility.
- `HatchScreen.ts`: uses original incubator artwork, egg strips, pet sprites,
  shard animation, titles, description and continue/menu controls. Shows
  saved text only after a successful storage write.
- `Tank1Model.ts`: extends the prior stable API with a level argument; level 1
  remains the default. Level 2 has new hunger, economy, upgrades, warning,
  combat, and defeat logic.
- `Level2Entities.ts`: first implementation of Stinky and weak Sylv.
- `Board.ts`: original shop positions, new upgrade icons, pet/alien sprites
  and laser layers.
- `ClassicGame.ts`: consecutive tank/hatch transitions; the next level after
  Niko explicitly reports that Tank 1-3 is pending.

The checkpoint deliberately stores only completed-level progression. It is
not a snapshot of a running aquarium. Reloading restarts the current level.
No claim is made that it matches the original native player selection,
registry, scoring, or saved-game binary format. The browser uses localStorage
on its own origin; choosing a different player name creates a separate
checkpoint. Storage failure is reported and the hatch screen indicates session
progress only.

## Verification

- `npm test`: 16/16 game tests, including the original 10 regression tests.
  A full deterministic level-2 normal-action simulation won after 9,689
  updates, defeating 3 aliens with 27 successful hits.
- Real-asset command/input audit: 326/326 manifest definitions, 15 AU
  conversions, title, selector, first tank, Stinky hatch, second tank, Niko
  hatch, both checkpoint reloads, and explicit pending-level behavior.
  Level 1 took 5,167 updates; level 2 took 6,557 updates and defeated 2 aliens
  with 18 valid hits. Both rounds use ordinary actions via WidgetManager.
- Source archive assets are decoded only in a temporary directory. Neither
  game art nor original executable/DRM content is included in Git.

Run the real-asset audit with the original ZIP, Node and Pillow:

```sh
npm test
python3 tools/check_game_resources.py "../Insaniquarium Deluxe.zip"
```

## Remaining gaps

The port is not pixel- or tick-identical to the original. Weak Sylv movement,
spawn/death effects and target selection are source-guided subsets; Stinky
wander and chase are approximations. Mixed object z-order, original RNG,
native mouse-hit masks, tutorial timing, bubbles, shadows, floor lighting,
original audio mixing and MO3 music remain unfinished. The laser visuals use
the original atlas and layer colors but do not reproduce all native shot effects.
The original warning dialogs use the interim dialog implementation. Hatch
ambient bubbles, exact overlays and full original user/profile management are
not yet ported. Niko is unlocked and hatches but does not produce pearls in
gameplay until the next level is implemented.

The earlier environment failed npm network access and blocked browser
navigation; this release reuses the already-built framework and does not
claim a successful live PixiJS/Canvas2D rendering or sound playback test.
The integration audit uses RecordingRenderer with real source-resource
dimensions and metadata, not a GPU screenshot comparison.

Next: Tank 1-3, Niko pearl behavior, Oscar carnivore, stronger Sylv, weapon
upgrades, and save/profile fidelity.

## v0.3.0 follow-up
Tank 1-3 now follows the Niko hatch. The limitations and results above describe v0.2.0; see tank-1-3.md for current scope.
