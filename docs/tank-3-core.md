# v0.7.0 — Tank 3 core gameplay

Classic-first source-guided partial port. The current cumulative playable
path covers the first two aquariums, their two shell bonus rounds, and
Tank 3-1 through 3-3. Tank 3-4 is an explicit pending checkpoint, not a
fallback to an unrelated opponent. PopLib stays at v0.3.1.

## Original source evidence

References are to the supplied WinFish ZIP, `source/WinFish/`.

| Feature | Original reference |
|---|---|
| Tank 3 eggs $1000/$5000/$7500/$10000/$15000; Grubber $750; Gekko and weapons $2000 | Board.cpp:3932–3971 |
| Tank 3-1 Balrog, 3-2 Gus/Destructor, 3-3 Psychosquid | Board.cpp:3949–3961 |
| Tank 3-2 switch between Gus and Destructor with probability 1/10 | Board.cpp:1055–1061 |
| Large guppy unlocks both food upgrades and Grubber | Fish.cpp:1731–1736 |
| First Grubber purchase unlocks egg in 3-1, Gekko otherwise | Board.cpp:4192–4202 |
| Gekko purchase unlocks egg and weapon | Board.cpp:4203–4211 |
| Grubber starts hunger 900–1099; speed divisor 2.5–2.7; drop interval 300–499 | Grubber.cpp:243–271 |
| Grubber targets small guppies, leaps from floor with VY=-14, feeds on contact, hunger +1000 capped 1400 | Grubber.cpp:161–172,290–359,370–453 |
| Grubber produces larva while no aliens remain | Grubber.cpp:77–78,476–485 |
| Grubber/Gekko purchase spawn coordinates | Board.cpp:5310–5321,5338–5347 |
| Larva rises 1 px/update, selectable after y<320, expires above y=64, worth $150 | Larva.cpp constructor, Update, MouseDown, GetValue |
| Gekko targets larva below 500 hunger, +700 hunger capped 1000, drops pearl every 200–449 ticks | Gekko.cpp:46–60,129–154,348–364,401–409,458–481 |
| Normal pearl $500, distinct from Niko's $250 pearl | Coin.cpp:731–747 |
| Niko third aquarium position (65,156) | OtherTypePet.cpp:411–415 |
| Wadsworth activates on alien/missile presence; protects only small and medium guppies | FishTypePet.cpp:726–759; Fish.cpp:390–419,540–545,1748–1752 |
| Seymour reduces ordinary coin fall from 1.5 to .8 and bottom timeout to 200 | Coin.cpp:136–173 |
| Shrapnel drops bomb every 633–652 ticks; $150; danger after age 30 | FishTypePet.cpp:98–104,557–565; Coin.cpp:177–295,525–531,749–754 |
| Psychosquid initial health 260, speed .5, threshold 400 and initial timer 200 | Alien.cpp:118–125,225–244 |
| Shooting healing form adds weapon level*3 health; first hit below 100 may trigger healing | Alien.cpp:526–557 |
| Healing form does not chase fish | Alien.cpp:668–679 |
| Psychosquid normal/healing/transition sprite rows | Alien.cpp DrawAlien |
| Seymour, Shrapnel and Gumbo hatch text | HatchScreen.cpp:360–368,493–507 |

## Implementation decisions

- The existing `AdventureConfig` and `AdventureModel` API now accept Tank 3.
  The config records all five native level prices; 3-4 and 3-5 remain
  explicitly rejected until Ulysees is implemented.
- `Grubber` and `Gekko` are separate livestock classes. Larva reuses the
  money collection interface with its own rise, hit gate, expiry and value.
  Ordinary pearls are distinguished from stationary Niko pearls.
- Grubber ground motion, jump, small-guppy collision and independent
  production; Gekko hunger, larva pursuit and pearl production are connected.
  Both species participate in alien target selection and game-over checks.
- `Wadsworth`, `Seymour` and `Shrapnel` have independent pet behavior.
  Wadsworth uses a reduced motion and shelter animation state machine;
  protected guppies are excluded from alien targets and hidden near
  Wadsworth. Existing targeted missiles are conservatively cancelled if
  their target becomes protected; exact native edge-case parity remains
  unverified. Seymour leaves the larva rise unchanged. Shrapnel's bombs
  are collectible, excluded from automatic coin-pet collection, and can
  kill livestock on contact after their grace period.
- `Psychosquid` has alternating forms and health gain from shots in the
  healing form; the attack form still uses shared, approximate alien
  movement. Itchy/Rufus ignore healing forms.
- The original third aquarium, shop icons and new entity sprites emit
  draw commands. Pet picker supports IDs 0–11; Gumbo hatches at 3-3 but
  will become an active pet with the next level.
- Version-1 checkpoints through 3-4 preserve earlier saves.

## Verification

- 65/65 game tests (12 new); 31/31 framework tests.
- Independent ordinary-action simulations completed 3-1 in 9966 updates,
  3-2 in 23071 and 3-3 in 28750. The latter two exercise larva consumption
  and pearl collection; 3-3 avoids shooting during healing.
- The real-resource integration audit loaded 326/326 definitions and
  decoded all 15 AU files. It retains the first two aquariums' exact
  preceding test outcomes (including the two 2-3 game-over retries).
  The new stages ran through ordinary WidgetManager input:

| Level | Attempt | Updates | Outcome |
|---|---:|---:|---|
| 3-1 | 1 | 8754 | Grubber and larva drawn, larva collected, Seymour hatch |
| 3-2 | 1 | 23954 | 21 larvae consumed, Gekko pearl collected, Shrapnel hatch |
| 3-3 | 1 | 29533 | 26 larvae consumed, Psychosquid healing observed, bomb art drawn, Gumbo hatch |

The audit reloads the third-aquarium checkpoint after each hatch and
verifies the final Tank 3-4 pending state with thirteen pets unlocked.
The same user-owned original ZIP is decoded into temporary files only.

## Known differences and next steps

This is not a tick-identical translation. Native Grubber/Gekko movement
and diet edge cases, larva widget ordering, Wadsworth shelter/targeted
missile behavior, Seymour animation, Shrapnel exact bomb collision and
death effects, Psychosquid transition timing, knockback and animation,
and original RNG need native comparison. Original audio variations,
native profile/settings and mid-level saves, bonus purchases, complete
mode progression and visual effects remain pending. Tests use a
deterministic replacement RNG; RecordingRenderer checks resource-backed
draw commands rather than actual rendered pixels. No live PixiJS or
Canvas2D browser rendering/audio playback has been verified in this
release, and the previous network/browser constraints remain unresolved.

Next: Tank 3-4 and 3-5 with Ulysees/energy-ball reflection, Gumbo and Blip,
third shell bonus, then Tank 4. Wadsworth/Seymour/Shrapnel remain included
in regression testing. No original artwork, sound, executable or source
archive is included in this distribution.

## v0.8.0 follow-up
Tank 3-4, 3-5 and 3-6 are now connected. Gumbo, Blip, Ulysees and reflection are implemented; see tank-3-complete.md. Earlier limits describe v0.7.0.
