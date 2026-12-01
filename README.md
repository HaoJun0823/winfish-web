# WinFish Web

An unofficial browser preservation project based on the WinFish interface
and timing audit. It depends on the separate `poplib-web` repository.
This release includes the first classic Tank 1-1 gameplay loop (work in progress). Modernization is reserved for a later InsaniquariumOverhaul project.

## Layout

Extract both repository archives into the same parent folder:

```text
workspace/
  poplib-web/
  winfish-web/
```

From a machine with Node 20+ and npm:

```sh
cd poplib-web
npm install
npm test
cd ../winfish-web
npm install
npm test
npm run dev
```

Open http://127.0.0.1:5174/ and select your own extracted game installation directory
containing `properties/resources.xml`. Load the classic title screen, wait for Play,
and enter the original-style mode selector. Choose Start Adventure to enter Tank 1-1. Feed fish, collect money, buy guppies, and buy three egg pieces. Other game modes and later levels are pending.
The Resource Lab link previews individual images, sprite cels and supported fonts. Game files are read only by your browser;
they are not served from the local development server or uploaded.

No remote is configured. Both archives retain their independent `.git` directories.
No proprietary game assets or original C++ sources are included.

## Status

- WinFishApp derives from AppBase and configures the original 28 ms tick.
- The reference viewport is 640×480; see Board.cpp lines 5950–5951.
- A recording-renderer integration test verifies the independent game layer.
- `tools/audit_winfish.py` analyzes a locally supplied WinFish ZIP, with no extraction
  and no network access. Reproduce the audit:

```sh
python3 tools/audit_winfish.py ../WinFish-master.zip
```

- See `docs/api-audit.md` for API frequency and migration priorities.
- See `LICENSES/UPSTREAM.md` for the license scope.
- Original resource initialization path and Init group entry point are wired.
- Resource Lab loads individual images and supported single-layer fonts.
- The original installation ZIP was tested locally; no original assets are included here.
- Original asset audit passed all 326 resource definitions and 15 AU conversions.
- TitleScreen, GameSelector and a simple notice dialog are implemented.
- Tank 1-1 economy, feeding, growth, coin collection and victory are connected.
- Profiles, saves, hatching, later levels, actual browser/GPU/audio validation, full controls and MO3 music are pending.
- See [first-tank source audit and test results](docs/tank-1-1.md).
- See [classic-first plan](docs/classic-first.md).
- Do not publish translated proprietary game code or original assets without verifying rights.

## Offline reference preview

PixiJS remains the default renderer. If you already have the built archives
and cannot install npm dependencies, start the local server directly:

```sh
node scripts/serve.mjs
```

Open http://127.0.0.1:5174/?renderer=canvas for the optional Canvas2D reference
backend. The default URL still uses PixiJS. This fallback is for visual
inspection and has not been live-browser-validated in the build environment.
