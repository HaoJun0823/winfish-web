"""Extract original story text locally; not part of the distributed game assets."""
import argparse, json, re, zipfile
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument("source",type=Path,help="WinFish source ZIP or StoryScreen.cpp")
parser.add_argument("output",type=Path,help="output story-text.json")
a=parser.parse_args()
if zipfile.is_zipfile(a.source):
    with zipfile.ZipFile(a.source) as z:
        names=[n for n in z.namelist() if n.endswith("/WinFish/StoryScreen.cpp")]
        if len(names)!=1:raise SystemExit("Expected one StoryScreen.cpp")
        data=z.read(names[0]).decode("utf-8")
else:data=a.source.read_text(encoding="utf-8")
part=data.split("STORY_TEXT[33]",1)[1].split("};",1)[0]
stories=[json.loads('"'+s+'"') for s in re.findall(r'"((?:\\.|[^"\\])*)"',part)]
if len(stories)!=33:raise SystemExit("Expected 33 original stories")
a.output.write_text(json.dumps({"format":"winfish-story-text","version":1,"stories":stories},ensure_ascii=False,indent=2),encoding="utf-8")
