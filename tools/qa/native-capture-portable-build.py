#!/usr/bin/env python3
# Explicit isolated QA build: production modules, excluding the Pixi renderer.
# This writes only ignored dist/ output plus the node_modules link.
import argparse,pathlib,re,subprocess
P=pathlib.Path
a=argparse.ArgumentParser()
a.add_argument('--winfish',type=P,required=True);a.add_argument('--poplib',type=P,required=True)
v=a.parse_args();w=v.winfish.resolve();p=v.poplib.resolve()
base=['tsc','--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext','--lib','ES2022,DOM','--strict','--skipLibCheck','--rootDir','src','--outDir','dist','--noEmitOnError','false']
subprocess.run(base+['--declaration']+['src/'+s for s in ['widgets.ts','widget-order.ts','pointer-capture.ts','graphics.ts','image.ts','math.ts','controls.ts','app.ts','resources/manager.ts','resources/sound.ts','resources/pixels.ts','resources/browser.ts','unicode-font.ts','resources/music.ts','resources/openmpt.ts','resources/web-audio.ts','canvas-reference.ts']],cwd=p,check=True)
barrel='\n'.join(l for l in (p/'src/index.ts').read_text().splitlines() if re.search(r"'\./([^']+)'",l) and (p/'dist'/re.search(r"'\./([^']+)'",l)[1]).exists())+'\n'
(p/'dist/index.js').write_text(barrel);(p/'dist/index.d.ts').write_text(barrel)
(w/'node_modules').mkdir(exist_ok=True)
link=w/'node_modules/poplib-web'
if not link.exists():link.symlink_to(p,target_is_directory=True)
elif link.resolve()!=p:raise SystemExit('Existing poplib-web is not the selected QA repository')
subprocess.run(base+['src/gameplay/Tank1Model.ts','src/gameplay/RunSnapshot.ts','src/gameplay/StoreRandom.ts','src/gameplay/Board.ts','src/ClassicGame.ts'],cwd=w,check=True)
exports=['Tank1Model', 'RunSnapshot', 'Level2Entities', 'Bilaterus', 'Destructor', 'NativeRandom', 'NativeCoin', 'NativeOscar', 'NativeUltra', 'NativeInvasion', 'NativeGus', 'NativeSwimmer', 'NativeGround', 'NativeBilaterus', 'NativeProtection', 'NativeInput', 'NativeShot', 'NativeDeadFish', 'NativeWarp', 'NativeBoardClock', 'NativeBoardUI', 'NativeSettlement', 'NativeVisibility', 'NativeTooltip', 'Tank1Pets', 'FoodMotion', 'BreederKernel', 'StoreRandom', 'AdventureConfig', 'CoinAudio', 'PelletRules', 'BonusRound', 'Niko', 'Profile', 'Board']
(w/'dist/index.js').write_text(''.join(f"export * from './gameplay/{x}.js';\n" for x in exports if (w/f'dist/gameplay/{x}.js').exists()))
print('Portable production subset compiled; full Pixi/browser build not executed.')
