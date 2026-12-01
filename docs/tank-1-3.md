# v0.3.0 — Tank 1-3

The classic reference port now runs the first three Adventure levels in sequence.
InsaniquariumOverhaul remains a future independent project. PopLib is unchanged
at v0.3.1.

## Original source references

All locations below refer to the supplied WinFish source archive, under
`source/WinFish/`. Unit tests isolate rules from their simulation and rendering.

| Rule | Evidence |
|---|---|
| Strong Sylv, $2,000 egg fragment | Board.cpp:3877–3880 |
| $1,000 Oscar, $1,000 weapon, original menu positions | Board.cpp:3849–3859, 4520–4523 |
| Large guppy unlocks food quality/quantity and Oscar | Fish.cpp:1711–1716 |
| First Oscar purchase unlocks weapon and egg | Board.cpp:4152–4166 |
| Weapon level initial 2, upper bound 12 | Board.cpp:2708, 4222–4229 |
| Holding mouse for rapid fire at maximum weapon | Board.cpp:824, 4693–4701 |
| Strong Sylv health 60 and speed modifier 1.6; damage = weapon level × 3 | Alien.cpp constructor, 526–658 |
| Oscar hunger 600–799 initially, +900 per small guppy eaten, cap 1300 | Oscar.cpp:38–45, 58–67 |
| Oscar produces diamonds at the ordinary coin interval | Oscar.cpp:143–152, Fish.cpp:1545–1547 |
| Oscar chases only small guppies and uses distinct collision rectangle | Oscar.cpp:245–458 |
| Oscar purchase starts at y=40 with downward velocity 23–27 | Board.cpp:5278–5291 |
| Oscar counts as surviving fish | Board.cpp HasAnyFish |
| Stinky and Niko automatically accompany the player while fewer than four pets unlocked | Board.cpp:2177–2189 |
| Niko in tank 1 at (95,253), open at 1224 ticks, pearl at 1233, close at 1440, reset at 1450 | OtherTypePet.cpp:395–436, 618–634 |
| Niko pearl remains stationary and expires after 217 ticks; collected pearl updates shell sprite | Coin.cpp:112–119, 606–616; OtherTypePet.cpp:1004–1028 |
| Niko pearl is worth $250, distinct from ordinary $500 pearl | Coin.cpp:731–747 |
| Itchy hatch title, pet image and description | HatchScreen.cpp Draw |

## Changes

- Niko's timed pearl cycle, collection, expiration, audio events and shell sprite.
- Oscar uses the shared fish atlas row 4, hunts small guppies rather than pellets,
  has separate hunger and produces diamonds. It counts in game-over detection
  and can be attacked by aliens.
- Third-level shop slots are unlocked in their native order; upgrades and
  dynamic egg price are connected to the original bitmap toolbar.
- Sylv supports both weak and strong variants, configurable damage, knockback
  and hit cooldown. Basic maximum-level hold-to-fire is supported.
- Itchy hatches after the third completed level and the version-1 checkpoint
  advances to Tank 1-4. Older progress records remain readable.
- The audit now runs three consecutive levels through WidgetManager input,
  rather than only testing isolated functions.

## Results

- Game tests: 24/24; framework tests: 31/31.
- Standalone level-3 normal-action test: 10,709 updates, 3 aliens defeated,
  7 pearls collected; buys an Oscar, a weapon upgrade and all egg pieces.
- Full original-resource/recording-renderer input audit: 326/326 resources,
  15 AU conversions. Level 1: 5,167 updates; level 2: 6,557; level 3: 12,767.
  The third-level input run defeated 4 aliens, collected 9 pearls and
  hatched Itchy. It also checked that Oscar and collected pearl draw commands
  were emitted, and reloaded the stored three-pet checkpoint.
- No real game art, executable, sound or C++ source is shipped in the ZIP.

## Explicit limits

The gameplay code remains a source-guided partial port, not a literal
complete translation. Oscar shares the prior movement approximation;
native mixed-object update ordering, exact RNG, native collision and
feeding edge cases, exact laser effects/timing and rendering remain
unverified against the original executable. Niko uses the tank-1 position.
Itchy is unlocked but has no in-tank AI yet. Tank 1-4 onward is pending.
LocalStorage is level-completion progress only, not native .dat or an
in-progress aquarium save. The previous offline npm and blocked-browser
limitations remain: there was no live PixiJS/Canvas2D rendering or audio
playback test this release. See classic-acceptance.md for final QA tasks.

## v0.4.0 follow-up
Tank 1-4, 1-5 and the bonus round now follow the Itchy hatch. Earlier status statements describe v0.3.0. See tank-1-complete.md.
