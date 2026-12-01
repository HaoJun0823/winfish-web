# WinFish Web

An unofficial browser preservation project based on the WinFish interface
and timing audit. It depends on the separate `poplib-web` repository.
This is the resource integration scaffold and local asset preview tool, **not a playable game**.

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

Open http://127.0.0.1:5174/ and select your own game installation directory
containing `properties/resources.xml`. The Resource Lab previews images, individual
sprite cels and supported bitmap fonts. Game files are read only by your browser;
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
- The real WinFish manifest and assets are absent from the source ZIP.
- Audio, full font compatibility, actual browser/GPU validation and gameplay are pending.
- Do not publish translated proprietary game code or original assets without verifying rights.
