"""Verify an original game ZIP locally. Requires Python 3, Pillow, Node and built repos."""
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
if len(sys.argv)!=2:
    raise SystemExit('Usage: python3 tools/check_game_resources.py "Insaniquarium Deluxe.zip"')
with tempfile.TemporaryDirectory(prefix='winfish-assets-') as tmp:
    dest=Path(tmp)
    index={}
    with zipfile.ZipFile(sys.argv[1]) as z:
        for name in z.namelist():
            if name.endswith('/') or not name.lower().startswith(('images/','data/','sounds/','properties/')):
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
    subprocess.run(['node',str(repo/'tools/check-game-resources.mjs'),str(dest)],cwd=repo,check=True)
