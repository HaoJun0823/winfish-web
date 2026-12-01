#!/usr/bin/env python3
"""Build matching source archive from tracked Git objects of both repositories."""
from pathlib import Path
from io import BytesIO
import json, subprocess, sys, zipfile

root = Path(__file__).resolve().parents[1]
out = (root / (sys.argv[1] if len(sys.argv) > 1 else 'release')).resolve()
out.mkdir(parents=True, exist_ok=True)
version = json.loads((root / 'package.json').read_text())['version']
sub = root / 'poplib-web'
expected = subprocess.check_output(['git','ls-tree','HEAD','poplib-web'], cwd=root, text=True).split()[2]
actual = subprocess.check_output(['git','rev-parse','HEAD'], cwd=sub, text=True).strip()
if expected != actual:
    raise SystemExit('Submodule does not match the committed gitlink')
archive = out / f'WinFish-Web-{version}-source.zip'
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as target:
    for repo, prefix in [(root, 'winfish-web/'), (sub, 'winfish-web/poplib-web/')]:
        raw = subprocess.check_output(['git','archive','--format=zip','HEAD'], cwd=repo)
        with zipfile.ZipFile(BytesIO(raw)) as source:
            for entry in source.infolist():
                if entry.is_dir():
                    continue
                target.writestr(prefix+entry.filename, source.read(entry))
print(archive)
