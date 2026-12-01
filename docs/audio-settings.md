# v0.19.0 — Audio, local tracker music, fish songs and settings

This is a classic-first engineering checkpoint. Framework v0.4.0 adds
a generic audio layer; game v0.19.0 adds the source-specific cue table,
song format and settings UI. No original audio or score files are
distributed.

## Source references

All WinFish references below refer to the supplied source ZIP.

| Behavior | Original source |
|---|---|
| Three MO3 files loaded and title entry | WinFishApp.cpp:492–495 |
| Music track/offset remapping | WinFishApp.cpp:1036–1099 |
| Tank and bonus music entry orders | WinFishApp.cpp:2215–2255 |
| Warning/battle music; quiet Virtual Tank | WinFishApp.cpp:991–1014; Board.cpp:1106,2814–2840 |
| Selector/pets/store/fish music | GameSelector.cpp:85–86; PetsScreen.cpp:37–38; StoreScreen.cpp:87–88; SimFishScreen.cpp:743–744 |
| Hatching and results music | HatchScreen.cpp:50–51; BonusScreen.cpp:645–646 |
| Ending/lullaby | InterludeScreen.cpp:112–125 |
| Fish score grammar, commands, duration, volume and pitch | FishSongMgr.cpp:278–367,372–475,477–617 |
| Three simultaneous score lines and tone selection | FishSongMgr.cpp:126–158,199–260 |
| Pause, stop, applause | FishSongMgr.cpp:25–72,89–124 |
| Native song categories and long/short pairs | WinFishApp.cpp:106–208; WinFishCommon.cpp:290–346 |
| One active singer, song title | Board.cpp:5024–5066 |
| Song state and visibility | GameObject.cpp:212–235; Board.cpp:5199–5203 |
| Original audio sliders and options | OptionsDialog.cpp:28–40,168–173,219–228 |
| Framework sample pitch | SexyAppFramework/DSoundInstance.cpp AdjustPitch |

## Framework audio

PopLib v0.4.0 provides a `WebAudioSoundManager` using decoded
AudioBuffers, a master GainNode, at most 32 active voices,
per-sample volume, semitone rate adjustment, optional short delay
and group cancellation. It can be explicitly unlocked from a user
gesture. AU mu-law continues through the existing WAV conversion.
Pause stops active and scheduled voices; disposal cancels nodes and
closes the context. The older HTMLAudio `BrowserSoundManager`
remains available, now with live volume, pitch and group controls.
Its note scheduling is reduced (no sample-accurate delay). The
browser host prefers Web Audio; if context construction fails it
uses the HTMLAudio path. Browser codec failures can still prevent
resource loading; no new external decoder is shipped.

`BrowserMusicPlayer` consumes local file paths through
DirectoryAssetSource and uses a single HTMLAudio element per active
cue. A cue can have an intro and a separate loop clip. Identical
cue requests do not restart playback. Track changes, ended events,
autoplay rejection, pause/resume, stale callbacks and object-URL
cleanup are covered by test doubles. No network audio is used.

`AppBase.ResetTiming` clears the accumulator and RAF timestamp at
visibility transitions.

## Local MO3 preparation

The three original tracker modules are not natively playable by
ordinary browser audio elements. The current solution deliberately
uses a **local, offline preparation step** instead of shipping an
untested WASM decoder:

1. Extract your own original game installation to a local folder.
2. Install a local libopenmpt shared library with MO3 support
   (Linux distro package, macOS package, or a compatible Windows DLL).
3. From the winfish-web repository, run:

       python3 tools/prepare_music.py "/path/to/Insaniquarium Deluxe"

   If automatic library discovery fails, supply `--library PATH`.
   The default WAV rate is 44100 Hz; `--rate 22050` uses less storage.
4. Select the same game root in the browser. The files are read from
   `music/web/`. The source MO3 files remain unchanged.

The script seeks to the original tracker orders, decodes each cue's
intro and native loop-entry section, bounds decode time, verifies
non-silent output and writes a local manifest. It creates 18 WAV
clips for 12 cue names. The user does not need to supply these clips
to the developer; they stay on the user's computer. The prepared
WAV set is larger than the original compressed modules (about
124 MB at 22050 Hz in the tested installation; approximately twice
that at 44100 Hz). No WAVs or MO3 files are in either repository.

| Cue | Module | Start order | Loop order |
|---|---|---:|---:|
| Tank 1 | Insaniq2 | 0 | 2 |
| Tank 2 | Insaniq2 | 12 | 13 |
| Tank 3 | Insaniq2 | 25 | 26 |
| Tank 4 / title | Insaniq2 | 37 | 37 |
| Menu | Insaniq2 | 45 | 45 |
| Hatch / results | Insaniq2 | 49 | 45 |
| Story / first ending phase | Insaniq2 | 50 | 50 |
| Bonus | Insaniq2 | 58 | 63 |
| Warning | Alien | 0 | 0 |
| Battle | Alien | 1 | 6 |
| Battle resume (available mapping) | Alien | 3 | 6 |
| Lullaby | Lullaby | 0 | 1 |

The loop destinations were checked by reading current tracker orders
after decoding the actual modules. This is a section-based
preservation implementation, not exact BASS tracker execution:
decoder end fades and media-element loop boundaries may introduce
gaps, cue changes do not reproduce native simultaneous fades, and
the dedicated battle-resume cue is available but not yet selected
by mid-level restore (that feature remains pending). A browser
libopenmpt-WASM streaming decoder is future work.

The game selects cue names based on active screen, tank, warning and
battle state. The quiet Virtual Tank stays quiet except during
invasion. Ending switches to lullaby after the source 3000-update
boundary. Options allow a music-volume preview even while gameplay
is paused. The browser status describes missing prepared clips,
and an explicit Enable audio control plus pointer gesture retry
handles autoplay restrictions. No claim of actual audible output is
made from these tests.

## FishSongMgr-compatible local scores

The supplied installation contains 72 `fishsongs/*.txt` files.
`FishSongs.ts` loads them from the selected directory. It parses
three independent lines, note lengths, dotted and triplet notes,
zero-duration simultaneous chords, numeric lengths, speed,
volume, pitch shifts, rest alignment, skip/on/off, attributes and
filename short/long pairing. Native parsing tolerates a few unusual
spellings in the shipped scores (e.g. nonnumeric octave suffix or
numeric suffix), which the port handles based on the C++ parser.
It rejects invalid commands and oversized inputs.

Tone events use the source TONE/TONEHI/TONESUPERHI/TONELO bands
and relative semitone values. The scheduler dispatches each note
once in the active 28ms update window with a short Web Audio delay.
Zero-duration chords and simultaneous lines are preserved. Long
non-Santa/non-Kilgore songs schedule a delayed applause. The
selection pools use the original categories and a deterministic
per-fish sequence with periodic long variants, not the exact
native shuffled global sequence. The trigger policy retains the
prior source-guided feeding/hunger rules. The existing short
tone sequence remains a fallback when no local songs are present.

A real singer's file name, elapsed update index, remaining ticks and
selection count persist in the validated virtual checkpoint. Only
one real song starts at a time; the board clock advances it while
active. Leaving the tank, hiding or selling a fish, punching a
fish, pausing gameplay, and disposing the host cancel the relevant
scheduled voices. Leaving a tank retains its logical cursor for
later resume; hide/sell/punch cancel the song. A checkpoint whose
local song file is unavailable advances its remaining timer
silently. Actual browser scheduling jitter during multi-update
catch-up, sustained sample tails, exact native score-choice RNG,
and full song animation parity still need verification. The original
notation and samples are not in the released Git files.

## Options and portable settings

The original selector Options button and a new Options entry in
the existing pause panel open `OptionsDialog`. Original
SLIDERTRACK/SLIDERTHUMB, checked/unchecked and dialog assets are
used for the volume and checkbox UI. Sliders update their own
music/SFX channels immediately; SFX plays a button sample on release.
The dialog also controls custom cursor behavior and the Web-specific
pause-on-hidden-tab setting. Fullscreen invokes the browser API
from a real gesture. Legacy 3D acceleration toggling is not
exposed in this dialog: renderer selection is still the existing
startup Pixi/Canvas option. Registration, update checking and
web links are intentionally absent.

The settings schema is optional in old v1 profiles. Defaults are
music 1 (native WinFish slider clamp of 1.5), SFX 0.85, custom
cursors on and hidden-tab pause on. Settings are stored per
Web player profile, rather than the native machine registry.
Validated JSON backup/import includes them. Only a user's settings
change adds the field, preserving prior checkpoint behavior.
Fullscreen is transient and not a persisted permission claim.
The Web-specific hidden-tab option prevents logical updates and
clears timing backlog; audio is muted in a hidden tab even if
the user chooses to allow logical updates. It does not implement
the original Windows focus-loss dialog.

## Verification and remaining scope

Four new framework tests use injected fake audio contexts/media
elements to verify unlock, pitch, scheduling, gains, voice limits,
group cancellation, pause, async disposal, loop transitions,
autoplay rejection and stale events.

Eight new game tests cover score grammar, category selection,
native spelling quirks, cue mapping, settings validation and
rollback, one-singer scheduling and restore. The actual local
score catalog is also parsed and traversed through every update
window; every non-rest record is emitted exactly once.

The separate resource-widget fixture boots through title and
selector, drags original-art sliders, changes cursor settings,
opens options from the pause panel, verifies hidden-tab timing,
purchases and feeds a singing fish with ordinary mouse actions,
checks note events, freezes and resumes its song through options,
round-trips the live singing checkpoint, and hides the singer to
stop it. The fake AudioContext and RecordingRenderer tests do not
verify actual browser sound, rendering or fullscreen permissions.

Actual MO3 conversion is tested separately on all three supplied
modules, with nonzero PCM and checked WAV headers. No decoder
binaries, converted audio, original songs or art are bundled.

Remaining before v1.0.0-classic: browser-native MO3/WASM path (or
accept the documented local-preparation requirement), exact
crossfades/tracker loop parity, audible and GPU acceptance, profile
manager, unfinished nonvirtual board snapshots, repeat Adventure
and native-equivalence review.

## Final cumulative verification

PopLib 35/35 and WinFish 214/214 tests passed (12 additions in total).
The complete resource audit exited zero. All 326 resource definitions
loaded and 15 AU files decoded. **Every previous result field** matches
v0.18.0, including all gameplay, progression, economy and virtual
checkpoint evidence.

All 72 actual local fish score files parsed, with
47577 note/rest records and 45900 audible-note
events traversed exactly once in logical update windows. The longest
score lasts 211.23 seconds. A separate normal-feeding
widget fixture triggered a real local song, emitted 8
sample requests with pitch/volume/delay, froze and resumed playback
cursor, and round-tripped the active song plus 25% music / 50% SFX
settings. The original song selection and data remain local.

All 18 decoded MO3-derived clips have valid stereo PCM WAV headers
and nonzero samples, covering 12 mapped cues at 22050 Hz.
All 50 original OGG samples also passed a separate native FFmpeg
decode and non-silence check. Neither decoder results nor the
audio doubles prove audible browser output.

During development the first source parser pass rejected six files
containing permissive native syntax; matching the C++ parsing rules
resolved all six. A widget test exposed that captured slider motion
uses MouseDrag, not MouseMove; the implementation was corrected.
A category fixture also used the wrong deterministic selection seed;
the fixture was corrected against the source category rule.
Final evidence is in `verification/v0.19.0-resource-audit.json`
and `verification/v0.19.0-music-decode.json`.

## v0.20.0 follow-up
The local player directory and unfinished nonvirtual run snapshots are implemented. See [live runs and profiles](live-runs-profiles.md) for current scope and remaining native save compatibility limits.

## v0.21.0 scope update
Native `.dat` import/export is accepted out of scope. The portable Web JSON format is the supported checkpoint format. See [localization](localization.md) for the optional per-player language field.
