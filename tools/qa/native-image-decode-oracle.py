#!/usr/bin/env python3
import argparse,hashlib,json,pathlib,subprocess,runpy,itertools,shutil,struct,zlib
P=pathlib.Path
extract=runpy.run_path(str(P(__file__).with_name('native-rng-oracle.py')))['extract']
PINS={'ImageLib.cpp': '3d0b26b128536c203ae381c5641ea9c46d3ffc67f0fe400f87ee34ea1af173a4', 'ImageLib.h': '0cc03a07d9aee75fefb9ef6c3950d08eb2b62daed3caab97031cbf717d460751', 'png/png.c': '0634d0f7b9ae676cbd0fdac07f6d21bfbcef2da079156060f67ab4d22c05d02f', 'png/pngread.c': '75c237c71e25f279464730b3264f54b570a7294ca1ef9f359030b54e0d5b64dd', 'png/pngrtran.c': '3c39bc1180c917cb76e53c99f3c75f7a4ee9b15b230f4103a5b6ec813eeef1f0', 'png/pngrutil.c': '314d35b39255839d35a33520005cc1f0ff53fc7bb3de117ee573836e37f65dd9', 'png/pngtrans.c': '81c3568f803d4fc18ce09b62bc5b730d7b51622a70a46a4329a7693b187a5c97', 'png/pngerror.c': 'c9812aa07a799a32a08d3d9ca9356a451c68c99ea8cd7486a11a49d949f36768', 'png/pngmem.c': 'e2d4594d659314b11d1494de4218b3f65e6372316faf7d799d3ba1fffd387c28', 'png/pngrio.c': '43a22271b6c55c7fac14bbcc4a0e0d1fcb86663a1c5f7bbc0aceb576e984a49e', 'png/pngget.c': '4847af5fd97acf61d1f698d023d5dc7f34875dadf8a3420a4d029d70a80953e2', 'png/pngset.c': '717c9c0148b628be0bbff1535a9ab86ab3bab21161c92acc8118360077cc0b49', 'png/pngpread.c': '55d063ec5726aeca39f6397d6da98c7b681955dc65977c5ff56eb4bed3c41ffc', 'png/pngwrite.c': '6985ea85c2a2a2c241e37fc61c619f30625b2d2d1d454d0204e5a34529ccf824', 'png/pngwtran.c': 'e70d7551d59d94339ac790e576742baa5904c777f9023a85dd555c7f57ea37c1', 'png/pngwutil.c': '4196c740a497c8e1ea18cfcf0ee432210cf9a0d7cb5cce2427a7bb71fefed201', 'png/pngwio.c': '3ec4c5fcd0077cdc8fe4006045dd43cec579a173f304f5b48cd130b4a9262480', 'zlib/adler32.c': '7d3a0bacb8abb4f81f82b58545ecefa1b136704eafff12e041a1917ba724e573', 'zlib/crc32.c': '57029232a3ab3ed6337b1178d9e854387ed690ba6244775be51a84601af404fa', 'zlib/inflate.c': 'fac42b9bfdcd2ff4751e642a518dff921ae5a79a22f7eeda73845c803a89a623', 'zlib/infblock.c': 'ba062cff2a248ce95062bc0f7f713f3fe70a276d13ba5566b0be51e8af1e7d18', 'zlib/infcodes.c': '77d7f9a0ca839931e3d1d2a16648233f4ea048292c183607d18ad90b9080ff33', 'zlib/inffast.c': 'dc25c1a8c7de256437605a9dcb4356b23ef6a785529fe9beb782abd23d0bb4be', 'zlib/inftrees.c': 'ceb90191ca5b2bcccdfe3cfc3af92d3c6ebf6d4a2130c7c76989c32b6870c98b', 'zlib/infutil.c': '2b1cd432c533d614ab6cc0d36f1a1df24a42c4c77d63267f69d22fcc0d6a58b3', 'zlib/zutil.c': '4002536f26c0da8e21720cec9d34d5a54a9151885b6ff4164a3e3a7b467e7ada', 'zlib/compress.c': '3c62378b4406e64cd9703dc432309ecdb929a15efc7933772fbfe4e68f9eea57', 'zlib/uncompr.c': 'd07469225125578864a45ec8bd13368edd7215b70cad67861651ac746a045486', 'zlib/deflate.c': '88895229fe9a3b01a61640ab570500a02ddabcc0694bb0e10cac30fb04ef14b0', 'zlib/trees.c': 'f96a1c15b3f044df394989411ec389288859a5abd62f580ad1bcb97965254af2', 'png/png.h': '6711b92879944de5312a6bc222e8abc1f1f7fe72b840d4fec7edb0d7c21b8745', 'png/pngasmrd.h': '53aa9ef34132605d389d073909a7216a03f56ac4d7019c064e6dd18faca60691', 'png/pngconf.h': 'f88e056928fc2e45e94ad717d27c7b9df6bc9f4ea65bb89854b726c11f5668ef', 'zlib/deflate.h': '5e9ebd3ff1509e1d4e2aaeda0d7752dd72a49cf52665a6ade26c6310e9981517', 'zlib/infblock.h': 'c74668be73c56e1adda6ff9da06132330d9c4a7479232339dfc4e0f3bf703ff8', 'zlib/infcodes.h': '83bbaf1225242b86b9ad4078993ba224a73eed777553955ad0c958a9cd840928', 'zlib/inffast.h': '6f2bae64c1838cbec06bc481e6a7d0f36bf47ad7eb66c1777cd02754cde6dc4f', 'zlib/inffixed.h': '2a28f6ec7a9042b31ee2f214aff62a8ae9ab079a584e278a8e7e0f156b329d9e', 'zlib/inftrees.h': 'c5fd84fc82e7aef32d4a7867cca4355d8ef50609449ce7e6a13b8348d29c2971', 'zlib/infutil.h': 'deeba500856766334ff3b8f7e0ba03fbf1aaaeb7ccf9325d93163dc25f9bbb53', 'zlib/trees.h': '81579041310716219bbbf7c98849d91f5aeabdd7eadb1f8e9d7e2aa57724b58b', 'zlib/zconf.h': 'fe721a14b08bf4fbac1daf4d4bc59fe9acec00c4b1dbdc0a9834b92d92f25b97', 'zlib/zlib.h': '56ff7663df8470fddf2e64a4a57da1d4e17d041f0b895a53ae5fab0d492d7e0b', 'zlib/zutil.h': '0aee440a7156ee7cff2663244732ead6f833b25ca8f53203a7c14190ae311f2c'}
PNG=['png.c', 'pngread.c', 'pngrtran.c', 'pngrutil.c', 'pngtrans.c', 'pngerror.c', 'pngmem.c', 'pngrio.c', 'pngget.c', 'pngset.c', 'pngpread.c', 'pngwrite.c', 'pngwtran.c', 'pngwutil.c', 'pngwio.c']
ZLIB=['adler32.c', 'crc32.c', 'inflate.c', 'infblock.c', 'infcodes.c', 'inffast.c', 'inftrees.c', 'infutil.c', 'zutil.c', 'compress.c', 'uncompr.c', 'deflate.c', 'trees.c']
def chunk(name,data):
 b=name.encode()+data
 return struct.pack('>I',len(data))+b+struct.pack('>I',zlib.crc32(b)&0xffffffff)
def paeth(a,b,c):
 p=a+b-c;pa,pb,pc=abs(p-a),abs(p-b),abs(p-c)
 return a if pa<=pb and pa<=pc else b if pb<=pc else c
def png_bytes(w,h,depth,typ,seed,filter_mode,trans=False,split=False,gamma=False):
 channels={0:1,2:3,3:1,4:2,6:4}[typ];m=(1<<depth)-1
 palette=bytes((i*73+seed*19+j*91)%256 for i in range(1<<depth) for j in range(3)) if typ==3 else b''
 # Palette indices and alpha include zero, partial, and opaque; RGB at alpha zero is nonzero.
 transparency=(bytes((i*63+seed*17)%256 for i in range(max(1,(1<<depth)-1))) if typ==3 else
               struct.pack('>H',seed&m) if typ==0 else struct.pack('>HHH',seed&255,(seed+19)&255,(seed+38)&255)) if trans else b''
 if trans and typ==3:transparency=b'\0'+transparency[1:]
 rows=[];prev=bytes((w*channels*depth+7)//8);bpp=max(1,(channels*depth+7)//8)
 for y in range(h):
  vals=[(x*37+y*73+j*19+seed)&m for x in range(w) for j in range(channels)]
  if typ in [4,6]:
   for x in range(w):vals[x*channels+channels-1]=[0,1,127,128,254,255][(x+y+seed)%6]
  if depth==8:raw=bytes(vals)
  else:
   raw=bytearray(len(prev))
   for i,v in enumerate(vals):raw[i*depth//8]|=v<<(8-depth-i*depth%8)
  f=(y%5) if filter_mode==5 else filter_mode
  enc=bytearray()
  for j,v in enumerate(raw):
   a=raw[j-bpp] if j>=bpp else 0;b=prev[j];c=prev[j-bpp] if j>=bpp else 0
   q=[0,a,b,(a+b)//2,paeth(a,b,c)][f];enc.append((v-q)&255)
  rows.append(bytes([f])+enc);prev=raw
 comp=zlib.compress(b''.join(rows))
 result=b'\x89PNG\r\n\x1a\n'+chunk('IHDR',struct.pack('>IIBBBBB',w,h,depth,typ,0,0,0))
 if gamma:result+=chunk('gAMA',struct.pack('>I',45455))
 if palette:result+=chunk('PLTE',palette)
 if transparency:result+=chunk('tRNS',transparency)
 if split:
  for i in range(0,len(comp),7):result+=chunk('IDAT',comp[i:i+7])
 else:result+=chunk('IDAT',comp)
 return result+chunk('IEND',b'')
def tga_bytes(w,h,seed):
 header=struct.pack('<BBBHHBHHHHBB',0,0,2,0,0,0,0,0,w,h,32,40)
 raw=bytes(v for i in range(w*h) for v in [(i*31+seed)%256,(i*11+203)%256,(i*73+19)%256,[0,1,127,128,254,255][i%6]])
 return header+raw
def make_cases(out):
 assets=out/'assets';assets.mkdir()
 cases=[]
 def add(name,auto=False,color=0xffffff):
  cases.append(dict(path=name,auto=auto,color=color))
 def put(name,data):
  f=assets/name;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(data)
 for typ,depth in [(0,d) for d in [1,2,4,8]]+[(3,d) for d in [1,2,4,8]]+[(2,8),(4,8),(6,8)]:
  for mode,seed,trans in itertools.product(range(6),[0,7],[False,True] if typ in [0,2,3] else [False]):
   w,h=(13,7) if seed==7 else (5,5)
   name=f'p-{typ}-{depth}-{mode}-{seed}-{int(trans)}.png'
   put(name,png_bytes(w,h,depth,typ,seed,mode,trans,seed==7,mode%2==0));add(name)
 for w,h,seed in itertools.product([1,13,65],[1,7],[0,7,91]):
  name=f't-{w}-{h}-{seed}.tga';put(name,tga_bytes(w,h,seed));add(name)
 # Actual ImageLib::GetImage composition and extensionless search.
 for basefmt,maskfmt,kind in itertools.product(['png','tga'],['png','tga'],['prefix','suffix','mismatch','alpha-only','both','noauto']):
  name=f'c/{basefmt}-{maskfmt}-{kind}/art'
  if kind!='alpha-only':put(name+'.'+basefmt,png_bytes(7,5,8,6,7,5) if basefmt=='png' else tga_bytes(7,5,7))
  maskname=name+'_' if kind=='suffix' else name.rsplit('/',1)[0]+'/_art'
  mw=8 if kind=='mismatch' else 7
  put(maskname+'.'+maskfmt,png_bytes(mw,5,8,6,19,5) if maskfmt=='png' else tga_bytes(mw,5,19))
  if kind=='both':put(name+'_.'+maskfmt,png_bytes(7,5,8,6,93,5) if maskfmt=='png' else tga_bytes(7,5,93))
  add(name,kind!='noauto',0x2693df if kind=='alpha-only' else 0xffffff)
  if kind=='alpha-only':add(name,True,0xffffff)
 # Valid, competing extensions must prefer TGA.
 put('priority.png',png_bytes(7,5,8,6,7,5));put('priority.tga',tga_bytes(7,5,42));add('priority');add('priority.png')
 add('missing',True)
 (out/'cases.json').write_text(json.dumps(cases,indent=2))
 return cases
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--image-source',type=P,required=True);ap.add_argument('--out',type=P,required=True)
 ap.add_argument('--cc',default='gcc');ap.add_argument('--cxx',default='g++');a=ap.parse_args()
 out=a.out.resolve();out.mkdir(parents=True,exist_ok=False);hashes=[]
 for rel,pin in PINS.items():
  raw=(a.image_source/rel).read_bytes();norm=raw.replace(b'\r\n',b'\n');assert hashlib.sha256(norm).hexdigest()==pin,rel
  hashes.append(dict(file=rel,rawSha256=hashlib.sha256(raw).hexdigest(),normalizedSha256=pin))
  if '/' in rel:
   f=out/rel;f.parent.mkdir(exist_ok=True);f.write_bytes(raw)
 (out/'source-pins.json').write_text(json.dumps(hashes,indent=2))
 s=(a.image_source/'ImageLib.cpp').read_text()
 bodies=[]
 for sig in ['static void png_pak_read_data(png_structp png_ptr, png_bytep data, png_size_t length)','Image* GetPNGImage(const std::string& theFileName)','Image* GetTGAImage(const std::string& theFileName)','Image* ImageLib::GetImage(const std::string& theFilename, bool lookForAlphaImage)']:
  bodies.append(sig+extract(s,sig))
 # MSVC Win32 unsigned long is 32-bit. Preserve original pointer stride
 # and all packed bit operations on LP64 by changing just that type.
 (out/'extracted-image.inc').write_text('\n'.join(bodies).replace('unsigned long','uint32_t'))
 shutil.copyfile(P(__file__).with_name('native-image-decode-fixture.cpp'),out/'oracle.cpp')
 objects=[]
 with (out/'compile.log').open('w') as log:
  for d,names in [('png',PNG),('zlib',ZLIB)]:
   for name in names:
    obj=d+'-'+name+'.o'
    cmd=[a.cc,'-std=gnu89','-O2','-DPNG_NO_ASSEMBLER_CODE','-c',d+'/'+name,'-o',obj]
    subprocess.run(cmd,cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True);objects.append(obj)
  subprocess.run([a.cxx,'-std=c++17','-O2','oracle.cpp',*objects,'-o','oracle'],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
 cases=make_cases(out)
 inputs=''.join(f"{i} {c['path']} {int(c['auto'])} {c['color']}\n" for i,c in enumerate(cases))
 (out/'inputs.txt').write_text(inputs)
 with (out/'native.jsonl').open('w') as f:
  subprocess.run([str(out/'oracle'),str(out/'native.rgba')],cwd=out/'assets',input=inputs,text=True,stdout=f,check=True)
 with (out/'web.jsonl').open('w') as f:
  subprocess.run(['node',str(P(__file__).with_name('native-image-decode-web.mjs')),str(out),str(out/'web.rgba')],stdout=f,check=True)
 x=[json.loads(l) for l in (out/'native.jsonl').open()];y=[json.loads(l) for l in (out/'web.jsonl').open()]
 assert len(x)==len(y)==len(cases)
 nb=(out/'native.rgba').read_bytes();wb=(out/'web.rgba').read_bytes()
 diffs=[]
 for c,a1,b1 in zip(cases,x,y):
  if a1!=b1 or (a1['found'] and nb[a1['offset']:a1['end']]!=wb[b1['offset']:b1['end']]):
   diffs.append(dict(case=c,native=a1,web=b1))
 rep=dict(status='matched-scoped' if not diffs else 'mismatch',compiler=a.cxx,cases=len(x),matched=len(x)-len(diffs),found=sum(v['found'] for v in x),bytes=len(nb),payloadExact=nb==wb,nativeSha256=hashlib.sha256(nb).hexdigest(),differences=diffs[:10],scope='Original GetPNGImage/GetTGAImage/GetImage with original bundled libpng/zlib compiled; 32-bit Win32 packed pixel types adapted, FILE wrapper, other formats stubbed as missing. Valid noninterlaced <=8-bit PNG and uncompressed top-left 32-bit TGA only.')
 (out/'report.json').write_text(json.dumps(rep,indent=2));print(json.dumps(rep,indent=2))
 if diffs:raise SystemExit(1)
if __name__=='__main__':main()
