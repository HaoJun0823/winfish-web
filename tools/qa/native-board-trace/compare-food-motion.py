#!/usr/bin/env python3
"""Validate the raw native/fixture trace, then replay the actual Web Food class."""
import argparse,hashlib,importlib.util,json,pathlib,subprocess,tempfile
P=pathlib.Path
HERE=P(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('food_inspector',HERE/'inspect-food-trace.py')
inspector=importlib.util.module_from_spec(spec);spec.loader.exec_module(inspector)
def compare_motion(trace,plan,web,*,fixture=False,node='node'):
 packet=inspector.inspect(trace,plan,fixture=fixture,collect_transitions=True)
 raw=(json.dumps(packet,allow_nan=False,separators=(',',':'))+'\n').encode()
 digest=hashlib.sha256(raw).hexdigest()
 with tempfile.TemporaryDirectory(prefix='winfish-food-replay-') as tmp:
  path=P(tmp)/'packet.json';path.write_bytes(raw)
  r=subprocess.run([node,str(HERE/'replay-food-observations.mjs'),str(path),str(web.resolve()),digest],
    capture_output=True,text=True,timeout=120,check=True)
 result=json.loads(r.stdout)
 inspector.require(result['traceSha256']==packet['traceSha256'] and result['source']==packet['source'] and result['transitionCount']==len(packet['transitions']),'replay identity mismatch')
 result['packetSha256']=digest
 return result,packet
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--trace',type=P,required=True);ap.add_argument('--plan',type=P,required=True)
 ap.add_argument('--web',type=P,required=True,help='Built WinFish-Web root');ap.add_argument('--out',type=P,required=True)
 ap.add_argument('--fixture',action='store_true');ap.add_argument('--node',default='node');a=ap.parse_args()
 if a.out.exists():ap.error('output already exists')
 try:
  result,packet=compare_motion(a.trace,json.loads(a.plan.read_text(encoding='utf-8')),a.web,fixture=a.fixture,node=a.node)
 except (ValueError,KeyError,TypeError,OverflowError,OSError,subprocess.SubprocessError) as e:
  print(json.dumps({'status':'invalid-or-incomplete','error':str(e)},ensure_ascii=False));raise SystemExit(2)
 a.out.mkdir()
 for name,obj in [('report.json',result),('observations.json',packet)]:
  with (a.out/name).open('x',encoding='utf-8') as f:json.dump(obj,f,indent=2,allow_nan=False);f.write('\n')
 print(json.dumps({k:v for k,v in result.items() if k not in ('results','skipped')},ensure_ascii=False,indent=2))
 raise SystemExit(0 if result['status']=='matched-scoped' else 1)
if __name__=='__main__':main()
