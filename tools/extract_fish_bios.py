"""Extract the original fish biography catalog from the player's local source."""
import argparse, json, re, zipfile
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument("source",type=Path,help="WinFish source ZIP or SimFishScreen.cpp")
p.add_argument("output",type=Path,help="local fish-bios.json output")
a=p.parse_args()
if zipfile.is_zipfile(a.source):
    with zipfile.ZipFile(a.source) as z:
        names=[n for n in z.namelist() if n.endswith("/WinFish/SimFishScreen.cpp")]
        if len(names)!=1:raise SystemExit("Expected one SimFishScreen.cpp")
        data=z.read(names[0]).decode("utf-8")
else:
    data=a.source.read_text(encoding="utf-8")
def extract(name,count):
    part=re.search(r"const SexyString "+name+r"\[\]\s*=\s*\{(.*?)\};",data,re.S)
    if not part:raise SystemExit("Missing "+name)
    values=[json.loads('"'+s+'"') for s in re.findall(r'"((?:\\.|[^"\\])*)"',part.group(1))]
    if len(values)<count:raise SystemExit("Unexpected "+name+" length")
    # The supplied source selects hometown indexes 0..374 and likes 0..330.
    return values[:count]
a.output.write_text(json.dumps({"format":"winfish-fish-bios","version":1,"hometowns":extract("HOMETOWNS",375),"likes":extract("LIKES",331)},ensure_ascii=False,indent=2),encoding="utf-8")
