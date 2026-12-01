# WinFish Web

An unofficial browser preservation project based on the WinFish interface
and timing audit. It depends on the separate `poplib-web` repository.
This is the initial integration scaffold, **not a playable game**.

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
```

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
- Original font/resource descriptors, game behavior, and browser integration are pending.
- Do not publish translated proprietary game code or original assets without verifying rights.
