#!/usr/bin/env python3
"""Negative controls on actual continuous replay observations."""
import argparse
import collections
import copy
import importlib.util
import json
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    'continuous', Path(__file__).with_name('firstmeal-continuous-source.py'))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--web', type=Path, required=True)
    ap.add_argument('--native', type=Path, required=True)
    ap.add_argument('--patched', type=Path, nargs='+', required=True)
    ap.add_argument('--out', type=Path, required=True)
    a = ap.parse_args()
    runs = json.loads(a.web.read_text())['runs']
    rows = [json.loads(l) for l in a.native.read_text().splitlines()]
    assert mod.compare(runs, rows)['status'] == 'matched-scoped'
    controls = []

    def reject(label, fn):
        try:
            fn()
        except (ValueError, KeyError, AssertionError) as exc:
            controls.append({'test': label, 'result': 'rejected', 'reason': str(exc)})
        else:
            raise AssertionError(label)

    changed = copy.deepcopy(runs)
    changed[0]['initial']['expected']['money'] += 1
    assert mod.encode(changed) == mod.encode(runs)
    assert mod.compare(changed, rows)['differentPhases'] == 1
    controls.append({'test': 'expected-state mutation is not injected into source replay',
                     'result': 'detected'})
    reject('missing phase', lambda: mod.compare(runs, rows[:-1]))
    changed = copy.deepcopy(rows)
    changed[0]['tick'] += 1
    reject('wrong phase identity', lambda: mod.compare(runs, changed))
    changed = copy.deepcopy(rows)
    changed[0]['state'].pop()
    reject('incomplete creature state', lambda: mod.compare(runs, changed))
    changed = copy.deepcopy(rows)
    next(x for x in changed if x['food'])['food'][0].pop('ix')
    reject('incomplete food state', lambda: mod.compare(runs, changed))
    changed = copy.deepcopy(runs)
    changed[0]['initial']['tape'][0][1] = changed[0]['initial']['tape'][0][0]
    reject('out of range bounded random delivery', lambda: mod.encode(changed))
    hooks = {}
    for folder in a.patched:
        files = sorted(folder.glob('hook-*.jsonl'))
        assert len(files) == len(runs)
        totals = collections.Counter()
        for file in files:
            records = [json.loads(l) for l in file.read_text().splitlines()]
            assert records[0]['source'] == 'fixture'
            assert records[-1]['reason'] == 'isolated-complete'
            for record in records:
                totals[record['type']] += 1
                if record['type'] == 'food-mode':
                    assert record['mode'] == 0
            if file.stem == 'hook-16':
                assert sum(x['type'] == 'food-state' and x.get('site') == 'attached'
                           for x in records) == 10
        hooks[folder.name] = dict(totals)
    report = {'status': 'passed', 'controls': controls, 'hookFixtures': hooks}
    a.out.write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, indent=2))

if __name__ == '__main__':
    main()
