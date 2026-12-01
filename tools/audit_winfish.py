"""Reproduce the static source audit; standard library only."""
import argparse
from collections import defaultdict
from pathlib import Path
import json
import re
import zipfile

def strip_cpp_comments(text):
    pattern=r'//[^\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\''
    return re.sub(pattern,lambda m: ''.join('\n' if c=='\n' else ' ' for c in m.group()),text)

def audit(path):
    includes=defaultdict(list)
    graphics=defaultdict(list)
    font=defaultdict(list)
    fields=defaultdict(list)
    files=[]
    with zipfile.ZipFile(path) as z:
        for n in sorted(z.namelist()):
            if '/source/WinFish/' not in n or not n.lower().endswith(('.cpp','.h','.hpp','.cc','.c')):
                continue
            files.append(n)
            t=z.read(n).decode('utf-8',errors='replace')
            def loc(m):
                return {'file':n.split('/source/WinFish/',1)[1],'line':t.count('\n',0,m.start())+1}
            for m in re.finditer(r'^\s*#\s*include\s*[<"]SexyAppFramework/([^>"]+)[>"]',t,re.M):
                includes[m.group(1)].append(loc(m))
            clean=strip_cpp_comments(t)
            for m in re.finditer(r'\b(?:g|g1|g2)\s*->\s*(\w+)\s*\(',clean):
                graphics[m.group(1)].append(loc(m))
            for m in re.finditer(r'\b(?:g|g1|g2)\s*->\s*GetFont\s*\(\s*\)\s*->\s*(\w+)\s*\(',clean):
                font[m.group(1)].append(loc(m))
            for m in re.finditer(r'\b(?:g|g1|g2)\s*->\s*(m\w+)\b',clean):
                fields[m.group(1)].append(loc(m))
    return {'source_file_count':len(files),'explicit_framework_includes':dict(includes),
            'graphics_call_candidates':dict(graphics),'font_call_candidates':dict(font),
            'graphics_member_candidates':dict(fields),
            'limitations':'Regex-based static candidates, not C++ AST or runtime coverage; aliases, macros, implicit/inherited calls may be omitted.'}

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('zip')
    p.add_argument('--json',dest='out')
    args=p.parse_args()
    data=audit(args.zip)
    if args.out:
        Path(args.out).parent.mkdir(parents=True,exist_ok=True)
        with open(args.out,'w',encoding='utf-8') as f:json.dump(data,f,ensure_ascii=False,indent=2)
    print('Game source files:',data['source_file_count'])
    print('Framework header names:',len(data['explicit_framework_includes']))
    print('Graphics calls:',sum(len(v) for v in data['graphics_call_candidates'].values()))
    for key,rows in sorted(data['graphics_call_candidates'].items(),key=lambda kv:(-len(kv[1]),kv[0])):
        print(f'{key:24} {len(rows):4}')
    print(data['limitations'])
