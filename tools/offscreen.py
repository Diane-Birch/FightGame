"""Linux QA. Replay the 3D layer with Mesa EGL ES 2; no DOM, sound or mobile timing."""
import sys,os,ctypes as c,json,base64,subprocess,hashlib
from pathlib import Path
from PIL import Image
os.environ['EGL_PLATFORM']='surfaceless'
os.environ['LIBGL_ALWAYS_SOFTWARE']='1'
inst='--instanced' in sys.argv
hud='--hud' in sys.argv
subprocess.run(['node','tools/trace.js']+[x for x in ['--hud','--instanced'] if x in sys.argv],check=True)
P,I,F=c.c_void_p,c.c_int,c.c_float
egl=c.CDLL('libEGL.so.1')
gl=c.CDLL('libGLESv2.so.2')
def arr(*values):return (I*len(values))(*values)
def handle(name,*args):
 f=getattr(egl,name);f.restype=P
 result=f(*args)
 if not result:raise RuntimeError((name,hex(egl.eglGetError())))
 return P(result)
d=handle('eglGetDisplay',None)
assert egl.eglInitialize(d,None,None)
assert egl.eglBindAPI(0x30a0)
config=P();num=I()
assert egl.eglChooseConfig(d,arr(0x3033,1,0x3040,4,0x3024,8,0x3023,8,0x3022,8,0x3025,16,0x3038),c.byref(config),1,c.byref(num)) and num.value
w,h=640,360
surface=handle('eglCreatePbufferSurface',d,config,arr(0x3057,w,0x3056,h,0x3038))
ctx=handle('eglCreateContext',d,config,None,arr(0x3098,2,0x3038))
assert egl.eglMakeCurrent(d,surface,surface,ctx)
gl.glGetString.restype=c.c_char_p
print(gl.glGetString(0x1F01),gl.glGetString(0x1F02))
ids={};frames=set();draws=0;hashes={};recoveries=0
for op,*a in json.loads(Path('work/draw.json').read_text()):
 a=[ids[x] if isinstance(x,str) and x.startswith('@') and x in ids else x for x in a]
 if op=='resetContext':
  assert not draws
  ids.clear()
  assert egl.eglMakeCurrent(d,None,None,None)
  assert egl.eglDestroyContext(d,ctx)
  ctx=handle('eglCreateContext',d,config,None,arr(0x3098,2,0x3038))
  assert egl.eglMakeCurrent(d,surface,surface,ctx)
 elif op=='snapshot':
  pixels=c.create_string_buffer(w*h*4)
  gl.glReadPixels(0,0,w,h,0x1908,0x1401,pixels)
  image=Image.frombytes('RGBA',(w,h),pixels.raw).transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert('RGB')
  assert len(image.getcolors(w*h))>500 and draws>10
  if inst:
   baseline=Image.open('work/'+a[0]+'.png')
   from PIL import ImageChops,ImageStat
   delta=max(ImageStat.Stat(ImageChops.difference(image,baseline)).mean)
   assert delta<.5,(a[0],delta)
  else:image.save('work/'+a[0]+'.png')
  if a[0].startswith('plain'):
   from PIL import ImageChops
   active=Image.open('work/reach'+a[0][-1]+'.png')
   diff=ImageChops.difference(active,image).convert('L')
   visible=sum(diff.histogram()[18:])
   print(a[0],visible,'visible sweep pixels')
   assert 125<visible<1800
  hashes[a[0]]=hashlib.sha256(pixels.raw).digest()
  if a[0].removeprefix('hud-').startswith('restored-'):
   assert hashes[a[0]]==hashes[a[0].replace('restored-','')],a[0]
   recoveries+=1
  frames.add(hashes[a[0]])
  print(a[0],draws,'draws');draws=0
 elif op=='createBuffer':
  n=I();gl.glGenBuffers(1,c.byref(n));ids[a[0]]=n.value
 elif op=='createShader':ids[a[0]]=gl.glCreateShader(a[1])
 elif op=='createProgram':ids[a[0]]=gl.glCreateProgram()
 elif op=='shaderSource':
  src=c.c_char_p(a[1].encode());gl.glShaderSource(a[0],1,c.byref(src),None)
 elif op in ('compileShader','linkProgram'):
  ok=I();kind='Program' if op=='linkProgram' else 'Shader'
  getattr(gl,'gl'+op[0].upper()+op[1:])(a[0])
  getattr(gl,'glGet'+kind+'iv')(a[0],0x8b82 if kind=='Program' else 0x8b81,c.byref(ok))
  if not ok.value:
   msg=c.create_string_buffer(4096);getattr(gl,'glGet'+kind+'InfoLog')(a[0],4096,None,msg)
   raise ValueError(msg.value)
 elif op in ('getAttribLocation','getUniformLocation'):
  ids[a[0]]=getattr(gl,'glG'+op[1:])(a[1],a[2].encode())
 elif op=='bufferData':
  if isinstance(a[1],int):gl.glBufferData(a[0],c.c_ssize_t(a[1]),None,a[2])
  else:
   b=base64.b64decode(a[1]);gl.glBufferData(a[0],c.c_ssize_t(len(b)),b,a[2])
 elif op=='bufferSubData':
  b=base64.b64decode(a[2]);gl.glBufferSubData(a[0],c.c_ssize_t(a[1]),c.c_ssize_t(len(b)),b)
 elif op=='uniform4fv':
  gl.glUniform4fv(a[0],len(a[1])//4,(F*len(a[1]))(*a[1]))
 else:
  if op.startswith('uniformMatrix'):a=[a[0],1,a[1],(F*len(a[2]))(*a[2])]
  if op=='clearColor':a=list(map(F,a))
  if op in ('uniform1f','uniform2f','uniform3f','uniform4f','vertexAttrib4f'):a=[a[0],*map(F,a[1:])]
  if op in ('vertexAttribPointer','drawElements'):a[-1]=P(a[-1])
  if op=='drawElementsInstanced':a[3]=P(a[3])
  if op.startswith('draw'):draws+=1
  getattr(gl,'gl'+op[0].upper()+op[1:])(*a)
 err=gl.glGetError()
 if err:raise RuntimeError((op,hex(err)))
assert len(frames)==44 and recoveries==2
print('PASS',len(frames),'distinct ES frames')
