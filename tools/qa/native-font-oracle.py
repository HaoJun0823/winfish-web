#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,runpy,itertools,shutil
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'ImageFont.cpp': '99bb86518e9d39f2e3bd0dd079aa849055c402623055548d91ab6cbb9f955148', 'ImageFont.h': 'a7f40047985d2fdd298a8afbb1f751fe945961d92ab9ddfaa526d1d182a3ae65', 'DescParser.cpp': '0612c641e42bd688c22626507cdf583a00d3ab5407997802031180a1d882dc87', 'DescParser.h': '771da5188145f3f386b5c868d8d33aebded0b0837958ab5db1899b9f86b573e9', 'Font.cpp': 'b3e6f269c59c98132454f2f23c80f65c4d405108c8838dd359cf6bb877358d3d', 'Font.h': '0ce3d8c4262d24c8c02da6c4bd28aa4b5c9d5cec6a81bf819dc5b917280f2e94', 'Common.cpp': 'bc66e681830c8fb9e8db6330f801a5c4063c98bb8328d321225add56cf15408e', 'Common.h': 'c1d81e36c0b4b4b1c9c1d871374e15650699b190498010baa5499e68f2fa05cd', 'Color.cpp': '8a50b15be6bbd5ed70073438912dd23b15a7504e010100467704eea31c32344b', 'Color.h': '4c7e871bddc5a0ae0b65c391b995601f961d38b4334086848ea33bd8491627db', 'Rect.h': '575dfd6864ed5eeb6f17fd2bcf010fe3332b91ecc3e78d99503096d38dd8e110', 'Point.h': 'a145d8e032dc22459481060a5a6d8a5fa7b10579b45e8f1d3bdb1543ed305027', 'ResourceManager.cpp': '08ce768982e5014108319f9dd28c1cbed00ae9734e38d386450400c1d9eeb806'}
COMMON='#pragma once\n#include <algorithm>\n#include <cstdint>\n#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cctype>\n#include <vector>\n#include <string>\n#include <map>\n#include <list>\n#include <cmath>\nusing std::min;using std::max;\nstruct RECT {int left,top,right,bottom;};\nnamespace Sexy {\nusing uchar=uint8_t;using ulong=uint32_t;using SexyString=std::string;using SexyChar=char;\nstd::string StringToUpper(const std::string&);\nbool StringToInt(const std::string,int*);\nbool StringToDouble(const std::string,double*);\n}\n'
SHARED='#pragma once\n#include "Common.h"\nnamespace Sexy {\nclass Image{public:int mWidth=0,mHeight=0;std::string name;virtual ~Image()=default;int GetWidth(){return mWidth;}int GetHeight(){return mHeight;}};\nclass MemoryImage;\nclass SharedImageRef{Image*image=nullptr;public:SharedImageRef()=default;SharedImageRef(Image*i):image(i){}operator Image*()const{return image;}MemoryImage*operator->()const;};\n}\n'
def descriptor(variant):
 # Multiple nontrivially ordered, cloned and selectively activated layers.
 # Width/spacing asymmetry makes measure and DrawStringEx differ.
 base=f"""Define Chars ('A','B','C',' ');
Define RectWidths (5,7,3,0);
Define Rects (0);
Define BASE 'not-a-layer';
CreateHorzSpanRectList Rects (1,2,99,8) RectWidths;
SetDefaultPointSize 8;
SetCharMap ('a','b','c','Z') ('A','B','C','B');
CreateLayer BASE;
LayerSetImage BASE 'base';
LayerSetPointSize BASE 8;
LayerSetAscent BASE 6;
LayerSetAscentPadding BASE 3;
LayerSetLineSpacingOffset BASE -2;
LayerSetCharWidths BASE Chars (6,8,4,3);
LayerSetCharOffsets BASE Chars ((-1,1),(2,-1),(0,0),(0,0));
LayerSetImageMap BASE Chars Rects;
LayerSetCharOffsets BASE ('A') ((1,{variant+2}));
LayerSetKerningPairs BASE ('AB','BC','CA','BA') (-2,3,127,130);
LayerSetSpacing BASE 1;
LayerSetCharOrders BASE Chars (1,-2,160,-130);
LayerSetBaseOrder BASE 0;
CreateLayerFrom SHADOW BASE;
LayerSetImage SHADOW 'shadow';
LayerSetCharWidths SHADOW Chars (9,3,7,2);
LayerSetCharOffsets SHADOW ('B') ((-3,2));
LayerSetAscent SHADOW 9;
LayerSetHeight SHADOW 12;
LayerSetAscentPadding SHADOW 1;
LayerSetLineSpacingOffset SHADOW 4;
LayerSetKerningPairs SHADOW ('AB','BC','CA','BA') (3,-3,-4,2);
LayerSetSpacing SHADOW 2;
LayerSetOffset SHADOW (2,3);
LayerSetBaseOrder SHADOW -8;
LayerSetColorMult SHADOW ({'0.2,0.4,0.6,0.8' if variant else '0.5,0.25,1,0.75'});
LayerSetColorAdd SHADOW (0.125,0,0.25,0);
LayerSetDrawMode SHADOW 0;
LayerExcludeTags SHADOW ('FLAT');
CreateLayerFrom GLOW BASE;
LayerRequireTags GLOW ('GLOW','COLOR');
LayerExcludeTags GLOW ('HIDE');
LayerPointRange GLOW 8 16;
LayerSetBaseOrder GLOW 200;
LayerSetColorMult GLOW 0x80a0c0ff;
LayerSetColorAdd GLOW (0.25,0.5,0,0.125);
LayerSetDrawMode GLOW 1;
CreateLayer SMALL;
LayerSetImage SMALL 'small';
LayerPointRange SMALL 0 7;
LayerSetPointSize SMALL 0;
LayerSetCharWidths SMALL Chars (3,3,3,2);
LayerSetImageMap SMALL Chars ((0,0,3,5),(3,0,3,5),(6,0,3,5),(0,0,0,0));
LayerSetAscent SMALL 4;
LayerSetAscentPadding SMALL 2;
LayerSetLineSpacingOffset SMALL 1;
LayerSetColorMult SMALL (1,1,1,1);
LayerSetBaseOrder SMALL -300;
LayerPointRange BASE 8 -1;
LayerPointRange SHADOW 8 -1;
"""
 return base
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 for name in ['ImageFont.h','DescParser.h','Font.h','Color.h','Rect.h','Point.h']:
  (out/name).write_text(texts[name].replace('= NULL;', '= 0;'))
 (out/'Common.h').write_text(COMMON);(out/'SharedImage.h').write_text(SHARED)
 cs=texts['Common.cpp'];(out/'extracted-common.inc').write_text('\n'.join(sig+extract(cs,sig) for sig in ['std::string Sexy::StringToUpper(const std::string& theString)','bool Sexy::StringToInt(const std::string theString, int* theIntVal)','bool Sexy::StringToDouble(const std::string theString, double* theDoubleVal)']))
 s=texts['DescParser.cpp'];(out/'extracted-parser.inc').write_text(s[s.index('DescParser::DescParser()'):])
 s=texts['Font.cpp'];c=texts['Color.cpp']
 (out/'extracted-font.inc').write_text(c[c.index('Color Color::Black'):].replace('ulong Color::ToInt','Sexy::ulong Color::ToInt')+s[s.index('Font::Font()'):])
 s=texts['ImageFont.cpp']
 # Source includes all actual descriptor handlers and active/runtime
 # logic; deprecated LoadLegacy and ctor deliberately excluded.
 body=s[s.index('DataElement::DataElement()'):s.index('bool FontData::LoadLegacy(')]
 body+=s[s.index('ActiveFontLayer::ActiveFontLayer()'):s.index('ImageFont::ImageFont(Image* theFontImage, const std::string& theFontDescFileName)')]
 body+=s[s.index('ImageFont::~ImageFont()'):];(out/'extracted-imagefont.inc').write_text(body)
 shutil.copyfile(P(__file__).with_name('native-font-fixture.cpp'),out/'oracle.cpp')
 # GCC and Clang both use MSVC-compatible signed char and 32-bit wrap
 # semantics for the original packed integer parser.
 with (out/'compile.log').open('w') as log:
  subprocess.run([a.compiler,'-std=c++17','-O2','-fsigned-char','-fwrapv','oracle.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 assets=out/'assets';assets.mkdir();cases=[]
 for i in range(2):(assets/f'font{i}.txt').write_text(descriptor(i))
 tagsets=[[],[['+','GLOW'],['+','COLOR']],[['+','FLAT']],[['+','glow'],['+','glow'],['?','glow'],['?','GLOW'],['-','glow'],['+','COLOR']],[['+','GLOW'],['+','COLOR'],['+','HIDE']],[['-','UNKNOWN']]]
 for variant,point,scale,tags,text in itertools.product(range(2),[5,8,11,16],[.5,1,1.25,2],tagsets,['ABCA','ab_Z','A_BA','EMPTY']):
  i=len(cases);cases.append(dict(path=f'font{variant}.txt',point=point,scale=scale,tags=tags,text=text,mode=i%2,x=5+i%3,y=15+i%5,color=[99,151,231,127] if i%2 else [255,91,63,255]))
 # Pool limit explicitly exercised beyond 4096 entries, with invisible
 # glyph requests still consuming original pool entries.
 for n in [1365,1366,2050,4100]:
  cases.append(dict(path='font0.txt',point=8,scale=1,tags=[['+','GLOW'],['+','COLOR']],text='AB'*(n//2)+'A'*(n%2),mode=1,x=5,y=15,color=[99,151,231,127]))
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=''.join(' '.join(map(str,[i,c['path'],c['point'],c['scale'],c['mode'],c['x'],c['y'],*c['color'],c['text'],len(c['tags']),*[v for pair in c['tags'] for v in pair]]))+'\n' for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle')],input=inputs,cwd=assets,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-font-web.mjs')),str(out)],stdout=f,check=True)
 x=[json.loads(l) for l in (out/'native.jsonl').open()];y=[json.loads(l) for l in (out/'web.jsonl').open()]
 assert len(x)==len(y)==len(cases)
 bad=[i for i,(a,b) in enumerate(zip(x,y)) if a!=b]
 fields={}
 for i in bad:
  for k in x[i]:
   if x[i][k]!=y[i][k]:fields[k]=fields.get(k,0)+1
 rep=dict(cases=len(x),matched=len(x)-len(bad),activeLayers=sum(len(r['active']) for r in x),scaledLayers=sum(a['scaled'] for r in x for a in r['active']),glyphRectangles=sum(len(a['rects']) for r in x for a in r['active']),paintRequests=sum(len(r['paints']) for r in x),drawnAreas=sum(len(r['areas']) for r in x),stretchRequests=sum(a['stretchRequests'] for r in x for a in r['active']),mismatchFields=fields,firstMismatches=[dict(case=i,input=cases[i],fields=[k for k in x[i] if x[i][k]!=y[i][k]]) for i in bad[:10]],scope='Actual original DescParser/FontData descriptor handlers, GenerateActiveFontLayers, CharWidthKern/StringWidth, DrawStringEx, tag operations. Recording Graphics, controlled image dimensions and MemoryImage geometry only, no native scaled pixels.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
