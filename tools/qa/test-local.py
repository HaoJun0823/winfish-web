#!/usr/bin/env python3
"""Tests for the QA tools themselves; independent of browser/game assets."""
import copy
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
sys.dont_write_bytecode=True

def load(name,file):
    spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(file))
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod

qa=load("qa","run-local.py")
oracle=load("oracle","native-oracle.py")

class ToolTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.path=Path(self.tmp.name)
        self.a=self.path/"before.json";self.b=self.path/"after.json"
        self.data={"schema":1,"seeds":[17,101,2026,65537],"cases":[{"id":str(i)} for i in range(4)],
            "runs":[{"results":[{"case":str(i),"seed":s,"outcome":"win","ticks":10,
             "checkpointCount":1,"traceHash":"a"} for i in range(4) for s in [17,101,2026,65537]]}]}
        qa.dump(self.a,self.data);qa.dump(self.b,self.data)
    def tearDown(self):self.tmp.cleanup()
    def edit(self,f):
        data=copy.deepcopy(self.data);f(data);qa.dump(self.b,data)
    def test_exact(self):
        r=qa.matrix_compare(self.a,self.b,"levels");self.assertTrue(r["exact"]);self.assertEqual(r["after"]["trials"],16)
    def test_regression_and_visual_delta(self):
        self.edit(lambda d:d["runs"][0]["results"][0].update(outcome="gameover",traceHash="b"))
        r=qa.matrix_compare(self.a,self.b,"levels");self.assertEqual(len(r["newFailures"]),1)
        self.edit(lambda d:d["runs"][0]["results"][0].update(traceHash="b"))
        r=qa.matrix_compare(self.a,self.b,"levels");self.assertFalse(r["exact"]);self.assertEqual(r["newFailures"],[])
    def test_missing_duplicate_or_new_seed_rejected(self):
        for change in [lambda d:d["runs"][0]["results"].pop(),
                       lambda d:d["runs"][0]["results"].append(d["runs"][0]["results"][0]),
                       lambda d:d["seeds"].append(8)]:
            self.edit(change)
            with self.assertRaises(ValueError):qa.matrix_compare(self.a,self.b,"levels")
    def test_existing_failure_not_hidden(self):
        self.data["runs"][0]["results"][0]["outcome"]="gameover"
        qa.dump(self.a,self.data);qa.dump(self.b,self.data)
        r=qa.matrix_compare(self.a,self.b,"levels")
        self.assertTrue(r["exact"]);self.assertEqual(len(r["knownFailures"]),1)
    def test_missing_campaign_is_not_pass(self):
        self.a.write_text('{"classicBoot":"passed"}\n',encoding="utf-8")
        with self.assertRaises(ValueError):qa.campaign_result(self.a)
        self.a.write_text('{"definitions": 327, "loaded": 326, "program": 1, "errors": []}\n'
                         '{"classicBoot":"passed","runProbes":{"count":1293}}\n',encoding="utf-8")
        self.assertEqual(qa.campaign_result(self.a)["resources"]["loaded"],326)
    def test_missing_and_skipped_unit_tests_fail(self):
        with self.assertRaises(ValueError):qa.unit_counts(self.a)
        self.a.write_text("# tests 2\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 1\n# todo 0\n",encoding="utf-8")
        with self.assertRaises(ValueError):qa.unit_counts(self.a)
    def test_extract_keeps_source_and_ignores_comments(self):
        text='void F() { /* } */ const char* a="{"; if (true) {} }\n'
        body,start,end=oracle.extract(text,"void F()")
        self.assertEqual(body,text.strip());self.assertEqual((start,end),(1,1))
        with self.assertRaises(ValueError):oracle.extract(text+text,"void F()")
        with self.assertRaises(ValueError):oracle.extract("void F() {","void F()")
    def test_vector_identity(self):
        rows=oracle.vectors();self.assertEqual(len(rows),17694)
        self.assertEqual([r[0] for r in rows],list(range(len(rows))))

if __name__=="__main__":unittest.main()
