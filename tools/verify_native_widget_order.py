#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Optional equal-z list comparison. Requires a C++17 compiler and Node."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile

repo = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--cxx', default='g++')
args = parser.parse_args()
data = json.loads(subprocess.check_output(['node', 'tools/compare-native-widget-order.mjs'], cwd=repo, text=True))
expected = []
for row in data['cases']:
    for phase in ('first', 'second'):
        for key in ('visited', 'updated', 'order'):
            expected.append(''.join(value + ',' for value in row['native'][phase][key]))
with tempfile.TemporaryDirectory(prefix='winfish-widget-oracle-') as tmp:
    executable = Path(tmp) / ('oracle.exe' if os.name == 'nt' else 'oracle')
    subprocess.run([args.cxx, '-std=c++17', '-O2', str(repo / 'tools/native-widget-order-oracle.cpp'), '-o', str(executable)], check=True)
    actual = subprocess.check_output([str(executable)], text=True).splitlines()
if actual != expected:
    raise SystemExit('Native list cursor comparison mismatch')
print(json.dumps({'cases': len(data['cases']), 'sequenceComparisons': len(expected), 'allMatched': True}))
