#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,runpy,itertools,shutil
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'ImageFont.cpp': '99bb86518e9d39f2e3bd0dd079aa849055c402623055548d91ab6cbb9f955148', 'ImageFont.h': 'a7f40047985d2fdd298a8afbb1f751fe945961d92ab9ddfaa526d1d182a3ae65', 'DescParser.cpp': '0612c641e42bd688c22626507cdf583a00d3ab5407997802031180a1d882dc87', 'DescParser.h': '771da5188145f3f386b5c868d8d33aebded0b0837958ab5db1899b9f86b573e9', 'Font.cpp': 'b3e6f269c59c98132454f2f23c80f65c4d405108c8838dd359cf6bb877358d3d', 'Font.h': '0ce3d8c4262d24c8c02da6c4bd28aa4b5c9d5cec6a81bf819dc5b917280f2e94', 'Common.cpp': 'bc66e681830c8fb9e8db6330f801a5c4063c98bb8328d321225add56cf15408e', 'Common.h': 'c1d81e36c0b4b4b1c9c1d871374e15650699b190498010baa5499e68f2fa05cd', 'Color.cpp': '8a50b15be6bbd5ed70073438912dd23b15a7504e010100467704eea31c32344b', 'Color.h': '4c7e871bddc5a0ae0b65c391b995601f961d38b4334086848ea33bd8491627db', 'Rect.h': '575dfd6864ed5eeb6f17fd2bcf010fe3332b91ecc3e78d99503096d38dd8e110', 'Point.h': 'a145d8e032dc22459481060a5a6d8a5fa7b10579b45e8f1d3bdb1543ed305027', 'ResourceManager.cpp': '08ce768982e5014108319f9dd28c1cbed00ae9734e38d386450400c1d9eeb806', 'MemoryImage.cpp': '10f46e8e3321636c86149417520048168ff85bf38710103f2ffaecaed62757f4', 'MemoryImage.h': 'de889a2171be56af6f715e948b8562d04ec75c012e67293d93ca6b82d00f8b9c', 'MI_SlowStretchBlt.inc': 'fde45936701fafdb170ffd5194b94da17eade246308753f1dfb7eacd2437b16f', 'Graphics.cpp': '55e126a37bbfb94562ce7d0b88fb1432012ad10665b34d9d6d03e72c949ae63b', 'Quantize.cpp': '1a25ed303131114629e8875245510fcc0c476dcb6c3f7d68b640cd6cdd50f081', 'Quantize.h': '4d3d1ffc346c6911b8e8b82cff71511151f3fee0d71d9d914c4246a1d1ecfe5c', 'SexyAppBase.cpp': 'ce7af21012bff4bc58278c227d60984397800139cd977487d3dbee19ad77205b', 'MI_NormalBlt.inc': 'a62c2f3295340ba069bb4070afaa06f5a357b0b3cc3d8b099e2099b223827c4c', 'MI_AdditiveBlt.inc': 'fc1c2c2063125e8c7d0fba3f3849d76550d091e0584700f935a31655d5babd14', 'MI_GetRLAlphaData.inc': 'b5b3f2e1b53ffe39d36f3241d8e59a52986de24aec53f78410a3b98b00ca9596', 'DDImage.cpp': '0b640cf37d8cb5603e636b60efbacc9cf932e0f6cdf51e71cbb529b115ad2c01', 'Image.cpp': '6b6a48c1e44863bdd7297525e363616849fb0495740de3008f688f70d870e465'}
COMMON='#pragma once\n#include <algorithm>\n#include <cstdint>\n#include <cstdio>\n#include <cstring>\n#include <cstdlib>\n#include <cctype>\n#include <vector>\n#include <string>\n#include <map>\n#include <list>\n#include <cmath>\nusing std::min;using std::max;\nstruct RECT {int left,top,right,bottom;};\nnamespace Sexy {\nusing uchar=uint8_t;using ulong=uint32_t;using SexyString=std::string;using SexyChar=char;\nstd::string StringToUpper(const std::string&);\nbool StringToInt(const std::string,int*);\nbool StringToDouble(const std::string,double*);\n}\n'
SHARED='#pragma once\n#include "Common.h"\nnamespace Sexy {\nclass Color;template<class T>class TRect;using Rect=TRect<int>;\nstruct AnimInfo{int marker;};\nclass Image{public:int mNumCols=1,mNumRows=1;AnimInfo*mAnimInfo=nullptr;void CopyAttributes(Image*);virtual void Blt(Image*,int,int,const Rect&,const Color&,int){}int mWidth=0,mHeight=0;std::string name;bool mDrawn=false;virtual ~Image(){delete mAnimInfo;}virtual void StretchBlt(Image*,const Rect&,const Rect&,const Rect&,const Color&,int,bool){}int GetWidth(){return mWidth;}int GetHeight(){return mHeight;}};\nclass MemoryImage;\nclass SharedImageRef{Image*image=nullptr;public:SharedImageRef()=default;SharedImageRef(Image*i):image(i){}operator Image*()const{return image;}MemoryImage*operator->()const;};\n}\n'

parent=runpy.run_path(str(P(__file__).with_name('native-font-oracle.py')))
descriptor=parent['descriptor']
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=P,required=True);ap.add_argument('--out',type=P,required=True);ap.add_argument('--compiler',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);texts={};hashes=[]
 for name,pin in PINS.items():
  raw=(a.source/name).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,name
  texts[name]=norm.decode('utf-8-sig',errors='strict');hashes.append(dict(file=name,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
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

 s=texts['MemoryImage.cpp'];bodies=[]
 for sig in ['void MemoryImage::Create(int theWidth, int theHeight)','void MemoryImage::CommitBits()','bool MemoryImage::Palletize()','bool MemoryImage::StretchBltClipHelper(const Rect &theSrcRect, const Rect &theClipRect, const Rect &theDestRect, FRect &theSrcRectOut, Rect &theDestRectOut)','void MemoryImage::SlowStretchBlt(Image* theImage, const Rect& theDestRect, const FRect& theSrcRect, const Color& theColor, int theDrawMode)','void MemoryImage::FastStretchBlt(Image* theImage, const Rect& theDestRect, const FRect& theSrcRect, const Color& theColor, int theDrawMode)','void MemoryImage::StretchBlt(Image* theImage, const Rect& theDestRect, const Rect& theSrcRect, const Rect& theClipRect, const Color& theColor, int theDrawMode, bool fastStretch)']:
  bodies.append(sig+extract(s,sig))
 sig='void Graphics::DrawImage(Image* theImage, const Rect& theDestRect, const Rect& theSrcRect)'
 bodies.append(sig+extract(texts['Graphics.cpp'],sig))
 (out/'extracted-software.inc').write_text('\n'.join(bodies))
 for name in ['Quantize.cpp','Quantize.h','MI_SlowStretchBlt.inc']:shutil.copyfile(a.source/name,out/name)

 bodies=[]
 def add(name,sig):bodies.append(sig+extract(texts[name],sig))
 for sig in ['uchar* MemoryImage::GetRLAlphaData()','void MemoryImage::NormalBlt(Image* theImage, int theX, int theY, const Rect& theSrcRect, const Color& theColor)','void MemoryImage::AdditiveBlt(Image* theImage, int theX, int theY, const Rect& theSrcRect, const Color& theColor)','void MemoryImage::Blt(Image* theImage, int theX, int theY, const Rect& theSrcRect, const Color& theColor, int theDrawMode)']:add('MemoryImage.cpp',sig)
 for sig in ['void Graphics::DrawImage(Sexy::Image* theImage, int theX, int theY)','void Graphics::DrawImage(Image* theImage, int theX, int theY, const Rect& theSrcRect)']:add('Graphics.cpp',sig)
 add('Image.cpp','void Image::CopyAttributes(Image *from)')
 for sig in ['DDImage::DDImage(DDInterface* theDDInterface) :\n\tMemoryImage(theDDInterface->mApp)','void DDImage::Init()','bool DDImage::Check3D(Image *theImage)','bool DDImage::Check3D(DDImage *theImage)','void DDImage::Create(int theWidth, int theHeight)','void DDImage::BitsChanged()','void DDImage::Blt(Image* theImage, int theX, int theY, const Rect& theSrcRect, const Color& theColor, int theDrawMode)']:add('DDImage.cpp',sig)
 for sig in ['DDImage* SexyAppBase::CopyImage(Image* theImage, const Rect& theRect)','DDImage* SexyAppBase::CopyImage(Image* theImage)']:add('SexyAppBase.cpp',sig)
 (out/'extracted-blt.inc').write_text('\n'.join(bodies).replace('DDInterface* theDDInterface','NativeDisplay* theDDInterface'))
 for name in ['MI_NormalBlt.inc','MI_AdditiveBlt.inc','MI_GetRLAlphaData.inc']:shutil.copyfile(a.source/name,out/name)
 shutil.copyfile(P(__file__).with_name('native-software-blt-fixture.cpp'),out/'oracle.cpp')
 with (out/'compile.log').open('w') as log:
  subprocess.run([a.compiler,'-std=c++17','-O2','-fsigned-char','-fwrapv','oracle.cpp','Quantize.cpp','-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 assets=out/'assets';assets.mkdir()
 for i in range(2):(assets/f'font{i}.txt').write_text(descriptor(i))
 cases=[]
 colors=[[255,255,255,255],[255,255,255,128],[0,0,0,255],[128,128,128,127],[255,1,253,254],[17,155,231,93],[255,255,255,0]]
 # Full, cropped, translated, completely clipped and one-pixel blits.
 geometries=[
  [7,5,0,0,7,5,9,7,1,1,0,0,9,7,0,0],
  [7,5,1,1,5,3,9,7,-2,1,0,2,8,4,0,0],
  [7,5,0,0,7,5,9,7,1,-2,2,0,5,5,1,1],
  [7,5,2,2,1,1,9,7,5,2,0,0,9,7,-3,2],
  [7,5,1,0,3,2,9,7,12,1,0,0,9,7,0,0],
  [1,1,0,0,1,1,1,1,0,0,0,0,1,1,0,0]]
 for geometry,variant,bg,pal,mode,color in itertools.product(geometries,range(6),[-1,2,3,5],[0,1],[0,1],colors):
  c=dict(zip(['W','H','sx','sy','sw','sh','DW','DH','dx','dy','cx','cy','cw','ch','tx','ty'],geometry))
  cases.append(dict(kind='B',**c,variant=variant,bg=bg,pal=pal,mode=mode,color=color))
 # >255 run lengths and cropped start in a long opaque/transparent run.
 for W,v,bg,pal,mode in itertools.product([255,256,300], [3,4,5],[-1,3],[0,1],[0,1]):
  cases.append(dict(kind='B',W=W,H=1,sx=2,sy=0,sw=W-2,sh=1,DW=W,DH=1,dx=0,dy=0,cx=1,cy=0,cw=W-2,ch=1,tx=0,ty=0,variant=v,bg=bg,pal=pal,mode=mode,color=colors[0]))
 for crop,v,pal,three,depth in itertools.product([[0,0,7,5],[1,1,5,3],[-2,-1,9,7],[5,3,5,5],[10,10,3,2]],range(6),[0,1],[0,1],[1,3]):
  cases.append(dict(kind='C',W=7,H=5,rx=crop[0],ry=crop[1],rw=crop[2],rh=crop[3],variant=v,pal=pal,three=three,depth=depth))
 for path,point,scale,white,v,three,depth,tagged in itertools.product(['font0.txt'],[5,8,11],[.5,1.25,2],[0,1],[0,2,5],[0,1],[1,3],[0,1]):
  bg=-1 if (white+three+tagged)%2==0 else 3
  cases.append(dict(kind='F',path=path,point=point,scale=scale,white=white,variant=v,three=three,depth=depth,tagged=tagged,bg=bg))
 (out/'cases.json').write_text(json.dumps(cases))
 inputs=[]
 for i,c in enumerate(cases):
  if c['kind']=='B':args=[c[k] for k in ['W','H','sx','sy','sw','sh','DW','DH','dx','dy','cx','cy','cw','ch','tx','ty','variant','bg','pal','mode']]+c['color']
  elif c['kind']=='C':args=[c[k] for k in ['W','H','rx','ry','rw','rh','variant','pal','three','depth']]
  else:args=[c[k] for k in ['path','point','scale','white','variant','three','depth','tagged','bg']]
  inputs.append(' '.join(map(str,[c['kind'],i,*args]))+'\n')
 inputs=''.join(inputs);(out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:subprocess.run([str(out/'oracle')],input=inputs,cwd=assets,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:subprocess.run(['node',str(P(__file__).with_name('native-software-blt-web.mjs')),str(out)],stdout=f,check=True)
 x=[json.loads(l) for l in (out/'native.jsonl').open()];y=[json.loads(l) for l in (out/'web.jsonl').open()]
 assert len(x)==len(y)==len(cases)
 bad=[i for i,(a,b) in enumerate(zip(x,y)) if a!=b]
 rep=dict(cases=len(x),matched=len(x)-len(bad),bltCases=sum(c['kind']=='B' for c in cases),copyCases=sum(c['kind']=='C' for c in cases),fontCases=sum(c['kind']=='F' for c in cases),copiedLayers=sum(len(r.get('layers',[])) for r in x),outputPixels=sum(len(r['image']['bits'])+sum(len(l['image']['bits']) for l in r.get('layers',[])) for r in x),rlBytes=sum(len(r.get('rl',[])) for r in x),indexedSourceBlts=sum(r.get('sourceIndexed',False) for r in x),firstMismatches=[dict(case=i,input=cases[i],native=x[i],web=y[i]) for i in bad[:2]],scope='Actual optimized MemoryImage normal/additive/RL/Blt, Graphics integer DrawImage clipping, actual DDImage::Blt fresh offscreen branch and SexyAppBase::CopyImage / Image::CopyAttributes / ImageFont::Duplicate plus software DrawStringEx framebuffer. Controlled new-memory and alpha/driver fixture; driver endpoints assert unreachable. Copied offscreen images retain dirty pre-upload alpha flags (compared explicitly); software-only Web fixture projects that state, separate from texture upload. Source scaled allocation padding inherited from parent. No native hardware surface or full Board.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps({k:v for k,v in rep.items() if k!='firstMismatches'},indent=2))
 if bad:raise SystemExit(1)
if __name__=='__main__':main()
