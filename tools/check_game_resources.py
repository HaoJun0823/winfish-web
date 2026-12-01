"""Verify an original game ZIP locally. Requires Python 3, Pillow, Node and built repos."""
import argparse
import io
import json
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
args=parser.parse_args()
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
    subprocess.run(['node',str(repo/'tools/check-game-resources.mjs'),str(dest),str(args.story_text.resolve()) if args.story_text else '',str(args.fish_bios.resolve()) if args.fish_bios else ''],cwd=repo,check=True)
