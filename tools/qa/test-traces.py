#!/usr/bin/env python3
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location("traces",Path(__file__).with_name("compare-traces.py"))
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
class TraceTests(unittest.TestCase):
    def test_exact_changed_missing_and_incompatible(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp=Path(tmp);a=tmp/"a";b=tmp/"b"
            header={"type":"header","schema":1,"engine":"synthetic","buildId":"unit",
                "scenario":"unit-test","inputSha256":"0"*64,"initialSha256":"1"*64,
                "contractSha256":"2"*64,"rngMode":"no-draws","fields":["money","orderedEntities"]}
            sample=lambda tick,phase,x:{"type":"sample","tick":tick,"phase":phase,"state":{"money":200,"orderedEntities":x}}
            rows=[sample(0,"entry",[1,2]),sample(1,"input",[1,2]),sample(1,"step",[1,2])]
            def write(path,h,rows):path.write_text("".join(json.dumps(x)+"\n" for x in [h,*rows,{"type":"end","samples":len(rows)}]),encoding="utf-8")
            write(a,header,rows);write(b,header,rows)
            self.assertEqual(mod.compare(a,b)["status"],"matched-declared-fields")
            write(b,header,[*rows[:2],sample(1,"step",[2,1])])
            d=mod.compare(a,b)["firstDifference"]
            self.assertEqual((d["tick"],d["phase"],d["path"]),(1,"step","/orderedEntities/0"))
            write(b,header,rows[:1]);self.assertEqual(mod.compare(a,b)["unpairedSamples"],2)
            write(b,{**header,"rngMode":"different"},rows)
            with self.assertRaises(ValueError):mod.compare(a,b)
            write(b,header,rows[:2])
            with self.assertRaises(ValueError):mod.compare(a,b)
if __name__=="__main__":unittest.main()
