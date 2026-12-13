#!/usr/bin/env python3
"""Render extracted original D3D vertex/UV calls through Mesa OpenGL.

D3D pixel centers are integer; OpenGL centers are half-integer. Translate
the source-emitted vertices by +0.5 before mapping to the OpenGL viewport.
Multiple native pieces; packed RGB565/RGBA4 or RGBA8, no mipmaps. Straight-alpha RGB comparison only.
"""
import argparse,ctypes as C,json,pathlib,os
P=pathlib.Path
def main():
 ap=argparse.ArgumentParser()
 ap.add_argument('native',type=P);ap.add_argument('out',type=P);ap.add_argument('--y-down',action='store_true',help='Diagnostic projection with inverted Y and flipped readback')
 a=ap.parse_args();a.out.mkdir(parents=True,exist_ok=True)
 os.environ.setdefault('LIBGL_ALWAYS_SOFTWARE','1')
 E=C.CDLL('libEGL.so.1');G=C.CDLL('libGL.so.1')
 ptr=C.c_void_p;I=C.c_int;U=C.c_uint;F=C.c_float;B=C.c_ubyte
 def bind(lib,name,restype,*types):
  f=getattr(lib,name);f.restype=restype;f.argtypes=types;return f
 def e(name,ret,*types):return bind(E,name,ret,*types)
 def g(name,ret,*types):return bind(G,name,ret,*types)
 def ints(*a):return (I*len(a))(*a)
 addr=e('eglGetProcAddress',ptr,C.c_char_p)(b'eglGetPlatformDisplayEXT')
 if not addr:raise RuntimeError('EGL surfaceless extension absent')
 display=C.CFUNCTYPE(ptr,U,ptr,ptr)(addr)(0x31DD,None,None)
 major=I();minor=I()
 assert e('eglInitialize',U,ptr,C.POINTER(I),C.POINTER(I))(display,C.byref(major),C.byref(minor))
 assert e('eglBindAPI',U,U)(0x30A2) # OpenGL
 config=ptr();count=I()
 attr=ints(0x3033,1,0x3040,8,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038)
 assert e('eglChooseConfig',U,ptr,C.POINTER(I),C.POINTER(ptr),I,C.POINTER(I))(display,attr,C.byref(config),1,C.byref(count)) and count.value
 W,H=64,48
 surface=e('eglCreatePbufferSurface',ptr,ptr,ptr,C.POINTER(I))(display,config,ints(0x3057,W,0x3056,H,0x3038))
 context=e('eglCreateContext',ptr,ptr,ptr,ptr,C.POINTER(I))(display,config,None,ints(0x3038))
 assert surface and context
 assert e('eglMakeCurrent',U,ptr,ptr,ptr,ptr)(display,surface,surface,context)
 gs=g('glGetString',C.c_char_p,U)
 info={'egl':f'{major.value}.{minor.value}','renderer':gs(0x1F01).decode(),'version':gs(0x1F02).decode(),'vendor':gs(0x1F00).decode(),'softwareRequested':os.environ['LIBGL_ALWAYS_SOFTWARE'],'scope':'actual offscreen OpenGL driver pixels; not browser WebGL or Pixi','projection':'inverted-y-diagnostic' if a.y_down else 'top-left-aligned-logical-rows'}
 (a.out/'environment.json').write_text(json.dumps(info,indent=2));print(info)
 def shader(kind,src):
  s=g('glCreateShader',U,U)(kind);buf=C.c_char_p(src.encode())
  g('glShaderSource',None,U,I,C.POINTER(C.c_char_p),C.POINTER(I))(s,1,C.byref(buf),None)
  g('glCompileShader',None,U)(s);status=I()
  g('glGetShaderiv',None,U,U,C.POINTER(I))(s,0x8B81,C.byref(status))
  if not status.value:
   err=C.create_string_buffer(4096);g('glGetShaderInfoLog',None,U,I,C.POINTER(I),ptr)(s,4096,None,err)
   raise RuntimeError(err.value.decode())
  return s
 vs=shader(0x8B31,'attribute vec2 p;attribute vec2 uv;varying vec2 v;void main(){gl_Position=vec4(p,0.,1.);v=uv;}')
 fs=shader(0x8B30,'varying vec2 v;uniform sampler2D tex;uniform vec4 tint;void main(){gl_FragColor=texture2D(tex,v)*tint;}')
 pr=g('glCreateProgram',U)()
 for s in [vs,fs]:g('glAttachShader',None,U,U)(pr,s)
 g('glBindAttribLocation',None,U,U,C.c_char_p)(pr,0,b'p')
 g('glBindAttribLocation',None,U,U,C.c_char_p)(pr,1,b'uv')
 g('glLinkProgram',None,U)(pr);status=I()
 g('glGetProgramiv',None,U,U,C.POINTER(I))(pr,0x8B82,C.byref(status));assert status.value
 g('glUseProgram',None,U)(pr)
 loc=g('glGetUniformLocation',I,U,C.c_char_p)(pr,b'tint')
 g('glUniform1i',None,I,I)(g('glGetUniformLocation',I,U,C.c_char_p)(pr,b'tex'),0)
 with a.native.open() as inp:
  atlases=json.loads(next(inp))['atlases'];cases=[json.loads(l) for l in inp]
 textures={}
 param=g('glTexParameteri',None,U,U,I)
 g('glPixelStorei',None,U,I)(0x0cf5,1)
 for atlas in atlases:
  fmt=atlas['format']
  for i,piece in enumerate(atlas['pieces']):
   tex=U();g('glGenTextures',None,I,C.POINTER(U))(1,C.byref(tex))
   g('glBindTexture',None,U,U)(0x0DE1,tex)
   raw=piece['bytes'];w,h=piece['width'],piece['height']
   if fmt==2:
    words=[raw[j]|raw[j+1]<<8 for j in range(0,len(raw),2)]
    pixels=(C.c_ushort*len(words))(*[((v<<4)&65535)|(v>>12) for v in words])
    internal,base,typ=0x8056,0x1908,0x8033
   elif fmt==4:
    words=[raw[j]|raw[j+1]<<8 for j in range(0,len(raw),2)]
    pixels=(C.c_ushort*len(words))(*words)
    internal,base,typ=0x8d62,0x1907,0x8363
   else:
    if fmt==1:
     rgba=[v for j in range(0,len(raw),4) for v in [raw[j+2],raw[j+1],raw[j],raw[j+3]]]
    else:
     # Palette8 index data is original uploaded data; expand to RGBA8
     # for GL, not a claim of a native indexed GPU sampling path.
     rgba=[v for j in raw for v in [(atlas['palette'][j]>>16)&255,(atlas['palette'][j]>>8)&255,atlas['palette'][j]&255,atlas['palette'][j]>>24]]
    pixels=(B*len(rgba))(*rgba)
    internal,base,typ=0x8058,0x1908,0x1401
   g('glTexImage2D',None,U,I,I,I,I,I,U,U,ptr)(0x0DE1,0,internal,w,h,0,base,typ,pixels)
   assert g('glGetError',U)()==0,('texture allocation',fmt,w,h)
   for n in [0x2802,0x2803]:param(0x0DE1,n,0x812F)
   textures[(atlas['set'],i)]=tex
 g('glViewport',None,I,I,I,I)(0,0,W,H)
 g('glDisable',None,U)(0x0BD0) # dither off
 g('glEnable',None,U)(0x0BE2)
 g('glClearColor',None,F,F,F,F)(17/255,53/255,91/255,1)
 clear=g('glClear',None,U);blend=g('glBlendFuncSeparate',None,U,U,U,U)
 uniform=g('glUniform4f',None,I,F,F,F,F)
 vbo=U();g('glGenBuffers',None,I,C.POINTER(U))(1,C.byref(vbo))
 g('glBindBuffer',None,U,U)(0x8892,vbo)
 g('glEnableVertexAttribArray',None,U)(0);g('glEnableVertexAttribArray',None,U)(1)
 attrib=g('glVertexAttribPointer',None,U,I,U,B,I,ptr)
 attrib(0,2,0x1406,0,16,None);attrib(1,2,0x1406,0,16,ptr(8))
 upload=g('glBufferData',None,U,C.c_ssize_t,ptr,U)
 draw=g('glDrawArrays',None,U,I,I);read=g('glReadPixels',None,I,I,I,I,U,U,ptr)
 buf=(B*(W*H*4))()
 out=a.out/'pixels.rgba'
 with out.open('wb') as f:
  for row in cases:
   clear(0x4000)
   for call in row['draws']:
    g('glBindTexture',None,U,U)(0x0DE1,textures[(row['set'],call['piece'])])
    filtering=0x2601 if call['filter'] else 0x2600
    for k in [0x2800,0x2801]:param(0x0DE1,k,filtering)
    blend(0x0302,1 if call['add'] else 0x0303,1,1 if call['add'] else 0x0303)
    verts=call['vertices'];color=verts[0][4:];assert all(v[4:]==color for v in verts)
    uniform(loc,*[v/255 for v in color])
    flat=[k for x,y,u,v,*_ in verts for k in [2*(x+.5)/W-1,(1-2*(y+.5)/H if a.y_down else 2*(y+.5)/H-1),u,v]]
    arr=(F*len(flat))(*flat);upload(0x8892,C.sizeof(arr),arr,0x88E0)
    draw(0x0005 if call['primitive']==5 else 0x0006,0,len(verts))
   read(0,0,W,H,0x1908,0x1401,buf)
   raw=bytes(buf)
   f.write(b''.join(raw[y*W*4:(y+1)*W*4] for y in reversed(range(H))) if a.y_down else raw)
 assert g('glGetError',U)()==0
 e('eglMakeCurrent',U,ptr,ptr,ptr,ptr)(display,None,None,None)
 e('eglDestroyContext',U,ptr,ptr)(display,context)
 e('eglDestroySurface',U,ptr,ptr)(display,surface)
 e('eglTerminate',U,ptr)(display)
 print('Rendered',len(cases),'frames',out.stat().st_size,'bytes')
if __name__=='__main__':main()
