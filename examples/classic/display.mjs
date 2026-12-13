// SPDX-License-Identifier: AGPL-3.0-only
// Presentation-only effects. The input surface and the simulation remain
// 640x480. GPU effects run on a separate, non-interactive canvas.
import {recordReleaseCauses,attemptReleaseActions} from 'poplib-web';
export const DISPLAY_KEY='winfish-web:display:v1';
export const FILTERS=['smooth','nearest','scale2x','sharp'];
export function normalizeDisplay(raw,defaults={}){
 const v=raw&&typeof raw==='object'?raw:{};
 return {filter:FILTERS.includes(v.filter)?v.filter:'smooth',
  strength:typeof v.strength==='number'&&Number.isFinite(v.strength)?Math.min(1,Math.max(0,v.strength)):.55,
  background:typeof v.background==='boolean'?v.background:!defaults.reducedMotion,
  backgroundMotion:typeof v.backgroundMotion==='boolean'?v.backgroundMotion:!defaults.reducedMotion};
}
export function readDisplay(storage,defaults={}){
 try{return normalizeDisplay(JSON.parse(storage.getItem(DISPLAY_KEY)??'null'),defaults);}catch{return normalizeDisplay(null,defaults);}
}
export function writeDisplay(storage,settings){const v=normalizeDisplay(settings);storage.setItem(DISPLAY_KEY,JSON.stringify(v));return v;}
export function filterSize(mode,w,h,cssW,cssH,dpr=1){
 if(mode==='scale2x')return [w*2,h*2];
 const scale=Math.max(1,Math.min(3,Math.max(cssW/w,cssH/h)*Math.max(1,Math.min(3,dpr))));
 return [Math.round(w*scale),Math.round(h*scale)];
}
// Exact Scale2x neighborhood rule, also used as a CPU test oracle.
// B=above, D=left, E=center, F=right, H=below. Packed RGB values.
export function scale2xPixel(b,d,e,f,h){
 return b!==h&&d!==f?[d===b?d:e,b===f?f:e,d===h?d:e,h===f?f:e]:[e,e,e,e];
}
export function isTouchPointer(e){return e?.pointerType==='touch'||e?.pointerType==='pen';}
export function fullscreenShortcut(e){
 const target=e.target,tag=target?.tagName?.toLowerCase();
 if(e.defaultPrevented||e.repeat||e.isComposing||target?.isContentEditable||['input','textarea','select'].includes(tag))return false;
 return e.key==='F11'||(e.altKey&&!e.ctrlKey&&!e.metaKey&&e.key==='Enter');
}
export function logicalPoint(canvas,clientX,clientY,w=640,h=480){
 const r=canvas.getBoundingClientRect();if(!Number.isFinite(r.width)||!Number.isFinite(r.height)||r.width<=0||r.height<=0)return null;
 const x=(clientX-r.left)*w/r.width,y=(clientY-r.top)*h/r.height;
 return x>=0&&y>=0&&x<w&&y<h?[x,y]:null;
}
const VERT=`#version 300 es
precision highp float;
out vec2 vUV;
void main(){
 vec2 p=vec2((gl_VertexID==1)?3.0:-1.0,(gl_VertexID==2)?3.0:-1.0);
 gl_Position=vec4(p,0.0,1.0);vUV=p*0.5+0.5;
}`;
const FRAG=`#version 300 es
precision highp float;
uniform sampler2D uFrame;
uniform int uMode;
uniform float uStrength;
in vec2 vUV;
out vec4 outColor;
vec3 pixel(ivec2 p){return texelFetch(uFrame,clamp(p,ivec2(0),textureSize(uFrame,0)-1),0).rgb;}
bool eq(vec3 a,vec3 b){return all(lessThan(abs(a-b),vec3(0.001)));}
void main(){
 vec2 size=vec2(textureSize(uFrame,0));
 if(uMode==1){
  vec2 q=vUV*size;ivec2 p=ivec2(floor(q));vec2 f=fract(q);
  vec3 B=pixel(p+ivec2(0,1)),D=pixel(p+ivec2(-1,0)),E=pixel(p),F=pixel(p+ivec2(1,0)),H=pixel(p+ivec2(0,-1));
  vec3 c=E;
  if(!eq(B,H)&&!eq(D,F)){
   if(f.y>=0.5)c=f.x<0.5?(eq(D,B)?D:E):(eq(B,F)?F:E);
   else c=f.x<0.5?(eq(D,H)?D:E):(eq(H,F)?F:E);
  }
  outColor=vec4(c,1.0);return;
 }
 // Bilinear reconstruction followed by local-contrast adaptive sharpening.
 // Attenuate large edge contrast to reduce halos; not AMD FSR/CAS code.
 vec2 px=1.0/size;
 vec3 e=texture(uFrame,vUV).rgb,b=texture(uFrame,vUV+vec2(0.0,px.y)).rgb,
 d=texture(uFrame,vUV-vec2(px.x,0.0)).rgb,f=texture(uFrame,vUV+vec2(px.x,0.0)).rgb,
 h=texture(uFrame,vUV-vec2(0.0,px.y)).rgb;
 vec3 lo=min(e,min(min(b,h),min(d,f))),hi=max(e,max(max(b,h),max(d,f)));
 float contrast=max(max(hi.r-lo.r,hi.g-lo.g),hi.b-lo.b);
 float amount=uStrength*(1.0-0.65*contrast)*0.85;
 vec3 c=e+amount*(e-(b+d+f+h)*0.25);
 outColor=vec4(clamp(c,lo,hi),1.0);
}`;
export class FramePresenter{
 constructor(source,parent,onFailure=()=>{}){
  this.source=source;this.parent=parent;this.onFailure=onFailure;this.mode='smooth';this.strength=.55;
  this.canvas=null;this.gl=null;this.gpuFailed=false;this.contextLost=false;this.disposed=false;
  this.removers=[];this.releaseFaults=new Set();
  this.source.classList.add('game-source');
  this.resetHandles();
 }
 get releaseErrors(){return [...this.releaseFaults];}
 recordRelease(error){recordReleaseCauses(this.releaseFaults,error,this.onReleaseFailure);}
 releaseActions(actions){
  const errors=attemptReleaseActions(actions);
  for(const error of errors)this.recordRelease(error);
  return errors;
 }
 set(settings){if(this.disposed)return;this.mode=settings.filter;this.strength=settings.strength;
  this.source.style.imageRendering=this.mode==='nearest'?'pixelated':'auto';
  const active=this.mode==='scale2x'||this.mode==='sharp';
  if(!active||this.gpuFailed)this.showSource();
  else if(!this.canvas){try{this.init();}catch(e){this.fail(e);}}
 }
 init(){
  const canvas=document.createElement('canvas');
  this.canvas=canvas;
  const current=()=>!this.disposed&&this.canvas===canvas;
  const lost=e=>{if(current()){e.preventDefault();this.markLost();}};
  const restored=()=>{if(current()&&this.contextLost){this.contextLost=false;this.resetHandles();}};
  const listen=(name,fn)=>{
   this.removers.push(()=>canvas.removeEventListener(name,fn));
   canvas.addEventListener(name,fn);
  };
  try{
   canvas.className='game-effect';canvas.setAttribute('aria-hidden','true');
   const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false});
   if(!gl)throw Error('WebGL2 unavailable');
   this.gl=gl;
   listen('webglcontextlost',lost);listen('webglcontextrestored',restored);
   this.parent.appendChild(canvas);canvas.hidden=true;
  }catch(error){
   const errors=this.detachEffect();
   if(errors.length)throw new AggregateError([error,...errors],'FramePresenter initialization rollback failed');
   throw error;
  }
 }
 // Invalidate the exact effect before calling external cleanup. Each
 // release is independent, and no failed handle is retried blindly.
 detachEffect(){
  const canvas=this.canvas,gl=this.gl,removers=this.removers.splice(0);
  this.canvas=this.gl=null;this.contextLost=false;
  const errors=this.releaseHandles(gl);
  errors.push(...this.releaseActions([
   ()=>{this.source.style.opacity='1';},...removers,
   ...canvas?[()=>canvas.remove?.(),()=>{canvas.width=0;},()=>{canvas.height=0;}]:[]
  ]));
  return errors;
 }
 // Lost GL handles cannot be reused, and deleting them does not restore them.
 resetHandles(){this.program=this.texture=this.vao=this.uMode=this.uStrength=null;this.uploadedW=this.uploadedH=undefined;}
 markLost(){this.contextLost=true;this.resetHandles();this.showSource();}
 releaseHandles(gl=this.gl){
  const texture=this.texture,vao=this.vao,program=this.program;
  this.resetHandles();
  if(!gl||!(texture||vao||program))return [];
  let lost=false;
  const errors=this.releaseActions([()=>{lost=gl.isContextLost();}]);
  if(!lost)errors.push(...this.releaseActions([
   ...texture?[()=>gl.deleteTexture(texture)]:[],
   ...vao?[()=>gl.deleteVertexArray(vao)]:[],
   ...program?[()=>gl.deleteProgram(program)]:[]
  ]));
  return errors;
 }
 rebuild(){
  const gl=this.gl;
  const shaders=[];
  const compile=(type,code)=>{
   if(gl.isContextLost())throw Error('Context lost during shader setup');
   const s=gl.createShader(type);if(!s)throw Error('Shader allocation failed');
   shaders.push(s); // Own the handle before any fallible WebGL call.
   gl.shaderSource(s,code);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'Shader compile failed');
   return s;
  };
  const program=gl.createProgram();if(!program)throw Error('Program allocation failed');this.program=program;
  let initial,failed=false;
  try{
   const v=compile(gl.VERTEX_SHADER,VERT),f=compile(gl.FRAGMENT_SHADER,FRAG);
   gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
  }catch(error){initial=error;failed=true;}
  // Lost-context handles are already invalid. Independent shader
  // release attempts continue even if the first deletion fails.
  let lost=false;
  const errors=this.releaseActions([()=>{lost=gl.isContextLost();}]);
  if(!lost)errors.push(...this.releaseActions(shaders.map(s=>()=>gl.deleteShader(s))));
  if(errors.length)throw new AggregateError([...(failed?[initial]:[]),...errors],'FramePresenter shader release failed');
  if(failed)throw initial;
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Shader link failed');
  this.texture=gl.createTexture();this.vao=gl.createVertexArray();if(!this.texture||!this.vao)throw Error('Texture allocation failed');
  this.uMode=gl.getUniformLocation(program,'uMode');this.uStrength=gl.getUniformLocation(program,'uStrength');
  gl.useProgram(program);gl.uniform1i(gl.getUniformLocation(program,'uFrame'),0);gl.bindVertexArray(this.vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  // Context restoration resets pixel-store state, bindings and uniforms.
  // uploadedW/H stay empty until a full fresh texImage2D upload succeeds.
 }
 showSource(){this.source.style.opacity='1';if(this.canvas)this.canvas.hidden=true;}
 draw(){
  if(this.disposed||this.gpuFailed||!['scale2x','sharp'].includes(this.mode)||!this.gl||document.hidden)return;
  const gl=this.gl;
  if(gl.isContextLost()){this.markLost();return;}
  if(this.contextLost)return;
  try{
   const r=this.source.getBoundingClientRect();
   // The source may be temporarily empty during a resize. Do not upload
   // a zero-sized frame, compute a NaN scale, or leave an old effect shown.
   if(!r.width||!r.height||!this.source.width||!this.source.height){this.showSource();return;}
   if(!this.program)this.rebuild();
   const [w,h]=filterSize(this.mode,this.source.width,this.source.height,r.width,r.height,globalThis.devicePixelRatio??1);
   if(this.canvas.width!==w)this.canvas.width=w;if(this.canvas.height!==h)this.canvas.height=h;
   gl.viewport(0,0,w,h);gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindTexture(gl.TEXTURE_2D,this.texture);
   const filter=this.mode==='scale2x'?gl.NEAREST:gl.LINEAR;
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
   if(this.uploadedW===this.source.width&&this.uploadedH===this.source.height)
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,this.source);
   else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,this.source);this.uploadedW=this.source.width;this.uploadedH=this.source.height;}
   gl.uniform1i(this.uMode,this.mode==='scale2x'?1:2);gl.uniform1f(this.uStrength,this.strength);gl.drawArrays(gl.TRIANGLES,0,3);
   if(gl.isContextLost()){this.markLost();return;}
   if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL2 post-processing failed');
   this.canvas.hidden=false;this.source.style.opacity='0';
  }catch(e){
   if(!this.releaseFaults.size&&gl.isContextLost())this.markLost();
   else{this.detachEffect();this.fail(e);}
  }
 }
 fail(error){
  if(this.gpuFailed)return;this.gpuFailed=true;
  this.releaseActions([()=>this.showSource()]);
  // Ordinary display failure can fall back to smooth. An uncertain
  // cleanup must not be presented as a successful fallback.
  if(!this.releaseFaults.size)this.onFailure(error);
 }
 dispose(){
  if(this.disposed)return;this.disposed=true;this.detachEffect();
  if(this.releaseFaults.size)throw new AggregateError(this.releaseErrors,'FramePresenter terminal release failed');
 }
}
