# WinFish framework dependency audit

Input: user-provided WinFish-master.zip, source/WinFish only.
Files: 150. Explicit SexyAppFramework header names:
40.
The scan is lexical, not a complete semantic call graph. Counts do not prove
compatible overloads or correct rendering. JSON contains exact file/line locations.

## Timing and viewport

- WinFishApp.cpp:255: 28 ms fixed step.
- Board.cpp:5950–5951: 640 × 480 board.

## Graphics methods on g/g1/g2

| Method | Call candidates | First location | Framework status |
|---|---:|---|---|
| `SetColor` | 233 | Alien.cpp:1111 | v0.1.0 baseline |
| `DrawImage` | 165 | Alien.cpp:1137 | v0.1.0 baseline |
| `DrawImageCel` | 156 | BallFish.cpp:193 | v0.1.0 baseline |
| `SetColorizeImages` | 126 | Alien.cpp:1110 | v0.1.0 baseline |
| `SetFont` | 116 | Board.cpp:1181 | v0.1.1 added |
| `DrawString` | 111 | Board.cpp:1186 | v0.1.1 added |
| `DrawImageMirror` | 88 | Alien.cpp:1099 | v0.1.0 baseline |
| `SetDrawMode` | 81 | Alien.cpp:1109 | v0.1.0 baseline |
| `GetFont` | 77 | Board.cpp:1260 | v0.1.1 added |
| `Translate` | 36 | BallFish.cpp:120 | v0.1.0 baseline |
| `FillRect` | 28 | Board.cpp:5580 | v0.1.0 baseline |
| `DrawImageBox` | 20 | Board.cpp:1677 | v0.1.1 added |
| `DrawLine` | 16 | HelpScreen.cpp:423 | v0.1.0 baseline |
| `SetFastStretch` | 8 | Alien.cpp:1098 | v0.1.0 baseline |
| `DrawRect` | 7 | FoodDialog.cpp:64 | v0.1.0 baseline |
| `DrawImageAnim` | 4 | GameSelector.cpp:245 | v0.1.0 baseline |
| `WriteString` | 4 | TitleScreen.cpp:134 | v0.1.1 added |
| `ClipRect` | 2 | BubbleMgr.cpp:118 | v0.1.0 baseline |
| `GetColor` | 2 | Board.cpp:5762 | v0.1.0 baseline |
| `DrawImageF` | 1 | Board.cpp:2918 | v0.1.0 baseline |

Baseline means the method name exists, not that all semantics are verified.
Font is currently single-layer AtlasFont only; the original ImageFont
descriptor parser and multi-layer rendering remain unimplemented.

## Explicit SexyAppFramework includes

| Header | Include directives |
|---|---:|
| `WidgetManager.h` | 49 |
| `Font.h` | 24 |
| `DialogButton.h` | 21 |
| `ButtonListener.h` | 20 |
| `Widget.h` | 17 |
| `Common.h` | 8 |
| `ButtonWidget.h` | 6 |
| `Color.h` | 5 |
| `EditListener.h` | 4 |
| `MemoryImage.h` | 4 |
| `SexyAppBase.h` | 4 |
| `SoundManager.h` | 4 |
| `CheckboxListener.h` | 3 |
| `Dialog.h` | 3 |
| `HTTPTransfer.h` | 3 |
| `HyperlinkWidget.h` | 3 |
| `SoundInstance.h` | 3 |
| `BassMusicInterface.h` | 2 |
| `Buffer.h` | 2 |
| `Checkbox.h` | 2 |
| `D3DInterface.h` | 2 |
| `DDImage.h` | 2 |
| `DDInterface.h` | 2 |
| `Graphics.h` | 2 |
| `ImageFont.h` | 2 |
| `ListWidget.h` | 2 |
| `MTRand.h` | 2 |
| `ResourceManager.h` | 2 |
| `Debug.h` | 1 |
| `EditWidget.h` | 1 |
| `KeyCodes.h` | 1 |
| `ListListener.h` | 1 |
| `Rect.h` | 1 |
| `SEHCatcher.h` | 1 |
| `SWTri.h` | 1 |
| `ScrollbarWidget.h` | 1 |
| `SexyMatrix.h` | 1 |
| `Slider.h` | 1 |
| `SliderListener.h` | 1 |
| `trivertex.h` | 1 |

## Priorities

1. Validate Pixi rendering using real browser tests; audit Graphic/Image state and
   all overloads. Add original ImageFont descriptor parsing and resource manifests.
2. Implement buttons/listeners, dialog & modal behavior, focus, and WidgetManager
   input semantics. The high counts for ButtonListener, DialogButton and Font
   suggest these are required for many screens.
3. Implement image alpha masks, MemoryImage pixel manipulation, audio, storage,
   and platform adapter behavior; avoid copying legacy Windows/BASS/DirectDraw dependencies.
4. Only after resource and widget compatibility, migrate game logic incrementally
   (TitleScreen and Board before gameplay completeness). Preserve update order,
   deterministic timing, and verify source rights before distribution.

## Audit regeneration

`python3 tools/audit_winfish.py ../WinFish-master.zip --json docs/api-audit.json`

Neither the original C++ archive nor game asset files are included here.

## v0.0.2 resource milestone
WinFishApp.cpp:438 uses properties/resources.xml and :443 loads Init. These two entry points are implemented against the new poplib-web ResourceManager. The game ZIP has no actual resource manifest or game art. The local Resource Lab previews individual resources, not a complete game startup.
