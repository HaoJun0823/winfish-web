"""Verify an original game ZIP locally. Requires Python 3, Pillow, Node and built repos."""
import argparse
import io
import json
import os
import struct
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from PIL import Image

repo=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description='Run the local real-resource regression audit')
parser.add_argument('game_zip',type=Path)
parser.add_argument('--story-text',type=Path)
parser.add_argument('--fish-bios',type=Path)
parser.add_argument('--campaign-trace',type=Path,help='Write optional audit RNG boundary evidence')
parser.add_argument('--replay-bonus',type=Path,help='Replay the Bonus Adventure entry captured by a previous audit; diagnostic only')
parser.add_argument('--bonus-seed',type=int,help='Override the replay board-entry RNG state (diagnostic only)')
parser.add_argument('--feeding-policy',choices=['legacy','above','forward','earlyAbove'],default='legacy',help='Diagnostic Bonus replay feeding policy only')
parser.add_argument('--replay-final-tank',type=Path,help='Replay a captured Tank 4-3 entry; diagnostic only')
parser.add_argument('--final-tank-seed',type=int,help='Override captured picker RNG state in final-tank replay')
parser.add_argument('--final-tank-attempt',type=int,choices=range(1,6),help='Choose captured Tank 4-3 attempt (default: 1)')
args=parser.parse_args()
if args.final_tank_attempt is not None and not args.replay_final_tank:
    parser.error('--final-tank-attempt requires --replay-final-tank')
if args.replay_final_tank and args.replay_bonus:
    parser.error('choose one replay mode')
if args.final_tank_seed is not None and (not args.replay_final_tank or not 0<=args.final_tank_seed<=0xffffffff):
    parser.error('--final-tank-seed requires --replay-final-tank and a uint32 value')
if args.campaign_trace and args.replay_final_tank and args.campaign_trace.resolve()==args.replay_final_tank.resolve():
    parser.error('trace output must differ from replay input')
if args.feeding_policy!='legacy' and not args.replay_bonus:
    parser.error('--feeding-policy requires --replay-bonus')
if args.bonus_seed is not None and (not args.replay_bonus or not 0<=args.bonus_seed<=0xffffffff):
    parser.error('--bonus-seed requires --replay-bonus and a uint32 value')
if args.campaign_trace and args.replay_bonus and args.campaign_trace.resolve()==args.replay_bonus.resolve():
    parser.error('trace output must differ from replay input')
env=os.environ.copy()
if args.replay_final_tank: env['WINFISH_FINAL_TANK_REPLAY']=str(args.replay_final_tank.resolve())
if args.final_tank_attempt is not None: env['WINFISH_FINAL_TANK_ATTEMPT']=str(args.final_tank_attempt)
if args.final_tank_seed is not None: env['WINFISH_FINAL_TANK_SEED']=str(args.final_tank_seed)
env['WINFISH_FEEDING_POLICY']=args.feeding_policy
if args.campaign_trace: env['WINFISH_CAMPAIGN_TRACE']=str(args.campaign_trace.resolve())
if args.replay_bonus: env['WINFISH_BONUS_REPLAY']=str(args.replay_bonus.resolve())
if args.bonus_seed is not None: env['WINFISH_BONUS_SEED']=str(args.bonus_seed)
with tempfile.TemporaryDirectory(prefix='winfish-assets-') as tmp:
    dest=Path(tmp)
    index={}
    with zipfile.ZipFile(args.game_zip) as z:
        for name in z.namelist():
            if name.endswith('/') or not name.lower().startswith(('images/','data/','sounds/','properties/','fishsongs/')):
                continue
            ext=Path(name).suffix.lower()
            key=name.lower()
            num=str(len(index))
            if ext in ('.gif','.jpg','.png','.jpeg','.webp'):
                with Image.open(io.BytesIO(z.read(name))) as im:
                    im=im.convert('RGBA')
                    f=dest/(num+'.rgba')
                    f.write_bytes(struct.pack('<II',im.width,im.height)+im.tobytes())
                    index[key]={'pixels':f.name}
            elif ext in ('.txt','.xml'):
                f=dest/(num+'.txt')
                f.write_bytes(z.read(name))
                index[key]={'text':f.name}
            elif ext in ('.ogg','.au','.wav','.mp3'):
                index[key]={'sound':True}
                if ext=='.au':
                    f=dest/(num+'.au')
                    f.write_bytes(z.read(name))
                    index[key]['audio']=f.name
    (dest/'index.json').write_text(json.dumps(index),encoding='utf-8')
    subprocess.run(['node',str(repo/'tools/check-game-resources.mjs'),str(dest),str(args.story_text.resolve()) if args.story_text else '',str(args.fish_bios.resolve()) if args.fish_bios else ''],cwd=repo,check=True,env=env)
