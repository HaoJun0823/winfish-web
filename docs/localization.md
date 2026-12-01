# v0.21.0 — English, Simplified Chinese, Traditional Chinese

The user's revised classic-first scope accepts Web JSON save files
instead of native WinFish `.dat` compatibility. Native binary import
and export are **out of scope**, not release blockers.

## Authoring translations

The source of truth is three flat UTF-8 JSON objects:

```
locales/en.json
locales/zh-CN.json
locales/zh-TW.json
```

Example:

```json
{
  "Virtual Tank": "虚拟水族箱",
  "Tank {0}-{1}": "水族箱 {0}-{1}",
  "Your Score: {0}": "你的得分：{0}"
}
```

English source phrases/template strings are the chosen stable keys.
Do not change an existing key just to improve a translation; edit
the value. This deliberately avoids coupling translated labels to
game object IDs. Keep numbered placeholders (`{0}`, `{1}`, etc.)
intact; their order may differ by language. Never insert executable
code or markup. New keys must be present in all three dictionaries.

The authored Traditional Chinese dictionary uses traditional forms
with regional terminology adjustments. The stored files are independent;
no Simplified/Traditional converter, network translation service, or
JSON fetch is required at runtime.

`npm run build` calls `scripts/build-locales.mjs` before TypeScript.
It validates identical key sets and placeholder multisets, then
generates `src/i18n/catalogs.generated.ts`. Edit the JSON, not the
generated module. The generated bundle is synchronous and works
offline in Node and in the browser. Unknown keys fall back to the
English source string. `Localizer.t(key, ...args)` is the explicit API;
`Localizer.text(english)` is a compatibility adapter for pre-existing
presentation-only messages, including the known dynamic templates.
New UI should prefer explicit keys and substitutions.

## Language preference and lifecycle

The setup page offers English, 简体中文, and 繁體中文. With no stored
preference it chooses the browser's Chinese script/region or English.
The selected player's optional `settings.language` overrides the
host preference. Existing settings/profile/backup v1 records without
that field remain valid. An explicit selection writes the optional
language field and the local default preference.

Changing the language while a game is running first saves the
current checkpoint; if that save fails the switch is refused.
It returns to the setup page so the next Load classic game rebuilds
all widgets and font resources in the new language. It does not
attempt a mid-frame translation of an existing widget tree. The
same local folder can be used again; the unfinished game resumes
through its normal saved-mode dialog. The original v1 JSON backup
includes the language field. No game object ID, RNG, price,
wallet, or stored internal English message is translated.

Each resource manager has its own Localizer binding. Independent
instances can use different locales if they own separate resource
managers. A manager shared between successive controllers is
rebound at construction. This is a presentation layer, not a global
translation of saved state.

## PopLib v0.5.0 Unicode font fallback

The native bitmap atlas remains the English rendering path. The
framework adds a generic ResourceManager font decorator and
`UnicodeFallbackFont`. With a provider injected, it preserves the
complete native Latin run's widths/kerning and uses a fallback for
non-ASCII codepoints. Mixed text uses one baseline and the same
width function for measurement and drawing. Duplication preserves
the wrapper for native button widgets. The game chooses the wrapper
only for a Chinese session.

`BrowserGlyphCache` creates local system-font glyph textures with
Canvas 2D, using a script-specific font family list and optional
outline. Both PixiJS and the existing Canvas reference renderer
consume the same ordinary image commands. Cache keys include
character, size and outline; textures are released on session
disposal. There are no packaged or downloaded font files.
A system with an appropriate Chinese font installed is necessary.
Complex shaping, emoji, other writing systems and bundled fonts
are not part of this three-language feature.

The fixed 640×480 layout remains. CJK strings can wrap without
spaces. Existing English layouts continue to use their original
Latin font. Title/loading/play, welcome, board menu and Fish
Emporium receive Chinese presentation overlays where original
artwork contains English words. Official logo/branding, numeric
art, original credits names and names typed by users are preserved.
Chinese presentation is not a pixel-identical replacement of every
decorative English raster image. Native player/fish name input
continues to use the existing 15-character Latin limit in this
checkpoint; Unicode name acceptance is a separate feature.

## Content covered and local source packs

The dictionaries cover the currently implemented selector,
pet and tank chooser, hatch/ending, board HUD and tutorials,
combat warnings, loan/rescue/defeat, save/continue prompts,
bonus rounds/results, Hall of Fame, virtual tank, store,
fish details, traits, diets, observation, options, and browser
setup/profile/import/export/status controls. The 33 existing
story synopses and pet descriptions are translated, including
bonus pet descriptions. Proper player names and editable fish
names are not dictionary keys at display time.

The full original English story prose, original biography
catalogs and fish-song title/score files stay local, as before.
No claim is made that the entire original copyrighted story
collection or all 706 imported biography entries have been
translated. If a local full-text pack is translated by its owner,
the following optional metadata is supported:

```
{"format":"winfish-story-text","version":1,"language":"zh-CN","stories":[...33 strings...]}
{"format":"winfish-fish-bios","version":1,"language":"zh-TW","hometowns":[...375 strings...],"likes":[...331 strings...]}
```

Legacy packs without `language` are English. The full local pack
is used only when its declared language matches the game. Otherwise
the translated built-in story synopsis or biography fallback is
shown. The biography parser accepts Unicode text within the old
entry/count/size bounds. Imported raw titles/interests and third-party
error details may retain their source language. This deliberately
avoids bundling the player's original assets or text files.

## Verification and acceptance boundaries

The framework's tests verify Latin kerning, mixed glyph advances,
baseline, clipping, font duplication, decorator isolation/cache,
glyph reuse and texture disposal through fake Canvas/renderer
adapters. Game tests verify catalog parity, placeholders, browser
language selection, fallback, CJK wrapping, per-resource-manager
isolation, optional settings migration, backup/import, local pack
language metadata and the host language-switch safety path.

The original-resource audit separately exercises both Chinese
languages through actual selector/pet/options/board/pause/tank
chooser/story/Hall of Fame/virtual store/fish/options widget paths
with the real image/font assets and a synthetic Unicode glyph
provider. The provider verifies text and image command routing,
not actual system-font pixels, GPU appearance, or CJK font
availability on the user's machine. The English cumulative
full-mode gameplay and save probes remain the regression baseline.

## Final cumulative verification

PopLib 38/38 and WinFish 236/236 automated tests passed, adding
3 framework tests and 6 game tests. All 679 keys are present in
each of the three UTF-8 dictionaries, with matching placeholders.

Both Chinese actual-resource widget scenarios passed: each recorded
315 text draw calls, used 401 distinct synthetic glyph/size/outline
cache entries and exercised 11 original font definitions. Each
portable backup retained its selected locale and unchanged player
identity. The first test instrumentation missed duplicated button
fonts; tracing the common UnicodeFallbackFont prototype corrected
that test. The fish management fixture also needed to purchase a
fish first because the original empty-tank UI disables that action.

The cumulative English resource audit exited zero: 326 original
resource definitions, 15 AU files decoded, 1277 snapshot round
trips. Every prior v0.20.0 result field is unchanged. See
`verification/v0.21.0-resource-audit.json`. Actual browser pixels,
system CJK font availability, sound and GPU behavior are still
acceptance tasks, rather than simulated-test claims.

## v0.22.0 follow-up
The three dictionaries now contain 760 keys each. Adventure records, trophies, all nine Help pages and the local shell transfer panel are included. See [records, trophies and help](records-trophies-help.md).
