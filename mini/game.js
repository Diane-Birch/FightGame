'use strict';
(function(){
const {Arena,Duel,career,moves,R,BASE_R,marks,MAX_HP,DASH_WINDOW,GUARD_LOCK,shieldStage,dishes,BITE,BUFF,LIFT_MISS,LIFT_RECOVER,LIFT_CD,PARRY_RULES}=require('./duel.js');
const gear=require('./gear.js'),engraving=require('./ink.js');
const {Mixer,Bank}=require('./sound.js');
const {Netplay,Link}=require('./netplay.js');
const Perspective=require('./perspective.js'),perspective=new Perspective();
const {atan2,hypot,sqrt,pow}=Math;
let W=1280,H=720,C=640;
const PI=Math.PI,T=PI*2,{max,min,cos,sin,exp,abs}=Math;
const stageScale=BASE_R/4.08,stageModel=mat(0,0,0,0,0,0,stageScale,1,stageScale);
const clamp=(v,l,h)=>min(h,max(l,v)),sat=x=>clamp(x,0,1),mix=(l,r,t)=>l+(r-l)*t;
const douyin=typeof tt!=='undefined'&&typeof tt.createCanvas==='function';
const platform=douyin?tt:typeof wx!=='undefined'?wx:null;
const miniMode=!!(platform&&platform.createCanvas);
const wechat=miniMode&&!douyin;
let reportedMode,reportedSkin,reportedChoice,traceChoices=false,menuInset=0,leftInset=0;
if(douyin)try{traceChoices=platform.getSystemInfoSync?.().platform==='devtools'}catch{}
const androidView=!miniMode&&/Android/i.test(navigator.userAgent);
const mobile=miniMode||androidView||/iPhone|iPad|iPod/i.test(navigator.userAgent)||
 navigator.maxTouchPoints>0&&matchMedia('(pointer:coarse)').matches;
const screen=miniMode?platform.createCanvas():document.querySelector('#game');
const gl=screen.getContext('webgl',{antialias:!mobile,alpha:false,preserveDrawingBuffer:false});
if(!gl)throw Error('需要支持 WebGL 的浏览器或设备');
let fit,first=true,ui,bg,motionLayer,portrait=false,graphicsLost=false;
// Touch coordinates always use 720 logical units. The mobile runtime composites all layers
// into one canvas, so keep its pixel grid stable while adapting mesh detail.
const pref=loadSettings();
let hd=miniMode&&pref.hd;
const renderLimit=miniMode?gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)||2688:2688;
const quality={tier:mobile?1:0,elapsed:0,frames:0,fast:0,fps:0,hz:60,quick:0,hdStep:0,recovery:0};
if(miniMode&&platform.setPreferredFramesPerSecond){
 try{platform.setPreferredFramesPerSecond(120)}catch(_){} // Older runtimes can ignore high refresh.
}
let display,showroom=true,warmSlot=0;
function sizeScene(){
 const {w,h,k,native}=display;
 const full=min(native,1200/H,2688/W,renderLimit/W);
 // The lobby has no combat particles. Don't inherit a downsized battle
 // buffer for the close-up or resize it midway through a camera move.
 const r=hd?min(full,[1200,1008,864,720][quality.hdStep]/H):
  mobile&&!miniMode&&showroom?min(full,1.55):min(native,[1.55,1.04,.85,.69][quality.tier]);
 const width=Math.round(w*r/k),height=Math.round(h*r/k);
 if(screen.width!==width)screen.width=width;
 if(screen.height!==height)screen.height=height;
 const gw=Math.round(W*r),gh=Math.round(H*r);
 gl.viewport((width-gw)>>1,(height-gh)>>1,gw,gh)
}
function pace(dt){
 const q=quality;
 // Infer the actual callback ceiling, not the reported display capabilities.
 if(dt>=.004&&dt<.0125){
  if(++q.quick>=5)q.hz=max(q.hz,dt<.0097?120:90)
 }else q.quick=0;
 if(dt<=0||dt>.12||portrait||mode!=='play'||cut||duel.winner!==null){
  q.elapsed=q.frames=q.fast=0;return
 }
 q.frames++;q.elapsed+=dt;
 if(q.elapsed<1)return;
 const ms=1000*q.elapsed/q.frames,prev=q.tier;
 q.fps=Math.round(1000/ms);
 const budget=1000/q.hz;
 q.fast=ms<budget*1.055?q.fast+1:0;
 if(ms>budget*1.14)q.tier=min(3,q.tier+(ms>budget*1.8?2:1));
 else if(q.fast>=5){q.tier=max(mobile?1:0,q.tier-1);q.fast=0}
 if(hd){
  // Prefer a stable 60 over chasing 120 at the expense of sharpness.
  const before=q.hdStep;
  q.recovery=ms<17.5?q.recovery+1:0;
  if(ms>20)q.hdStep=min(3,before+(ms>32?2:1));
  else if(q.recovery>=6){q.hdStep=max(0,before-1);q.recovery=0}
  if(before!==q.hdStep)sizeScene()
 }else if(prev!==q.tier)sizeScene();
 q.elapsed=q.frames=0
}
function resize(event){
 const info=miniMode?(platform.getWindowInfo?platform.getWindowInfo():platform.getSystemInfoSync()):window;
 const size=miniMode&&event&&event.size||info;
 let w=miniMode?size.windowWidth:innerWidth,h=miniMode?size.windowHeight:innerHeight;
 if(!(w>0&&h>0&&Number.isFinite(w+h))){
  if(fit)return;
  w=1280;h=720
 }
 portrait=h>w;
 if(ui&&portrait)blur();
 W=2*Math.round(clamp(w/h,16/9,2.35)*360);C=W/2;
 const k=min(w/W,h/H);
 const ratio=miniMode?info.pixelRatio:devicePixelRatio;
 display={w,h,k,native:k*(Number.isFinite(ratio)&&ratio>0?ratio:1)};
 sizeScene();
 fit=[(w-W*k)/2,(h-H*k)/2,k];
 menuInset=0;
 leftInset=wechat?clamp(((info.safeArea?.left||0)-fit[0])/k,0,110):0;
 if(miniMode&&platform.getMenuButtonBoundingClientRect){
  try{
   const box=platform.getMenuButtonBoundingClientRect();
   if(box&&box.left>0)menuInset=clamp(W-(box.left-fit[0])/k,0,170)
  }catch(_){}
 }
 if(ui){
  if(editor&&editor.drag){arrange(currentPad(),editor.selected);editor.drag=null}
  buttons=[];clear();
 }
 first=true;
}
resize();
function shader(type,src){
 let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;
}
function program(v,f){
 const p=gl.createProgram();
 gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,'precision highp float;\n'+f));gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 return p;
}

// Recreate every context-owned handle together. The simulation, snapshot,
// input bindings, canvases and audio bank survive a GPU context change.
const paper=require('./vector.js')(gl,program,assetBytes('Type.bin'),()=>miniMode?platform.createCanvas():document.createElement('canvas'));
// The CPU socket meshes survive a context restore, just like the font.
const makeStudio=require('./studio.js'),ornament=makeStudio.finery(assetBytes);
let studio,comic,meshP,M,attributes,red,blue,jade,pot,drum,drawGuard,drawGallery,drawPhantoms,drawFeast,drawCharge,drawBoil;
const loc={};
function buildGraphics(){
 warmSlot=0;
 meshP=program(`
attribute vec3 p,n,c;
uniform mat4 M;uniform vec4 cam,view;uniform vec2 shift;
uniform vec4 cheek,outfit,garment,ovation;uniform float stage;
uniform mat3 dentAxes;
varying vec3 normal,color,pos,sculpt;
uniform vec2 nib;
// The glove drives one continuous displacement field across skin, eyelids,
// bruises and mouth. The negative annulus forms the raised edge of the dent.
vec3 compressFace(vec3 point,vec3 axis){
 // Rotate back into the contact frame so the imprint stays on the same cheek.
 vec3 delta=(point-cheek.xyz)*dentAxes;
 float depth=dot(delta,axis);
 vec3 tangent=delta-depth*axis;
 float r=length(tangent*vec3(1.,1.,.55));
 float core=exp(-12.1*r*r);
 float edge=(r-.337)*9.;
 float rim=exp(-edge*edge);
 float falloff=(1.-smoothstep(.045,.65,depth))*(1.-smoothstep(.36,.52,r));
 return point+dentAxes*(abs(cheek.w)*falloff*(axis*(.321*core-.057*rim)+tangent*(.245*core+.051*rim)));
}
void main(){
 vec3 local=p,axisNormal=n,pigment=c;
 if(ovation.x>0.&&nib.x>5.5){
  if(nib.x<6.5){
   // The ends lag the knot. The stitched trim, highlights and ink shell
   // use the same displacement; this is not a rigid waving rectangle.
   float u=abs(p.x)+.26*abs(p.y),weight=smoothstep(.055,1.02,u)*ovation.y;
   float phase=ovation.x*4.55-u*5.8+p.y*2.1;
   float sway=sin(phase)+.39*sin(ovation.x*7.12-u*7.9);
   local.y+=weight*(.127*sway+.038);
   local.z+=weight*.128*cos(phase*.91+.7);
   local.x-=weight*sign(p.x)*(.028+.026*sway);
   axisNormal.x+=weight*sign(p.x)*(.61*cos(phase)*n.y-.54*sin(phase*.91+.7)*n.z);
  }else{
   float wink=nib.x<7.5?ovation.z:ovation.w;
   local.x+=.25*p.x*wink;
   local.y+=wink*(.018-7.9*p.x*p.x-.83*p.y);
   pigment=mix(c,vec3(.032,.008,.012),smoothstep(.48,.85,wink));
  }
 }
 vec4 w=M*vec4(local,1.);
 // Raise garnish with the new soup, leaving the original pot and deck in place.
 if(stage>.5&&p.y>-.239&&p.y<.07&&length(p.xz)>4.27&&length(p.xz)<5.15)w.y+=.084;
 pos=w.xyz;normal=mat3(M)*axisNormal;color=pigment;sculpt=p;
 // Only dye saturated red/teal cloth. Keep skin, cap and metallic details.
 if(garment.w>0.){
  float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));
  color=mix(c,garment.rgb*(.31+.89*hi)+.06*lo,garment.w>1.5?smoothstep(.025,.105,hi-lo)*(1.-smoothstep(.16,.46,c.g)):.9*smoothstep(.03,.19,hi-lo));
 }else if(outfit.w!=0.){
  float mask=outfit.w>0.?min(c.r-2.*c.g,8.*(c.b-c.g+.010)):min(c.g,c.b)-c.r;
  float lo=min(c.r,min(c.g,c.b)),hi=max(c.r,max(c.g,c.b));
  vec3 dye=vec3(lo)+outfit.rgb*(hi-lo)*(outfit.w<0.?1.45:1.);
  color=mix(c,dye,smoothstep(.012,.09,mask));
 }
 if(cheek.w!=0.){
  vec3 axis=normalize(vec3(sign(cheek.w),.025,-.18));
  vec3 d=w.xyz-cheek.xyz;
  if(dot(d,d)<.64){
   vec3 N=normalize(normal);
   vec3 A=normalize(cross(N,abs(N.y)<.91?vec3(0.,1.,0.):vec3(1.,0.,0.)));
   vec3 B=cross(N,A);
   pos=compressFace(w.xyz,axis);
   // Reorient surface normals with the compressed surface, including the rim.
   vec3 u=compressFace(w.xyz+.002*A,axis)-pos;
   vec3 v=compressFace(w.xyz+.002*B,axis)-pos;
   normal=normalize(cross(u,v));
   vec3 local=d*dentAxes;
   float shadow=abs(cheek.w)*exp(-10.*dot(local,local*vec3(1.,1.,.36)));
   color*=1.-vec3(.40,.68,.74)*shadow;
   w.xyz=pos;
  }
 }
 float x=w.x-cam.x,z=w.z-cam.y,y=w.y-cam.z;
 float depth=1.-(view.x*y+view.y*z)/view.z;
 gl_Position=vec4(x*cam.w/view.w,(view.y*y-view.x*z)*cam.w/360.,-(view.x*y+view.y*z)*.092*min(1.,18./view.z),depth);
 gl_Position.xy+=shift*depth;
 // The silhouette follows the displaced surface (including squash and
 // cheek compression). Depth bias keeps the ink behind the live joint.
 if(nib.y>0.){
  vec3 a=normal*inversesqrt(max(.00001,dot(normal,normal)));
  vec2 edge=vec2(a.x,view.y*a.y-view.x*a.z);
  float weight=1.-smoothstep(.09,.43,a.y*view.x+a.z*view.y);
  gl_Position.xy+=edge*weight*nib.y*depth*min(1.,23./view.z)/vec2(view.w,360.);
  gl_Position.z+=.0068*depth*min(1.,18./view.z);
 }
}`,`
varying vec3 normal,color,pos,sculpt;
uniform vec2 nib;
${engraving.surface}
uniform vec4 feet,cam,view,knuckle;uniform float flash,stage,tm;
uniform vec2 heat,alphaPair,origin;
uniform vec4 enchant,counterLight,trimLight;
float sat(float t){return clamp(t,0.,1.);}
float band(float r,float center,float width){return 1.-smoothstep(width,width+.016,abs(r-center));}
float noise(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
void main(){
 if(nib.y>0.){
  gl_FragColor=vec4(.079,.032,.056,alphaPair.x);return;
 }
 vec3 N=normal*inversesqrt(max(.000001,dot(normal,normal)));
 vec3 V=normalize(vec3(cam.x-pos.x,view.z*view.x+cam.z-pos.y,view.z*view.y+cam.y-pos.z));
 if(dot(N,V)<0.)N=-N;
 vec3 L=normalize(vec3(.74,.89,.47));
 float rim=pow(sat(1.-dot(N,V)),2.4);
 float spec=max(0.,dot(N,normalize(L+V)));
 vec3 lit;
 if(stage>.5){
  float high=smoothstep(-.18,.92,dot(N,L));
  lit=color*mix(vec3(.31,.24,.32),vec3(1.10,.94,.76),high);
  vec2 ground=pos.xz-origin;
  float r=length(ground)/${stageScale.toFixed(7)};float a=atan(ground.y,ground.x);
  if(r<4.25){
   vec2 da=(pos.xz-feet.xy)*stage, db=(pos.xz-feet.zw)*stage;
   // Hide the contact shadow after a fighter leaves the arena.
   if(heat.x<0.)da=vec2(20.);
   if(heat.y<0.)db=vec2(20.);
   float d1=length(da),d2=length(db),d=min(d1,d2);
   vec2 castAt=vec2(-.41,.20);
   float ds=min(length((da-castAt)*vec2(.78,1.13)),length((db-castAt)*vec2(.78,1.13)));
   // A warm copper key in broad cut planes. Break the dark flanks into
   // screen dots and a few pressure marks, not noise over the whole floor.
   float grain=noise(floor(ground*87.))-.5;
   float brushing=sin(91.*r+.62*sin(19.*a+3.*r));
   float roll=sin(4.*a+.32*sin(2.*r));
   float streak=smoothstep(.63,.76,roll)*(.46+.32*roll);
   float shadowCut=(1.-smoothstep(-.45,-.24,roll))*smoothstep(1.14,3.16,r);
   vec2 dots=fract(mat2(.85,.53,-.53,.85)*ground*22.)-.5;
   float halftone=1.-smoothstep(.018,.089,dot(dots,dots));
   float face=smoothstep(1.17,1.28,r)*(1.-smoothstep(3.21,3.45,r));
   lit*=vec3(.97,.89,.84)*(.97+.14*grain+.046*brushing-.62*cuts(ground*89.));
   lit*=1.-vec3(.15,.24,.15)*shadowCut*(.74+1.46*halftone)*face;
   lit+=vec3(.084,.048,.019)*streak*face;
   lit+=vec3(.24,.132,.067)*pow(spec,44.)*face;
   lit+=vec3(.182,.112,.052)*band(r,3.33,.007);
   lit*=1.-.74*band(r,3.78,.017)-.78*band(r,4.19,.025)-.64*band(r,1.208,.015);
   // Keep the gilt bevels and inlaid enamel distinct at phone size.
   lit*=1.-.82*smoothstep(.36,.89,rim);
   lit+=vec3(.32,.21,.091)*smoothstep(.75,.81,color.r)*smoothstep(.68,.78,high);
   float contact=1.-smoothstep(.08,.79,d);
   float shadow=1.-smoothstep(.45,1.23,ds);
   lit*=mix(vec3(1.),vec3(.094,.056,.139),sat(.41*shadow+.84*contact+.12*(1.-smoothstep(.68,.74,ds))));
   float edge=max(heat.x<0.?0.:length(feet.xy-origin),heat.y<0.?0.:length(feet.zw-origin));
   if(r>3.61)lit+=vec3(.85,.055,.01)*max(.0,edge/${stageScale.toFixed(7)}-3.13)*(.7+.3*sin(tm*14.));
  }else if(r<5.2&&pos.y<-.218){
   float s=sin(13.*pos.x+tm*1.7)+sin(17.*pos.z-tm*1.9)+sin(7.*pos.z+5.*pos.x+tm);
   lit*=vec3(.77,.34,.18);lit+=vec3(.5,.116,.01)*pow(sat(s*.21+.54),3.);
   lit+=vec3(.85,.43,.15)*smoothstep(1.78,2.72,s);
  }else{
   lit*=vec3(.87,.73,.65)*(.95+.13*noise(floor(ground*97.))-.58*cuts(ground*69.));
   lit+=vec3(.41,.201,.085)*smoothstep(.89,.98,sin(8.*a))*(1.-rim);
   lit*=1.-.97*smoothstep(.13,.72,rim);
   lit*=1.-.87*band(r,5.247,.017)-.72*band(r,5.41,.012);
  }
  lit*=1.-alphaPair.y;
 }else{
  if(counterLight.w<0.){
   gl_FragColor=vec4(counterLight.rgb,-counterLight.w*(.23+1.45*rim));
   return;
  }
  // Match the cabinet show-light, rotating normals into camera space.
  // Material coordinates are in joint space: all scratches travel with
  // the hand and remain fixed when the camera tracks or punches in.
  vec3 eye=vec3(N.x,view.y*N.y-view.x*N.z,dot(N,V));
  vec3 pigment=pow(max(color,vec3(.0)),vec3(.454545));
  vec2 pt=(sculpt.xy+vec2(.49,-.52)*sculpt.z)*207.;
  float material=nib.x>6.5?5.:nib.x>5.5?3.:nib.x;
  float gloss=material==2.?.83:material==1.?.28:material==4.?.94:material==5.?.61:.115;
  vec3 painted=printLight(pigment,eye,pt,gloss,material==4.?1.:0.,material==3.?.49:.85);
  if(material==1.)painted*=vec3(.97,.91,.86);
  if(material==2.)painted*=vec3(.96,.88,.87);
  lit=pow(max(vec3(.0),painted),vec3(2.2));
  if(trimLight.w>0.){
   float band=.5+.5*sin(pos.y*17.+pos.z*4.-tm*5.);
   lit+=trimLight.rgb*trimLight.w*(rim*(.31+.44*band)+.021+.13*pow(spec,13.))*smoothstep(.016,.18,eye.z);
  }
  lit+=counterLight.rgb*counterLight.w*(rim*1.42+.055);
  lit*=.67+.33*smoothstep(.0,.72,pos.y);
  lit+=vec3(1.,.52,.16)*alphaPair.y*(rim*.62+.046);
  // Gilded contour, bounce from the gloves, a healing wash and a short energy flash.
  lit+=enchant.x*vec3(1.,.48,.036)*(.052+1.33*rim+.17*pow(spec,22.));
  lit+=enchant.y*vec3(1.,.148,.023)*(.11+.47*rim)*max(0.,.54-N.y);
  lit+=enchant.z*vec3(.31,.94,.045)*(.066+.42*rim);
  lit+=enchant.w*vec3(.92,.49,.026)*(.12+.42*rim);
  if(knuckle.w>0.){
   float shade=knuckle.w*(1.-smoothstep(.24,.407,distance(pos,knuckle.xyz)));
   lit*=1.-vec3(.66,.82,.86)*shade;
  }
 }
 gl_FragColor=vec4(mix(pow(max(lit,vec3(0.)),vec3(.4545)),vec3(1.,.94,.72),flash),alphaPair.x);
}`);
 const uniform=name=>gl.getUniformLocation(meshP,name);
 M=uniform('M');
 attributes=['p','n','c'].map(n=>gl.getAttribLocation(meshP,n));
 for(const k of ['cam','view','feet','shift','stage','flash','tm','heat','alphaPair','origin','cheek','knuckle','enchant','counterLight','garment','trimLight','nib'])loc[k]=uniform(k);
 loc.dentAxes=uniform('dentAxes');loc.outfit=uniform('outfit');loc.ovation=uniform('ovation');
 studio=makeStudio(gl,program,buffer,assetBytes,ornament);
 comic=require('./comic.js')(gl,program,buffer,assetBytes);
 paper.reset(studio);
 if(!ui){bg=paper.layer();ui=paper.layer();motionLayer=paper.layer()}
 if(detail.getUint32(0)!==0x4c4f4431)throw Error('Detail format');
 cursor=4;
 red=model('Bolete');
 jade=model('Jade');blue=model('Morel');pot=model('Hotpot');drum=null;
 drawGuard=guardRenderer();drawGallery=gallery();drawPhantoms=phantomRenderer();drawFeast=feastRenderer();drawCharge=ringRenderer();drawBoil=boilRenderer();
 first=true
}
function buffer(data,target=gl.ARRAY_BUFFER){let b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b;}
function mat(x=0,y=0,z=0,yaw=0,roll=0,pitch=0,sx=1,sy=1,sz=1){
 const a=cos(yaw),b=sin(yaw),c=cos(roll),d=sin(roll),e=cos(pitch),f=sin(pitch);
 return [a*c*sx,d*sx,-b*c*sx,0,(b*f-a*d*e)*sy,c*e*sy,(a*f+b*d*e)*sy,0,(b*e+a*d*f)*sz,-c*f*sz,(a*e-b*d*f)*sz,0,x,y,z,1];
}
function mul(a,b,out=new Float32Array(16)){
 for(let i=0;i<16;i+=4)for(let k=0;k<4;k++)out[i+k]=a[k]*b[i]+a[k+4]*b[i+1]+a[k+8]*b[i+2]+a[k+12]*b[i+3];
 return out;
}
// Detail.bin stores only alternate triangle indices, sharing all vertex buffers.
const detail=new DataView(assetBytes('Detail.bin'));
let cursor;
function detailMesh(count){
 const source=detail.getUint32(cursor,true),n=detail.getUint32(cursor+4,true);
 if(source!==count)throw Error('Rebuild Detail.bin with node tools/lod.js');
 cursor+=8+n*2;
 return n?{bytes:new Uint8Array(detail.buffer,cursor-n*2,n*2),count:n,type:gl.UNSIGNED_SHORT}:null
}
function model(name){
 const vao=gl.getExtension('OES_vertex_array_object');
 const b=assetBytes(name+'.glb');
 const len=new DataView(b).getUint32(12,true),j=JSON.parse(String.fromCharCode.apply(null,new Uint8Array(b,20,len)));
 const get=i=>{
  const a=j.accessors[i],v=j.bufferViews[a.bufferView];
  return {bytes:new Uint8Array(b,28+len+(v.byteOffset||0)+(a.byteOffset||0),v.byteLength),type:a.componentType,count:a.count};
 };
 const preview=[];
 const meshes=j.meshes.map(m=>{
  const tag=m.name.split('_').pop(),shape=tag.split(' ')[0];
  const metal=tag.includes('copper'),fist=shape.startsWith('Glove'),crown=shape==='Cap';
  const trunk=shape==='Torso'&&!metal,limb=/^(Foot|Arm|Scarf)/.test(shape);
  const width=name==='Drum'?1.8:trunk||crown?2.54:fist?2.04:limb?1.55:0;
  const surface=shape==='Scarf'?6:shape==='LidL'?7:shape==='LidR'?8:metal?4:crown?1:fist?2:trunk||limb?3:5;
  const p=m.primitives[0],idx=get(p.indices);
  const lite=name==='Drum'?null:detailMesh(idx.count);
  preview.push(lite);
  const attrs=['POSITION','NORMAL','COLOR_0'].map(id=>{const a=get(p.attributes[id]);return {buf:buffer(a.bytes),type:a.type};});
  function prepare(index){
   const elements=buffer(index.bytes,gl.ELEMENT_ARRAY_BUFFER);
   const layout=vao&&vao.createVertexArrayOES&&vao.createVertexArrayOES();
   function bind(){
    for(let i=0;i<3;i++){
     gl.bindBuffer(gl.ARRAY_BUFFER,attrs[i].buf);
     gl.enableVertexAttribArray(attributes[i]);
     gl.vertexAttribPointer(attributes[i],i===2?4:3,attrs[i].type,i===2,0,0)
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements)
   }
   if(layout){vao.bindVertexArrayOES(layout);bind();vao.bindVertexArrayOES(null)}
   return ()=>{
    if(layout)vao.bindVertexArrayOES(layout);else bind();
    gl.drawElements(gl.TRIANGLES,index.count,index.type,0)
   }
  }
  const full=prepare(idx),compact=lite&&prepare(lite);
  let stroke=null;
  if(width){
   const v=get(p.attributes.POSITION),t=lite||idx;
   const ids=new Uint16Array(t.bytes.buffer,t.bytes.byteOffset,t.count);
   const points=new Float32Array(v.bytes.buffer,v.bytes.byteOffset,3*v.count);
   const line=engraving.shell(points,ids,name==='Drum'?1.75:crown||trunk?.74:fist?.24:.3);
   if(line.length)stroke=line===ids?compact||full:prepare({bytes:line,count:line.length,type:gl.UNSIGNED_SHORT})
  }
  return function(transform,echo=false,dent=false){
   gl.uniformMatrix4fv(M,false,transform);
   const render=compact&&quality.tier&&!cut&&!drawRig.podium&&mode!=='result'?compact:full;
   gl.uniform2f(loc.nib,surface,0);render();
   // A small index list, sharing vertex buffers with the material pass.
   // The inexpensive grazing line in printLight remains at the lowest tier.
   if(stroke&&!echo&&(drawRig.podium||quality.tier<2&&(!quality.tier||!limb))&&(cut||!(drawRig.opacity<.99))){
    gl.uniform2f(loc.nib,surface,width*(cut?1.27:1));
    // A simplified triangle can bridge the concave glove imprint and
    // put a black patch across the cheek in the KO close-up. Follow the
    // exact skin vertices there, without adding another buffer or pass.
    if(dent&&trunk)full();else stroke()
   }
  };
 });
 if(name==='Bolete'||name==='Morel')studio.portrait(name,j,get,preview);
 // Each node owns its scratch matrices. A child never overwrites its parent.
 // WebGL copies the submitted uniform, so the next draw can reuse these arrays.
 const nodes=j.nodes.map(n=>{
  const part=n.name.slice(name.length+1);
  return {part,base:mat(...(n.translation||[])),local:new Float32Array(16),
   world:new Float32Array(16),rigid:['ArmL','ArmR','Scarf','Cap'].includes(part),
   draw:meshes[n.mesh],children:n.children||[]}
 });
 const role=['Bolete','Morel','Jade'].indexOf(name);
 if(role>=0)studio.fitting(role,j,get,preview,mat,mul);
 const trims=new Map();
 function trim(mesh,world){
  if(!trims.has(mesh)){
   if(vao?.bindVertexArrayOES)vao.bindVertexArrayOES(null);
   trims.set(mesh,[buffer(mesh.xyz),buffer(mesh.nor),buffer(mesh.rgb),buffer(mesh.idx,gl.ELEMENT_ARRAY_BUFFER)])
  }
  if(vao?.bindVertexArrayOES)vao.bindVertexArrayOES(null);
  const buffers=trims.get(mesh);
  for(let i=0;i<3;i++){
   gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);gl.enableVertexAttribArray(attributes[i]);
   gl.vertexAttribPointer(attributes[i],i===2?4:3,i===2?gl.UNSIGNED_SHORT:gl.FLOAT,i===2,0,0)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffers[3]);
  gl.uniform2f(loc.nib,4,0);
  gl.uniformMatrix4fv(M,false,world);gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0)
 }
 const gloves=['GloveL','GloveR'].map(part=>nodes.find(n=>n.part===part));
 const rootIndex=j.scenes[0].nodes[0],neutral={};
 function visit(i,parent,pose){
  const node=nodes[i],extra=pose[node.part];
  if(extra===false)return;
  const local=extra?mul(node.base,extra,node.local):node.base;
  const world=mul(parent,local,node.world);
  const rigid=pose.dent&&node.rigid;
  if(rigid)gl.uniform4f(loc.cheek,0,0,0,0);
  if(node.draw){
   const facial=dye&&/^(Mouth|Cheek|Bruise|Grimace)/.test(node.part);
   if(facial)gl.uniform4f(loc.outfit,0,0,0,0);
   const kit=role>=0&&activeKit;
   const hat=kit?.cap&&node.part==='Cap Matte',mitt=kit?.glove&&(node.part==='GloveL Matte'||node.part==='GloveR Matte');
   if(hat||mitt){
    const tint=hat?kit.cap:kit.glove,strength=hat?kit.look-3:Math.max(0,kit.hand-2);
    gl.uniform4f(loc.garment,...tint,hat?1:2);
    if(strength&&!reduced)gl.uniform4f(loc.trimLight,...(hat?tint:kit.accent),strength*.31);
    node.draw(world);
    gl.uniform4f(loc.garment,0,0,0,0);
    if(dye)gl.uniform4f(loc.outfit,0,0,0,0);
    trim(ornament(role,kit.look,mitt?kit.hand:0),world);
    if(dye)gl.uniform4f(loc.outfit,...dye);
    if(strength)gl.uniform4f(loc.trimLight,0,0,0,0)
   }else{
    node.draw(world,false,pose.dent);
    if(kit?.cap&&node.part==='Torso Matte'){
     gl.uniform4f(loc.outfit,0,0,0,0);
     trim(ornament(role,kit.look,0,true),world);
     if(dye)gl.uniform4f(loc.outfit,...dye)
    }
   }
   if(facial)gl.uniform4f(loc.outfit,...dye)
  }
  for(let k=0;k<node.children.length;k++)visit(node.children[k],world,pose);
  if(rigid)gl.uniform4f(loc.cheek,...pose.dent)
 }
 const drawRig=(root,pose=neutral,hand=0)=>{
  visit(rootIndex,root,pose);
  drawRig.unbind();
  if(hand)return gloves[hand>0?0:1].world
 };
 drawRig.unbind=()=>{if(vao&&vao.bindVertexArrayOES)vao.bindVertexArrayOES(null)};
 drawRig.rig={};for(const n of nodes)drawRig.rig[n.part]=n;
 return drawRig;
}
// Separate Blender pivots keep the surface detail attached through head turns.
function expression(pose,hp,side,flinch=0){
 const hurt=hp<=marks.bruise,lost=hp<=marks.tooth;
 const swelling=sat((marks.bruise-hp)/marks.bruise);
 pose.Loose=false;pose.Mouth=!hurt?null:false;
 pose.Grimace=hurt?null:false;pose.Incisor=hurt&&!lost?null:false;
 pose.Drip=hp<=marks.nose?mat(0,0,0,0,0,0,1,1+.15*flinch,1):false;
 for(const u of [-1,1]){
  const suffix=u===1?'L':'R',primary=(side||1)===u;
  const visible=primary?hurt:lost;
  const k=primary?.41+.59*swelling:.29+.43*swelling;
  pose['Bruise'+suffix]=visible?mat(0,.011*(1-k),-.009*(1-k),0,0,0,1,.68+.32*k,1):false;
  pose['Cheek'+suffix]=visible?mat(0,0,.009*k,0,0,0,1,1,.21+.98*k+.12*flinch):false;
  if(visible)pose['Lid'+suffix]=mat(0,-.013*k,.022,0,-u*k*.21,0,1,1-.72*k,1)
 }
}
const rect=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
function circle(c,x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,T);c.fill()}
function poly(c,p,col){c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=col;c.fill()}

const stageCamera={},camera={unit:1,figure:1,counter:0,inspect:0,x:0,z:0,y:1.07,s:.46,c:.888,zoom:110,dist:18,sx:0,sy:0,anchorY:0,shakeY:0};
function project(x,y,z){
 const v=camera,dx=x-v.x,dz=z-v.z,h=y-v.y,k=v.zoom/(1-(h*v.s+dz*v.c)/v.dist);
 return [C+dx*k+v.sx,360+(dz*v.s-h*v.c)*k+v.sy,k]
}
// Figure scale grows from the soles; it doesn't rescale the stage,
// dropped food or hit locations. The lens applies equally to all of them.
function bodyPoint(f,height){
 const p=project(f.x,f.y+height*camera.figure,f.z);
 p[2]*=camera.figure;
 return p
}
// Win poses use the last second already reserved for the outcome, never a
// separate cutaway or a second match clock. A draw has no winning fighter.
const WIN_START=.32,WIN_CUT=2.77;
function winSide(){
 return hudRight(duel.winner)?-1:1
}
function counterFocus(f){
 const a=f.atk;
 if(!a?.dodgeCounter||a.recoil)return 0;
 return smooth(0,.073,a.age)*(1-smooth(.034,.21,a.age-a.m[0]))
}
// Render fighters, their attachments, food and hit effects in combat metres.
// The pot, grandstand and steam keep their authored scale. Both projections
// share the same depth buffer and the same position on the contact plane.
function stageView(){
 const v=camera,u=v.unit;
 if(u===1)return v;
 return Object.assign(stageCamera,v,{x:v.x*u,y:v.y*u,z:v.z*u,zoom:v.zoom/u,dist:18})
}
function inRing(){
 return mode==='play'||mode==='intro'||mode==='pause'||mode==='layout'
}
// Neutral framing at the opening stance, with room for both rims on 16:9.
const wideShot={z:1.84,y:1.96,s:.405,zoom:53},classicShot={z:.5,y:1.38,s:.36,zoom:84};
const openingGap=hypot(3.76,.5),lens={round:null,push:0,speed:0};
function ringPush(dt){
 // Never follow a stick, a predicted pose, the fighters' midpoint or their
 // bearing. Both seats sample the same confirmed ground-plane distances.
 const game=net?.play?.game||duel;
 if(lens.round!==game||reduced||game.tasting||mode==='intro'){
  lens.round=game;lens.push=lens.speed=0
 }
 if(mode!=='play'||reduced||game.tasting||portrait)return lens.push;
 // A roll through the contact radius must not cause an extra punch-in.
 const [a,b]=game.p,d=max(1.68,hypot(b.x-a.x,b.z-a.z));
 const t=(openingGap-d)*.27;
 const push=(game.wideRing?.19:.14)*t/sqrt(1+t*t);
 // Limit, don't add, the pull-back at the lip. This keeps tall caps below
 // the clock without doubling the zoom speed as a fighter retreats.
 const rim=sqrt(max(a.x*a.x+a.z*a.z,b.x*b.x+b.z*b.z))/game.radius;
 const target=min(push,mix(.10,-.065,smooth(.46,.98,rim)));
 // Exact critically damped step. A resize or a graphics quality change
 // isn't a new round; neither it nor a late packet should snap the lens.
 const rate=16,h=min(.05,dt),decay=exp(-rate*h),gap=lens.push-target;
 const step=(lens.speed+rate*gap)*h;
 lens.push=target+(gap+step)*decay;
 lens.speed=(lens.speed-rate*step)*decay;
 return lens.push
}
function setCamera(dt){
 if(cut){camera.unit=camera.figure=1;directCut();return}
 const [a,b]=duel.p;
 const v=camera,home=mode==='home'||mode==='settings'||mode==='lobby',end=duel.winner!==null;
 const field=inRing(),unit=duel.wideRing&&field?.5:1;
 const resetUnit=v.unit!==unit;
 v.unit=unit;v.dist=18/unit;
 const factor=first||resetUnit?1:1-exp(-dt*6.7);
 // Attack focus still drives the lights, not the live camera.
 const drive=end||home||reduced?0:max(counterFocus(a),counterFocus(b));
 v.counter=drive;
 const close=duel.tasting&&duel.closeTaste&&!end;
 v.inspect=mix(v.inspect,close?1:0,factor);
 // Ease back to the authored rig size only for inspection and victory.
 v.figure=unit===1?1:mix(1.18,1,max(v.inspect,end?smooth(WIN_START,.94,duel.after):0));
 if(field&&!end&&!close){
  const shot=duel.wideRing?wideShot:classicShot,k=v.inspect>.001?factor:1;
  const extra=shot.zoom*ringPush(dt),c=sqrt(1-shot.s*shot.s);
  // The pot centre projects below screen centre. Compensate the lens
  // offset in the shared projection so stage, feet and drops scale about
  // that exact pixel, with no lateral tracking or change of pitch.
  const pivot=(shot.y*c-shot.z*shot.s)/(1+(shot.y*shot.s+shot.z*c)/v.dist);
  v.anchorY=mix(v.anchorY,-extra*pivot,k);
  v.x=mix(v.x,0,k);v.z=mix(v.z,shot.z,k);v.y=mix(v.y,shot.y,k);
  v.s=mix(v.s,shot.s,k);v.zoom=mix(v.zoom,shot.zoom+extra,k)
 }else{
  v.anchorY=mix(v.anchorY,0,factor);
  const superFX=smooth(.09,.72,active('super',1.15)),punch=active('impact',.32,'execute');
  const zoom=close?144:home?118:106*unit;
  const pulse=reduced?0:superFX*.265+max(punch*.058,drive*.056);
  v.x=mix(v.x,close?a.x+.74:home?0:(a.x+b.x)*.38,factor);
  v.z=mix(v.z,close?a.z:home?0:(a.z+b.z)*.37,factor);
  v.y=mix(v.y,close?1.96+a.y*.49:home?1.07:1.12/unit+(a.y+b.y)*.25,factor);
  v.s=mix(v.s,close?.296:home?.285:.49-.135*superFX,factor);
  v.zoom=mix(v.zoom,zoom*(1+pulse+(end&&!reduced?.045:0)),factor)
 }
 v.c=sqrt(1-v.s*v.s);
 if(end&&duel.winner>=0&&!reduced){
  const w=duel.p[duel.winner],k=smooth(WIN_START,.94,duel.after)*factor;
  v.x=mix(v.x,w.x+winSide()*1.25,k);
  v.z=mix(v.z,w.z,k);v.y=mix(v.y,1.34,k);
  v.zoom=mix(v.zoom,131,k);v.s=mix(v.s,.28,k);v.c=sqrt(1-v.s*v.s)
 }
 v.sx=reduced?0:kick*sin(now*162)*8;v.shakeY=reduced?0:kick*cos(now*145)*6;
 v.sy=v.anchorY+v.shakeY
}
function background(c){
 c.clearRect();c.model('Dali',0,0,W,H);
 const shade=c.createRadialGradient(C,338,160,C,355,C+40);
 shade.addColorStop(0,'#492a0b00');shade.addColorStop(1,'#31151c4a');rect(c,0,0,W,H,shade);
 c.save();c.translate(C,544);c.scale(1,.28);
 const g=c.createRadialGradient(0,0,20,0,0,638);g.addColorStop(0,'#4b231ee0');g.addColorStop(.7,'#502118a8');g.addColorStop(1,'#431c1000');
 circle(c,0,0,640,g);c.restore();
}
// Retiming keeps contact on the damage tick, even for a 96 ms jab.
function curve(offset,width,t,k){
 const i=Math.floor(t),j=offset+i*width+k;
 return mix(poses[j],poses[j+width],t-i)
}
// Local matrices from the two Blender rigs, indexed by simulation time.
const rigParts=['root','Torso','Cap','ArmL','ArmR','FootL','FootR','Scarf'];
const dodgeData=assetBytes('Dodge.bin');
if(dodgeData.byteLength!==4+9*29*96*2||new DataView(dodgeData).getUint32(0)!==0x44474532)throw Error('Dodge format');
const clips=Float32Array.from(new Int16Array(dodgeData,4),n=>n/8192);
const knockoutData=assetBytes('Knockout.bin');
if(knockoutData.byteLength!==44548||new DataView(knockoutData).getUint32(0)!==0x4b4f5431)throw Error('Knockout format');
const knockoutClips=new Float32Array(knockoutData,4);
function sampleRig(data,take,pose,t,count=29){
 const at=clamp((count-1)*t,0,count-1.00001),frame=Math.floor(at),u=at-frame;
 const stride=rigParts.length*12;
 let k=(take*count+frame)*stride;
 for(const part of rigParts){
  const m=pose[part]||mat();
  for(let i=0;i<16;i+=4)for(let j=0;j<3;j++,k++)m[i+j]=mix(data[k],data[k+stride],u);
  pose[part]=m
 }
 const root=pose.root;delete pose.root;return root
}
const victoryBytes=assetBytes('Victory.bin');
if(victoryBytes.byteLength!==6948||new DataView(victoryBytes).getUint32(0)!==0x56494331)throw Error('Victory format');
const winKeys=new Int16Array(victoryBytes,4);
// Seven signed fixed-point values per joint keep the two clips under 7 KiB.
const meshFor=id=>id===2?jade:id===1?blue:red;
function victoryPose(pose,skin,t,x,z,scale,yaw,y){
 if(skin===2){
  const rise=smooth(0,.39,t),wave=sin(PI*rise),salute=smooth(.17,.56,t);
  pose.Torso=mat(0,.07*wave,0,-.24*rise,.12*rise);
  pose.ArmL=mat(0,0,0,.28,0,-.4-.63*salute);
  pose.ArmR=mat(0,0,0,-.3,0,.49*rise);
  pose.FootR=mat(0,.16*rise,.14*rise,0,.26*rise,.2);
  pose.Cap=mat(0,.12*wave,0,.24*wave,.16*salute,.03);
  pose.Scarf=mat(0,0,0,.31*wave);
  pose.GloveL=pose.GloveR=mat();
  return mat(x,y*(1-rise)+(reduced?0:.35*wave),z,yaw*(1-rise)+(reduced?0:T*rise),0,0,scale,scale,scale)
 }
 const frame=clamp(t*30,0,29.99999),i=Math.floor(frame),u=frame-i;
 const fade=smooth(0,.16,t),stride=rigParts.length*7;
 let offset=(skin*31+i)*stride,base;
 function blend(part,m){
  const prev=pose[part]||mat();
  if(fade<1)for(let k=0;k<16;k++)m[k]=mix(prev[k],m[k],fade);
  pose[part]=m
 }
 for(const part of rigParts){
  const v=k=>mix(winKeys[offset+k],winKeys[offset+stride+k],u)/16384;
  const stretch=v(6);
  const local=mat(v(0),v(1)*(part==='root'&&reduced?.28:1),v(2),v(3),v(4),v(5),1,1,stretch);
  if(part==='root')base=local;else blend(part,local);
  if(part==='ArmL'||part==='ArmR')blend('Glove'+part[3],mat(0,0,0,0,0,0,1,1,1/stretch));
  offset+=7
 }
 const turn=atan2(sin(yaw),cos(yaw))*(1-smooth(0,.24,t));
 return mul(mat(x,y*(1-fade),z,turn,0,0,scale,scale,scale),base)
}
// Live portrait in the result card. Use the combat sockets, not a healthy
// Cabinet pose. Only the presentation clock runs while the arena is frozen.
function podiumPose(skin,hp,sore,won,draw,t){
 const jade=skin===2,morel=skin===1;
 const beat=(t+skin*.15)%5.68,breath=sin(t*2.76),nod=sin(t*2.76-.8);
 const motion=reduced?0:1;
 const pulse=(a,b,c,d)=>smooth(a,b,beat)*(1-smooth(c,d,beat));
 const cheers=won?motion:0;
 const dip=cheers*(pulse(0,.19,.2,.39)+.67*pulse(.78,.91,.94,1.1));
 const punch=cheers*(pulse(.19,.44,.53,.9)+.74*pulse(.93,1.14,1.28,1.78));
 const thanks=cheers*pulse(2.12,2.52,2.84,3.39);
 const wave=cheers*pulse(3.48,3.76,4.58,5.27);
 const roll=sin(beat*10.3)*wave;
 const salute=won?.82+.23*punch-.47*dip-.73*thanks+.15*wave:0;
 const lean=won?(morel?-.055:jade?.085:.14)+.05*punch-.085*dip-.14*thanks+.032*roll:draw?0:-.09;
 const flex=.028*breath*motion+.042*punch-.084*dip-.048*thanks-(won||draw?0:.065);
 const yaw=(morel?.17:.39)+motion*.056*sin(t*1.76)+.12*thanks-.055*punch;
 const pose={
  Torso:mat(0,flex,0,yaw-.24,lean,(won?-.084:draw?0:.13)+.142*thanks,1.045-flex*.21,1+flex*.35,1),
  Cap:mat(0,.019*nod*motion+.027*punch,0,-.04*roll,.04*nod*motion+lean*.39,
   (jade?.04:morel?-.14:-.22)+.086*dip+.119*thanks-.058*punch),
  Scarf:mat(0,0,0,(morel?.23:-.15)+.23*motion*sin(t*3.42),.1*nod*motion-.22*punch,
   .12*motion*cos(t*4.13),jade?1.58:1,jade?.88:1,1),
  FootL:mat(.097,.032,.025,.12,0,0,1.2,1.11,1.1),FootR:mat(-.093,.032,.074,-.36,0,0,1.2,1.11,1.1)
 };
 // Long and short forearms each pivot at the actual shoulder. Counter-scale
 // the mitt (and any cuff mesh) so the glove stays round at full extension.
 for(const s of [1,-1]){
  const left=s===1,suffix=left?'L':'R',up=left?salute:morel?punch*.36:jade?wave*.72:thanks*.56;
  const reach=1+.49*up,lay=won?.17:draw?.44:.72;
  pose['Arm'+suffix]=mat(s*(.118*up-.02),.135*up,.02*up,
   left?.11+.55*up+.085*roll:-.041,
   -s*(.26*up-.125*roll*(left?1:.1)),lay-(morel?.242:.056)-1.055*up+.062*motion*sin(3.7*t+s),1,1,reach);
  pose['Glove'+suffix]=mat(0,0,0,.07*s*up,.12*s+.24*roll,.15*up,1,1,1/reach)
 }
 expression(pose,hp,sore);
 const laugh=won?.26+.32*punch+.1*breath*motion:0;
 if(pose.Mouth!==false)pose.Mouth=mat(0,-.012*laugh,.005,0,(won&&morel?PI:0)+.054*nod*motion,0,1,1+1.2*laugh,1);
 else{
  // Swollen eyes, tooth loss and the nose remain on the exact hit side.
  // Move the remaining tooth together with the injured mouth.
  const open=.075*motion*nod+.13*punch;
  pose.Grimace=mat(0,-.02*open,0,0,0,0,1,1+open,1);
  if(pose.Incisor!==false)pose.Incisor=mat(0,.007*open,0);
  if(pose.Drip!==false)pose.Drip=mat(0,0,0,0,.049*motion*nod,0,1,1+.044*motion*breath,1)
 }
 const blink=motion*(pulse(1.65,1.728,1.756,1.896)+pulse(4.74,4.812,4.836,4.977));
 const wink=cheers*pulse(.31,.427,.761,.918);
 return {pose,root:mat(0,0,0,.24),l:max(blink,morel?wink:0),r:max(blink,morel?0:wink)}
}
function drawPodium(x,y,h,kit,player,won,draw,previewTime){
 const role=kit.role,actor=meshFor(role);
 const t=reduced?0:player?timeIn:previewTime;
 const {pose,root,l,r}=podiumPose(role,player?.hp??MAX_HP,player?.sore||0,won,draw,t);
 const zoom=h/([2.7,3.25,2.77][role]+(kit.cap?.37:0)),tilt=.091;
 gl.clear(gl.DEPTH_BUFFER_BIT);
 gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(meshP);
 gl.uniform4f(loc.cam,0,0,0,zoom);
 gl.uniform4f(loc.view,tilt,sqrt(1-tilt*tilt),38,C);
 gl.uniform2f(loc.shift,(x-C)/C,(360-y+15)/360);
 gl.uniform4f(loc.ovation,t+1,reduced?0:1,l,r);
 gl.uniform1f(loc.tm,t%600);gl.uniform1f(loc.stage,0);gl.uniform1f(loc.flash,0);
 gl.uniform2f(loc.alphaPair,1,won?.087:0);
 gl.uniform4f(loc.cheek,0,0,0,0);gl.uniform4f(loc.knuckle,0,0,0,0);
 applyOutfit(0,role,kit.code);
 actor.opacity=1;actor.podium=true;
 actor(root,pose);
 actor.podium=false;gl.uniform4f(loc.ovation,0,0,0,0);
 // Following medals have their own orthographic depth intervals.
 gl.clear(gl.DEPTH_BUFFER_BIT)
}
function dodgePose(f,pose,dir,scale,t){
 // Steer the shoulders into the travel axis (already transformed for 2P).
 // The decision to roll backwards is latched at takeoff, not mid-turn.
 const side=f.retreat?-1:1,delta=atan2(side*f.dx,side*f.dz)-dir;
 if(duel.wideRing)dir+=atan2(sin(delta),cos(delta))*smooth(0,.23,t)*(1-smooth(.74,1,t));
 const take=f.retreat&&f.dodgeStyle===0?2:f.dodgeStyle;
 const body=sampleRig(clips,f.skin*3+take,pose,f.retreat&&take===1?1-t:t);
 return mul(mat(f.x,f.y,f.z,dir,0,0,scale,scale,scale),body)
}
// Drive both the shield and the wrist from the same simulation clock.
function liftPose(f){
 const span=duel.liftWindow,age=span+LIFT_MISS-f.liftLock;
 const t=f.liftWin?1:smooth(0,.09,age);
 const size=f.liftWin?smooth(0,LIFT_RECOVER,f.liftLock):1-smooth(span,span+.20,age);
 const reach=.73+.21*t,side=sin(f.dir)<0?1:-1,s=camera.figure;
 return {t,size,side,x:f.x+s*(sin(f.dir)*reach+side*.33*cos(f.dir)),
  y:f.y+s*(.80+.72*t),z:f.z+s*(cos(f.dir)*reach-side*.33*sin(f.dir))}
}
// The Blender guard rig and its pre-fractured enamel panels share one buffer.
const guardBytes=assetBytes('Guard.bin'),guardPoses=new Float32Array(guardBytes,4,2*4*96);
function guardRenderer(){
 const dv=new DataView(guardBytes);
 if(dv.getUint32(0)!==0x47524431)throw Error('Shield format');
 let at=4+guardPoses.byteLength;
 const count=dv.getUint32(at,true),parts=[],vertices=[];at+=4;
 for(let i=0;i<count;i++){
  const start=dv.getUint8(at),end=dv.getUint8(at+1),n=dv.getUint16(at+2,true);
  const centre=new Float32Array(guardBytes,at+4,3);
  const keys=new Float32Array(guardBytes,at+16,35);
  parts.push({start,end,centre,keys,first:vertices.length/10,n});at+=156;
  for(let j=0;j<n;j++,at+=12){
   for(let k=0;k<3;k++)vertices.push(dv.getInt16(at+2*k,true)/12000);
   for(let k=0;k<3;k++)vertices.push(dv.getInt8(at+6+k)/127);
   for(let k=0;k<3;k++)vertices.push(dv.getUint8(at+9+k)/255);
   vertices.push(1)
  }
 }
 if(at!==guardBytes.byteLength||count!==20)throw Error('Shield mesh');
 const mesh=buffer(new Float32Array(vertices));
 function paint(root,stage,prior,time,flash){
  gl.uniform1f(loc.flash,flash);
  for(const part of parts){
   const {start,end,centre,keys,first,n}=part;
   let local;
   if(time<0){
    if(stage<start||stage>=end)continue;
    local=mat(...centre)
   }else{
    if(start||end<=prior||end>stage)continue;
    const k=min(time*4,3.999),i=Math.floor(k),u=k-i;
    const v=j=>mix(keys[i*7+j],keys[i*7+j+7],u);
    local=mat(centre[0]+v(0),centre[1]+v(1),centre[2]+v(2),v(4),v(5),v(3),v(6),v(6),v(6))
   }
   gl.uniformMatrix4fv(M,false,mul(root,local));gl.drawArrays(gl.TRIANGLES,first,n)
  }
 }
 function mount(f,size,recoil=0,close=0){
  const dx=sin(f.dir),dz=cos(f.dir),reach=1.015-.075*recoil-.32*close;
  const tilt=f.dir-.22*dx;
  size*=(1-.18*close)*camera.figure;
  return mat(f.x+dx*reach,f.y+1.24*camera.figure,f.z+dz*reach,tilt,
   -.065*dx*recoil,-.23-.105*recoil,size,size,size)
 }
 return ()=>{
  if(cut||resultPlayers||duel.winner!==null)return;
  let bound=false;
  const bind=()=>{
   if(bound)return;bound=true;
   // Food or its particles can still be bound when the splash pass is idle.
   // Shields and loose fragments both use the world mesh program.
   gl.useProgram(meshP);
   gl.uniform2f(loc.nib,4,0);
   gl.uniform4f(loc.outfit,0,0,0,0);
   gl.disable(gl.BLEND);gl.bindBuffer(gl.ARRAY_BUFFER,mesh);
   for(let i=0;i<3;i++){
    gl.enableVertexAttribArray(attributes[i]);
    gl.vertexAttribPointer(attributes[i],i===2?4:3,gl.FLOAT,false,40,12*i)
   }
   gl.uniform2f(loc.alphaPair,1,0)
  };
  for(const f of duel.p)if(f.liftLock){
   const {t,size,x,y,z,side}=liftPose(f);
   if(size<.03)continue;
   bind();
   const r=size*(.76+.23*t)*camera.figure;
   paint(mat(x,y,z,f.dir+.77*side,-.22*side*(1-t),.18-.63*t,r,r,r),0,0,-1,f.liftWin?.48:.19*t)
  }else if(f.guard){
   bind();
   const pulse=f.braceHit/.18;
   const size=.78+.17*smooth(0,.085,f.guard);
   const other=duel.p[1-f.i];
   const close=other.guard?1-smooth(1.68,2.94,hypot(other.x-f.x,other.z-f.z)):0;
   paint(mount(f,size,pulse,close),shieldStage(f.shield),0,-1,pulse*(f.perfect?.47:.18))
  }
  if(!reduced)for(const e of fx)if(e.type==='fracture'&&e.stage>=2){
   const t=(now-e.born)/.46;
   if(t>=0&&t<1){bind();paint(mount(e,.95),e.stage,e.prior,t,.16*(1-t))}
  }
 }
}
// The simulation freezes on a deciding hit. Animate its visual aftermath only.
const AIR_TIME=.72;
function arenaKO(f){
 if(!net&&pref.finishCam&&duel.finishShot?.move!=='execute'||duel.reason!=='击倒'||duel.winner!==1-f.i)return null;
 const shot=duel.finishShot,a=duel.p[duel.winner];
 const air=!!shot&&(shot.move==='gale'||shot.move==='flare'||shot.move==='cyclone');
 const t=sat(duel.after/(air?AIR_TIME:.67));
 const angle=atan2(shot?shot.bx-shot.ax:f.x-a.x,shot?shot.bz-shot.az:f.z-a.z);
 const dx=sin(angle),dz=cos(angle);
 let x=f.x,y=f.y*(1-smooth(0,.5,t)),z=f.z;
 if(air){
  // Launch about the body centre, clearing the top even for depth-axis hits.
  // Keep camera depth bounded so the WebGL near plane cannot cut the roll short.
  const depth=3.15*dz*t,up=t*(4.1+6.9*dz*dz+2.1*(1-t));
  x+=12.6*dx*t;y+=up*camera.c+depth*camera.s;z+=depth*camera.c-up*camera.s
 }else{
  // The cap and shoes must still rest on the platform after a rim KO.
  const tx=x+.46*dx,tz=z+.46*dz,k=min(1,(duel.radius-1.34)/max(.001,hypot(tx,tz)));
  const slip=1-(1-sat(t/.73))**3;
  x=mix(x,tx*k,slip);z=mix(z,tz*k,slip)
 }
 return {air,t,x,y,z,dir:angle+PI}
}
function drawArenaKO(f,ko,draw,alpha,scale){
 const pose={}, {air,t,x,y,z,dir}=ko;
 let body;
 if(f.skin===2){
  const fold=smooth(.08,.76,t),bounce=sin(PI*fold);
  pose.Cap=mat(0,.21*bounce,0,-.4*fold,.14*fold);
  pose.Torso=mat(0,0,0,0,0,.12*fold);
  pose.ArmL=mat(0,0,0,.83*fold,0,.21);
  pose.ArmR=mat(0,0,0,-.83*fold,0,.21);
  body=air?mat(0,0,0,t*T,t*PI,0):mat(0,.65*fold+.29*bounce,0,0,.045*bounce,-1.3*fold)
 }else body=sampleRig(knockoutClips,2*f.skin+Number(air),pose,t);
 const facing=f.dir,delta=dir-facing;
 const turn=facing+atan2(sin(delta),cos(delta))*smooth(0,.29,t);
 const root=mul(mat(x,y,z,turn,0,0,scale,scale,scale),body);
 expression(pose,f.hp,f.sore);
 pose.Eyes=mat(0,0,0,0,0,0,1,.13,1);
 gl.uniform1f(loc.flash,max(0,f.flash-duel.after)*4.8);
 gl.uniform2f(loc.alphaPair,alpha,0);draw(root,pose)
}
// The tasting camera turns an idle fighter slightly. Keep the ring on
// that same heading without changing the combat simulation.
function visualHeading(f,dir,shoulder=false){
 if(!f.i&&duel.tasting&&!f.dash&&!f.hit&&!f.atk&&!f.guard&&!f.eat)
  return dir-sin(dir)*1.24*camera.inspect*(1-smooth(.015,.32,f.speed));
 // Open the camera-side shoulder in a fighting stance, but not in a
 // replay or while using a rooted skill. renderFighter unwinds this
 // offset with the reach curve so the fist still aims along the attack.
 if(shoulder&&!cut&&duel.winner===null&&!f.knee&&!f.eat){
  const open=1-.7*smooth(0,.12,f.guard)-.21*f.speed;
  return dir-.53*sin(dir)*open
 }
 return dir
}
let dye=null,activeKit=null;
function outfitCode(seat,role){
 if(seat===(net?net.seat:0))return front.loadout(role);
 const code=net?.outfits?.[seat];
 return gear.valid(code)?code:0
}
function applyOutfit(seat,role,code=outfitCode(seat,role)){
 activeKit=gear.appearance(role,code);
 const style=activeKit.style;
 dye=style&&style.length===4?[style[1]**2,style[2]**2,style[3]**2,role===0?1:-1]:null;
 if(dye)gl.uniform4f(loc.outfit,...dye);
 else gl.uniform4f(loc.outfit,0,0,0,0)
}
// Capture the actual striking joint before a mirror match reuses the rig.
const counterTint=[[1,.32,.05],[1,.78,.075],[.06,1,.55]];
const counterInk=['#ff651d','#ffc520','#29ed9a'],counterPale=['#ffe18a','#fffbd3','#d4ff95'];
const counterNames=['爆炎寸劲','迅雷穿心','翠岚回旋'];
function recentCounter(id,life){
 for(let i=fx.length-1;i>=0;i--){
  const e=fx[i];
  if(now-e.born>life)break;
  if(e.type==='impact'&&e.i===id&&e.dodgeCounter)return e
 }
}
// Use only the four large surfaces of the current rig. Read depth, never
// write to it or to the live joints. A missing limb cannot leave a black quad.
const echoMatrix=new Float32Array(16),echoParts=['Torso Matte','Cap Matte','GloveL Matte','GloveR Matte'];
function counterEcho(f,draw,alpha){
 const a=f.atk,morel=f.skin===1&&a?.dodgeCounter;
 let power=0,x=0,z=0;
 if(morel){
  power=counterFocus(f);x=sin(a.dir);z=cos(a.dir)
 }else{
  if(!duel.dodgeChoice)return;
  for(let i=fx.length-1;i>=0;i--){
   const e=fx[i],age=now-e.born;
   if(age>.145)break;
   if(e.i===f.i&&e.dodge){power=1-smooth(.02,.145,age);x=f.dx;z=f.dz;break}
  }
 }
 if(power<.035)return;
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);
 for(let n=morel?2:1;n>0;n--){
  const d=n*.59;
  gl.uniform4f(loc.counterLight,...counterTint[f.skin],-alpha*power*(n===1?.18:.09));
  for(const name of echoParts){
   const part=draw.rig[name];
   echoMatrix.set(part.world);echoMatrix[12]-=x*d;echoMatrix[14]-=z*d;
   part.draw(echoMatrix,true)
  }
 }
 draw.unbind();
 gl.depthMask(true);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 if(alpha===1)gl.disable(gl.BLEND)
}
const finishJoints=[new Float32Array(3),new Float32Array(3)];
// Keep the jump in the rig. The feet and their light trail follow the same
// arc while the fighter's simulation and floor shadow stay on the ring.
function kickMotion(a){
 // Retarget the spin and landing separately so the foot peaks at contact.
 const slow=a.m[0]>.30,hit=slow?.30:a.m[0];
 const age=slow?min(a.age/a.m[0],1)*hit+max(0,a.age-a.m[0])*.37/a.m[1]:a.age;
 const after=age-hit,phase=sat((age-.05)/(hit+.14));
 const air=4*phase*(1-phase),turn=smooth(.035,hit,age);
 const extend=smooth(.56,1,age/hit)*(1-smooth(.025,.19,after));
 const squat=sin(PI*sat(age/.06))+.86*sin(PI*sat((after-.16)/.18));
 return {air,turn,extend,squat,after,age}
}
function punishPose(f,pose,root,scale){
 const {x,y,z,dir,atk:a}=f,hand=sin(dir)<0?-1:1;
 const base=mat(x,y,z,dir,0,0,scale,scale,scale);
 if(f.knee){
  const age=duel.kneelDuration-f.hit;
  const bend=smooth(0,.14,age)*(duel.p[1-f.i].atk?.punish?1:smooth(0,.12,f.hit));
  const drop=sin(PI*smooth(0,.21,age));
  pose.Torso=mat(0,-.27*bend,-.06*bend,hand*.18*bend,-.18*hand*bend,.44*bend-.24*drop,1,1-.12*bend,1);
  pose.Cap=mat(0,-.046*bend,0,0,-.08*hand*bend,.12*bend+.15*drop);
  pose.Eyes=mat(0,0,0,0,0,0,1,1-.9*bend,1);
  for(const s of [-1,1]){
   const part=s>0?'L':'R',brace=s===hand;
   pose['Foot'+part]=mat(0,brace?0:.13*bend,(brace?.32:-.31)*bend,0,0,(brace?-.17:1.04)*bend);
   pose['Arm'+part]=mat(0,.04*bend,0,s*.11*bend,0,(brace?.36:.55)*bend-.21,1,1,1+.16*bend)
  }
  return base
 }
 if(f.liftLock){
  const q=liftPose(f),r=q.size;
  pose.Torso=mat(0,-.13*r*(1-q.t),0,-q.side*.35*r,q.side*.11*r,-.14*q.t*r);
  pose['Arm'+(q.side>0?'R':'L')]=mat(0,0,0,-q.side*.46*r,0,.55*r);
  if(r>.02)targetArm(pose,base,q.side,f.skin===1,[q.x-.22*sin(dir),q.y-.11,q.z-.22*cos(dir)],q.side*.52*r);
  return base
 }
 if(a?.id==='execute'){
  const {air,turn,extend,squat}=kickMotion(a);
  const coil=sin(PI*turn),twist=reduced?-.42*coil:T*turn;
  pose.Torso=mat(0,-.19*squat,0,hand*.47*coil,hand*.22*air,.26*squat-.55*extend,1,1-.12*squat,1);
  pose.Cap=mat(0,-.05*squat,0,-hand*.4*coil,0,.17*extend-.13*squat);
  pose.Scarf=mat(0,0,0,-hand*(1.8*coil+.85*extend),0,-.43*air);
  for(const s of [-1,1]){
   const part=s>0?'L':'R',leg=s===hand?extend:0;
   const tuck=air*(1-leg);
   pose['Arm'+part]=mat(0,0,0,s*(.88*air+.26*squat),0,-.24+(s===hand?.8:-.28)*air);
   pose['Glove'+part]=mat();
   pose['Foot'+part]=mat(-s*.28*leg,.32*tuck-.24*leg,1.04*leg+(s===hand?.34:-.32)*tuck,
    0,s*.32*leg,-1.28*leg+.55*tuck,1+.4*leg,1+.36*leg,1+.4*leg)
  }
  return mul(base,mat(0,(reduced?.82:1.14)*air,0,hand*twist))
 }
 if(f.hit&&f.impact?.id==='execute'){
  const age=f.impact.span-f.hit;
  const down=smooth(0,.22,age)*smooth(0,.19,f.hit);
  if(f.skin!==2)return mul(base,sampleRig(knockoutClips,2*f.skin,pose,down));
  pose.Torso=mat(0,0,0,0,0,.12*down);
  pose.ArmL=mat(0,0,0,.83*down,0,.21);pose.ArmR=mat(0,0,0,-.83*down,0,.21);
  return mul(base,mat(0,.65*down,0,0,0,-1.3*down))
 }
 return root
}
function renderFighter(f,draw,alpha=1,ko=null){
 applyOutfit(f.i,f.skin);
 draw.opacity=alpha;
 const home=mode==='home'||mode==='settings'||mode==='lobby',scale=home?1.03:.97*camera.figure;
 if(ko)return drawArenaKO(f,ko,draw,alpha,scale);
 if(duel.winner===f.i&&f.atk){
  const a=f.atk,age=a.age+duel.after;
  f={...f,atk:age<a.m[0]+a.m[1]?{...a,age}:null}
 }
 const id=f.i,sg=hudRight(id)?-1:1;
 const losing=duel.winner===1-id,won=duel.winner===id;
 const fall=losing?sat(duel.after*1.82):0,out=losing&&duel.reason==='落锅';
 const t=duel.fxTime*5+id*2.1,walk=f.walk;
 let dir=home?sg*(.51+sin(t*.35)*.085):f.dir;
 const face=visualHeading(f,dir,!home);
 const a=f.atk,k=a?a.id:'',p=a?a.age:0,hit=a?a.m[0]:0;
 const wind=hit&&p<hit?sin(PI*p/hit):0;
 const tick=a?min(31.999,16*(p<hit?p/hit:1+(p-hit)/a.m[1])):0;
 const attack=j=>curve(0,7,tick,j);
 const counter=!!a?.dodgeCounter,rush=counter&&f.skin===1,reverse=counter&&f.skin===2;
 const u=counter?p/hit:0,release=counter?1-smooth(.046,.27,p-hit):0;
 const punch=counter?smooth(reverse?.69:rush?.59:.38,1,u)*release:a?sat(attack(5)):0;
 const weight=!a?0:k==='jab'?.53:k==='counter'?.77:k==='crush'?1.24:1;
 const fin=k==='fin'&&duel.comboRules,fire=fin&&f.skin===0,boot=fin&&f.skin===1,leaf=fin&&f.skin===2;
 const strike=fin?smooth(.52,1,p/hit)*(1-smooth(.045,a.m[1],p-hit)):0;
 const gale=k==='gale',superMove=gale||k==='flare'||k==='cyclone',hook=k==='hook',upper=k==='upper'||k==='fin'&&!fin;
 const kicking=k==='cyclone',kickBeat=kicking?smooth(.018,.15,p)*(1-smooth(.29,.56,p)):0;
 const whirl=gale?smooth(.012,hit,p):0;
 const thrust=gale?smooth(.095,hit,p)*(1-smooth(hit+.08,hit+.42,p)):0;
 const turn=(boot||leaf)?smooth(.08,boot?1.04:1.32,p/hit):0;
 const spin=reverse?(sin(dir)<0?-1:1)*(reduced?.56*wind:-T*smooth(0,1,u)):(boot||leaf)?(sin(dir)<0?-1:1)*(reduced?-.46*wind:T*turn):gale?(sin(dir)<0?-1:1)*(reduced?-.45*wind:T*whirl):kicking?-.62*(sin(dir)<0?-1:1)*kickBeat:0;
 const hand=home?sg:(sin(dir)<0?-1:1)*(hook||fire||counter?-1:1);
 dir=face+(dir-face)*punch;
 const impact=f.hit?f.impact:null,back=impact?clamp(1.35+30.65*(1-f.hit/impact.span),0,31.999):0;
 const hurt=impact?curve(231,3,back,0):0,lag=impact?curve(231,3,back,1):0;
 const bend=impact?curve(231,3,back,2):0;
 const stagger=impact?(impact.rx*cos(dir)-impact.rz*sin(dir))*hurt:0;
 const dash=f.dash/duel.dashSpan;
 let y=f.y+(upper?.31:kicking?.15:gale?.09:superMove?.42:0)*punch+.48*kickBeat;
 if(rush)y+=.24*punch;
 if(boot)y+=.73*smooth(.1,.94,p/hit)*(1-smooth(0,.24,p-hit));
 let x=f.x,z=f.z;
 if(home){x=-sg*(mode==='lobby'?2.76:2.14);z=.02}
 if(out){let r=hypot(x,z);x+=x/r*fall*.65;z+=z/r*fall*.65;y+=sin(PI*fall)*1.26-3.6*fall**3}
 else y+=fall*.54;
 const bob=.032*sin(t)+(.023*sin(walk)+.038*abs(sin(walk)))*f.speed;
 // Local foot travel lets a fighter backpedal and sidestep without
 // rotating away from the opponent or changing world-space controls.
 const gait=!a&&!f.dash&&!hurt&&(f.mx||f.mz)?atan2(f.mx,f.mz)-dir:0;
 const forward=cos(gait),sideStep=sin(gait),stride=.626*sqrt(f.speed)*smooth(0,.16,f.speed)/camera.figure;
 // Travel is measured under the grounded boot. Only the recovering foot
 // lifts; raising the entire root makes both soles visibly skate.
 function foot(p){
  const u=p%2,up=u<1?sin(PI*u):0;
  const step=stride*(u<1?smooth(0,1,u)-.5:1.5-u);
  return mat(sideStep*step,up*.185*f.speed,forward*step,0,0,-.68*forward*step*up)
 }
 const pose={
  Torso:mat(0,bob+attack(0)*weight-bend,0,hand*(attack(3)*(hook?1.83:1)+.135*hurt),
    .052*sin(t)+hand*(attack(2)*weight-.115*hurt)-.21*stagger,
    .14*f.speed*forward+attack(1)*weight-.32*hurt,1+wind*.05,1+bob*.5,1),
  Scarf:mat(0,0,0,(-.21*f.speed+.13*sin(t))*sg,sg*(.119*sin(t*1.3)-.39*wind+.22*punch),.24*cos(t)),
  Eyes:mat(0,0,0,0,0,0,1,hurt>.55?.1:1-.93*pow(max(0,sin(t*.38)),110),1),
  Cap:mat(0,bob*.72,0,0,.044*sin(t)+hand*(.12*lag-.082*punch),-.237-.089*f.speed-.21*lag+attack(4)),
  FootL:foot(walk/PI),FootR:foot(walk/PI+1)
 };
 if(kicking)pose.Torso=mat(0,.035*kickBeat,0,0,.13*hand*kickBeat,-.37*kickBeat);
 for(const side of [1,-1]){
  const lead=side===hand||superMove,s=kicking?0:lead?punch:0,suffix=side>0?'L':'R';
  if(a&&side===hand&&!superMove){
   const lift=attack(6)*weight;
   pose['Foot'+suffix]=mat(0,lift,.142*punch+lift*.41,0,0,-lift*1.44)
  }
  if(kicking){
   const lift=kickBeat*(side===hand?1:.52);
   pose['Foot'+suffix]=mat(0,lift*.56,lift*.64,0,.24*lift,-1.24*lift);
  }
  const reach=1+s*(hook?.54:superMove?.98:upper?.82:.68)-wind*.22;
  pose['Arm'+suffix]=mat(0,s*(upper?.21:.08),0,
    side*(.06-.35*s+(hook?.57*wind:0)+.42*hurt+(f.buff[2]?.19*(1-s):0)),0,
    -.34+(f.buff[2]?.13*(1-s):0)+.077*sin(t+side)+wind*.48-s*(upper?.81:.31)-.25*hurt,1,1,reach);
  pose['Glove'+suffix]=mat(0,0,0,0,.23*s,0,1+.17*s,1+.17*s,(1+.17*s)/reach)
 }
 if(f.skin===2){
  // Low guard, one cocked arm. The striking gauntlet unwinds on its own axis.
  const sway=sin(t*.78);
  pose.Cap=mat(0,bob*.41,0,.12*sway,.085*sway-.13*hand*thrust,-.085+.131*wind-.07*lag);
  pose.Scarf=mat(0,0,0,.26*sway+.43*wind,.08*sway,-.25*f.speed);
  if((!a&&!hurt)||gale){
   pose.Torso=mat(0,bob-.095*wind,0,-hand*(.21+.42*thrust),.045*sway,.09+.12*thrust);
   for(const side of [1,-1]){
    const suffix=side>0?'L':'R',front=side===hand;
    const extend=front?thrust:0,stretch=1+1.42*extend;
    pose['Arm'+suffix]=mat(0,.05*extend,0,side*(.09-.12*extend),0,
     (front?-.25:.43)+.067*sin(t+side)+wind*.34,1,1,stretch);
    const size=1+.43*extend;
    pose['Glove'+suffix]=mat(0,0,0,0,side*(.34+whirl*T),0,size,size,size/stretch)
   }
  }else if(a){
   pose.Torso=mul(pose.Torso,mat(0,-.055*wind,0,-hand*.43*wind,.08*hand*punch));
   pose[hand>0?'ArmR':'ArmL']=mat(0,0,0,-hand*.2,0,.34+.41*punch)
  }
 }
 expression(pose,f.hp,f.sore,hurt);
 gl.uniform1f(loc.flash,f.flash*4.8);
 gl.uniform2f(loc.alphaPair,alpha,gale?.12:superMove?.85:f.buff[6]?.12:f===own()&&f.chi>=100?.22+.11*sin(2*t):0);
 let root=mat(x,y,z,dir+spin,fall*sg*1.64-.08*hand*hurt,.17*sin(dash*PI)-.12*hurt,
  scale*(1+.06*hurt),scale*(1-.25*sin(PI*dash)-.065*wind-.09*hurt),scale);
 if(f.guard&&!home&&duel.winner===null){
  const t=(2*smooth(0,.078,f.guard)+f.braceHit/.18)/3;
  let body;
  if(f.skin===2){
   const brace=sat(t*1.5);
   pose.Torso=mat(0,-.08*brace,0,0,0,.04*brace);
   pose.Cap=mat(0,0,0,0,0,.17*brace);
   for(const s of [-1,1])pose[s>0?'ArmL':'ArmR']=mat(0,0,0,-s*.88*brace,0,-.41*brace);
   body=mat(0,0,0,0,0,-.08*brace,1,1-.08*brace,1)
  }else body=sampleRig(guardPoses,f.skin,pose,t,4);
  root=mul(mat(x,f.y,z,f.dir,0,0,scale,scale,scale),body)
 }
 if(f.dash>0&&f.dodgeStyle>=0&&!reduced&&!home&&duel.winner===null){
  root=dodgePose(f,pose,dir,scale,1-dash)
 }
 if(fire||a?.charged){
  // Draw back behind the hip, then drive the shoulder through the contact.
  const load=wind*(1-strike);
  pose.Torso=mat(0,-.105*load,-.19*load,hand*(.58*load-.12*punch),0,-.23*load+.19*punch);
  pose.Cap=mat(0,0,0,0,-hand*.13*load,.16*load);
  pose[hand>0?'ArmL':'ArmR']=mat(0,.13*load,-.32*load,hand*.62*load,0,-.57*load)
 }
 if(boot||leaf){
  const reach=turn<.5?smooth(.12,.5,turn):1-smooth(.07,a.m[1],p-hit);
  pose.Torso=boot?mat(0,0,0,0,.24*hand*strike,-.52*strike):
   mat(0,-.11*wind,0,0,.13*wind,.15*reach,1,1-.19*wind,1);
  pose.Scarf=mat(0,0,0,hand*1.16*reach,0,-.42*reach);
  for(const sign of [-1,1]){
   const side=sign>0?'L':'R',lead=sign===hand;
   if(boot){
    const extension=lead?strike:0;
    pose['Foot'+side]=mat(-sign*.22*extension,extension*.29+.23*wind,1.14*extension-.2*wind,
     0,sign*.15*reach,-1.21*extension,1+.23*extension,1+.22*extension,1+.24*extension);
    pose['Arm'+side]=mat(0,0,0,sign*.42*reach,0,-.38+.52*reach)
   }else{
    pose['Arm'+side]=mat(0,.13*reach,0,sign*(1.23*reach-.48*wind),0,-.24,1,1,1+.65*reach);
    pose['Glove'+side]=mat(0,0,0,0,0,0,1,1,1/(1+.65*reach))
   }
  }
 }
 if(counter){
  const load=wind*(1-punch),side=hand>0?'L':'R';
  if(rush){
   // Two quick alternating straights lead into one authoritative uppercut.
   const one=reduced?0:sin(PI*sat(u/.41)),two=reduced?0:sin(PI*sat((u-.26)/.45));
   pose.Torso=mat(0,-.11*wind,0,hand*(.32*(two-one)-.22*punch),-.09*hand*punch,.32*wind-.18*punch);
   pose.Cap=mat(0,0,0,0,.13*hand*wind,.18*wind-.24*punch);
   for(const s of [-1,1]){
    const q=s===hand?one:two,part=s>0?'L':'R',reach=1+1.16*q;
    pose['Arm'+part]=mat(0,.13*q-.27*load,0,s*(.24-.46*q),0,-.24,1,1,reach);
    pose['Glove'+part]=mat(0,0,0,0,s*.31*q,0,1,1,1/reach)
   }
  }else if(reverse){
   pose.Torso=mat(0,-.12*wind,0,hand*(.65*wind-.17*punch),hand*.23*wind,.17*punch);
   pose.Scarf=mat(0,0,0,hand*(1.3*wind+.62*punch),.41*wind,-.33*punch);
   pose['Arm'+side]=mat(0,.16*wind,0,hand*1.42*wind,0,-.17,1,1,1+.81*wind);
   pose['Glove'+side]=mat(0,0,0,0,hand*.57*wind,0,1,1,1/(1+.81*wind))
  }else{
   pose.Torso=mat(0,-.17*load,.13*punch-.16*load,hand*(.71*load-.18*punch),0,.24*punch-.19*load);
   pose.Cap=mat(0,0,0,0,-hand*.12*wind,.18*wind-.16*punch);
   pose['Arm'+side]=mat(0,-.11*load,-.38*load,hand*.5*load,0,-.44*load);
   pose['Foot'+side]=mat(0,.22*load,.39*punch,0,0,-.49*load)
  }
 }
 // Keep the added mass over the back foot at rest. The bias follows the
 // pose, never the opponent's position. Release it into the authored punch.
 if(camera.figure>1&&!f.dash){
  const tuck=(camera.figure-1)*(1-punch);
  pose.Torso[14]-=.6*tuck;pose.Cap[14]-=.35*tuck
 }
 if(a&&!superMove&&!boot&&!leaf&&k!=='execute'&&punch>.005){
  const suffix=hand>0?'L':'R',arm='Arm'+suffix,glove='Glove'+suffix;
  // Use a fixed reach on a whiff. A confirmed contact can shorten the arm,
  // but can never swivel the punch or pull it toward a retreating target.
  const dx=sin(a.dir),dz=cos(a.dir),reachMax=a.m[2]-.38;
  const d=a.point?clamp((a.point[0]-x)*dx+(a.point[2]-z)*dz,.92,reachMax):reachMax;
  const point=[x+dx*d,a.point?a.point[1]:1.24+y,z+dz*d];
  const arc=(reverse?.85:hook?.55:.118)*hand*sin(punch*PI),reach=k==='crush'?.34:.22;
  const A=pose[arm],G=pose[glove];
  targetArm(pose,root,hand,f.skin===1,[point[0]-reach*dx+dz*arc,point[1]-(rush?.67:upper?.42:0)*sin(punch*PI),point[2]-reach*dz-dx*arc],.26*hand*punch);
  const w=smooth(0,.94,punch);
  for(let i=0;i<12;i++){
   pose[arm][i]=mix(A[i],pose[arm][i],w);pose[glove][i]=mix(G[i],pose[glove][i],w)
  }
 }
 if(counter||fire||a?.charged){
  const name=hand>0?'GloveL':'GloveR',q=counter?1+.12*wind+(f.skin===0?.48:.23)*punch:1+.22*wind+.41*punch;
  pose[name]=mul(pose[name],mat(0,0,0,0,0,0,q,q,q))
 }
 if(impact?.id==='counter'&&!reduced&&duel.dodgeChoice){
  const e=recentCounter(1-id,.21),age=e?now-e.born:.21;
  const dent=(1-smooth(.024,.105,age))-.35*sin(PI*sat((age-.061)/.149));
  root=mul(root,mat(0,0,0,0,0,-.14*dent,1+.066*dent,1-.14*dent,1+.066*dent))
 }
 if(!home&&!losing&&(f.knee||f.liftLock||k==='execute'||impact?.id==='execute'))
  root=punishPose(f,pose,root,scale);
 if(won&&duel.after>=WIN_START){
  root=victoryPose(pose,f.skin,duel.after-WIN_START,x,z,scale,dir+spin,y);
  gl.uniform1f(loc.flash,0)
 }
 if(f.eat){
  snackPose(f,pose);
  root=mat(x,y,z,dir,0,0,scale,scale,scale)
 }
 if(f.buff[2]){
  // Keep the live glove sockets while the embossed mitt replaces their meshes.
  pose['GloveL Matte']=pose['GloveR Matte']=false;
  for(const part of ['GloveL','GloveR'])pose[part]=mul(pose[part]||mat(),mat(0,0,0,0,0,0,1.19,1.19,1.19))
 }
 const lightTime=duel.time;
 gl.uniform4f(loc.enchant,sat(f.buff[6]*4),sat(f.buff[0]*4),sat(1-(lightTime-f.buffAt[3])*.74),sat(1-abs(lightTime-f.buffAt[4]-.67)*1.7));
 const duration=k==='jab'?.068:.112;
 const sweep=a&&k!=='execute'&&!counter&&!superMove&&!fin&&!reduced&&p>hit-min(.14,hit*.54)&&p<hit+duration;
 if(counter)gl.uniform4f(loc.counterLight,...counterTint[f.skin],counterFocus(f)*.58);
 const socket=draw(root,pose,sweep?hand:0);
 if(!reduced&&mode==='play'&&duel.winner===null){
  const kit=activeKit;
  if(kit.aura||kit.hand>=3&&!f.buff[2]){
   const m=draw.rig[hand===1?'GloveL':'GloveR'].world;
   const top=draw.rig.Cap.world;
   gearLights.push({kit,alpha,cap:project(top[12],top[13]+.45*scale,top[14]),
    fist:f.buff[2]?null:project(m[12],m[13],m[14]),punch,hand})
  }
 }
 if(counter||fin||k==='execute'||a?.charged){
  const m=draw.rig[(boot||k==='execute'?'Foot':'Glove')+(hand>0?'L':'R')].world,j=finishJoints[id];
  j[0]=m[12];j[1]=m[13];j[2]=m[14]
 }
 gl.uniform4f(loc.enchant,0,0,0,0);
 if(!home&&!reduced&&duel.winner===null&&quality.tier<2&&(f.perfect&&!f.parried||counter))
  counterEcho(f,draw,alpha);
 if(counter||f.perfect)gl.uniform4f(loc.counterLight,0,0,0,0);
 if(sweep)addWake(socket,a,f.skin,upper,hook,alpha,duration);
}
// Blender-exported stands, two shared fan rigs and 45 seat transforms.
// The same buffers support instanced WebGL and devices without the extension.
function assetBytes(file){
 if(miniMode){
  const paths=!douyin&&typeof GameGlobal!=='undefined'&&GameGlobal.hotpotAssets;
  return platform.getFileSystemManager().readFileSync(paths&&paths[file]||file)
 }
 const bytes=atob(window.pack[file]),out=new Uint8Array(bytes.length);
 for(let i=0;i<bytes.length;i++)out[i]=bytes.charCodeAt(i);
 return out.buffer
}
function gallery(){
 const src=assetBytes('Gallery.bin');
 const data=new DataView(src);
 if(data.getUint32(0)!==0x43525731)throw Error('Gallery format');
 let offset=4;
 const geom=Array.from({length:3},()=>{
  const count=data.getUint32(offset,true),n=data.getUint32(offset+4,true);offset+=8;
  const vertices=buffer(new Uint8Array(src,offset,count*20));offset+=count*20;
  const lite=detailMesh(n);
  const indices=buffer(lite?lite.bytes:new Uint8Array(src,offset,n*2),gl.ELEMENT_ARRAY_BUFFER);offset+=n*2;
  return {vertices,indices,n:lite?lite.count:n,seats:[]}
 });
 const colors=['e63731','07968d','fd9428','4d79d2','9e55ce','ec5b92','74a33a','b86432'].map(hex=>[0,2,4].map(n=>parseInt(hex.slice(n,n+2),16)/255));
 while(offset<src.byteLength){
  const a=[];for(let j=0;j<9;j++){a.push(data.getFloat32(offset,true));offset+=4}
  const [x,y,z,size,az,phase,hue,rig,row]=a;
  geom[rig].seats.push({x:x*stageScale,y,z:z*stageScale,size,az,phase,rgb:colors[hue],row})
 }
 const shader=program(`
 attribute vec3 point,shade,rgb;
 attribute float joint;
 attribute vec4 chair,actionPose,pose,capTone;
 uniform vec4 cam,view;
 uniform vec2 shift;
 varying vec3 lit;
 varying vec2 grain;
 varying float inkEdge;
 mat2 rotation(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
 void main(){
  vec3 p=point,n=shade,col=rgb;
  grain=(point.xy+vec2(.49,-.16)*point.z)*119.+chair.xy*33.;
  float rear=0.;
  if(joint!=7.){
   // Keep the trim, cuffs and pennant in the same corner colours; no
   // extra attributes, draw calls or texture lookups for the 45 fans.
   vec3 team=capTone.w>=2.?vec3(.015,.65,.635):vec3(.96,.135,.083);
   rear=capTone.w-(capTone.w>=2.?4.:0.);
   if(joint!=1.&&joint!=0.&&joint!=5.&&rgb.g<.24&&rgb.r>.71)col=team;
   if(joint==1.||joint==8.||joint==10.){
    float style=rear;
    if(joint==10.){
     if(style<-.055)p=vec3(0.,.96,0.);
     // The knot stays put as both felt tails follow the cheering beat.
     p.y+=max(0.,-p.x-.541)*.28*sin(12.*p.x+pose.w);
    }
    p.y=.9+(p.y-.9)*(1.+style*.27);
    p.xz*=1.-style*.085;
    mat2 tip=rotation(pose.y*1.5);
    p.xy=tip*(p.xy-vec2(0.,.96))+vec2(0.,.96);
    n.xy=tip*n.xy;
    if(joint==1.&&rgb.g<.45&&rgb.r>.57)col=capTone.rgb;
   }else if(joint==2.||joint==3.||joint==6.){
    float d=joint==2.?-1.:1.;
    float a=joint==2.?actionPose.x:actionPose.y;
    mat2 arm=rotation(d*a);
    vec2 hinge=vec2(d*.279,.434);
    if(joint==6.){
     float wave=sin(p.x*13.+pose.w)*max(0.,p.x-.64);
     p.z+=wave*.18;p.y+=wave*.106;
    }
    p.xy=arm*(p.xy-hinge)+hinge;
    n.xy=arm*n.xy;
   }else if(joint==4.){
    p.y=.659+(p.y-.659)*actionPose.z+(1.-actionPose.z)*(.029-1.12*abs(abs(point.x)-.14));
   }
   else if(joint==5.){
    p.y=.501+(p.y-.501)*pose.z;
    p.x*=1.+.25*rear;
   }else if(joint==11.){
    // Some cheer with arched brows, others squint and punch the air.
    p.y+=smoothstep(-.41,.52,rear)*(.124-.693*abs(p.x))+.012*pose.z;
    p.y+=p.x*.116*sign(rear);
   }
   mat2 lean=rotation(pose.y);
   p.xy=lean*(p.xy-vec2(0.,.2))+vec2(0.,.2);n.xy=lean*n.xy;
   mat2 turn=rotation(-pose.x);
   p.xz=turn*p.xz;n.xz=turn*n.xz;
   p*=chair.w;
   p.y*=1.+.37*actionPose.w;
   p.y+=actionPose.w;
  }
  else p.xz*=${stageScale.toFixed(7)};
  p+=chair.xyz;
  // Sunlit crowns, deep seats, warm bounce from the broth. Keep the
  // crowd on the far side of the focus plane with a cooler ink value.
  vec3 N=normalize(n),L=normalize(vec3(.73,.82,.36));
  float dKey=dot(N,L);
  float diffuse=.43+.31*smoothstep(-.43,.77,dKey)+.28*smoothstep(.04,.17,dKey);
  inkEdge=dot(N,normalize(vec3(cam.x-p.x,view.x*view.z+cam.z-p.y,view.y*view.z+cam.y-p.z)));
  lit=col*diffuse*vec3(1.,.928,.89);
  lit+=vec3(.28,.169,.093)*pow(max(0.,dot(N,normalize(L+vec3(0.,view.x,view.y)))),23.);
  if(joint!=7.){
   float lum=dot(lit,vec3(.28,.58,.14));
   lit=mix(lit,vec3(lum),.10);
   lit=mix(lit,vec3(.17,.094,.18),.088+.13*rear);
   lit*=.57+.412*smoothstep(.19,.61,point.y);
   lit+=vec3(.108,.046,.017)*max(0.,-N.y)*smoothstep(.22,.56,point.y);
   if(joint==1.){
    lit*=mix(.34,1.,smoothstep(.88,1.024,point.y));
    lit+=vec3(.199,.103,.044)*smoothstep(.79,.94,dKey);
    lit+=vec3(.116,.117,.202)*smoothstep(.22,.86,-N.x)*max(0.,N.y);
   }
   if(joint==0.){
    float brim=smoothstep(.7,.82,point.y-point.x*.19);
    lit*=1.-brim*vec3(.44,.55,.45);
   }
  }
  lit*=joint==7.?vec3(.85,.74,.72):vec3(.96,.94,.97);
  vec3 d=p-vec3(cam.x,cam.z,cam.y);
  float dist=view.x*d.y+view.y*d.z;
  gl_Position=vec4(d.x*cam.w/view.w,(view.y*d.y-view.x*d.z)*cam.w/360.,-.092*dist,1.-dist/view.z);
  gl_Position.xy+=shift*gl_Position.w;
 }`,`varying vec3 lit;
 varying vec2 grain;
 varying float inkEdge;
 ${engraving.paper}
 void main(){
  float edge=1.-smoothstep(.19,.402,abs(inkEdge));
  vec3 c=lit*(.954+.092*fleck(floor(grain*1.11)));
  c*=1.-.62*cuts(grain*.84);
  gl_FragColor=vec4(mix(c,vec3(.067,.023,.058),edge*.987),1.);
 }`);
 const [xyz,norm,tint,joint,...slots]=['point','shade','rgb','joint','chair','actionPose','pose','capTone'].map(k=>gl.getAttribLocation(shader,k));
 const [cam,view,shift]=['cam','view','shift'].map(k=>gl.getUniformLocation(shader,k));
 const inst=gl.getExtension('ANGLE_instanced_arrays');
 const batch=gl.createBuffer(),array=new Float32Array(16*max(geom[0].seats.length,geom[1].seats.length));
 function bindShape(g){
  gl.bindBuffer(gl.ARRAY_BUFFER,g.vertices);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.indices);
  for(const v of [xyz,norm,tint,joint])gl.enableVertexAttribArray(v);
  gl.vertexAttribPointer(xyz,3,gl.FLOAT,false,20,0);
  gl.vertexAttribPointer(norm,3,gl.BYTE,true,20,12);
  gl.vertexAttribPointer(tint,3,gl.UNSIGNED_BYTE,true,20,15);
  gl.vertexAttribPointer(joint,1,gl.UNSIGNED_BYTE,false,20,18)
 }
 function instance(count,g){
  if(!count)return;
  bindShape(g);
  if(inst){
   gl.bindBuffer(gl.ARRAY_BUFFER,batch);
   gl.bufferData(gl.ARRAY_BUFFER,array,gl.DYNAMIC_DRAW);
   slots.forEach((v,i)=>{
    gl.enableVertexAttribArray(v);gl.vertexAttribPointer(v,4,gl.FLOAT,false,64,i*16);
    inst.vertexAttribDivisorANGLE(v,1)
   });
   inst.drawElementsInstancedANGLE(gl.TRIANGLES,g.n,gl.UNSIGNED_SHORT,0,count);
   for(const v of slots){inst.vertexAttribDivisorANGLE(v,0);gl.disableVertexAttribArray(v)}
  }else for(let i=0;i<count;i++){
   slots.forEach((v,k)=>{const j=i*16+4*k;gl.vertexAttrib4f(v,array[j],array[j+1],array[j+2],array[j+3])});
   gl.drawElements(gl.TRIANGLES,g.n,gl.UNSIGNED_SHORT,0)
  }
 }
 return v=>{
  gl.useProgram(shader);
  gl.uniform4f(cam,v.x,v.z,v.y,v.zoom);gl.uniform4f(view,v.s,v.c,v.dist,C);
  gl.uniform2f(shift,v.sx/C,-v.sy/360);
  const center=cut?cut.frame.platform:null;
  const ox=center?center[12]:0,oz=center?center[14]:0;
  const [a,b]=duel.p;
  const tx=cut?cut.frame.bx:(a.x+b.x)*.5*v.unit,tz=cut?0:(a.z+b.z)*.5*v.unit;
  const end=cut?!cut.moment&&cut.t>CONTACT+PRESS:duel.winner!==null;
  const t=now,beat=active('impact',.77),flash=active('super',1.1),save=active('rescue',.9);
  const roar=max(beat,flash,save,end?.94:0);
  for(const v of slots)gl.disableVertexAttribArray(v);
  gl.vertexAttrib4f(slots[0],ox,0,oz,1);
  bindShape(geom[2]);gl.drawElements(gl.TRIANGLES,geom[2].n,gl.UNSIGNED_SHORT,0);
  for(let k=0;k<2;k++){
   const g=geom[k];let count=0;
   for(const seat of g.seats){
    const {az,phase,rgb,row,size}=seat,x=seat.x+ox,z=seat.z+oz;
    // Cull empty sides and keep near spectators out of close-up shots.
    const scale=v.zoom/(1-(z-v.z)*v.c/v.dist);
    if(abs(x-v.x)*scale>C+scale*1.4||z-v.z>4.25)continue;
    const u=t*(3.2+.19*phase)+phase,energy=(reduced?.33:1)*roar;
    const cheer=energy*(.73+.27*sin(u*.87-az*3));
    const bounce=max(0,sin(u*1.66-az*2));
    const lift=(.043+.27*cheer)*bounce*bounce+.012*sin(u);
    const turn=atan2(tx-x,max(1.4,tz-z))*.61+.064*sin(.59*u);
    const lean=.057*sin(u*.85)+.093*cheer*cos(u*1.35);
    const left=.22+.29*sin(u)+cheer*(.57+.29*sin(u*2.17));
    const right=(k?-.17:.13)+(k?.152:.334)*cos(u*1.24)+cheer*(k?.22:.62);
   const blink=1-.94*max(pow(max(0,cos(.49*u+phase)),136),phase>4.48?.84:.86*cheer);
    const j=count++*16;
    array[j]=x;array[j+1]=seat.y;array[j+2]=z;array[j+3]=size;
    array[j+4]=left;array[j+5]=right;array[j+6]=blink;array[j+7]=lift;
    array[j+8]=turn;array[j+9]=lean;array[j+10]=.66+.22*sin(u)+.39*cheer;array[j+11]=t*9+phase;
   // Pack the fixed seating side above the cap variation, not camera X.
   array[j+12]=rgb[0];array[j+13]=rgb[1];array[j+14]=rgb[2];array[j+15]=(az>0?4:0)+row*.37+.5*sin(phase*2)
   }
   instance(count,g)
  }
  for(const attr of [xyz,norm,tint,joint])gl.disableVertexAttribArray(attr)
 }
}
// Both Blender asset packs use the same 20-byte vertex layout as the stands.
let poses,wakeKeys;
const galeBytes=assetBytes('Gale.bin');
function phantomRenderer(){
 let bytes=assetBytes('Phantom.bin'),dv=new DataView(bytes);
 if(dv.getUint32(0)!==0x50484d31)throw Error('Phantom format');
 let at=4;
 const mesh=()=>{
  const n=dv.getUint32(at,true),count=dv.getUint32(at+4,true);at+=8;
  const vertices=buffer(new Uint8Array(bytes,at,n*20));at+=n*20;
  const indices=buffer(new Uint8Array(bytes,at,count*2),gl.ELEMENT_ARRAY_BUFFER);at+=count*2;
  return {vertices,indices,count}
 };
 const shapes=[mesh(),mesh()];
 bytes=assetBytes('Impact.bin');dv=new DataView(bytes);at=4;
 if(dv.getUint32(0)!==0x494d5031)throw Error('Impact format');
 shapes.push(mesh(),mesh());
 if(bytes.byteLength-at!==354*4)throw Error('Impact animation length');
 poses=Float32Array.from({length:354},(_,i)=>dv.getFloat32(at+i*4,true));
 bytes=assetBytes('Wake.bin');dv=new DataView(bytes);at=4;
 if(dv.getUint32(0)!==0x57414b31)throw Error('Wake format');
 shapes.push(mesh(),mesh());
 if(bytes.byteLength-at!==17*16)throw Error('Wake animation length');
 wakeKeys=Float32Array.from({length:68},(_,i)=>dv.getFloat32(at+4*i,true));
 bytes=galeBytes;dv=new DataView(bytes);at=4;
 if(dv.getUint32(0)!==0x474c4631)throw Error('Gale format');
 shapes.push(mesh());
 const p=program(`
 attribute vec3 pos,n,tint;
 uniform mat4 frame;
 uniform vec4 cam,vw;
 uniform vec2 shift,pulse;
 varying vec3 color,inkCoord,eyeN;
 varying float rim,along;
 void main(){
  vec3 pt=(frame*vec4(pos,1.)).xyz;
  vec3 d=pt-vec3(cam.x,cam.z,cam.y);
  float depth=vw.x*d.y+vw.y*d.z;
  gl_Position=vec4(d.x*cam.w/vw.w,(vw.y*d.y-vw.x*d.z)*cam.w/360.,-.092*depth*min(1.,18./vw.z),1.-depth/vw.z);
  gl_Position.xy+=shift*gl_Position.w;
  vec3 N=normalize(mat3(frame)*n);
  vec3 V=normalize(vec3(0.,vw.x,vw.y)*vw.z-d);
  vec3 L=normalize(vec3(.68,.77,.52));
  float sheen=pow(max(0.,dot(N,normalize(L+V))),28.);
  float dKey=dot(L,N);
  eyeN=vec3(N.x,vw.y*N.y-vw.x*N.z,dot(N,V));
  if(pulse.y>1.5){
   gl_Position.xy+=eyeN.xy*2.45*min(1.,23./vw.z)*gl_Position.w/vec2(vw.w,360.);
   gl_Position.z+=.006*min(1.,18./vw.z)*gl_Position.w;
  }
  color=pulse.y==0.?tint:tint*(.52+.39*max(0.,dKey)+.24*smoothstep(.02,.17,dKey))+vec3(1.,.91,.71)*sheen*.47;
  rim=pow(1.-min(1.,abs(eyeN.z)),2.6);
  along=pos.z;inkCoord=pos;
 }`,`
 varying vec3 color,inkCoord,eyeN;
 varying float rim,along;
 uniform vec4 hue;
 uniform vec2 pulse;
 ${engraving.surface}
 void main(){
  if(pulse.y>1.5){gl_FragColor=vec4(.068,.019,.050,hue.w);return;}
  float band=pow(max(0.,cos(9.*along-pulse.x)),8.);
  vec3 glow=hue.rgb*(.07+.16*band+1.23*rim)+vec3(.57)*rim*rim;
  vec3 c=mix(color+glow,hue.rgb*(.57+rim)+color*.33,pulse.y);
  if(pulse.y<0.){
   // Black folded flanks, a flat band of saturated ink and a hot ridge.
   float bevel=smoothstep(.065,.24,max(color.r,max(color.b,color.g)));
   c=mix(vec3(.067,.021,.048),color*1.28+.15*hue.rgb,bevel);
  }else if(pulse.y<.2){
   vec3 n=normalize(eyeN+vec3(0.,0.,.0001));
   if(n.z<0.)n=-n;
   vec2 pt=(inkCoord.xy+vec2(.43,-.68)*inkCoord.z)*146.;
   c=printLight(color,n,pt,.83,.0,.94);
   float ridge=smoothstep(.12,.36,rim)*(1.-smoothstep(.36,.6,rim));
   c+=hue.rgb*(.045+.13*band+.55*ridge);
   c=mix(c,vec3(.065,.024,.062),smoothstep(.45,.86,rim));
  }
  gl_FragColor=vec4(c,hue.w);
 }`);
 const [m,cam,vw,shift,hue,pulse]=['frame','cam','vw','shift','hue','pulse'].map(k=>gl.getUniformLocation(p,k));
 const attrs=['pos','n','tint'].map(k=>gl.getAttribLocation(p,k));
 return (v,items)=>{
  if(!items.length)return;
  gl.useProgram(p);
  gl.uniform4f(cam,v.x,v.z,v.y,v.zoom);gl.uniform4f(vw,v.s,v.c,v.dist,C);
  gl.uniform2f(shift,v.sx/C,-v.sy/360);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  for(const a of attrs)gl.enableVertexAttribArray(a);
  gl.enable(gl.CULL_FACE);
  let lastShape=null,additive=false;
  for(const item of items){
   const {skin,model,alpha,echo,flip,clock}=item,g=shapes[skin];
   if(!(alpha>.003))continue;
   // Translucent afterimages emit light. Struck foil has its own dark
   // edges, alpha blended without writing depth over the live bodies.
   const foil=skin>=2&&skin<=5;
   if(additive!==(!!echo&&!foil)){
    additive=!!echo&&!foil;
    gl.blendFunc(gl.SRC_ALPHA,additive?gl.ONE:gl.ONE_MINUS_SRC_ALPHA)
   }
   if(lastShape!==g){
    gl.bindBuffer(gl.ARRAY_BUFFER,g.vertices);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.indices);
    gl.vertexAttribPointer(attrs[0],3,gl.FLOAT,false,20,0);
    gl.vertexAttribPointer(attrs[1],3,gl.BYTE,true,20,12);
    gl.vertexAttribPointer(attrs[2],3,gl.UNSIGNED_BYTE,true,20,15);
    lastShape=g
   }
   gl.depthMask(!echo);gl.frontFace(flip<0?gl.CW:gl.CCW);
   const cool=skin%2,opacity=foil?alpha:echo?alpha*.42:alpha;
   if(skin===6)gl.uniform4f(hue,.04,.68,.38,opacity);
   else gl.uniform4f(hue,cool?.08:1,cool?.91:.46,cool?1:.065,opacity);
   gl.uniform2f(pulse,clock*19,foil?-1:echo?.88:0);
   gl.uniformMatrix4fv(m,false,model);
   gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_SHORT,0);
   if(!foil&&!echo&&alpha>.24&&quality.tier<2){
    // Same buffer, reversed winding. Do not occlude the other limb.
    gl.depthMask(false);gl.frontFace(flip<0?gl.CCW:gl.CW);
    gl.uniform2f(pulse,clock*19,2);
    gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_SHORT,0)
   }
  }
  if(additive)gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.frontFace(gl.CCW);gl.disable(gl.CULL_FACE);gl.depthMask(true);gl.disable(gl.BLEND);
  for(const a of attrs)gl.disableVertexAttribArray(a)
 }
}
// All food, status and mouth geometry comes from Feast.blend. The same
// simulation age drives the launch, the two hops, and the pickup threshold.
﻿// BOI1 is baked from the editable BoilingPot scene. Expand shared meshes
// once, so even WebGL 1 devices without instancing can batch a full boil.
let brothBytes;
const popTime=.19;
function boilRenderer(){
 if(!brothBytes)brothBytes=assetBytes('Boiling.bin');
 const data=new DataView(brothBytes);
 if(data.getUint32(0)!==0x424f4931||data.getUint16(4,true)!==11)throw Error('Boiling format');
 const count=data.getUint16(6,true),jets=data.getUint16(8,true),h=data.getInt16(10,true)/4096;
 const meshes=[],batches=[[],[],[],[],[]];
 let pos=12;
 for(let i=0;i<11;i++){
  const n=data.getUint16(pos,true),m=data.getUint16(pos+2,true);pos+=4;
  const verts=new Float32Array(7*n);
  for(let j=0;j<n;j++,pos+=10){
   for(let k=0;k<3;k++){
    verts[j*7+k]=data.getInt16(pos+2*k,true)/4096;
    verts[j*7+k+3]=data.getInt8(pos+6+k)/127
   }
   verts[j*7+6]=data.getUint8(pos+9)/255
  }
  const ids=new Uint16Array(brothBytes,pos,m);pos+=2*m;meshes.push({n,m,verts,ids})
 }
 const f32=idx=>data.getFloat32(pos+idx*4,true);
 for(let i=0;i<count;i++,pos+=28){
  const type=data.getUint8(pos);
  batches[type===5?2:type<=2?0:1].push([type,f32(1),f32(2),f32(3),f32(4),f32(5),f32(6)])
 }
 for(let i=0;i<jets;i++,pos+=16)batches[3].push([8,f32(0),f32(1),f32(2),f32(3),0,0]);
 if(pos!==data.byteLength)throw Error('Boiling length');
 batches[3].push([7,0,0,0,0,0,0],[10,0,0,0,0,0,0]);
 batches[4].push([6,0,0,0,0,0,0]);
 const packed=batches.map(group=>{
  // A deterministic prefix keeps soup, bursts and large bubbles at every tier.
  const seen=new Uint16Array(11),stride=[1,2,4,5,2,2];
  const rank=group.map(item=>({item,skip:seen[item[0]]++%(stride[item[0]]||1)}));
  rank.sort((a,b)=>a.skip-b.skip);
  let n=0,m=0,compact=0;
  for(const {item:[type],skip} of rank){
   n+=meshes[type].n;m+=meshes[type].m;
   if(!skip)compact+=meshes[type].m
  }
  if(n>65535)throw Error('Boiling index range');
  const v=new Float32Array(n*14),ix=new Uint16Array(m);n=m=0;
  for(const {item:[type,x,z,r,phase,cycles,high]} of rank){
   const mesh=meshes[type];
   for(let j=0;j<mesh.n;j++){
    const a=(n+j)*14,b=j*7;
    v[a]=mesh.verts[b];v[a+1]=mesh.verts[b+1];v[a+2]=mesh.verts[b+2];v[a+3]=type;
    v[a+4]=mesh.verts[b+3];v[a+5]=mesh.verts[b+4];v[a+6]=mesh.verts[b+5];v[a+7]=mesh.verts[b+6];
    v[a+8]=x;v[a+9]=z;v[a+10]=r;v[a+11]=phase;v[a+12]=cycles;v[a+13]=high
   }
   for(const j of mesh.ids)ix[m++]=j+n;
   n+=mesh.n
  }
  return {vb:buffer(v),ib:buffer(ix,gl.ELEMENT_ARRAY_BUFFER),m,compact}
 });
 const p=program(`
 attribute vec4 point,facet,site;
 attribute vec2 rhythm;
 uniform vec4 cam,view,clock;
 uniform vec2 shift;
 uniform mat4 potM;
 uniform vec3 burst;
 uniform vec3 pocket;
 varying vec3 N,ray,local;
 varying vec4 film;
 void main(){
  vec3 q=point.xyz,n=facet.xyz;
  float k=point.w;
  float t=clock.x;
  float phase=fract(t*.25*rhythm.x+site.w);
  float s=site.z,weight=facet.w;
  float level=clock.y;
  float life=phase;
  if(k==0.){
   float a=sin(q.x*9.+t*3.5)*cos(q.z*13.-t*4.6);
   float b=sin(q.z*16.-q.x*5.+t*5.5);
   q.y+=.016*a+.012*b;
   n=normalize(n+vec3(.085*b,0.,.105*a));
  }else if(k==1.||k==2.){
   float f=max(.001,min(1.,min(phase*3.2,(1.-phase)*10.)));
   float r=s*(.59+.41*sin(phase*1.85))*sqrt(f);
   float v=rhythm.y*(.45+.58*sin(phase*1.81))*f;
   q.y*=r*v;n.y/=max(.05,v);
   q.xz*=r;
   q.y+=level-.003;
   q.xz+=site.xy;
  }else if(k==3.){
   q*=s*(.79+.21*sin(phase*6.283));
   q.y+=level+.016+.009*sin(phase*6.283);q.xz+=site.xy;
  }else if(k==4.){
   q.xz=q.xz*s*(.57+.84*phase)+site.xy;
   q.y=level+.017-.055*phase*phase+q.y*s*(1.-phase);
  }else if(k==5.){
   float u=q.y;
   q.x*=s*(.68+.23*cos(phase*6.283));q.z*=s;
   q.y*=rhythm.y*(.86+.23*sin(phase*6.283));
   q.x+=.17*sin(phase*6.283+u*5.+site.w*3.)*u;
   q.xz+=site.xy;q.y+=level+.06;
   weight*=.69+.3*sin(phase*6.283+u*4.);
  }else if(k==9.){
   q*=s*max(.001,min(1.,min(phase*9.,(1.-phase)*6.)));
   q.y=q.y*1.25+level+rhythm.y*4.*phase*(1.-phase)-.025;
   q.xz+=site.xy+.11*vec2(sin(37.*site.w),cos(37.*site.w))*(phase-.5);
  }else{
   float u=burst.z;
   if(k==6.){
    float grow=smoothstep(-1.,-.08,u),fade=smoothstep(.0,.21,u);
    q.xz*=.22+.286*grow;
    q.y*=.085+.555*grow-.57*fade;weight=grow*(1.-fade);
   }else if(k==8.){
    float r=.19+u*site.y;
    q*=site.w*max(.001,min(1.,min(u*6.,(1.-u)*5.)));
    q.y=1.63*q.y+site.z*4.*u*(1.-u)+.2*(1.-u);
    q.xz+=vec2(cos(site.x),-sin(site.x))*r;
   }else{
    q.xz*=.23+.44*smoothstep(0.,.67,u);
    q.y*=.7*smoothstep(0.,.27,u)*(1.-smoothstep(.31,.89,u));
    q.y-=.24*smoothstep(.67,.89,u);
   }
   q.y+=level;
   q.xz+=burst.xy;
  }
  if((k==1.||k==2.||k==9.)&&pocket.z>0.){
   float drain=(1.-smoothstep(.42,.78,distance(site.xy,pocket.xy)))*pocket.z;
   q=mix(q,vec3(site.x,level-.06,site.y),drain);
  }
  vec3 world=(potM*vec4(q,1.)).xyz;
  vec3 d=world-cam.xzy;
  float depth=1.-(view.x*d.y+view.y*d.z)/view.z;
  gl_Position=vec4(d.x*cam.w/view.w,(view.y*d.y-view.x*d.z)*cam.w/360.,-(view.x*d.y+view.y*d.z)*.092*min(1.,18./view.z),depth);
  gl_Position.xy+=shift*depth;
  N=mat3(potM)*n;local=q;
  ray=vec3(-d.x,view.z*view.x-d.y,view.z*view.y-d.z);
  film=vec4(k,weight,life,t);
 }`,`
 varying vec3 N,ray,local;
 varying vec4 film;
 void main(){
  float k=floor(film.x+.5);
  float t=film.w;
  if(k==5.){
   gl_FragColor=vec4(1.,.943,.83,film.y*.43);return;
  }
  vec3 n=normalize(N),v=normalize(ray);
  float l=clamp(dot(n,normalize(vec3(.67,.76,.49))),0.,1.);
  float nd=clamp(abs(dot(n,v)),0.,1.);
  float edge=pow(1.-nd,2.1);
  float glint=pow(max(0.,dot(n,normalize(v+vec3(.69,.64,.25)))),74.);
  float gleam=pow(max(0.,dot(n,normalize(v+vec3(.44,.58,-.68)))),104.);
  vec3 gold=vec3(1.,.59,.077);
  vec3 color;
  float alpha=1.;
  if(k==0.){
   vec2 p=local.xz;
   float z=sin(12.*p.y+2.8*t)+cos(6.*p.x-1.67*t);
   float a=sin(9.*p.x+1.43*z+2.6*t)+.76*sin(22.*p.y+4.2*p.x-3.*t);
   float b=sin(23.*p.x-8.*p.y+z*1.86+t*3.7);
   float f=.5+.21*a+.09*b+.09*z;
   // Vermilion pools with a thin wine-black meniscus and gold foil
   // highlights. All contours follow the same flowing oil coordinates.
   color=mix(vec3(.305,.032,.06),vec3(.91,.172,.036),smoothstep(.19,.74,f));
   color+=vec3(.165,.069,.003)*smoothstep(.39,.455,f);
   color+=vec3(.27,.376,.088)*smoothstep(.829,.911,f);
   color+=vec3(.42,.366,.125)*smoothstep(.81,.94,b)*smoothstep(.49,.98,f);
   color*=1.-.42*(1.-smoothstep(.004,.05,abs(f-.348)));
   color+=vec3(.119,.057,.026)*sin(14.*length(p)-.9*z);
  }else if(k==3.||k==4.||k==10.){
   color=mix(vec3(.93,.22,.02),vec3(1.,.88,.33),.11+.74*l+.5*edge);
   if(k==4.)color*=1.-.27*film.z;
  }else{
   float belly=clamp(.15+.54*l+.46*(1.-nd)+.24*max(0.,-n.z),0.,1.);
   color=mix(vec3(.43,.015,.003),vec3(.978,.247,.009),belly);
   color+=vec3(.13,.035,.001)*sin(13.*n.y+sin(6.*n.x+film.z*4.))*(1.-nd);
   color+=vec3(.56,.49,.14)*edge+vec3(.124,.074,.013)*pow(1.-nd,.53);
   if(k==1.||k==2.){
    // A warm clipped reflection and a wine-dark lower meniscus. Preserve
    // the clear membrane over emerging food; it must not read as a solid.
    float stripe=abs(n.y-.18*n.x-.59);
    float foot=smoothstep(-.01,.38,n.y)*smoothstep(.05,.36,nd);
    color*=mix(vec3(.49,.31,.42),vec3(1.,.95,.90),foot);
    color+=vec3(.79,.52,.17)*(1.-smoothstep(.019,.076,stripe))*smoothstep(.26,.68,l);
   }
   color+=vec3(.118,.036,.004)*max(0.,1.-n.y*n.y);
   if(k==7.||k==8.||k==9.)color=mix(color,gold,.26);
   if(k==6.)alpha=film.y*(.16+.7*edge+.68*glint+.52*gleam);
  }
  if(k==0.){
   glint*=.17;gleam*=.21;
   color*=vec3(.87,.78,.79);
   color=mix(color,vec3(.19,.031,.043),.65*(1.-smoothstep(.02,.12,abs(length(local.xz)-4.24))));
  }else{
   color*=vec3(.881,.766,.709);
   if(k!=6.)color=mix(color,vec3(.112,.017,.046),.98*(1.-smoothstep(.176,.415,nd)));
  }
  color+=vec3(1.,.89,.61)*(.78*glint+.71*gleam+.28*smoothstep(.75,.78,glint));
  gl_FragColor=vec4(color,alpha);
 }`);
 const get=s=>gl.getUniformLocation(p,s);
 const cam=get('cam'),view=get('view'),shift=get('shift'),potM=get('potM'),clock=get('clock'),burst=get('burst'),pocket=get('pocket');
 const attr=['point','facet','site','rhythm'].map(name=>gl.getAttribLocation(p,name));
 function batch(i){
  const b=packed[i];
  gl.bindBuffer(gl.ARRAY_BUFFER,b.vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.ib);
  for(let j=0;j<4;j++)gl.vertexAttribPointer(attr[j],j===3?2:4,gl.FLOAT,false,56,j*16);
  gl.drawElements(gl.TRIANGLES,quality.tier?b.compact:b.m,gl.UNSIGNED_SHORT,0)
 }
 function draw(v,world,cover=false){
  if(cover&&(cut||!duel.food.length||!duel.food.some(d=>!d.toss&&d.age<popTime+.04)))return;
  // 'now' freezes in pause. Items use their simulation age throughout.
  const t=now%240;
  gl.useProgram(p);gl.enable(gl.DEPTH_TEST);
  gl.uniformMatrix4fv(potM,false,world);
  gl.uniform4f(cam,v.x,v.z,v.y,v.zoom);gl.uniform4f(view,v.s,v.c,v.dist,C);
  gl.uniform2f(shift,v.sx/C,-v.sy/360);
  gl.uniform4f(clock,reduced?t*.5:t,h,0,0);
  for(const j of attr)gl.enableVertexAttribArray(j);
  if(!cover){
   // Only one scheduled bubble can be rising at once. Spat food is independent.
   const d=!cut&&duel.food.find(x=>!x.toss&&x.age<.62);
   if(d)gl.uniform3f(pocket,d.sx*v.unit/stageScale,d.sz*v.unit/stageScale,smooth(0,.13,d.age)*(1.-smooth(.34,.62,d.age)));
   else gl.uniform3f(pocket,0,0,0);
   gl.disable(gl.BLEND);gl.depthMask(true);batch(0);
   if(!reduced&&quality.tier<3)batch(1)
  }
  if(cover){
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.depthMask(false)
  }
  if(!cut)for(const d of duel.food){
   if(d.toss)continue;
   const a=d.age-popTime;
   if(cover?a>=.04:a<0||a>=.43||reduced)continue;
   gl.uniform3f(burst,d.sx*v.unit/stageScale,d.sz*v.unit/stageScale,a/(cover?popTime:.43));
   batch(cover?4:3)
  }
  if(!cover&&!reduced){
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.depthMask(false);batch(2)
  }
  gl.depthMask(true);gl.disable(gl.BLEND);
  for(const j of attr)gl.disableVertexAttribArray(j);
  gl.useProgram(meshP)
 }
 draw.emitters=count;draw.spray=jets;
 return draw
}


function dishPoint(d){
 const t=d.age-d.air;
 if(t<0){
  if(!d.toss&&d.age<popTime)return [d.sx,mix(d.sy,.138,smooth(0,popTime,d.age)),d.sz];
  const k=d.toss?sat(d.age/d.air):sat((d.age-popTime)/(d.air-popTime));
  return [mix(d.sx,d.x,k),mix(d.toss?d.sy:.138,.455,k)+4*k*(1-k)*(d.toss?.96:2.32),mix(d.sz,d.z,k)]
 }
 const k=t<.2?t/.2:(t-.2)/.12;
 return [d.x,.455+(t<.32?4*k*(1-k)*(t<.2?.264:.101):.053*(1-cos(4.3*(t-.32)))),d.z]
}
function snackPose(f,pose){
 const k=1-f.eat.left/BITE,open=smooth(0,.18,k)*(1-smooth(.78,1,k));
 pose.Mouth=pose.Grimace=pose.Incisor=pose.Drip=false;
 pose.Torso=mat(0,.065*sin(k*T),0,0,-.047*open,-.18*open+.11*sin(T*k));
 pose.Cap=mat(0,.071*open,0,0,.082*open,-.17-.19*open);
 pose.Eyes=mat(0,0,0,0,0,0,1,1-.89*smooth(.52,.74,k),1);
 for(const side of [-1,1]){
  const arm=side===1?'ArmL':'ArmR';
  pose[arm]=mat(-side*.056*open,-.128*open,0,-side*.225*open,side*.147*open,-.34+.22*open+.25*sin(k*T))
 }
}
// Soft light, seed sparks, and four-point diffraction highlights use the
// authored Blender plane. The entire arena shares a single dynamic draw.
function particlePool(plane,raw){
 const p=program(`
 attribute vec3 center,tint;
 attribute vec4 box;
 attribute vec3 data;
 uniform vec4 cam,view;
 uniform vec2 shift;
 varying vec2 uv;
 varying vec3 color;
 varying float mode;
 void main(){
  vec3 d=center-cam.xzy;float depth=1.-(view.x*d.y+view.y*d.z)/view.z;
  vec2 offset=box.xy;
  vec2 q=vec2(offset.x*box.z-offset.y*box.w,offset.x*box.w+offset.y*box.z);
  vec2 pos=vec2(d.x,view.y*d.y-view.x*d.z)+q;
  gl_Position=vec4(pos*cam.w/vec2(view.w,360.),-(view.x*d.y+view.y*d.z)*.092*min(1.,18./view.z),depth);
  gl_Position.xy+=shift*depth;uv=data.xy;color=tint;mode=data.z;
 }`,`
 varying vec2 uv;
 varying vec3 color;
 varying float mode;
 void main(){
  vec2 a=abs(uv);float r=dot(uv,uv);
  float f=max(0.,1.-r);
  float glow=f*f*f/(1.+6.*r);
  if(mode>.5){
   float line=max(0.,1.-min(a.x,a.y)*17.-.82*max(a.x,a.y));
   glow+=line*line*max(0.,1.-r)*1.82;
  }
  gl_FragColor=vec4(color*glow,0.);
 }`);
 const slots=['center','tint','box','data'].map(n=>gl.getAttribLocation(p,n));
 const cam=gl.getUniformLocation(p,'cam'),view=gl.getUniformLocation(p,'view'),shift=gl.getUniformLocation(p,'shift');
 const limit=320,stride=13,verts=new Float32Array(limit*4*stride),indices=new Uint16Array(limit*6);
 const xy=new Float32Array(8),source=new Uint16Array(raw,plane.io,6),dv=new DataView(raw);
 for(let k=0;k<4;k++){
  const start=plane.vo+k*16;
  xy[k*2]=dv.getInt16(start,true)/16384;xy[k*2+1]=dv.getInt16(start+2,true)/16384
 }
 for(let i=0;i<limit;i++)for(let j=0;j<6;j++)indices[i*6+j]=i*4+source[j];
 const ib=buffer(indices,gl.ELEMENT_ARRAY_BUFFER),vb=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,verts.byteLength,gl.DYNAMIC_DRAW);
 let count=0;
 function light(x,y,z,w,h,col,power,angle=0,star=0){
  if(power<.002||w<.002||count>=limit)return;
  const a=cos(angle),b=sin(angle);
  let j=count++*4*stride;
  for(let k=0;k<8;k+=2){
   const dx=xy[k],dy=xy[k+1];
   verts[j++]=x;verts[j++]=y;verts[j++]=z;
   verts[j++]=col[0]*power;verts[j++]=col[1]*power;verts[j++]=col[2]*power;
   verts[j++]=dx*w;verts[j++]=dy*h;verts[j++]=a;verts[j++]=b;
   verts[j++]=dx;verts[j++]=dy;verts[j++]=star
  }
 }
 function flush(v){
  if(!count)return 0;
  gl.useProgram(p);gl.depthMask(false);gl.blendFunc(gl.ONE,gl.ONE);
  gl.uniform4f(cam,v.x,v.z,v.y,v.zoom);gl.uniform4f(view,v.s,v.c,v.dist,C);
  gl.uniform2f(shift,v.sx/C,-v.sy/360);
  gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferSubData(gl.ARRAY_BUFFER,0,verts.subarray(0,count*4*stride));
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
  for(let i=0;i<4;i++){
   gl.enableVertexAttribArray(slots[i]);
   gl.vertexAttribPointer(slots[i],i===2?4:3,gl.FLOAT,false,52,[0,12,24,40][i])
  }
  gl.drawElements(gl.TRIANGLES,count*6,gl.UNSIGNED_SHORT,0);
  for(const s of slots)gl.disableVertexAttribArray(s);
  gl.depthMask(true);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  const n=count;count=0;return n
 }
 return {light,flush}
}
function feastRenderer(){
 const p=program(`
 attribute vec3 xyz,n,tint;
 attribute vec4 flow;
 uniform mat4 model;uniform vec4 cam,view;uniform vec2 shift;
 uniform vec4 light;
 varying vec3 normal,color,pos;varying vec4 mask;
 void main(){
  vec3 q=xyz/16384.;
  float t=flow.y;
  if(light.z==2.){
   // Flame bases remain attached to the glove; tips whip and curl.
   q.x+=.082*sin(light.w*13.-t*10.+q.z*7.)*t*t;
   q.z+=.061*cos(light.w*9.+t*8.+q.x)*t;
   q.y+=.098*t*sin(light.w*14.+q.x*5.);
  }
  if(light.z==3.)q.y+=.066*t*sin(t*7.5-light.w*12.+q.z*4.);
  pos=(model*vec4(q,1.)).xyz;
  vec3 d=pos-cam.xzy;
  float depth=1.-(view.x*d.y+view.y*d.z)/view.z;
  gl_Position=vec4(d.x*cam.w/view.w,(view.y*d.y-view.x*d.z)*cam.w/360.,-(view.x*d.y+view.y*d.z)*.092*min(1.,18./view.z),depth);
  gl_Position.xy+=shift*depth;
  normal=mat3(model)*n;color=tint;mask=flow;
 }`,`
 varying vec3 normal,color,pos;varying vec4 mask;
 uniform vec4 light,cam,view;
 float grain(vec3 p){
  p=fract(p*.1031);p+=dot(p,p.yzx+31.32);return fract((p.x+p.y)*p.z);
 }
 void main(){
  vec3 N=normal*inversesqrt(max(dot(normal,normal),.000001));
  vec3 V=normalize(vec3(cam.x-pos.x,view.z*view.x+cam.z-pos.y,view.z*view.y+cam.y-pos.z));
  if(dot(N,V)<0.)N=-N;
  vec3 L=normalize(vec3(.73,.87,.53));
  float edge=pow(1.-clamp(dot(N,V),0.,1.),3.);
  float diffuse=max(0.,dot(N,L));
  float spec=max(dot(N,normalize(L+V)),0.);
  vec3 rgb=color*(.66+.46*diffuse+.065*N.y+.39*light.x);
  rgb+=vec3(1.,.85,.58)*(.32*pow(spec,38.)+.17*edge+light.x*.14);
  float opacity=light.y*mask.x;
  if(light.z==1.||light.z==4.){
   // Brushed brass, matte stone, leather and the glass jewels.
   float gold=smoothstep(.24,.48,color.g)*smoothstep(.59,.88,color.r)*smoothstep(.12,.4,color.r-color.b);
   float gloss=light.z==4.?1.:gold;
   float band=pow(max(0.,dot(N,normalize(vec3(.41,.67,-.32)))),6.);
   rgb=color*(.48+.63*diffuse+.19*N.y+.14*light.x);
   rgb+=vec3(1.,.77,.41)*(.32*edge+.36*band)*(1.+gloss);
   rgb+=mix(vec3(.19,.145,.097),vec3(1.22,1.03,.71),gloss)*pow(spec,mix(22.,55.,gloss));
   rgb+=color*gloss*.17;
   if(light.z==4.)rgb+=.47*color+vec3(.12,.16,.21)*edge;
   else rgb*=.968+.064*grain(floor(pos*163.));
  }
  if(light.z==2.||light.z==3.){
   float u=mask.y;
   float a=.5+.5*cos(12.*u-10.*light.w+4.*mask.z);
   rgb=color*(1.03+light.x*.37+mask.w*.64)+vec3(1.,.87,.42)*mask.w*a*.4;
   if(light.z==2.)opacity*=.89+.11*a;
  }
  if(light.z<2.||light.z==4.){
   float key=smoothstep(.12,.38,diffuse);
   rgb*=.76+.22*key;
   rgb=mix(rgb,vec3(.122,.047,.063),.93*smoothstep(.29,.81,edge));
  }
  gl_FragColor=vec4(rgb,opacity);
 }`);
 const uni=k=>gl.getUniformLocation(p,k),model=uni('model'),light=uni('light'),cam=uni('cam'),view=uni('view'),shift=uni('shift');
 const slots=['xyz','n','tint','flow'].map(n=>gl.getAttribLocation(p,n));
 const raw=assetBytes('Feast.bin'),dv=new DataView(raw),meshes=[];
 if(dv.getUint32(0)!==0x504f5432)throw Error('Feast format');
 let at=4;
 for(let i=0;i<32;i++){
  const n=dv.getUint16(at,true),count=dv.getUint16(at+2,true);at+=4;
  const vo=at,vertices=buffer(new Uint8Array(raw,at,n*16));at+=n*16;
  const io=at,indices=buffer(new Uint8Array(raw,at,count*2),gl.ELEMENT_ARRAY_BUFFER);at+=count*2;
  meshes.push({vertices,indices,count,vo,io})
 }
 if(at!==raw.byteLength)throw Error('Feast length');
 studio.pantry(raw,meshes);
 const particles=particlePool(meshes[30],raw);
 let visibility=1;
 function spark(x,y,z,w,h,col,power,angle,star){particles.light(x,y,z,w,h,col,power*visibility,angle,star)}
 const sun=[1,.59,.085],scarlet=[1,.157,.018],ice=[.36,1,.58],lime=[.46,1,.052],ivory=[1,.92,.55];
 const material={7:2,8:3,9:3,10:1,11:1,12:1,13:1,14:3,18:3,19:1,20:3,21:3,22:4,23:3,24:4,25:4,26:1,27:1,28:1,29:3,31:3};
 let prev=-1,clearDepth=true,clock=0;
 function draw(id,m,glow=0,alpha=1){
  alpha*=visibility;
  if(alpha<.012)return;
  const a=meshes[id],type=material[id]||0;
  const solid=alpha>=.98*visibility&&type!==2&&type!==3;
  if(solid!==clearDepth){clearDepth=solid;gl.depthMask(solid)}
  if(prev!==id){
   gl.bindBuffer(gl.ARRAY_BUFFER,a.vertices);
   gl.vertexAttribPointer(slots[0],3,gl.SHORT,false,16,0);
   gl.vertexAttribPointer(slots[1],3,gl.BYTE,true,16,6);
   gl.vertexAttribPointer(slots[2],3,gl.UNSIGNED_BYTE,true,16,9);
   gl.vertexAttribPointer(slots[3],4,gl.UNSIGNED_BYTE,true,16,12);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,a.indices);prev=id
  }
  gl.uniformMatrix4fv(model,false,m);gl.uniform4f(light,glow,alpha,type,clock);
  gl.drawElements(gl.TRIANGLES,a.count,gl.UNSIGNED_SHORT,0)
 }
 function put(id,x,y,z,size,yaw=0,roll=0,pitch=0,g=0,alpha=1){
  draw(id,mat(x,y,z,yaw,roll,pitch,size,size,size),g,alpha)
 }
 const tilt=[-.45,-.45,-.32,.33,-.37,-.22,.13];
 function meal(k,x,y,z,size,t,air=0){
  put(k,x,y,z,size,.41*sin(t*2.7)+air*T,tilt[k]+.103*sin(t*3.3)+air*(reduced?0:T),k===2?.71:0,k===6?.29:.1)
 }
 function boost(f,t){
  const skin=meshFor(f.skin),rig=skin.rig,b=f.buff,x=f.x,y=f.y,z=f.z;
  visibility=skin.opacity;
  if(f.eat){
   const q=f.eat,k=1-q.left/BITE,w=smooth(0,.73,k),size=.45*(1-smooth(.49,.93,k));
   const face=mul(rig.Torso.world,mat(0,.59,f.skin===1?.456:.562,0,0,0,f.skin===1?.83:1,.24+.83*sin(k*PI),1));
   draw(16,face);
   if(size>.005)meal(q.k,mix(q.x,face[12],w),mix(.5,face[13],w)+.38*sin(w*PI),mix(q.z,face[14]+.1,w),size,t)
  }
  // Share the exact joint transformations used for this frame's pose.
  // Alpha envelopes, particle seeds and trajectories use combat time alone.
  const low=reduced,phase=low?0:t,smaller=f.skin===1;
  const nudge=(.5+.5*sin(phase*6.15)),atk=f.atk;
  const fade=i=>min(1,b[i]*4);
  const age=i=>t-f.buffAt[i];
  const ember=b[0],ox=b[2],stone=b[5],rare=b[6];
  if(stone){
   const r=smaller?.536:.662;
   draw(12,mul(rig.Torso.world,mat(0,-.139,0,0,0,0,r,1.05,r*.977)),.07);
   const impact=max(sat(max(f.flash/.118,f.braceHit/.18)),sat(1-age(5)*1.72));
   if(!low)for(let k=0;k<6;k++){
    const a=k*2.4+phase*.94,u=(t*.74+k*.31)%1,h=y+.31+u*.98;
    const d=.86+.14*sin(a*6)+.18*impact;
    put(27,x+d*cos(a),h,z+d*sin(a),sin(PI*u)*(.49+.63*impact)*fade(5),a*2,a,phase)
   }
  }
  if(rare){
   const power=fade(6),s=(smaller?.88:1.04)*(.99+.145*sin(PI*sat(age(6)*2.4)));
   const cap=rig.Cap.world;
   // Hover clear of the cap even when the dodge clip turns it upside down.
   const scale=camera.figure,tip=smaller?1.43:.77,up=sat(cap[5]/scale),tilt=tip*up*.68;
   const flip=low?0:1-smooth(.16,.91,up);
   const X=mix(cap[12]+cap[4]*tilt,x,flip),Z=mix(cap[14]+cap[6]*tilt,z,flip);
   const Y=mix(cap[13]+scale*max(smaller?.84:1.05,tip*up+.092),y+scale*(smaller?3.18:2.73),flip)+.054*nudge;
   const m=mat(X,Y,Z,.17*sin(phase*3),.06*sin(phase*4),.197,s,s,s);
   draw(13,m,.26);draw(smaller?25:24,m,.45);
   spark(X,Y+.18,Z-.21,.96,.73,sun,.51*power);
   spark(X,Y+.53*s,Z+.32,.165,.21,ivory,.64*power,.08,1);
   spark(X,Y+.051,Z+.515,.151,.144,smaller?ice:scarlet,.58*power);
   for(const side of [-1,1]){
    const px=x+side*(.88+.055*cos(phase*2.6));
    draw(18,mat(px,y+.04,z-.24,.04,0,0,side*.84,low?.54:.85+.12*nudge,1),.69,(low?.32:.86)*power);
    spark(px,y+.075,z-.14,.44,.092,sun,.69*power);
    for(let i=0;i<(low?3:16);i++){
     const u=(phase*.41+i*.382+side*.22+1)%1,h=y+.06+u*2.41;
     const X=px+side*(.32*sin(7*u+phase*.84)+.16*sin(i*4.44+phase*.66)),Z=z+.41*cos(i*5.33+phase);
     const w=i%5===0?.16:.052;
     spark(X,h,Z,w,w*1.22,ivory,sin(u*PI)*power*(.86+.14*sin(phase*11+i)),.24*sin(phase*2+i),i%5===0?1:0)
    }
   }
  }
  if(ember||ox||stone){
   for(const side of [1,-1]){
    const m=(side>0?rig.GloveL:rig.GloveR).world,X=m[12],Y=m[13],Z=m[14];
    const d=X<x?-1:1;
    if(ox){
     // Mirror around the arm axis. Maintain a real elbow-to-fist socket.
     draw(19,mul(m,mat(0,0,0,0,0,0,side,1,1)),.17);
     if(atk&&!low){
      const forward=(sin(atk.dir)<0?-1:1)*(atk.id==='hook'?-1:1);
      const strike=atk.age-atk.m[0],u=sat((strike+.067)/.237);
      if(side===forward&&u>0&&u<1){
       const amp=sin(PI*Math.sqrt(u)),s=(.59+u*.69),dx=sin(atk.dir),dz=cos(atk.dir);
       const px=X+dx*(.236+u*.361),pz=Z+dz*(.236+u*.361);
       draw(9,mat(px,Y,pz,atan2(-dz,dx),0,.13,s,s,s),.67,amp);
       spark(px,Y,pz,.65,.44,sun,.86*amp);
       for(let j=0;j<12;j++){
        const a=(j-5.5)*.192,r=u*(.5+.091*(j%5));
        spark(px+dx*r*cos(a),Y+r*sin(a),pz+dz*r*cos(a),.19,.029,ivory,.86*amp,dx*a)
       }
      }
     }
    }
    if(stone){
     const s=ox?.96:1;
     draw(26,mul(m,mat(0,-.043,ox?-.435:-.325,0,0,PI/2,s,ox?.8:1,s)),.09);
     if(f.braceHit)spark(X,Y,Z,.47,.47,sun,sat(f.braceHit/.18))
    }else if(ember&&!ox){
     draw(28,mul(m,mat(0,-.033,-.212,0,0,PI/2)),.17)
    }
    if(!ember)continue;
    const size=(ox?1.28:1)*(.958+.067*cos(phase*13+side));
    const a=fade(0),scale=low?.65:1;
    draw(7,mat(X,Y,Z-.049,.17*sin(phase*7),-.128*d,.09,d*size,size*scale,size),.45,.96*a);
    spark(X+.13*d,Y+.18,Z+.11,.65*size,.86*size,scarlet,.77*a);
    spark(X+.19*d,Y-.18,Z+.19,.44*size,.23*size,sun,.66*a);
    if(!low)for(let j=0;j<12;j++){
     const u=(phase*(.92+.133*(j%5))+j*.317+side*.45+1)%1;
     const q=u*4.6+j*2.5+phase;
     const sx=X+d*size*(.265+.105*sin(q)+u*.25),sy=Y+size*(u*1.03-.19),sz=Z+.255*cos(q);
     if(j%4===0)put(29,sx,sy,sz,.64*sin(PI*u)*a,phase*6,.52*sin(q),phase*8,.4);
     spark(sx,sy,sz,.052,.089,j%3?sun:scarlet,sin(PI*u)*a*1.15,.31*d)
    }
   }
  }
  if(b[1]){
   const a=atan2(f.mx||0,f.mz||0),speed=f.speed,dx=sin(a),dz=cos(a),dash=f.dash>0;
   const length=(dash?1.57:1.26)*speed,power=fade(1)*(low?.49:1);
   if(speed>.075){
    draw(8,mat(x-dx*.23*speed,y+.073,z-dz*.23*speed+.21,a,0,0,1.11,1.098,length),.16,power*speed);
    if(!low){
     for(let j=0;j<4;j++){
      const u=(phase*1.46+j*.25)%1,r=length*(.81+1.28*u);
      const side=.29*cos(j*2.6),h=y+.19+.106*j+.42*u+.092*sin(t*6.3+j);
      const s=.85*sin(PI*u)**.65*power;
      draw(21,mat(x-dx*r+dz*side,h,z-dz*r-dx*side+.17,a+PI/2,.37+.14*sin(t*7+j),.31,s,s,s),.08,.96)
     }
     for(let j=0;j<16;j++){
      const u=(t*1.68+j*.37)%1,r=length*(.49+1.57*u),side=.31*sin(j*9.7);
      spark(x-dx*r+dz*side,y+.115+u*.58+.134*sin(j*6.6+t),z-dz*r-dx*side+.2,.228,.038,j%4?lime:sun,power*sin(PI*u),atan2(-dz*.48-.16,dx))
     }
    }
   }
   for(const side of [-1,1]){
    const foot=(side>0?rig.FootL:rig.FootR).world;
    spark(foot[12],foot[13]-.136,foot[14]+.113,.41,.26,lime,.57*power);
    if(speed<.22)put(21,foot[12]-.249*side,foot[13]-.061,foot[14]+.188,.49*power,0,-.42*side,.51,.12)
   }
  }
  const heal=age(3),charge=age(4);
  if(heal>=0&&heal<1.46){
   const t=sat(heal/1.46),rise=smooth(0,.24,t),pow=rise*(1-smooth(.59,1,t));
   const size=.59+.382*rise+.138*t;
   put(31,x,y+.048,z,size,phase*1.6,0,0,.59,.92*pow);
   spark(x,y+.085,z,.98,.44,lime,pow*.83);
   for(const side of [-1,1]){
    const X=x+.657*side;
    draw(20,mat(X,y+.033,z+.013,side*.17,-side*(.062+.246*rise),.05,side*pow,.11+.945*pow,.85),.25,.9*pow);
    spark(X+side*.177,y+.4,z,.45,.94,lime,.62*pow)
   }
   for(let j=0;j<3;j++){
    const u=sat((t-.057*j)/.86),s=sin(PI*u)**.54;
    const X=x+(j-1)*1.263+.078*cos(6*u+j),Y=y+.95+u*(j===1?3.48:2.51);
    const Z=z+(j===1?1.185:.57+.16*sin(j*3.6));
    put(10,X,Y,Z,s*(j===1?1.41:1.19),.14*sin(phase*4+j),.091*sin(j+5*u),-.39,.16);
    spark(X,Y,Z-.12,.489,.482,lime,.84*s);
    spark(X-.047,Y+.125,Z+.12,.096,.104,ivory,s,.16,1)
   }
   if(!low)for(let j=0;j<16;j++){
    const u=sat((t-.021*j)*1.42),a=j*2.41+u*1.72,r=1.18+.14*cos(6*u+j);
    const X=x+r*cos(a),Y=y+.145+u*(2.19+.075*(j%6)),Z=z+.75*sin(a);
    const scale=sin(PI*u);
    if(j%3===0)put(22,X,Y,Z,.94*scale,0,-.35*cos(a),0,.28,.8);
    spark(X,Y,Z,.093,.128,ice,.96*scale,.32*cos(a),j%3===0?0:1)
   }
  }
  if(charge>=0&&charge<1.32){
   const target=rig.Torso.world,tx=target[12]+.1*sin(f.dir),ty=target[13]+.114,tz=target[14]+.675;
   const burst=smooth(.15,.65,charge)*(1-smooth(.87,1.29,charge));
   for(let j=0;j<(low?4:8);j++){
    const u=sat((charge-.053*j)/.792);
    if(u<=0||u>=1)continue;
    const sign=j%2?1:-1,r=1-u*u;
    const sx=sign*(1.36+.23*sin(j*7.86)),sy=.16+.456*(j>>1);
    const X=tx+sx*r,Y=ty+sy*r-.169*sin(u*T),Z=tz+.12*r*sin(j*3.7);
    const w=sin(PI*u)**.43;
    const angle=atan2(-sy*r+.169*sin(u*T),-sx*r);
    const l=.24+.783*u;
    if(!low)draw(23,mat(X-l*cos(angle),Y-l*sin(angle),Z,0,angle,0,l,-sign*.83,1),.55,w);
    put(11,X,Y,Z,1.09*w,-.23,angle+PI/2,.167,.39);
    spark(X,Y,Z,.255,.248,sun,.95*w);
    if(!low)spark(X-sign*.1,Y+.072,Z+.049,.108,.112,ivory,.86*w,.33,1)
   }
   spark(tx,ty,tz,.96,.69,sun,.78*burst);
   spark(tx,ty,tz+.067,.68,.78,ivory,.86*burst,.036,1);
   if(!low)for(let j=0;j<16;j++){
    const a=j*2.39996,r=(.25+.74*((j*.63+charge*1.39)%1));
    spark(tx+r*cos(a),ty+r*sin(a)*.64,tz+.07,.223,.031,sun,burst,a)
   }
  }
 }
 const paint=()=>{
  paint.sprites=0;
  if(cut||duel.winner!==null||!(duel.food.length||duel.p.some(f=>f.eat||duel.time-f.buffAt[3]<1.46||duel.time-f.buffAt[4]<1.32||f.buff.some(Boolean))))return;
  const v=camera,t=duel.time;
  gl.useProgram(p);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform4f(cam,v.x,v.z,v.y,v.zoom);gl.uniform4f(view,v.s,v.c,v.dist,C);
  gl.uniform2f(shift,v.sx/C,-v.sy/360);
  clearDepth=true;visibility=1;clock=reduced?0:t;prev=-1;for(const s of slots)gl.enableVertexAttribArray(s);
  for(const d of duel.food){
   const u=d.age-d.air,[x,y,z]=dishPoint(d),fade=sat((6-u)*3.7);
    const grow=d.toss?1:mix(.26,1,smooth(0,popTime+.084,d.age));
    const scale=fade*(d.k===6?.628:.544)*grow;
   put(15,d.x,.022,d.z,.81+.046*sin(7*t),t*2,0,0,.19,fade*(u<0?.6:1));
   const flight=d.toss?d.age/d.air:(d.age-popTime)/(d.air-popTime);
    meal(d.k,x,y,z,scale,t,u<0?(clamp(flight,0,1)-1)*(d.toss?1:.046):0);
   if(d.k===6&&(d.toss||d.age>=popTime))for(let j=0;j<4;j++){
    const a=j*1.57+t*2.6;
    put(14,x+.56*cos(a),y+.39*sin(a+1),z+.38*sin(a),fade*(.65+.34*cos(a*3)),0,a,0,.71)
   }
  }
  for(const f of duel.p)boost(f,t);
  for(const s of slots)gl.disableVertexAttribArray(s);
  if(!clearDepth)gl.depthMask(true);
  paint.sprites=particles.flush(v);
  gl.disable(gl.BLEND)
 }
 return paint
}
// Blender's material, signed sweep coordinates and rounded tiles are shared
// between the two fighters. Cache CPU data separately for context restoration.
let chargeBytes;
const ringHistory=new WeakMap();
function ringState(f,t){
 const key=net?.play?net.play.game.p[f.i]:f.ringOwner||f;
 let s=ringHistory.get(key);
 if(!s){
  s={target:f.chi,from:f.chi,units:f.chi,at:t-1,span:0,cast:-10};
  ringHistory.set(key,s)
 }
 const gap=f.chi-s.target;
 if(gap){
  s.from=gap<0?f.chi:s.units;
  s.at=t;s.span=.045+min(1,abs(gap)/30)*.125;s.target=f.chi
 }
 const progress=reduced||!s.span?1:sat((t-s.at)/s.span);
 // The halo can bloom after reaching 100. The last tile and the button
 // must agree on the exact tick when the ultimate becomes available.
 s.units=f.chi>=100?100:mix(s.from,s.target,1-(1-progress)**3);
 s.dir=f.atk?f.atk.dir:visualHeading(f,f.dir);
 s.age=t-s.cast;
 s.ready=f.chi>=100;
 s.flash=reduced?0:1-smooth(0,.34,s.age);
 s.pulse=reduced?0:.5+.5*cos(t*4.6);
 return s
}
function ringRenderer(){
 if(!chargeBytes)chargeBytes=assetBytes('ChargeRing.bin');
 const raw=chargeBytes,dv=new DataView(raw);
 if(dv.getUint32(0)!==0x43484933)throw Error('ChargeRing format');
 const stops=new Float32Array(raw,4,28);
 const pieces=[];let pos=4+stops.byteLength;
 for(let j=0;j<3;j++){
  const n=dv.getUint16(pos,true),count=dv.getUint16(pos+2,true);pos+=4;
  const vertices=buffer(new Uint8Array(raw,pos,n*16));pos+=n*16;
  const indices=buffer(new Uint16Array(raw,pos,count),gl.ELEMENT_ARRAY_BUFFER);pos+=count*2;
  pieces.push({vertices,indices,count})
 }
 if(pos!==raw.byteLength)throw Error('ChargeRing length');
 const p=program(`
 attribute vec3 local,normal;
 attribute float bevel;
 attribute vec2 field;
 uniform vec4 cam,view,base,level,anim;
 uniform vec2 shift;
 varying vec3 N,ray;
 varying vec4 data;
 vec2 spin(vec2 a){return vec2(a.x*base.w+a.y*base.z,a.y*base.w-a.x*base.z);}
 void main(){
  vec3 q=local/16384.;
  float part=anim.x;
  float arc=field.x/512.;
  float shine=bevel;
  if(part==2.){
   float age=fract(anim.z*.72+field.y*.618);
   q.y+=age*(.19+.11*cos(field.y*13.));
   q.x+=.023*sin(arc+age*5.);
   shine*=sin(age*3.14159);
  }
  q.xz=spin(q.xz)*anim.y+base.xy;
  N=vec3(spin(normal.xz),normal.y).xzy;
  vec3 d=q-cam.xzy;
  float depth=1.-(view.x*d.y+view.y*d.z)/view.z;
  gl_Position=vec4(d.x*cam.w/view.w,(view.y*d.y-view.x*d.z)*cam.w/360.,-(view.x*d.y+view.y*d.z)*.092*min(1.,18./view.z),depth);
  gl_Position.xy+=shift*depth;
  ray=vec3(-d.x,view.z*view.x-d.y,view.z*view.y-d.z);
  data=vec4(arc,shine,abs(field.y),q.y);
 }`,`
 uniform vec4 ramp[7];
 vec3 enamel(float t){
  vec3 c=ramp[0].yzw;
  for(int i=1;i<7;i++)c=mix(c,ramp[i].yzw,smoothstep(ramp[i-1].x,ramp[i].x,t));
  return mix(12.92*c,1.055*pow(max(c,vec3(.0)),vec3(1./2.4))-.055,step(vec3(.0031308),c));
 }
 uniform vec4 level,anim;
 varying vec4 data;
 varying vec3 N,ray;
 void main(){
  float part=anim.x;
  if(part==2.){
   gl_FragColor=vec4(vec3(1.,.62,.055)+vec3(.21,.43,.55)*data.y,data.y*(.9+.28*level.z));
   return;
  }
  // The first and final tiles each straddle a mirror plane. Progress is
  // continuous across both halves, including fractional amounts of chi.
  float angle=10.-abs(10.-abs(data.x));
  float charged=level.x>=10.?1.:level.x<=0.?0.:1.-smoothstep(level.x-.047,level.x+.047,angle);
  float ahead=1.-smoothstep(.06,1.14,angle);
  float ready=level.y,pulse=level.z;
  float span=1.65+.835*level.x;
  float rad=part==0.?mix(data.z,angle,.45):angle;
  vec3 warm=enamel(clamp(rad/span,.002,.998));
  if(part==1.){
   float w=data.y*data.y;
   float power=charged*(.33+.24*ahead+.22*ready+.12*ready*pulse);
   gl_FragColor=vec4(mix(vec3(.235,.025,.012),warm,power),(.43+.33*power)*w);
   return;
  }
  if(part==3.){
   gl_FragColor=vec4(1.,.71+.25*data.y,.18+.53*data.y,level.w*data.y*.87);
   return;
  }
  vec3 n=normalize(N),v=normalize(ray);
  vec3 L=normalize(vec3(-.42,.84,.69));
  float lambert=clamp(dot(n,L),0.,1.);
  float gloss=pow(max(0.,dot(n,normalize(v+L))),32.);
  float lip=data.y;
  float top=smoothstep(.038,.066,data.w);
  float edge=pow(1.-clamp(abs(dot(v,n)),0.,1.),3.);
  float glint=pow(max(0.,dot(n,normalize(vec3(.45,.76,-.41)))),10.);
  // Dark enamel still carries a narrow pale reflection at the facing,
  // separate from the luminous body of a charged segment.
  vec3 ruby=vec3(.65,.043,.086)*(.45+.45*top+.28*lambert);
  ruby+=vec3(.34,.045,.057)*lip*(.25+.63*lambert);
  float guide=1.-smoothstep(.18,.82,angle);
  ruby+=vec3(.65,.16,.08)*(1.-smoothstep(.2,3.8,angle))*(.14*top+.26*lip);
  ruby+=vec3(1.,.63,.52)*guide*(.53*top+.53*lip);
  ruby+=vec3(1.,.86,.62)*ahead*lip*lip*(.66+.17*pulse);
  vec3 gold=warm*(.71+.22*top+.12*lambert);
  gold*=1.-.085*smoothstep(.4,9.9,angle);
  gold+=vec3(1.,.81,.37)*(.13+.21*lip)*lip;
  gold+=vec3(1.,.93,.57)*(.044+.06*pulse)*ready*(1.-.46*smoothstep(1.,8.,angle));
  gold+=vec3(.10,.12,.25)*ahead*top;
  vec3 col=mix(ruby,gold,charged);
  col+=vec3(1.,.87,.67)*(.33*gloss+.19*glint+.07*edge)*(.39+.61*lip);
  float groove=(1.-smoothstep(.002,.0065,abs(data.w-.061)))*(1.-smoothstep(.03,.32,lip));
  col=mix(col,vec3(.13,.036,.054),max(.85*(1.-top)*smoothstep(.026,.146,edge),.53*groove));
  col+=vec3(.94,.71,.14)*level.w*.42;
  gl_FragColor=vec4(col,1.);
 }`);
 const attr=['local','normal','bevel','field'].map(s=>gl.getAttribLocation(p,s));
 const uni=name=>gl.getUniformLocation(p,name);
 const cam=uni('cam'),view=uni('view'),shift=uni('shift'),base=uni('base'),anim=uni('anim'),level=uni('level');
 const ramp=uni('ramp[0]');
 gl.useProgram(p);gl.uniform4fv(ramp,stops);
 function batch(part,scale,t){
  const m=pieces[part===3?1:part];
  gl.bindBuffer(gl.ARRAY_BUFFER,m.vertices);
  gl.vertexAttribPointer(attr[0],3,gl.SHORT,false,16,0);
  gl.vertexAttribPointer(attr[1],3,gl.BYTE,true,16,6);
  gl.vertexAttribPointer(attr[2],1,gl.UNSIGNED_BYTE,true,16,9);
  gl.vertexAttribPointer(attr[3],2,gl.SHORT,false,16,10);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.indices);
  gl.uniform4f(anim,part,scale,t,0);
  gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0)
 }
 return (a,b,v)=>{
  if(duel.winner!==null||cut||!['play','intro','showcase','pause'].includes(mode))return;
  const t=duel.time;
  // Tuck the local rim under its owner in close quarters.
  const size=clamp((hypot(a.x-b.x,a.z-b.z)-.024)/2.054,.77,1)*(v.figure||1);
  gl.useProgram(p);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform4f(cam,v.x,v.z,v.y,v.zoom);gl.uniform4f(view,v.s,v.c,v.dist,C);
  gl.uniform2f(shift,v.sx/C,-v.sy/360);
  for(const slot of attr)gl.enableVertexAttribArray(slot);
  {
   const f=own(),s=ringState(f,t);
   gl.uniform4f(base,f.x,f.z,sin(s.dir),cos(s.dir));
   gl.uniform4f(level,s.units*.1,s.ready?1:0,s.pulse,s.flash);
   gl.depthMask(false);
   batch(1,size,t);
   if(s.flash>0)batch(3,size*(1+smooth(0,.34,s.age)*.73),t);
   gl.depthMask(true);batch(0,size,t);
   if(s.ready&&!reduced){
    gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
    batch(2,size,t);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
   }
  }
  gl.depthMask(true);gl.disable(gl.BLEND);
  for(const slot of attr)gl.disableVertexAttribArray(slot);
  gl.useProgram(meshP)
 }
}

buildGraphics();
const apparitions=[];
const sparks=[],wakes=[];
// Use the very same GLB socket that was submitted for this frame. Sampling
// the move clock holds the stroke through hit-stop, even on a missed frame.
function addWake(socket,a,skin,upper,hook,opacity,duration){
 const hit=a.m[0],delta=a.age-hit;
 if(skin===2){
  const strength=1-sat(abs(delta)/(delta<0?min(.14,hit*.54):duration));
  const scale=(a.id==='jab'?.42:.62)*(.7+.3*strength);
  wakes.push({skin:6,flip:1,model:mat(socket[12],socket[13],socket[14],a.dir,a.age*19,upper?-.52:0,scale,scale,scale),
   alpha:strength*opacity*.85,echo:1,clock:a.age});
  return
 }
 const time=clamp(8+8*delta/(delta<0?min(.14,hit*.54):duration),0,15.999);
 const i=Math.floor(time),at=i*4;
 const key=k=>mix(wakeKeys[at+k],wakeKeys[at+4+k],time-i);
 const jab=a.id==='jab',alpha=opacity*key(3)*(jab?.78:.94);
 if(alpha<.02)return;
 const dir=a.dir-PI*.5,flip=cos(dir)<0?-1:1;
 const length=jab?.56:upper?1.09:hook?.86:a.id==='crush'?.73:1;
 const yaw=dir+(hook?.36*flip:0),angle=key(2)+(upper?.69:hook?-.14:.044);
 // Bring the thin bevels forward on the viewing ray so the brim of
 // the attacker's cap cannot hide the entire path of the far hand.
 const v=camera,bias=(skin?.82:1.32)/v.dist;
 const model=mat(mix(socket[12],v.x,bias),mix(socket[13],v.y+v.s*v.dist,bias),
  mix(socket[14],v.z+v.c*v.dist,bias),yaw,angle,0,key(0)*length,key(1)*(jab?.79:1),flip);
 wakes.push({skin:4+skin,flip,model,alpha,echo:1,clock:a.age})
}
function contacts(){
 sparks.length=0;
 if(cut)return;
 for(const wake of wakes)sparks.push(wake);
 for(const e of fx){
  const shield=e.type==='block'||e.type==='perfect',age=now-e.born;
  if(e.type==='perfect'&&e.dodge&&duel.dodgeChoice)continue;
  if(e.type==='impact'&&(e.skin===2||e.dodgeCounter||e.id==='execute'))continue;
  if(!shield&&e.type!=='impact'||e.type==='block'&&e.parry)continue;
  const t=age/(e.superHit||e.broken?.32:e.big||shield?.26:.19);
  if(t>=1)continue;
  const frame=t*10.99,s=curve(330,2,frame,0)*(shield?.78:e.superHit?1.16:e.big?.98:.69);
  const turn=curve(330,2,frame,1)*(e.rx<0?-1:1)+.45*(e.combo||0);
  const size=s*(reduced?.67:1.06),alpha=(1-smooth(.175,1,t))*(reduced?.48:.9);
  const model=mul(mat(e.x,e.y||1.26,e.z,0,0,-Math.asin(camera.s)),mat(0,0,.53,.14*(e.rx||0),turn,0,size,size,size));
  sparks.push({skin:shield?3:2,flip:1,clock:age,model,alpha,echo:1})
 }
 drawPhantoms(camera,sparks)
}
function spirit(skin,flip,clock,x,y,z,yaw,roll,pitch,size,alpha,echo=0){
 if(alpha<.015||size<.015)return;
 const model=mat(x,y,z,yaw,roll,pitch,size*flip,size,size);
 apparitions.push({skin,flip,clock,model,alpha,echo})
}
function jadeWhirl(x,y,z,axis,time,size,alpha){
 if(alpha<.015||size<.015)return;
 const angle=reduced?0:time*15;
 const model=mat(x,y,z,axis,angle,-.075,size,size,size);
 apparitions.push({skin:6,flip:1,clock:time,model,alpha,echo:0})
}
function showArts(){
 apparitions.length=0;
 if(cut){
  if(!cut.special)return;
  const {s,skin,frame:f}=cut;
  const time=cut.t;
  const main=f.glove;
  const end=1-smooth(.99,1.44,f.t);
  if(skin===2){
   jadeWhirl(...main,s*PI/2,time,.68-.29*smooth(.39,.88,f.t),.79*end);
   drawPhantoms(camera,apparitions);
   return
  }
  const size=(skin===1?.84:.97)*(1-.21*smooth(.38,.87,f.t));
  const yaw=s*(skin===1?1.22:1.48);
  const mx=main[0]-s*(size*(skin===1?.46:.495)-.25);
  const my=main[1]-(skin===1?.21:0);
  const mz=main[2]-(skin===1?.061:0);
  if(!cut.moment){
   // The second limb peels away as the camera tracks the leading strike.
   const volley=smooth(.01,.44,time);
   spirit(skin,-s,time,f.ax+s*(.47+.75*volley),skin===1?.39:.71,.69,yaw,-.26*s,skin===1?-.14:.18,
    skin===1?.9:1.03,1-smooth(.26,.65,time))
  }
  spirit(skin,s,time,mx,my,mz,yaw,.23*s,skin===1?-.055:-.029,size,.98*end);
 }else{
  for(const e of fx){
   if(e.type!=='super')continue;
   const f=duel.p[e.i],a=f.atk,skin=f.skin;
   const age=now-e.born;
   if(age>1.36||!a||a.id!==e.id)continue;
   const axis=a.dir;
   const impact=a.m[0],s=sin(axis)>=0?1:-1;
   const dx=sin(axis),dz=cos(axis),range=a.m[2];
   const clock=a.age+duel.after+(e.contact?min(.085,max(0,now-e.contact)):0);
   const power=smooth(0,.128,age),exit=1-smooth(impact+.16,impact+.49,clock);
   if(skin===2){
    const step=smooth(.12,impact,clock),scatter=smooth(impact,impact+.37,clock);
    const reach=(a.point?clamp((a.point[0]-f.x)*dx+(a.point[2]-f.z)*dz,.8,range-.36):range-.56);
    const d=mix(.23,reach-.23,step)+.26*scatter;
    const forming=smooth(.075,.187,clock);
    jadeWhirl(f.x+dx*d,f.y+.86+.38*step+.14*scatter,f.z+dz*d,axis,age,
      power*(.48+.58*step+.32*scatter),.96*forming*exit*(1-scatter));
    continue
   }
   // Stagger the near and far projection. Echoes sample earlier poses on the same path.
   for(let echo=reduced?0:quality.tier>=2?1:2;echo>=0;echo--)for(let j=0;j<2;j++){
    const sign=(j?-1:1)*s,high=j===0;
    const k=clock-echo*(skin===1?.046:.053);
    const beat=(k-(high?-.038:.032))/impact;
    const extend=smooth(.18,1.03,beat);
    const back=smooth(impact+.055+(high?0:.082),impact+.4,k);
    const shape=sin(PI*extend);
    const vanish=exit*(1-.6*back);
    const size=(skin===1?1.01:1.23)*(.73+.27*extend)*power*(1-.38*back)*(1-echo*.12);
    const reach=mix(.36+(high?.32:0),range-(high?.91:.67),extend)+.21*shape+.27*back;
    const spread=sign*(.93-.53*extend+.12*shape+.16*back)-(high?.33:.18)*s;
    const x=f.x+dx*reach+dz*spread,z=f.z+dz*reach-dx*spread;
    const y=(high?(skin===1?1.36:1.83):(skin===1?.57:.71))+.16*shape+.14*back
     +(skin===1?.33*sin(PI*(extend-.18)):0)+f.y;
    const yaw=axis-sign*.14*(extend-.46);
    const roll=sign*(skin===1?.83-1.11*extend+back*.85:.18+.46*extend);
    const pitch=skin===1?-.46+.50*extend-.12*back:high?.13:-.165;
    spirit(skin,sign,age,x,y,z,yaw,roll,pitch,size,vanish*power*(echo?(.29-.077*echo):.97),echo)
   }
  }
 }
 drawPhantoms(camera,apparitions)
}
function flownOut(f){
 if(duel.reason!=='击倒'||duel.winner!==1-f.i)return false;
 // Online finishes never enter the local cinematic. Let the opponent
 // fall or fly off while the title lands, even with the camera enabled.
 if(!net&&pref.finishCam)return true;
 return duel.after>=AIR_TIME&&arenaKO(f).air
}
const gearLights=[];
function world(){
 gearLights.length=wakes.length=0;
 const [a,b]=resultPlayers||duel.p,v=stageView(),u=v.unit;
 gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
 drawGallery(v);
 gl.useProgram(meshP);
 gl.uniform4f(loc.cam,v.x,v.z,v.y,v.zoom);
 gl.uniform4f(loc.view,v.s,v.c,v.dist,C);gl.uniform1f(loc.tm,now%600);
 gl.uniform2f(loc.shift,v.sx/C,-v.sy/360);
 activeKit=null;dye=null;gl.uniform4f(loc.outfit,0,0,0,0);
 if(cut){drawCut();return}
 gl.uniform2f(loc.origin,0,0);
 const ka=arenaKO(a),kb=arenaKO(b),pa=ka||a,pb=kb||b;
 gl.uniform4f(loc.feet,pa.x*u,pa.z*u,pb.x*u,pb.z*u);
 gl.uniform2f(loc.heat,flownOut(a)||ka&&ka.air?-1:0,flownOut(b)||kb&&kb.air?-1:0);
 gl.uniform2f(loc.alphaPair,1,.30*v.counter);gl.uniform1f(loc.flash,0);gl.uniform1f(loc.stage,1/(u*v.figure));
 pot(stageModel);gl.uniform1f(loc.stage,0);
 drawBoil(v,stageModel);
 if(u!==1){
  gl.uniform4f(loc.cam,camera.x,camera.z,camera.y,camera.zoom);
  gl.uniform4f(loc.view,camera.s,camera.c,camera.dist,C)
 }
 drawCharge(a,b,camera);
 if(mode==='lobby'){
  if(!drum)drum=model('Drum');
  const t=reduced?0:now,scale=.93+(net.page==='queue'?.039*sin(t*8):0);
  gl.uniform4f(loc.cheek,0,0,0,0);
  gl.uniform4f(loc.knuckle,0,0,0,0);
  drum(mat(0,1.53+.057*sin(t*2.8),.34,.24*sin(t*1.75),.04*sin(t*2),-.18,scale,scale,scale))
 }
 const front=pa.z>pb.z?a:b,back=front===b?a:b;
 if(!flownOut(back))renderFighter(back,meshFor(back.skin),1,back===a?ka:kb);
 if(flownOut(front))return;
 const fade=duel.winner!==front.i&&!ka&&!kb&&!flownOut(back)&&mode!=='home'?
  (1-smooth(.48,1.55,abs(a.x-b.x)))*(1-smooth(3.4,5.1,abs(a.z-b.z))):0;
 if(fade){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)}
 renderFighter(front,meshFor(front.skin),1-.59*fade,front===a?ka:kb)
}

let c=ui.ctx;
const ink='#190e17',gold='#ffce7a',cream='#ffe7bb';
const relief=engraving.press({box,line,text,grad});
const redInk='#bf3424',teal='#087d7a',palette=['#ff6034','#18d4c6'];
function read(){try{return JSON.parse(miniMode?platform.getStorageSync('pot2'):localStorage.getItem('pot2'))||{}}catch(_){return {}}}
function loadSettings(raw=read()){
 const settings={skin:0,level:1,audio:true,music:true,reduce:false,slowMo:true,finishCam:true,played:0,wins:0,best:0};
 if(miniMode)settings.hd=raw?.hd!==false;
 // A partially written settings record must not give the CPU a NaN speed.
 if(!raw||typeof raw!=='object')return settings;
 for(const k of ['reduce','audio','music','slowMo','finishCam'])if(typeof raw[k]==='boolean')settings[k]=raw[k];
 if([0,1,2].includes(raw.skin))settings.skin=raw.skin;
 if([0,1,2].includes(raw.level))settings.level=raw.level;
 for(const k of ['played','wins','best'])if(Number.isSafeInteger(raw[k])&&raw[k]>=0)settings[k]=raw[k];
 settings.wins=min(settings.wins,settings.played);
 if(raw.pad&&typeof raw.pad==='object'&&!Array.isArray(raw.pad))settings.pad=raw.pad;
 return settings
}
let syncSave;
function save(){try{const s=JSON.stringify(pref);if(miniMode)platform.setStorageSync('pot2',s);else localStorage.setItem('pot2',s);if(syncSave)syncSave()}catch(_){}}
let reduced=pref.reduce,mode='home',now=0,last=0,kick=0,duel,fx=[],keys={},fingers={},stick=null,buttons=[],timeIn=0;
let pausedAt=0,lastPaint=-Infinity,dirty=true;
let scores=[0,0],round=1,done=false,stats=0,pausedFrom='',hidden=false,context=null,noise=null;
const hero=['牛肝菌','羊肚菌','青头菌'],skill=['赤焰幻影拳','苍岚无影腿','翠旋破风拳'],levels=['新手','进阶','高手'];
const bank=new Bank(miniMode?null:window.pack.sounds);
let mixer=null,bankReady=false,primed=false;
const menuSamples=['lute','bell','pluck'];
const audioWarnings=new Set();
let scoreReported=false,impactReported=false;
function audioWarning(stage,error){
 if(!douyin||audioWarnings.has(stage))return;
 audioWarnings.add(stage);console.warn('[Hotpot] audio '+stage,error.message||error)
}
function warmSound(){
 if(!pref.audio||hidden)return;
 // Prepare one native buffer per frame before the first menu interaction.
 // Some hosts require a gesture to resume, so retry there if creation fails.
 if(wechat&&!primed&&platform.createWebAudioContext){primed=true;audioOn(true)}
 if(wechat&&mixer&&mixer.menuIndex<menuSamples.length){
  try{mixer.prepare(menuSamples[mixer.menuIndex++],1,true)}catch(e){audioWarning('menu',e)}
  return
 }
 if(bankReady)return;
 bankReady=bank.warm(!miniMode||mode==='play'||mode==='cinema'?1:4)
}
function audioOn(preload=false){
 if(!pref.audio)return;
 try{
  if(context&&context.state==='closed'){if(mixer)mixer.stopVoices(false);context=null;mixer=null;noise=null}
  if(!context){
   context=douyin?platform.getAudioContext():miniMode?platform.createWebAudioContext():new (window.AudioContext||window.webkitAudioContext)();
  }
  if(!preload&&(context.state==='suspended'||context.state==='interrupted')&&context.resume){
   const promise=context.resume();if(promise&&promise.catch)promise.catch(()=>{})
  }
  if(!mixer){mixer=new Mixer(context,bank,douyin);mixLevels()}
 }catch(e){audioWarning('init',e);context=null;mixer=null;noise=null}
}
function note(freq,to,duration,volume=.1,type='sine',delay=0,melody=false){
 if(!pref.audio||!context||!mixer||!mixer.enabled||!mixer.reserve(melody))return;
 try{
  const hiss=type==='noise';
  if(hiss&&!noise){
   noise=context.createBuffer(1,context.sampleRate*.45|0,context.sampleRate);
   const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1
  }
  const t=context.currentTime+delay,o=hiss?context.createBufferSource():context.createOscillator();
  const g=context.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.009);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  let filter;
  if(hiss){const f=filter=context.createBiquadFilter();o.buffer=noise;f.type='lowpass';f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(to,t+duration);o.connect(f);f.connect(g)}
  else{o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(to,t+duration);o.connect(g)}
  g.connect(mixer.fx);mixer.schedule(o,[g,filter],melody,t,t+duration+.02,true)
 }catch(_){}
}
// Buffered voices also work on Douyin hosts without oscillator automation.
function uiSound(id){
 if(!mixer?.enabled||!pref.audio)return;
 const back=['back','ui:back','ui:rank','exit','home'].includes(id);
 const big=['ui:search','ui:create','ui:roomResult','ui:rankResult','train','start'].includes(id);
 try{
  const t=mixer.now();
  const accent=big?'bell':'pluck',primary=!id&&(!wechat||mixer.cache['ui:bell'])?'bell':'lute';
  mixer.voice(primary,back?-5:id?5:12,id?.49:.31,t,mixer.fx,wechat);
  if(id&&(!wechat||mixer.cache['ui:'+accent]))
   mixer.voice(accent,back?-12:big?12:9,big?.44:.28,t+(wechat?0:big?.085:.045),mixer.fx,wechat)
 }catch(e){audioWarning('ui',e)}
}
function music(id){
 if(!pref.music)return;
 const tune=id==='win'?[392,523,659,784,1046]:id==='loss'?[440,370,330,220]:id==='power'?[440,554,659,880]:[659,988];
 tune.forEach((n,i)=>{note(n,n,.4,.12,'triangle',i*.093,true);note(n*2,n*2,.12,.043,'sine',i*.093,true)})
}
function sound(name,volume,pitch=0){
 if(pref.audio&&mixer)try{
  mixer.hit(name,volume,pitch);
  if(douyin&&mixer.enabled&&!impactReported&&['jab','heavy','hook','upper','crack','drive','reply','finish'].includes(name)){
   impactReported=true;console.log('[Hotpot] impact='+name)
  }
 }catch(e){audioWarning('hit '+name,e)}
}
// One looping player across menu pages. Browsers may require the first tap.
let lobbyTrack=null,lobbyPlaying=false;
function lobbyMusic(){
 const enabled=pref.audio&&pref.music&&!hidden&&!graphicsLost&&['home','settings','lobby'].includes(mode);
 if(enabled===lobbyPlaying)return;
 try{
  if(!enabled){lobbyPlaying=false;lobbyTrack.pause();return}
  if(!lobbyTrack){
   if(miniMode&&!platform.createInnerAudioContext||!miniMode&&typeof Audio==='undefined')return;
   lobbyTrack=miniMode?platform.createInnerAudioContext():new Audio();
   lobbyTrack.loop=true;lobbyTrack.volume=.39;
   lobbyTrack.onError?.(e=>{lobbyPlaying=false;audioWarning('lobby',e)});
   lobbyTrack.src=miniMode?'Cangshan.mp3':'data:audio/mpeg;base64,'+window.pack['Cangshan.mp3']
  }
  lobbyPlaying=true;
  const play=lobbyTrack.play();
  if(play?.catch)play.catch(()=>{lobbyPlaying=false})
 }catch(e){lobbyPlaying=false;audioWarning('lobby',e)}
}
function mixLevels(){
 lobbyMusic();
 if(mixer)try{
  const on=pref.audio&&!hidden&&!graphicsLost&&mode!=='pause';
  mixer.levels(on,on&&pref.music&&(mode==='play'||mode==='result'))
 }catch(e){audioWarning('levels',e)}
}
function groove(){
 if(!mixer)return;
 mixLevels();
 const pressure=duel.duration-duel.time<=10||scores[0]===1&&scores[1]===1;
 try{
  mixer.tick(min(duel.p[0].hp,duel.p[1].hp)<27,duel.training?1:pressure?2:0);
  if(douyin&&!scoreReported&&mixer.playing&&mixer.step>=8){
   scoreReported=true;console.log('[Hotpot] score step='+mixer.step+' gain='+mixer.music.gain.value)
  }
 }catch(e){audioWarning('score',e)}
}
// Finish camera. The match has already been decided. These poses and this
// clock belong only to the cutaway: they never feed back into the simulation.
const CONTACT=.945, PRESS=.54, CUT_END=2.95+PRESS+.42, DETAIL_END=.87;
const TAKEOFF=1.57, FLIGHT=.59;
let cut=null;
function lockedFinish(){return cut&&!cut.demo&&!cut.replay&&!cut.moment}
function syncFocus(){
 duel.focusEnabled=pref.slowMo&&!reduced;
 if(!duel.focusEnabled){
  duel.slow=0;
  if(cut&&cut.moment&&!cut.demo){cut=null;first=true;fx=[];duel.normalAt=duel.fxTime+3.2}
 }
}
const smooth=(a,b,t)=>{const x=sat((t-a)/(b-a));return x*x*(3-2*x)};
function openCut(replay=false,shot=duel.finishShot,moment='',demo=0){
 if(!shot)return;
 const dx=shot.bx-shot.ax,dz=shot.bz-shot.az,dist=hypot(dx,dz);
 const s=hudRight(shot.attacker)?-1:1;
 const yaw=atan2(dz*s,dx*s);
 cut={...shot,s,yaw,t:0,replay,out:shot.reason==='落锅',moment,demo,
  length:moment?(demo?1.38:DETAIL_END):CUT_END,
  aHP:demo?78:duel.p[shot.attacker].hp,aSide:duel.p[shot.attacker].sore,
  bSide:demo?s:duel.p[1-shot.attacker].sore||s,
  range:clamp(dist,1.98,2.28),side:shot.skin===2?'#46ff91':shot.skin?'#29eff6':'#ffa62c',
  upper:shot.move==='upper'||shot.move==='fin',
  special:shot.move==='gale'||shot.move==='flare'||shot.move==='cyclone'};
 fx=[];kick=0;
 if(!moment||demo)change('cinema');
 note(243,62,.48,.12,'triangle');note(4200,130,.37,.09,'noise');
}
function demoCut(page){
 const hp=[0,79,51,29,12][page],skin=pref.skin;
 openCut(false,{attacker:0,move:'heavy',ax:-1.05,az:0,bx:1.05,bz:0,ex:1.05,ez:0,
  before:hp,after:max(0,hp-17),skin,other:skin===0?1:0,reason:page===4?'击倒':''},
  ['','bruise','tooth','nose',''][page],page)
}
function closeCut(auto=false){
 if(!cut)return;
 // Only a preview or an explicit replay may be dismissed by the player.
 if(!cut.demo&&!cut.replay&&cut.t<cut.length)return;
 const {replay,demo,moment}=cut;cut=null;first=true;
 if(demo){if(auto&&demo<4)demoCut(demo+1);else home();return}
 if(moment){
  fx=[];
  // The simulation clock advances at 16% during an insert. Restart the gate on exit.
  duel.normalAt=max(duel.normalAt,duel.fxTime+3.2);

  return
 }
 duel.after=2;duel.splash=duel.reason==='落锅';duel.freeze=0;
 if(!replay)music(duel.winner===0?'win':'loss');
 first=true;change('result')
}
function stepCut(dt){
 const t=cut.t;cut.t+=dt;
 const crosses=n=>t<n&&cut.t>=n;
 if(cut.moment){
  if(crosses(cut.length*.245)){
   sound('heavy',.76,-3);
   if(cut.moment==='tooth'){note(1318,1860,.34,.12,'sine',.07);note(1976,2400,.22,.06,'sine',.14)}
   if(cut.moment==='nose')note(615,87,.32,.17,'triangle',.05)
  }
  if(cut.t>=cut.length)closeCut(true);
  return
 }
 if(crosses(.59)){note(230,41,.6,.17);note(240,4500,.38,.14,'noise')}
 if(crosses(CONTACT)){
  sound('finish',1.12,-2);note(970,300,.45,.065,'sine',.02);
 }
 if(crosses(CONTACT+.17)){
  note(103,56,.56,.16,'triangle');note(640,115,.4,.075,'noise')
 }
 if(crosses(CONTACT+PRESS)){
  note(207,48,.36,.34,'triangle');note(4600,260,.23,.25,'noise')
 }
 if(crosses(1.55+PRESS)){
  note(3700,176,.37,.1,'noise');
  if(!cut.out){
   note(188,51,.29,.23,'triangle');note(920,2980,.28,.064,'sine');
   note(6400,220,.55,.23,'noise',.075)
  }
 }
 if(crosses(2.17+PRESS)){
  note(177,43,.42,.28,'triangle');
  if(cut.out){note(4800,127,.44,.26,'noise');for(let j=0;j<7;j++)note(147+52*j,509+70*j,.15,.069,'sine',j*.046)}
 }
 if(cut.t>=cut.length)closeCut(true)
}
// Rig dimensions are measured from the exported joint origins. Rotate the
// arm in shoulder space and undo its stretch at the glove to keep seams round.
function targetArm(pose,root,side,skin,target,roll){
 const suffix=side===1?'L':'R';
 const joint=mul(mul(root,mat(0,.56)),pose.Torso);
 const shoulder=mul(joint,mat(side*.524*(skin?.805:1),skin?.252:.38,.069));
 // The two non-uniform scales are separated by a rotation. A transpose
 // would only invert a rigid basis and misses the glove when leaning.
 const u=target[0]-shoulder[12],v=target[1]-shoulder[13],w=target[2]-shoulder[14];
 const [a,b,c,,d,e,f,,g,h,i]=joint;
 const xx=e*i-f*h,xy=f*g-d*i,xz=d*h-e*g;
 const inv=1/(a*xx+b*xy+c*xz);
 const dx=(u*xx+v*xy+w*xz)*inv;
 const dy=(u*(h*c-i*b)+v*(i*a-g*c)+w*(g*b-h*a))*inv;
 const dz=(u*(b*f-c*e)+v*(c*d-a*f)+w*(a*e-b*d))*inv;
 const x=side*((skin?.67:.754)-.524*(skin?.805:1));
 const y=(side>0?1.045:1.005)-(skin?.812:.94),z=side>0?.618:.543;
 const r=max(.45,hypot(dx,dy,dz)),stretch=clamp(sqrt(max(.06,r*r-x*x-y*y))/z,.56,2.68);
 const pitch=atan2(y,z*stretch)-Math.asin(clamp(dy/hypot(y,z*stretch),-.999,.999));
 const yaw=atan2(dx,dz)-atan2(x,z*stretch*cos(pitch)+y*sin(pitch));
 pose['Arm'+suffix]=mat(0,0,0,yaw,0,pitch,1,1,stretch);
 const scale=1.145;
 pose['Glove'+suffix]=mat(0,0,0,0,roll,0,scale,scale,scale/stretch);
 const actual=mul(mul(shoulder,pose['Arm'+suffix]),mat(x,y,z));
 return [actual[12],actual[13],actual[14]]
}
// Express a fixed imprint in the moving torso's frame. The contact pose is
// the reference, so withdrawing the glove never undoes the deformation.
function imprint(root,torso,s,radius,y,strength){
 const base=mat(0,0,0,-s*(.316-.034*strength),-s*.05*strength);
 const frame=mul(mul(root,mat(0,.56)),torso);
 const axes=new Float32Array(9);
 for(let j=0;j<12;j+=4){
  const inv=1/hypot(frame[j],frame[j+1],frame[j+2]);
  for(let k=0;k<3;k++)for(let i=0;i<3;i++)axes[i*3+k]+=frame[j+k]*inv*base[j+i]
 }
 const dx=s*(-radius+.047*strength)-base[4]*.56,dy=y-base[5]*.56,dz=.195-base[6]*.56;
 const cheek=[0,1,2].map(k=>frame[12+k]+axes[k]*dx+axes[k+3]*dy+axes[k+6]*dz);
 cheek.push(s*strength);
 return {axes,cheek}
}
function directCut(){
 const q=cut,{s,upper,special,out,moment}=q,v=camera;
 const celebration=moment?-1:q.t-WIN_CUT;
 const phase=q.t/q.length,detail=!!moment;
 // Hold the body at contact while the glove, face and camera keep moving.
 // Mid-round inserts still use their own, shorter clock.
 const elapsed=q.t-CONTACT;
 const t=detail?CONTACT+(phase-.245)*.56:elapsed<0?q.t:CONTACT+max(0,elapsed-PRESS);
 const beat=detail?t-CONTACT:elapsed;
 const pressure=detail?0:smooth(0,.245,beat);
 const followThrough=pressure*(1-smooth(PRESS-.031,PRESS+.175,beat));
 const pushIn=detail?0:smooth(-.26,.22,beat)*(1-smooth(PRESS+.11,PRESS+.363,beat));
 const push=1-(1-sat(t/.34))**3,pan=smooth(.32,1.035,t);
 const ko=!detail&&!out;
 const snap=smooth(.98,1.31,t),wide=ko?smooth(1.26,1.61,t):smooth(1.43,2.04,t);
 // Keep lateral velocity through the edge of the viewport on a KO.
 const fly=ko?sat((t-TAKEOFF)/FLIGHT):0;
 const launch=ko?fly*(.86+.14*fly):smooth(1.55,2.28,t);
 const frameWinner=ko?smooth(1.95,2.48,t):0;
 const wind=smooth(.02,.43,t),strike=smooth(.43,CONTACT+.034,t),retract=smooth(1.15,1.85,t);
 const recoil=smooth(CONTACT,1.27,t);
 const gap=q.range,track=gap*.5;
 const hook=q.move==='hook'||q.move==='cyclone';
 // A low three-quarter view, first on the attacking face, then on the glove.
 // All coordinates below use an orthonormal basis along the line of attack.
 const roll=s*(.04*cos(4*t)+.19*recoil+.21*followThrough);
 let ax=-track-.11*wind+.23*strike-.16*retract+.083*followThrough,bx=track+.15*recoil+.048*pressure;
 const ay=.056*wind+.032*(upper?strike:0),by=.062*recoil+.18*snap;
 const wideZoom=clamp(C/(track+2.58),117,176);
 const travel=out?clamp(hypot(q.ex-q.bx,q.ez-q.bz)+.54,.67,2.95):C/wideZoom+2.65;
 bx+=launch*travel;
 const height=upper||special?1.1:.83;
 const toss=ko?by+(upper||special?2.44:1.95)*fly-.69*fly*fly:
  by*(1-launch)+height*sin(launch*PI)+.79*launch-4.5*launch**5;
 const blend=detail?smooth(0,.165,phase)*(1-smooth(.81,1,phase)):1;
 const opening=detail?1-blend:1-smooth(0,.22,t);
 const follow=out?travel*.48+.14:mix(.38,ax+1.03,frameWinner);
 const h=1.22+.055*sin(pan*PI)+(upper?.09:0);
 v.x=s*mix(mix(-track+.37,.42,pan)*push+.62*snap,follow,wide);
 v.z=mix(.44*push,.07,wide);
 v.y=mix(1.18,h+.035*push,pan*.33+.67)+.23*snap*(1-wide)+.19*sin(PI*wide)-.014*wide;
 v.s=mix(mix(.32,.024,push)-.045*pan,out?.4:.33,wide);
 v.dist=13;
 v.zoom=mix(128+push*(445+pan*47)+snap*226,out?clamp(C/(track+travel+1.27),117,176):wideZoom+9*frameWinner,wide);
 if(detail){
  v.zoom=mix(122,757+snap*100,blend);
  v.x=s*blend*(track-.37+.46*snap);
  v.y=mix(1.15,1.22+.245*snap,blend);v.s=mix(.37,.015,blend)
 }else{
  v.x=s*mix(s*v.x,track-(q.other===1?.298:.357)+.047*pressure+.24*recoil,pushIn);
  v.y=mix(v.y,1.221+(upper?.03:0)+.017*pressure+.155*recoil,pushIn);
  v.zoom=mix(v.zoom,(q.other===1?763:724)+63*pressure,pushIn);
  v.s-=.071*pushIn;
 }
 if(celebration>=0){
  const k=smooth(0,.32,celebration);
  v.x=mix(v.x,s*(ax+1.36),k);v.s=mix(v.s,.235,k);
  v.y=mix(v.y,1.41,k);v.zoom=mix(v.zoom,149,k)
 }
 v.c=sqrt(1-v.s*v.s);
 const impulse=exp(-max(0,beat)*14)*Number(beat>=0);
 const crack=!detail&&beat>=PRESS?exp(-(beat-PRESS)*18):0;
 v.sx=reduced?0:impulse*sin(beat*108)*10+s*crack*sin((beat-PRESS)*72)*16;
 v.sy=reduced?0:impulse*sin(beat*75)*8+crack*sin((beat-PRESS)*95)*7;
 // Keep both faces above the lettering as the lens pulls out. No change
 // to the contact hold, the trajectory, or the celebration camera.
 if(ko&&!reduced)v.sy-=113*smooth(1.24,1.49,t)*(1-smooth(1.96,2.32,t));
 const attackerYaw=s*(.66+.19*strike-.2*retract);
 let aRoot=mat(s*ax,ay,0,attackerYaw);
 const aPose={
  Torso:mat(0,-.042*wind+.055*strike,0,s*(-.17*wind+.25*strike-.1*retract),s*(.12*wind-.18*strike+.11*retract),-.035),
  Eyes:mat(0,0,0,0,0,0,1,1-.21*wind+.19*strike,1),
  Cap:mat(0,.002,0,0,.034*s*sin(t*6),-.091-.038*pan),
  Scarf:mat(0,0,0,.25*sin(5*t),s*(.11+.28*strike-.18*retract),.19*sin(7*t))
 };
 // Launch around the centre of mass, without changing the pot's dunk arc.
 const faceTurn=detail?0:smooth(-.42,-.03,beat)*(1-smooth(PRESS,PRESS+.29,beat));
 const victim=mat(s*bx,toss,0,-s*(mix(.83-.4*recoil,.316,faceTurn)-.034*pressure),
   -s*(.11*recoil+(ko?4.63:1.35)*launch+.05*pressure),-.055*recoil);
 const pivot=ko?smooth(1.32,TAKEOFF,t):launch;
 victim[12]-=victim[4]*pivot;victim[14]-=victim[6]*pivot;
 if(ko)victim[13]+=(1-victim[5])*pivot;
 const bPose={
  Torso:mat(0,-.045*recoil,0,.08*s*recoil,-s*.12*recoil,-.095*recoil,
    1+(detail?.045*impulse:-.055*pressure),1+(detail?-.092*impulse:.033*pressure),1+.034*pressure),
  Eyes:mat(0,0,0,0,0,0,1,1+.18*strike-1.08*smooth(-.03,.065,beat)+(detail?.81*snap:0),1),
  Cap:mat(-s*.068*pressure,.094*snap+.038*pressure,0,0,s*(.083*pressure-.23*recoil),-.03-.16*snap),
  Scarf:mat(0,0,0,0,-.47*s*snap,.11*sin(12*t)),
  FootL:mat(0,0,0,0,.38*launch,-launch*.7),
  FootR:mat(0,0,0,0,-.39*launch,launch*.5)
 };
 expression(aPose,q.aHP,q.aSide);
 expression(bPose,t<CONTACT?q.before:q.after,q.bSide,detail?sin(PI*snap):0);
 if(pressure>0){
  bPose.Mouth=false;
  bPose['Lid'+(s>0?'R':'L')]=mat(s*.028*pressure,.011*pressure,-.012*pressure,0,s*.5*pressure,0,1-.15*pressure,.7,.9);
  bPose.Grimace=mat(s*.038*pressure,.008*pressure,0,0,-s*.15*pressure,0,1-.21*pressure,1+.26*pressure,1);
  if(q.after>marks.tooth)bPose.Incisor=mat(s*.042*pressure,.018*pressure,0,0,-s*.15*pressure,0,1-.21*pressure,1+.26*pressure,1)
 }
 for(const u of [-1,1]){
  const suffix=u===1?'L':'R';
  aPose['Arm'+suffix]=mat(0,-.04,0,-u*.03,0,.11-.1*wind+.17*strike-.28*retract);
  bPose['Arm'+suffix]=mat(0,-.08,0,u*(.16+.41*recoil),0,.32-.12*strike-.87*launch-(q.blocked?.17:0)+.42*faceTurn)
 }
 const guardX=-track+.63-.17*wind;
 const radius=q.other===1?.467:.58;
 const hitX=track-(detail?(q.other===1?.676:.748):radius+.272);
 const impactY=detail?1.18+(upper?.077:0):1.186+(upper?.04:0);
 const handX=mix(guardX,hitX,strike)+.06*recoil-.65*retract+(q.other===1?.413:.452)*followThrough;
 const handY=mix(upper?.87:1.02,impactY,strike)+.09*recoil-.205*retract+.016*followThrough;
 const handZ=.39+.11*wind-(detail?.105:.21)*strike+(hook?.23:.07)*sin(strike*PI)-.057*followThrough;
 const boot=special&&q.skin===1;
 if(special&&q.skin===2){
  aPose.Torso=mat(0,-.08*wind*(1-strike),0,s*(-.56*wind+.91*strike),-.13*s*strike,.07);
  aPose.Cap=mat(0,.06*strike,0,-s*.25*wind,s*.18*strike,.03);
  aPose[s>0?'ArmR':'ArmL']=mat(0,0,0,-s*.35,0,.48)
 }
 const glove=special&&q.skin!==2?[s*handX,handY,handZ]:targetArm(aPose,aRoot,s,q.skin===1,[s*handX,handY,handZ],roll+s*.34*strike);
 if(boot){
  const leg=wind*(1-retract);
  aRoot[13]+=.31*leg;
  aPose.Torso=mat(0,0,0,0,.21*s*leg,-.24*leg);
  aPose[s===1?'FootL':'FootR']=mat(0,.41*leg,.47*leg,0,0,-1.22*leg)
 }
 if(celebration>=0)aRoot=victoryPose(aPose,q.skin,celebration,s*ax,0,1,attackerYaw,ay);
 const {axes,cheek}=imprint(victim,bPose.Torso,s,radius,impactY,pressure);
 if(pressure)bPose.dent=cheek;
 const kStage=q.demo?1:BASE_R/duel.radius;
 const mx=.5*(q.ax+q.bx)*kStage,mz=.5*(q.az+q.bz)*kStage;
 const platform=mul(mat(0,0,0,q.yaw),mat(-mx,0,-mz));
 // Move a KO slightly inboard when the target was pinned to the lip.
 if(!out){
  platform[12]=s*clamp(s*platform[12],-.52,1.03);
  platform[14]=clamp(platform[14],-1.35,1.35)
 }
 const tooth=moment==='tooth'||(!moment&&q.before>marks.tooth&&q.after<=marks.tooth);
 const nose=moment==='nose'||(!moment&&q.before>marks.nose&&q.after<=marks.nose);
 const flight=sat((t-CONTACT)/.419);
 const loose=tooth&&flight>0&&flight<1?mat(s*(track-.32+1.39*flight),1.134+.287*sin(PI*flight)+.237*flight,
   .71+flight*2.4,flight*3.65,s*flight*5.5,flight*1.53,.71+flight,.71+flight,.71+flight):null;
 q.frame={platform,celebration,ax:s*ax,bx:s*bx,aPose,aRoot,bPose,victim,glove,impulse,
  wide,opening,loose,nose,flight,t,beat,cheek,axes,pressure,fly,crack,contact:project(glove[0]+s*.238,glove[1],glove[2]+.06)};
}
function drawCut(){
 const {frame:f,skin,other}=cut;
 gl.uniform2f(loc.origin,f.platform[12],f.platform[14]);
 gl.uniform4f(loc.feet,f.ax,0,f.bx,0);
 gl.uniform2f(loc.heat,0,f.fly>0?-1:0);gl.uniform2f(loc.alphaPair,1,0);
 gl.uniform1f(loc.flash,0);gl.uniform1f(loc.stage,1);const placement=mul(f.platform,stageModel);pot(placement);drawBoil(camera,placement);
 gl.uniform1f(loc.stage,0);
 gl.uniform2f(loc.alphaPair,1,.22+.37*f.impulse);
 applyOutfit(cut.attacker,skin);
 meshFor(skin)(f.aRoot,f.aPose);
 gl.uniform1f(loc.flash,.22*f.impulse);
 gl.uniform2f(loc.alphaPair,1,.22);
 gl.uniform4f(loc.cheek,...f.cheek);
 gl.uniformMatrix3fv(loc.dentAxes,false,f.axes);
 gl.uniform4f(loc.knuckle,...f.glove,f.pressure);
 applyOutfit(1-cut.attacker,other);
 if(f.fly<1)meshFor(other)(f.victim,f.bPose);
 gl.uniform4f(loc.cheek,0,0,0,0);
 gl.uniform4f(loc.knuckle,0,0,0,0);
 if(f.loose){
  gl.uniform1f(loc.flash,.16);
  meshFor(other)(f.loose,{FootL:false,FootR:false,Torso:false})
 }
}
function cutOverlay(){
 const {s,frame:f,side,out,moment,demo}=cut,{t}=f;
 const [x,y]=f.contact,dt=f.beat;
 const vignette=c.createRadialGradient(C,360,147,C,360,C*1.15);
 vignette.addColorStop(0,'#1b0b1600');vignette.addColorStop(.59,'#1b0b1615');vignette.addColorStop(1,'#1c0b22a8');
 rect(c,0,0,W,H,vignette);
 if(!reduced&&cut.skin!==2){
  c.save();c.globalAlpha=.25*(1-f.wide);
  for(let i=0;i<37;i++){
   const a=i*2.4,l=1.1+.16*sin(138*i+t*4);
   poly(c,[[x+cos(a)*W,y+sin(a)*H],[x+cos(a)*l*C*.72,y+sin(a)*l*329],[x+cos(a+.013)*W,y+sin(a+.013)*H]],i%2?side:cream)
  }
  c.restore();
 }
 if(dt>0&&dt<.36){
  c.save();c.globalAlpha=1-.76*f.pressure;
  impactPrint(x,y,moment?199:157,dt/.36,cut.skin,cut.s);
  c.restore()
 }
 if(cut.skin===2){
  if(cut.special)phantomWake();
  scatterLeaves(x,y,dt/.76,326)
 }else if(dt>0&&dt<.79){
  const t0=dt/.79,k=1-(1-t0)**2;
  c.save();c.globalAlpha=1-t0;
  const glow=c.createRadialGradient(x,y,0,x,y,150);
  glow.addColorStop(0,'#ffffff');glow.addColorStop(.15,'#ffffacb5');glow.addColorStop(1,'#ffcc4400');
  if(!reduced){c.globalAlpha*=1-.88*f.pressure;circle(c,x,y,157,glow);c.globalAlpha=1-t0}
  const burst=moment?.3:.136;
  if(dt<burst){
   c.save();c.globalAlpha=1-dt/burst;
   star(x,y,67+dt*370,side,8,dt,.2);star(x,y,60+dt*308,cream,7,dt+.21,.25);
   ring(x,y,21+dt*625,1,cream,3);c.restore()
  }
  for(let i=0;i<(reduced?12:54);i++){
   const a=i*2.4,l=(105+389*abs(sin(201*i)))*k;
   const px=x+cos(a)*l+s*84*k,py=y+sin(a)*l+t0*t0*159;
   const col=[side,'#fff8ac','#ffd153','#ffffed'][i%4];
   if(i%5===0)star(px,py,16-7*t0,col,4,a+t0*2);
   else line([[px,py],[px-cos(a)*(1-t0)*38,py-sin(a)*(1-t0)*38]],col,1+3*abs(cos(i)))
  }
  c.restore()
 }
 if(cut.skin!==2&&!moment&&dt>PRESS&&dt<PRESS+.305){
  // On release the wave stays at the compressed cheek as the hand retreats.
  const u=(dt-PRESS)/.305;
  const [cx,cy,k]=project(f.cheek[0]+s*.254,f.cheek[1],f.cheek[2]);
  c.save();c.globalAlpha=(1-u)**2*(reduced?.26:.88);
  c.translate(cx,cy);c.scale(s,1);
  for(let i=0;i<2;i++){
   const r=(.14+.48*u+i*.025)*k;
   c.save();c.rotate(-.035);c.scale(.58,1);
   c.beginPath();c.arc(0,0,r,-1.45,1.45);
   c.lineWidth=(i?4:9)*(1-u);c.strokeStyle=i?side:cream;c.stroke();c.restore()
  }
  if(!reduced)for(let j=0;j<22;j++){
   const a=1.25*sin(j*5.87)+PI*(j%2),l=(.13+u*(.38+.29*abs(cos(j*7))))*k;
   const px=l*cos(a),py=l*sin(a);
   line([[px,py],[px+cos(a)*51,py+sin(a)*51]],j%3?cream:side,1+3*abs(cos(j)))
  }
  c.restore()
 }
 if(f.loose){
  const [tx,ty,k]=project(f.loose[12],f.loose[13],f.loose[14]);
  const size=k*.071*(1+f.flight);
  star(tx-size*.65,ty-size*.54,23+11*sin(PI*f.flight),'#fff9a0',4,t,.21);
  star(tx-size*.65,ty-size*.54,17,'#ffffff',4,t,.24)
 }
 if(f.nose&&f.flight>0&&f.flight<1){
  const p=f.flight;
  c.save();c.globalAlpha=1-smooth(.62,1,p);
  for(let j=0;j<3;j++){
   const [x1,y1]=project(s*(cut.range*.5-.295+p*(.78+j*.25)),1.14+.19*smooth(0,.58,p)+(.055+.08*j)*sin(PI*p)-p*p*.08,.71+p*.94);
   circle(c,x1,y1,12-j*2,'#cf1831');circle(c,x1-2,y1-3,2.3,'#ffbaa4')
  }
  c.restore()
 }
 if(f.fly>0&&f.fly<1&&!reduced){
  const [tx,ty,k]=project(f.bx,f.victim[13]+f.victim[5],0);
  c.save();c.translate(tx,ty);c.scale(s,1);
  c.rotate(-.23+.14*f.fly);
  c.globalAlpha=.82*smooth(0,.19,f.fly)*(1-smooth(.66,.96,f.fly));
  for(let i=0;i<13;i++){
   const off=(i-6)*.122*k;
   const head=-k*(.57+.23*cos(i*14));
   const tail=head-k*(1.2+.95*sin(i*17+f.fly*7))*min(1,f.fly*4);
   const w=(i%3?1.6:3.7);
   poly(c,[[head,off-w],[tail,off*.84],[head,off+w]],i%3?cream:side)
  }
  c.restore()
 }
 if(out&&t>2.1){
  const [ex,ey]=project(f.bx,-.16,0);
  spray(ex,ey,178,40,sat((t-2.1)/.74),'#ffa121',true)
 }
 // The wide shot opens after the glove close-up. Print across the lower
 // frame on separation, then track into the space left by the flying rival.
 const reveal=out?2.12:reduced?TAKEOFF+FLIGHT:1.36;
 if(!moment&&t>reveal)endCall(out?'落锅':'击倒',s,t-reveal,cut.length-PRESS-reveal);
 const h=55*(moment?1-f.opening:smooth(0,.18,t));
 rect(c,0,0,W,h,'#130f1a');rect(c,0,H-h,W,h,'#130f1a');
 if(h>42){
  c.save();c.globalAlpha=sat((h-42)/13);
  line([[38,27],[70,27]],side,4);
  const tag={bruise:'眼圈淤青',tooth:'门牙出走',nose:'鼻血警报'}[moment];
  text(86,27,(demo?'演示   0'+demo+' / 04      ':'')+(tag||(cut.replay?'终结回放':'决胜一击')),18,cream,null,0,'left');
  if(demo||cut.replay)text(W-33,H-28,mobile?'轻触跳过  ››':'空格跳过  ››',17,'#f5e6d2',null,0,'right');
  rect(c,0,H-h,W*cut.t/cut.length,2,side);c.restore()
 }
}
const finishNames=['烈焰崩拳','苍风回旋踢','翠叶旋风'],finishInk=['#ff942c','#50edff','#75ff85'];
const moveNames={jab:'直拳',hook:'摆拳',upper:'升龙',heavy:'重拳',counter:'反击',crush:'破防拳',fin:'追击',execute:'旋踢处决',flare:skill[0],cyclone:skill[1],gale:skill[2]};
let drill=null;
const historyKeys={jab:'拳',heavy:'重',dash:'闪',guard:'防',super:'绝',parry:'弹'};
let taps=[];
function recordTap(id){
 if(!duel.training||duel.practice===2||!historyKeys[id])return;
 if(taps.length&&now-taps[taps.length-1].t>1.25)taps.length=0;
 if(taps.length===4)taps.shift();
 taps.push({name:historyKeys[id],t:now})
}
function tapLabel(){
 if(!taps.length||now-taps[taps.length-1].t>1.6)return '';
 const b=duel.p[0].buffer;
 let n=0;
 for(let p=b;p;p=p.next)n++;
 return '输入  '+taps.map(p=>p.name).join(' › ')+(n?'    待出招 '+n:'')
}
let lessonRun=null,firstBout=false,progressStats;
function newBout(){
 progressStats={falls:0,pots:0,parries:0,low:false};
 front.receipt(null)
}
function observe(e,seat){
 if(!progressStats)return;
 if(e.type==='deflect'&&e.i===seat)progressStats.parries++;
 if(e.type==='end'){
  if(e.reason==='落锅'){
   if(e.winner!==seat)progressStats.falls++;
   if(e.winner===seat)progressStats.pots++
  }
  progressStats.low=e.winner===seat&&duel.p[seat].hp<=duel.maxHp*.2
 }
}
function event(e){
 if(!net&&mode==='play'&&!duel.training)observe(e,0);
 if(lessonRun){
  if(lessonRun.step===1&&e.type==='impact'&&!e.i)lessonRun.hits=e.id==='hook'?2:e.id==='jab'?1:0;
  if(lessonRun.step===2&&e.type==='cue')lessonRun.rolled=false;
  if(lessonRun.step===2&&e.type==='perfect'&&e.dodge&&!e.i)lessonRun.dodged=true;
  if(lessonRun.step===3&&e.type==='impact'&&e.superHit&&!e.i)lessonRun.launched=true;
  if(lessonRun.launched&&e.type==='resetDummy')lessonRun.cleared=true
 }
 if(!net&&mode==='play'&&!duel.tasting&&e.i===0&&(e.type==='impact'||e.type==='super'))front.progress(e.type,e.combo);
 const moveLabel=e.dodgeCounter?counterNames[duel.p[e.i].skin]:e.id==='fin'&&duel.comboRules?finishNames[duel.p[e.i].skin]:e.charged?'蓄力重拳':moveNames[e.id];
 if(e.type==='boil'){note(128,577,.22,.1);note(362,1144,.14,.061,'sine',.06);return remember(e)}
 if(e.type==='land'){note(417,168,.102,.069);note(506,266,.082,.048,'sine',.194);return}
 if(e.type==='bite'){note(1220,386,.05,.054,'noise');note(332,153,.112,.075);return}
 if(e.type==='spit'){note(960,134,.154,.13,'triangle');return remember(e)}
 if(e.type==='swallow'){
  const base=[420,524,330,660,587,392,784][e.k];
  note(198,71,.087,.086);
  [1,1.25,1.5,2].slice(0,e.k===6?4:2).forEach((r,j)=>note(base*r,base*r*1.03,.223,.068,'sine',.074+j*.067));return
 }
 if(duel.training&&e.type==='block'&&e.i===1){
  const advice=e.parry?'被精准格挡  ·  稍等再破防':'护盾 '+Math.ceil(e.durability)+'  ·  '+(wechat?'按住防再按拳破防':mobile?'按住防再上滑破防':'按住 U 再按 J 破防');
  drill={total:0,label:moveLabel+'被挡  ·  伤害 '+e.dealt+'  ·  '+advice,until:now+2}
 }
 if(duel.training&&e.i===0){
  if(e.type==='impact'){
   const total=e.dealt+(e.combo>1&&drill?drill.total:0);
   drill={total,label:moveLabel+'  +'+e.dealt+'  ·  '+e.combo+' 连击  ·  累计伤害 '+total,until:now+3}
  }else if(e.type==='miss'){
   drill={total:drill?drill.total:0,label:moveLabel+'打空  ·  '+(e.offAxis?'对手已侧移，等他停步再出拳':e.gap>0?'距离还差 '+e.gap.toFixed(2)+' 米':'贴近后再出招'),until:now+2}
  }
 }
 if(e.type==='cue'){sound('cue',.5);return}
 if(e.type==='lift'){sound('air',.34,6);return}
 if(e.type==='deflect'){
  kick=0;sound('crack',.78,-3);note(186,42,.205,.13,'triangle');
  note(680,1720,.14,.065,'sine',.035);
  if(wechat&&!reduced&&!hidden&&mode==='play'&&e.i===own().i&&platform.vibrateShort){
   try{platform.vibrateShort({type:'heavy',fail:()=>{}})}catch(_){}
  }
 }
 if(e.type==='detail'){
  if(e.shot.move==='execute')return;
  if(!duel.practice&&!cut&&duel.focusEnabled&&!active('super',.95)&&
      duel.winner===null&&(duel.training||duel.time<duel.duration-.25)&&duel.p[1-e.i].hp===e.shot.after){
   const f=duel.p[1-e.i];
   // Give an imminent ring-out priority over a mid-fight insert.
   if(hypot(f.x+f.vx*.182,f.z+f.vz*.182)<duel.radius-.06&&duel.focus(DETAIL_END,'detail'))
    openCut(false,e.shot,e.moment)
  }
  return
 }
 if(e.dealt>0&&(e.type==='impact'||e.type==='block')){
  // A block event belongs to the defender. Retire only the last amount
  // for this victim, even if the next blow went through their shield.
  const target=e.type==='block'?e.i:1-e.i;
  for(let j=fx.length-1;j>=0;j--){
   const older=fx[j];
   if(older.dealt>0&&(older.type==='block'?older.i:1-older.i)===target){older.retired=now-older.born;break}
  }
 }
 if(e.type==='impact'){
  if(e.superHit)for(let j=fx.length-1;j>=0;j--){
   if(fx[j].type==='super'&&fx[j].i===e.i){fx[j].contact=now;break}
  }
  const specialEnd=duel.comboRules&&e.id==='fin';
  kick=e.id==='execute'?0:e.superHit?1.35:e.dodgeCounter?1.09:specialEnd||e.charged?1:e.big?.75:.33;
  if(specialEnd){
   const skin=duel.p[e.i].skin;
   if(skin===0)note(132,36,.18,.115,'triangle');
   if(skin===1)note(3800,270,.15,.09,'noise');
   if(skin===2)note(1250,165,.27,.085,'noise')
  }
  if(e.id==='execute'){
   sound('drive',1,-2);note(133,35,.22,.12,'triangle')
  }else if(e.dodgeCounter){
   const skin=duel.p[e.i].skin;
   sound(['detonate','thunder','leafburst'][skin],1);
   // Prediction only plays the wind-up. Vibrate once on confirmed local contact.
   if(!reduced&&miniMode&&!hidden&&e.i===own().i&&mode==='play'&&platform.vibrateShort){
    try{platform.vibrateShort({type:'light',fail:()=>{}})}catch(_){}
   }
  }else sound(e.superHit?(pref.finishCam&&duel.finishShot?'crack':'finish'):e.id==='counter'?'reply':e.broken||e.boost?'crack':e.id==='hook'?'hook':e.id==='upper'?'upper':e.id==='fin'?'drive':e.big?'heavy':'jab',e.big?1:.81,
        min(3,e.combo-1)*.88+(e.id==='hook'?-1.75:e.id==='upper'?1.3:0));
 }else if(e.type==='charge')note(82,256,.4,.072,'triangle');
 else if(e.type==='start'){
  if(e.id==='execute')sound('wind',.55,5);
  else if(e.dodgeCounter)sound(['ignite','flurry','vortex'][duel.p[e.i].skin],.51);
  else if(e.id==='fin'&&duel.comboRules)sound(['flame','wind','gale'][duel.p[e.i].skin],.27,5);
  else sound('air',e.id==='heavy'?.31:.24,e.id==='heavy'?-8:1)
 }
 else if(e.type==='dash')sound('slide',.51);
 else if(e.type==='perfect')sound(e.dodge?'slip':'perfect',.64);
 else if(e.type==='block'&&!e.parry)sound('block',.63);
 else if(e.type==='rescue'){note(220,990,.29,.15,'triangle');note(4400,750,.36,.12,'noise')}
 else if(e.type==='super'){
  if(e.i===own().i)ringState(own(),duel.time).cast=duel.time;
  const boot=duel.p[e.i].skin===1;
  const jadeCast=duel.p[e.i].skin===2;
  sound(jadeCast?'gale':boot?'wind':'flame',.69);
  if(jadeCast)note(324,61,.34,.15,'triangle',.21);
  else if(boot){for(let i=0;i<3;i++){note(5500,370,.21,.11,'noise',.14+i*.104);note(490+i*178,1380,.19,.04,'sine',.14+i*.104)}}
  else{for(let i=0;i<2;i++){note(165,29,.38,.18,'triangle',.18+i*.16);note(2740,98,.32,.14,'noise',.18+i*.16)}}
 }
 else if(e.type==='splash'){note(4600,88,.41,.24,'noise');for(let i=0;i<6;i++)note(130+i*68,460+i*103,.11,.087,'sine',i*.053)}
 else if(e.type==='end'){
  if(e.winner!==-1)scores[e.winner]++;
  done=max(...scores)>=2;
  stats=max(stats,duel.p[0].best);
  if(done){pref.played++;pref.wins+=Number(scores[0]===2);pref.best=max(pref.best,stats);save();front.finish(duel.p[0].skin,scores[0]===2,progressStats,true)}
  // A decisive hit supersedes any ordinary insert without queuing a second slow shot.
  if(cut&&cut.moment)cut=null;
  if(pref.finishCam&&duel.finishShot&&duel.finishShot.move!=='execute'){openCut();return}
  music(e.winner===0?'win':'loss')
 }
 remember(e)
}
// Keep each fighter's announcements in the same lane as their health bar.
function remember(e){
 const skin=duel.p[e.i].skin,item={...e,born:now,skin};
 const busy=s=>fx.some(f=>f.card?.side===s&&now-f.born<f.card.life+f.card.delay&&f.card.retired===undefined);
 let label,kind,tone=skin,life,side=hudRight(e.i)?-1:1;
 if(e.type==='super'){
  label=skill[skin];kind='art';life=1.04
 }else if(e.type==='start'&&(e.dodgeCounter||e.id==='fin'&&duel.comboRules)){
  label=(e.dodgeCounter?counterNames:finishNames)[skin];kind='art';life=e.dodgeCounter?.64:.78
 }else if(e.type==='perfect'||e.type==='block'&&!e.parry||e.type==='deflect'){
  label=e.type==='deflect'?'弹反！':e.type==='block'?'防御！':e.dodge?'精准闪避！':'精准格挡！';
  kind='guard';tone=1;life=e.type==='block'?.51:.78
 }else if(e.type==='impact'&&(e.id==='execute'||e.dodgeCounter)){
  label=e.dodgeCounter?'精准反击！':'旋踢处决';kind='guard';tone=0;life=.66
 }else if(e.type==='boil'||e.type==='spit'){
  if(duel.training)return;
  // Keep the announcement through the landing, even on immediate pickup.
  label=e.type==='spit'?'掉出来了，快抢！':dishes[e.k][0]+'出锅啦！';
  tone=0;kind='meal';life=e.type==='spit'?.92:1.2;
  side=busy(1)?busy(-1)?0:-1:1
 }else if(e.type==='impact'&&e.broken){
  label='护盾碎裂！';side=-side;tone=0;kind='small';life=.63
 }else if(e.type==='rescue'||e.type==='feint'||e.type==='resetDummy'||e.type==='empty'){
  label={rescue:'蒸汽救场！',feint:'闪取消',empty:'气力不足',resetDummy:'陪练归位'}[e.type];
  side=0;kind='small';life=e.type==='rescue'?.81:.52;tone=e.type==='rescue'?1:0
 }
 if(label){
  let delay=0;
  for(const f of fx){
   const c=f.card;
   if(c?.side!==side||c.retired!==undefined||!side&&(kind==='meal')!==(c.kind==='meal'))continue;
   const age=now-f.born-c.delay;
   // A dish can launch on the very same tick as two supers. Reroute
   // before the first visible frame rather than swallowing the notice.
   if(age<=.012&&side&&c.kind==='meal')c.side=busy(-side)?0:-side;
   else if(age<=.012)f.card=null;
   else if(age<c.life){
    c.retired=age;
    delay=min(.044,(c.life-age)*.5)
   }
  }
  item.card={label,kind,tone,life,side,delay}
 }
 fx.push(item)
}
function active(kind,life,exclude=null){
 for(let i=fx.length-1;i>=0;i--){
  const age=now-fx[i].born;if(age>life)break;
  if(fx[i].type===kind)return fx[i].id===exclude?0:1-age/life
 }
 return 0
}
// Slow the demonstration only. Live supers retain their hit stop at normal speed.
function artTime(dt){
 if(mode!=='showcase'||reduced||duel.slow>0)return dt;
 for(let i=fx.length-1;i>=0;i--){
  const e=fx[i],age=now-e.born;
  if(age>=.72)break;
  if(e.type==='super'&&e.focus)return dt*(.62+.38*smooth(.50,.72,age))
 }
 return dt
}
let artPage=0;
function previewArts(page){
 artPage=page;
 const skin=(pref.skin+page)%hero.length;
 duel=new Duel(skin,-1);duel.cpu=false;cut=null;first=true;fx=[];kick=0;
 const [a,b]=duel.p;
 a.x=-1.47;b.x=1.47;a.z=-.13;b.z=.13;a.chi=100;duel.facePair();
 change('showcase')
}
let swipes={};
// Online matches use the page origin. No credentials or persistent account.
let net=null;
// Ownership never depends on predicted positions, fighter type or facing.
const localSeat=()=>net?.seat??0;
const own=()=>duel.p[localSeat()];
const hudRight=i=>i!==localSeat();
function disconnect(){
 if(!net)return;
 const old=net;net=null;
 clearInterval(old.timer);clearTimeout(old.retry);clearTimeout(old.deadline);
 if(old.socket)old.socket.close()
}
function lobby(message='',page='menu'){
 disconnect();home();
 net={page,message,code:'',seat:0};
 change('lobby')
}
function sendNet(data){
 if(net&&net.socket&&net.socket.readyState===1)net.socket.send(JSON.stringify(data))
}
function sendKeys(a){
 if(!net||net.wait||net.page!=='fight'||mode!=='play')return;
 let [x,z]=net.quit?[0,0]:moveAxis();
 x=Math.round(x*100)/100;z=Math.round(z*100)/100;
 const g=!net.quit&&defending(),t=Date.now(),prev=net.axis;
 if(x!==prev[0]||z!==prev[1]||g!==prev[2])net.axis=[x,z,g];
 if(a){
  // Keep even a tap shorter than one display frame visible on the pad.
  net.pressed[a]=now+.08;
  if(a==='dash'){
   const f=controlPose();
   net.coolUntil=!f.dashWindow&&f.cd>(net.play.ordered&&!f.eat ? .18 : .095)?now+.48:0
  }
  net.play.press(a,net.axis)
 }
 // Older v1 servers coalesce stick samples within a packet. Releasing the
 // thumb right after tapping dash must not change a forward roll to a backstep.
 if(!net.play.ordered&&a==='dash'&&controlPose().cd<=.095)net.roll={x,z,until:t+25};
 if(net.roll&&!net.quit&&t<net.roll.until){x=net.roll.x;z=net.roll.z}
 const w=net.wire,unchanged=w&&w[0]===x&&w[1]===z&&w[2]===g;
 // Never delay stop, guard release or a reversal behind stick throttling.
 const edge=w&&(w[2]!==g||!(x||z)||x*w[0]+z*w[1]<=0);
 if(!a&&w&&t>=net.sent&&t-net.sent<(unchanged?150:edge?0:16))return;
 net.sent=t;net.wire=[x,z,g];
 sendNet({type:'input',x,z,g,a})
}
// Only the login session is sent to our configured WSS endpoint. Browser
// guests use a persistent random key, independent of the solo save.
function rankAccess(){
 if(miniMode){
  const auth=platform.connectSocket&&syncSave?.session?.();
  if(auth&&auth.base.startsWith('https://'))return {url:auth.base.replace(/^https:/,'wss:')+'/arena/ranked',token:auth.token};
  return null
 }
 if(typeof location==='undefined'||!/^https?:$/.test(location.protocol)||typeof WebSocket==='undefined')return null;
 try{
  let guest=localStorage.getItem('pot2-rank');
  if(!/^[a-f0-9]{64}$/.test(guest)){
   guest=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
   localStorage.setItem('pot2-rank',guest)
  }
  return {guest}
 }catch{return null}
}
function arenaSocket(auth){
 if(!auth?.url)return new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/arena/v1');
 const fail=()=>socket.onerror?.();
 const socket={readyState:0,send:data=>task.send({data,fail}),close:()=>{socket.readyState=3;task.close({})}};
 const task=platform.connectSocket({url:auth.url,fail});
 task.onOpen(()=>{if(socket.readyState===3)return task.close({});socket.readyState=1;socket.onopen()});
 task.onMessage(e=>socket.onmessage(e));
 task.onClose(e=>{socket.readyState=3;socket.onclose(e)});
 task.onError(fail);
 return socket
}
const ranks={me:null,status:'',humanOnly:false,network:false};
const friendsBoard=wechat?require('./social.js')(platform,gl,program,()=>{buttons=[];dirty=true}):null;
let boardSocket=null;
function publishNickname(name){
 if(!ranks.me)return refreshBoard();
 if(ranks.me.name===name)return;
 ranks.me={...ranks.me,name};
 friendsBoard?.share(ranks.me);buttons=[];dirty=true
}
function refreshBoard(){
 const auth=rankAccess();
 if(boardSocket||match)return;
 ranks.status=auth?'正在获取排名…':'暂未连接排位服务器';
 if(!auth)return;
 let ws;
 try{ws=boardSocket=arenaSocket(auth)}catch{ranks.status='连接失败，请重试';return}
 function finish(data){
  if(boardSocket!==ws)return;
  boardSocket=null;clearTimeout(timer);
  if(data){ranks.me=data.me;friendsBoard?.share(data.me)}
  ranks.status=data?'':'排行榜暂不可用';
  buttons=[];dirty=true;ws.close()
 }
 const timer=setTimeout(()=>finish(),6000);
 ws.onopen=()=>ws.send(JSON.stringify({type:'board',skin:pref.skin,roster:3,guest:auth.guest,token:auth.token}));
 ws.onerror=ws.onclose=()=>finish();
 ws.onmessage=e=>{const data=JSON.parse(e.data);if(data.type==='board')finish(data)}
}
function connectArena(type,auth){
 if(wechat&&!auth){
  auth=rankAccess();
  if(!auth){platform.showToast?.({title:'暂未连接排位服务器',icon:'none'});return}
 }
 if(!auth&&(!/^https?:$/.test(location.protocol)||typeof WebSocket==='undefined')){
  lobby('离线版无法匹配，请在浏览器中打开联机版网址');return
 }
 const session=net;
 session.page='connecting';session.message='';session.last=Date.now();
 session.link=new Link();
 function abandon(){
  if(net!==session)return;
  if(session.ranked&&mode==='home'&&match){queueFailure('排位连接中断');return}
  if(session.ranked){
   const lost=session.wait;
   home();front.handle('rank');
   if(wechat)platform.showToast?.({title:lost?'重连失败，本场已结束':'排位连接中断',icon:'none'})
  }else lobby('连接中断，请检查网络后重试')
 }
 function fail(e){
  if(net!==session)return;
  if(session.ranked&&mode==='home'&&match){
   if(match.network){
    const duplicate=e?.reason==='already-playing';
    queueFailure(duplicate?'同一账号已在对局或排队':e?.code===1008?'登录已失效':'排位连接中断',!duplicate,e?.code===1008);
    return
   }
   disconnect();match.online=false;match.fill=false;dirty=true;return
  }
  if(!session.ticket||session.conceded||done||session.wait?.peer||e?.code===1008)return abandon();
  if(!session.wait){
   session.wait={until:Date.now()+10000,peer:false};
   session.deadline=setTimeout(abandon,10000);
   session.quit=false;clear();buttons=[];dirty=true
  }
  session.retry=setTimeout(()=>open(true),session.attempts++?600:120)
 }
 function ping(){
  if(net!==session)return;
  const now=Date.now(),idle=now-session.last;
  if(idle>(session.ticket&&session.page==='fight'&&!session.wait?2800:9000))return session.socket?.onerror?.();
  if(session.socket?.readyState===1&&session.link.probe(now))sendNet({type:'ping'})
 }
 session.timer=setInterval(ping,1200);
 open(false);
 function open(retry){
  if(net!==session)return;
  let socket;
  try{socket=session.socket=arenaSocket(auth)}catch{fail();return}
  const current=()=>net===session&&session.socket===socket;
  socket.onclose=socket.onerror=e=>{
   if(!current())return;
   session.socket=null;clearTimeout(session.retry);
   if(socket.readyState!==3)socket.close();
   fail(e)
  };
  session.last=Date.now();
  if(retry){
   session.link=new Link();
   session.retry=setTimeout(()=>socket.onerror(),1900)
  }
  socket.onmessage=e=>{
   if(!current())return;
   session.last=Date.now();
   receiveArena(JSON.parse(e.data))
  };
  socket.onopen=()=>{
   if(!current())return;
   if(retry){
    sendNet({type:'resume',ticket:session.ticket,token:auth.token});ping();return
   }
   // A full join uses all 256 bytes. Old servers ignore the announcement
   // and would downgrade an unknown join version to the first ruleset.
   const rules={type:'rules',wideRing:true,footwork:true};
   if(wechat)Object.assign(rules,{resume:type==='rank'?1:undefined,p:PARRY_RULES,auto:type==='rank'&&!match?.human,growth:1});
   sendNet(rules);
   sendNet({type,skin:pref.skin,outfit:front.loadout(pref.skin),roster:3,comboRules:true,paced:true,doubleDash:true,comboV2:true,dodgeChoice:true,shieldLift:wechat,windup:wechat?1:undefined,p:wechat?4:undefined,code:type==='join'?session.code:undefined,token:auth?.token,guest:auth?.guest});ping()
  }
 }
}
function endWait(){
 clearTimeout(net.retry);clearTimeout(net.deadline);
 net.wait=net.ticket=null;net.attempts=0
}
function receiveArena(m){
 if(Array.isArray(m)){
  if(net.link.frame(Date.now()))net.wire=null;
  net.play.receive(m);
  for(const e of duel.events){
   observe(e,net.seat);
   if(e.i===net.seat&&(e.type==='impact'||e.type==='super'))front.progress(e.type,e.combo);
   if(e.type==='end'||e.type==='empty'&&e.i!==net.seat)continue;
   // The local slide/whoosh already plays at visual startup, not on echo.
   if(e.i===net.seat&&(e.type==='dash'||e.type==='start'))continue;
   event(e)
  }
  duel.events.length=0;
  return
 }
 switch(m.type){
  case 'rating':
   ranks.me=m.me;friendsBoard?.share(m.me);buttons=[];dirty=true;
   if(net.page==='finished')net.rating=m.me;
   break;
  case 'unrated':net.unrated=true;buttons=[];dirty=true;break;
  case 'pong':net.link.pong(Date.now());break;
  case 'hold':
   if(!net.ticket||net.wait)break;
   net.wait={peer:true,until:Date.now()+m.ms};
   net.quit=false;clear();buttons=[];dirty=true;break;
  case 'resumed':
   endWait();
   scores=m.scores;round=m.round;fx=[];kick=0;cut=null;first=true;
   duel.restore(m.state);net.page='fight';net.axis=[0,0,false];net.wire=net.roll=null;
   net.pressed={};net.coolUntil=0;net.link.frameAt=Date.now();net.link.unstable=0;
   net.play=new Netplay(duel,net.seat,net.play.ordered);
   change('play');break;
  case 'growth':
   syncSave?.credit?.(m);front.receipt(m.gain);buttons=[];dirty=true;break;
  case 'growthError':net.rewardError=true;buttons=[];dirty=true;break;
  case 'waiting':
   net.page='queue';
   if(match){
    match.online=true;match.entered=match.ms;match.label='已进入排位队列';
    if(Number.isFinite(m.fill)){match.fill=true;match.wait=match.ms+m.fill+5000}
    if(m.human)match.human=true;
    if(match.human)match.wait=Infinity;
    buttons=[];dirty=true
   }
   break;
  case 'room':net.page='room';net.code=m.code;break;
  case 'missing':lobby('房间不存在、已满或已关闭','keypad');break;
  case 'left':
   if(m.complete&&done){net.gone=true;net.page='finished';buttons=[];dirty=true}
   else if(net.ranked){home();front.handle('rank')}
   else lobby('对手已离开，本场对战结束');
   break;
  case 'round':
   endWait();
   net.link??=new Link();net.link.frameAt=null;net.link.unstable=0;
   net.offer=m.ticket;
   if(m.round>1)net.ticket=m.ticket;
   Object.assign(net,{bot:!!m.bot,rewardError:false,seat:m.seat,outfits:Array.isArray(m.outfits)?m.outfits:null,page:'fight',quit:false,vote:null,wire:null,roll:null,pressed:{},coolUntil:0});
   net.names=Array.isArray(m.names)&&m.names.length===2&&m.names.every(career.validName)?m.names:null;
   net.vs=net.names?net.names[net.seat]+'   VS   '+net.names[1-net.seat]:'';
   if(net.ranked)front.reset();
   scores=m.scores;round=m.round;done=false;cut=null;first=true;fx=[];kick=0;drill=null;
   if(round===1){stats=0;newBout()}
   quality.fps=quality.elapsed=quality.frames=quality.fast=0;
   duel=new Arena(m.skins,m.seed,m.paced===true,m.doubleDash===true,m.comboV2===true,m.dodgeChoice===true,wechat&&m.shieldLift===true,m.windup===1,m.p||1,m.wideRing===true,m.footwork===true);duel.duration=m.duration;duel.comboRules=m.comboRules===true;
   if(!m.biteCancel)duel.biteCancel=false; // old servers still lock the entire bite
   net.play=new Netplay(duel,m.seat,m.ordered===true);net.axis=[0,0,false];
   change('intro');music('start');break;
  case 'go':net.ticket=net.offer;net.link.frameAt=Date.now();change('play');note(330,660,.24);break;
  case 'sync':net.play.sync(m.state);break;
  case 'score':
   if(m.done)endWait();
   stats=max(stats,own().best);
   if(m.done&&!done&&!m.forfeit)front.finish(own().skin,m.scores[net.seat]===2,progressStats,false);
   net.forfeit=m.forfeit;
   if(m.forfeit&&mode==='intro')change('play');
   scores=m.scores;done=m.done;net.page=done?'finished':'break';
   net.quit=false;net.resultAt=now;clear();
   music((done?scores[net.seat]===2:duel.winner===net.seat)?'win':'loss');break;
  case 'vote':net.vote=m.seat;buttons=[];dirty=true;break;
 }
}
function arenaAction(id){
 if(net.wait)return;
 if(net.ticket&&id==='leave'){net.conceded=true;sendNet({type:'concede'})}
 if(net.ranked&&(id==='leave'||net.page==='finished'&&['exit','pause','again'].includes(id))){
  home();if(id==='again')front.handle('search');return
 }
 if(id==='invite'&&wechat&&net.page==='room'){
  platform.shareAppMessage({title:'一拳下锅 · 好友房邀你对战',query:'room='+net.code});return
 }
 if(id==='leave'){lobby();return}
 if(id==='pause'||id==='exit'){
  if(mode==='lobby'){if(net.page==='menu')home();else lobby()}
  else if(net.page==='finished')lobby();
  else if(net.page==='fight'){net.quit=!net.quit;clear();sendKeys()}
  return
 }
 if(mode==='lobby'){
  if(net.page==='menu'){
   if(id==='queue'||id==='create')connectArena(id);
   else if(id==='keypad'){net.page='keypad';net.message=''}
   else if(id==='swap'){
    home();front.handle('swap')
   }
  }else if(net.page==='keypad'){
   if(/^num[0-9]$/.test(id)&&net.code.length<6){net.code+=id.slice(3);net.message=''}
   if(id==='erase')net.code=net.code.slice(0,-1);
   if(id==='join'&&net.code.length===6)connectArena('join')
  }
 }else if(net.page==='finished'&&id==='again'&&!net.gone)sendNet({type:'again'});
 else if(!net.quit&&(['jab','heavy','dash','super'].includes(id)||id==='parry'&&duel.shieldLift))sendKeys(id)
}
function arenaKeys(e){
 const k=e.code;
 if(!net||mode!=='lobby')return false;
 if(!e.repeat){
  const num=k.match(/^(?:Digit|Numpad)([0-9])$/);
  if(num)action('num'+num[1]);
  if(k==='Backspace')action('erase');
  if(k==='Escape')menuAction('exit');
  if(k==='Tab')action('swap');
  if(k==='Enter'||k==='NumpadEnter')action(net.page==='keypad'?'join':'queue')
 }
 e.preventDefault();return true
}
function arenaMenu(){
 const page=net.page;
 rect(c,0,0,W,216,grad(0,216,'#211222b8','#21122200'));
 rect(c,0,450,W,270,grad(450,270,'#240d1f00','#240d1fe8'));
 if(page==='keypad'){
  panel('输入好友房间号',620,646);
  for(let i=0;i<6;i++){
   const x=C+(i-2.5)*78;
   box(x-32,146,64,74,15,'#301928',net.code.length===i?cream:'#dd954f',3);
   text(x,184,net.code[i]||'·',40,gold)
  }
  text(C,249,net.message||'输入朋友分享的六位数字',20,cream);
  for(let i=1;i<=9;i++)pill('num'+i,C+((i-1)%3-1)*160,308+Math.floor((i-1)/3)*76,143,60,String(i),'paper',30);
  pill('exit',C-160,536,143,60,'返回','dark');
  pill('num0',C,536,143,60,'0','paper',30);
  pill('erase',C+160,536,143,60,'退格','dark');
  pill('join',C,624,464,64,'加入房间',net.code.length===6?'red':'dark',27);
  return
 }
 pill('exit',106,57,155,51,page==='menu'?'返回首页':'取消','dark',21);
 const t=reduced?0:sin(now*2.8);
 c.save();c.translate(C,84+t*3);c.transform(1,-.035,-.09,1,0,0);
 const label=page==='menu'?'云 上 擂 台':page==='room'?'好 友 房':page==='queue'?'寻 找 对 手':'连 接 中';
 text(0,6,label,74,ink,ink,18);
 text(0,0,label,74,redInk,cream,12);
 text(0,0,label,74,grad(-42,88,'#fffbd8','#ffdf79','#ff9c23'),'#9e291c',7);
 for(const side of [-1,1])star(side*222,-5,15+t*3,gold);
 c.restore();
 box(C-163,142,326,38,19,'#381923f2',gold,2);
 text(C,161,wechat?'真人对战   ·   三局两胜':'真人对战   ·   三局两胜   ·   游客',18,gold);
 if(net.link)signalBadge(W-96-menuInset,54,net.link.level(Date.now()));
 for(const i of [0,1]){
  const x=C+(i?322:-322);
  box(x-110,462,220,45,22,i?'#37202df5':pref.skin?'#006c72':'#aa291a',gold,2);
  const label=i?'虚 位 以 待':wechat?front.nickname():'我方  ·  '+hero[pref.skin];
  text(x-(!i&&page==='menu'?14:0),484,label,min(21,164/c.measure(label,1)),cream);
  if(!i&&page==='menu'){text(x+84,484,'⇄',22,gold);hot('swap',x,484,220,46)}
 }
 if(page==='menu'){
  pill('create',C-332,590,267,73,'创建房间','teal',29);
  if(!wechat)pill('queue',C,585,337,91,'快速匹配','red',38);
  pill('keypad',C+332,590,267,73,'加入房间','paper',29);
  text(C,671,net.message||'点我方名牌切换角色，或和朋友用房间号约战',21,net.message?gold:cream,ink,5)
 }else{
  const dots='·'.repeat(1+Math.floor(now*2)%3);
  if(page==='room'){
   box(C-260,525,520,96,36,'#381923f5',gold,4);
   text(C-179,572,'房间号',25,cream);
   text(C+58,571,net.code.split('').join(' '),54,gold);
   if(wechat&&platform.shareAppMessage)pill('invite',C,665,272,60,'邀请好友','teal',26);
   else text(C,666,'把房间号发给朋友，入座后自动开战',22,cream,ink,5)
  }else{
   text(C,574,(page==='queue'?'正在寻找对手':'正在连接擂台')+' '+dots,32,gold,ink,7);
   text(C,641,'可随时取消',20,cream,ink,4)
  }
 }
}
function signalBadge(x,y,level){
 const color=level<0?cream:level===0?'#81f6cb':level===1?gold:'#ff9076';
 const label=level>=3?'网络波动':level===2?'高延迟':null;
 box(x-52,y-14,104,28,13,'#120f1cd9','#ffffff42',1);
 for(let i=0;i<3;i++)rect(c,x-42+i*7,y+7-(7+4*i),5,7+4*i,i<3-level?color:'#817682');
 const ms=net.link.rtt;
 text(x+12,y,level===4?'同步中':ms===null?'联机':ms>999?'999+ ms':ms+' ms',16,color);
 if(label)text(x,y+28,label,19,color,ink,5)
}
function arenaOverlay(){
 if(net.wait){
  buttons=[];
  box(C-218,308,436,92,30,'#101b2df2',gold,2);
  text(C,354,(net.wait.peer?'等待对手重连':'正在重连')+'  '+max(0,Math.ceil((net.wait.until-Date.now())/1000))+' 秒',29,cream);
  return
 }
 if(net.quit){
  buttons=[];panel('离开对战？',580,308);
  text(C,349,net.ranked?'排位开战后离开将判负':'联机对局不会暂停，离开将结束本场比赛',21,cream);
  pill('exit',C-127,440,218,64,'继续战斗','teal');
  pill('leave',C+127,440,218,64,'离开擂台','dark');
  return
 }
 if(mode==='intro'){
  c.save();c.globalAlpha=smooth(0,.144,timeIn);
  text(C,275,round===1?'匹配成功':'第 '+round+' 局',64,gold,ink,11);
  if(net.vs)text(C,359,net.vs,33,cream,ink,6);
  text(C,net.vs?413:366,'左侧 · '+hero[own().skin]+'    你是 '+(net.seat+1)+'P',net.vs?23:30,cream,ink,6);
  c.restore();
  return
 }
 if(net.page==='fight'){
  const f=own(),[x,y,k]=bodyPoint(f,f.skin===1?3.49:3.07);
  // Slide beside the cap at the far rim instead of pinning the arrow
  // through the player's head when the clock occupies the space above it.
  const side=1-smooth(136,177,y-camera.shakeY);
  const px=x-side*1.55*k,py=clamp(y-14,142,571);
  text(px,py,'我',18,cream,ink,5);
  c.save();c.translate(px,py);c.rotate(-side*1.38);
  poly(c,[[-9,14],[9,14],[0,24]],gold);c.restore();
  const level=net.link.level(Date.now());
  cachedArt('metrics',C+':'+quality.fps+':'+net.link.rtt+':'+level,()=>{
   if(quality.fps)text(C+99,107,quality.fps+' FPS',16,cream,ink,4);
   signalBadge(C-109,107,level)
  });
  return
 }
 const won=done?scores[net.seat]===2:duel.winner===net.seat,draw=!done&&duel.winner<0;
 if(!net.forfeit&&now-net.resultAt<1.18){
  endCall(duel.reason,duel.winner<0?0:winSide(),now-net.resultAt,1.18);return
 }
 panel(draw?'平 局':won?(done?'擂 主！':'拿下一局'):(done?'惜 败':'失去一局'),660,400);
 if(net.names){
  text(C-193,313,net.names[net.seat],23,cream,ink,4);
  text(C+193,313,net.names[1-net.seat],23,cream,ink,4)
 }
 text(C,313,scores[net.seat]+'  :  '+scores[1-net.seat],70,gold,ink,7);
 if(done&&net.ranked){
  const r=net.rating;
  text(C,385,(net.forfeit?'对手离开 · ':'')+(r?r.tier+'  '+r.points+' 分  ·  '+r.wins+' 胜 '+r.losses+' 负':net.unrated?'积分保存失败':'正在结算积分…'),24,cream);
  pill('again',C-129,475,229,66,'重新匹配','red',26);
  pill('leave',C+129,475,229,66,'回到大厅','teal',25);
  return
 }
 text(C,385,done?(net.gone?'对手已离开':net.vote===net.seat?'等待对方同意':net.vote!==null?'对手想再来一场':'本场结束'):'下一局即将开始',22,cream);
 if(done){
  if(!net.gone&&net.vote!==net.seat)pill('again',C-129,475,229,66,'再战一场','red',26);
  pill('leave',net.gone||net.vote===net.seat?C:C+129,475,229,66,'回到大厅','teal',25)
 }
}

let heavySince=null;
function clear(){
 front.release();
 heavySince=null;keys={};fingers={};swipes={};stick=null;last=0;taps.length=0;
 if(duel&&!duel.online)duel.clearPlayerInput()
}
function defending(){return !!keys.KeyU||Object.values(fingers).includes('guard')}
let match=null,bot=false,dialog=null;
function queue(active){
 if(match&&net?.ranked&&net.page!=='fight')disconnect();
 match=null;
 if(!active)return;
 const auth=rankAccess(),online=!!auth;
 if(boardSocket){const old=boardSocket;boardSocket=null;old.close()}
 const network=wechat&&!!syncSave;
 match={ms:0,since:null,wait:network?10000:10000+Math.random()*5000,online:false,network,
  human:network&&ranks.humanOnly,label:network?'正在登录微信':'本地练习，不计排位分'};
 if(online)joinRank(auth)
}
// A login token or an open socket is not a place in the queue. Only the
// server's waiting message starts the search timer. Never disguise a failed
// online connection as a successful match against a local CPU.
function queueFailure(reason,retry=true,renew=false){
 disconnect();
 match.online=match.fill=false;
 match.wait=Infinity;buttons=[];dirty=true;
 if(retry&&!match.retried){
  match.retried=true;match.retryAt=match.ms+800;match.label=reason+'，正在重连';
  if(renew)syncSave.renew?.()
 }else{
  match.error=true;match.label=reason+'，请返回重试'
 }
}
function joinRank(auth){
  if(match.error||match.retryAt||net)return;
  match.label='正在连接排位服';match.online=!match.network;
  if(match.network)match.wait=match.ms+10000;
  buttons=[];dirty=true;
  net={ranked:true,seat:0,code:''};
  connectArena('rank',auth)
}
function tickQueue(ms){
 if(!match||mode!=='home'||portrait)return;
 if(match.since===null||ms<match.since)match.since=ms;
 match.ms=ms-match.since;
 if(match.network){
  if(match.error)return;
  if(match.retryAt){
   if(match.ms<match.retryAt)return;
   match.retryAt=0;match.wait=match.ms+10000;match.label='正在登录微信';
   const auth=rankAccess();
   if(auth)joinRank(auth);
   else if(!platform.connectSocket)return queueFailure('当前环境不支持联机',false)
  }
  if(!net&&syncSave.loginError?.())return queueFailure(syncSave.loginError());
  if(match.ms>=match.wait)return queueFailure(net?'排位服响应超时':'微信登录超时');
  return
 }
 if(match.ms<match.wait)return;
 // Invalidate the waiting socket before starting the local simulation.
 front.reset();start(false,false,true);uiSound('start')
}
const front=require('./front.js')({c,hot,text,box,rounded,grad,line,star,pref,hero,levels,save,miniMode,queue,ranks,refreshBoard,skill,
 friendsBoard,drawPodium,caption,cachedArt,
 readWallet:()=>miniMode?platform.getStorageSync('pot2-role'):localStorage.getItem('pot2-role'),
 writeWallet:s=>syncSave?.dress?syncSave.dress(s):miniMode?platform.setStorageSync('pot2-role',s):localStorage.setItem('pot2-role',s),
 readLooks:()=>miniMode?platform.getStorageSync('pot2-outfits'):localStorage.getItem('pot2-outfits')
});
let resultPlayers=null;
function change(to){
 // Keep just a held direction across the countdown. A held attack, pause
 // or an interrupted screen must never be replayed into the new round.
 const thumb=mode==='intro'&&to==='play'?stick:null;
 if(to==='play'||to==='intro'||to==='cinema')front.clearEffects();
 if(mode==='home'||mode==='result')first=true;
 const displayFigure=to==='home'||to==='result'||to==='settings';
 if(mobile&&!miniMode&&showroom!==displayFigure){showroom=displayFigure;sizeScene()}
 if(miniMode&&to==='home'&&(quality.tier!==1||quality.hdStep)){
  quality.tier=1;quality.hdStep=quality.recovery=0;sizeScene()
 }
 dirty=true;mode=to;timeIn=0;buttons=[];clear();stick=thumb;mixLevels();
 // The deciding simulation tick is immutable during the cutaway. Settle only
 // the display poses so the winning glove, flash and jump never freeze in UI.
 resultPlayers=null;
 if(to==='result'){
  fx=[];kick=0;
  resultPlayers=duel.p.map(f=>({...f,outfit:outfitCode(f.i,f.skin),atk:null,hit:0,dash:0,flash:0,y:0,speed:0,guard:0,knee:0,liftLock:0}))
 }
}
function lessonStep(step){
 lessonRun={step,hits:0,at:duel.time};
 duel.setPractice(step===2?2:0);
 const [a,b]=duel.p;
 if(step===1||step===3){
  b.x=step===3?duel.radius-.46:.92;a.x=b.x-1.8;a.z=b.z=0;duel.facePair()
 }
 if(step===4){duel.p[1].x=2.8;duel.facePair()}
 fx=[];drill=null;first=true;clear();note(554,880,.13)
}
function checkLesson(){
 const l=lessonRun,[a,b]=duel.p;
 if(l.step===0&&hypot(a.x-b.x,a.z-b.z)<2.22)lessonStep(1);
 else if(l.step===1&&l.hits>=2)lessonStep(2);
 else if(l.step===2&&(l.dodged||l.rolled&&duel.lesson.phase==='evade'))lessonStep(3);
 else if(l.step===3&&l.cleared)lessonStep(4);
 else if((l.step===1||l.step===3)&&!a.atk&&!a.hit&&hypot(a.x-b.x,a.z-b.z)>2.45&&duel.time-l.at>1)lessonStep(l.step)
}
function home(reset=true){
 lessonRun=null;firstBout=false;
 bot=false;
 if(reset)front.reset();
 disconnect();
 if(mixer)mixer.stopVoices(false,true);
 cut=null;first=true;
 duel=new Duel(pref.skin,pref.level);duel.p.forEach((f,i)=>{f.x=i?2.14:-2.14;f.z=.02;f.dir=i?-.54:.54});
 scores=[0,0];round=1;done=false;stats=0;fx=[];kick=0;change('home')
}
home();
if(wechat&&!pref.played){
 try{if(!platform.getStorageSync('pot2-guide-v1'))front.handle('welcome')}catch{}
}
function start(training=false,again=false,substitute=again&&bot){
 lessonRun=null;bot=substitute;
 drill=null;
 cut=null;first=true;
 if(mixer){if(again)mixer.stopVoices(false,true);else mixer.reset(true)}
 if(!again){scores=[0,0];round=1;stats=0;newBout()}else round++;
 done=false;duel=new Duel(pref.skin,training?-1:firstBout?0:bot?1:pref.level);
 duel.shieldLift=wechat;
 duel.trainingGlove=front.loadout(pref.skin)%10;
 syncFocus();
 if(training)duel.p[0].chi=100;
 fx=[];kick=0;change(training?'play':'intro');music('start')
}
function pause(){if(net)return;if(mode==='play'||mode==='intro'||mode==='cinema'||mode==='showcase'){pausedFrom=mode;pausedAt=timeIn;change('pause')}}
let cookbook=false;
// Only physical navigation flies the lobby out. Room events, restores
// and scripted redirects must still be able to switch immediately.
function menuAction(id){
 if(front.crossing())return;
 const opening=mode==='home'&&front.atHome()&&
  (id==='settings'||id.startsWith('ui:')&&id!=='ui:swap');
 const closing=mode==='home'&&front.rootPanel()&&(id==='ui:back'||id==='ui:pick')||
  mode==='settings'&&front.atHome()&&id==='back'||
  mode==='lobby'&&net?.page==='menu'&&(id==='exit'||id==='pause');
 if(opening||closing){
  const destination=opening?(id==='settings'?id:wechat&&id==='ui:friends'?'lobby':id.slice(3)):
   mode==='home'?front.current():mode;
  const back=destination==='settings'?'back':destination==='lobby'?'exit':'ui:back';
  if(front.travel(destination,opening,()=>action(id),()=>action(opening?back:id))){
   dirty=true;return
  }
 }
 action(id)
}
let editingName=false;
function editNickname(){
 if(editingName)return;
 function submit(value){
  if(mode!=='home'||front.current()!=='profile')return;
  if(wechat&&syncSave?.rename){
   const name=typeof value==='string'?value.trim():'';
   const toast=title=>platform.showToast?.({title,icon:'none'});
   if(!career.validName(name))return toast('请输入1至8个汉字、字母或数字');
   if(!syncSave.session())return toast('正在登录，请稍后重试');
   toast('正在审核昵称');syncSave.rename(name,toast);return
  }
  const error=front.rename(value);
  buttons=[];dirty=true;
  if(miniMode)platform.showToast?.({title:error||'昵称已修改',icon:'none'});
  else if(error)window.alert(error)
 }
 if(!miniMode){
  const value=window.prompt('修改昵称（1至8个汉字、字母或数字）',front.nickname());
  if(value!==null)submit(value);
  return
 }
 function cancel(){
  editingName=false;
  platform.offKeyboardConfirm?.(confirmName);platform.offKeyboardComplete?.(cancel)
 }
 function confirmName(e){
  if(!editingName)return;
  cancel();submit(e.value)
 }
 function fallback(){
  cancel();
  platform.showModal?.({title:'修改昵称',editable:true,placeholderText:'1至8个汉字、字母或数字',
   success:r=>{if(r.confirm)submit(r.content)}})
 }
 if(!platform.showKeyboard||!platform.onKeyboardConfirm||!platform.onKeyboardComplete)return fallback();
 editingName=true;
 platform.onKeyboardConfirm(confirmName);platform.onKeyboardComplete(cancel);
 try{platform.showKeyboard({defaultValue:front.nickname(),maxLength:8,multiple:false,confirmHold:false,confirmType:'done',fail:fallback})}
 catch{fallback()}
}
function action(id){
 dirty=true;
 if(id==='rename'&&mode==='home'&&front.current()==='profile'){editNickname();return}
 if(id==='humanOnly'&&mode==='home'&&front.current()==='rank'){
  ranks.humanOnly=!ranks.humanOnly;buttons=[];return
 }
 if(id==='waitHuman'&&match?.fill&&net?.page==='queue'){sendNet({type:'waitHuman'});return}
 if(mode==='home'&&front.current()==='welcome'&&(id==='guide'||id==='ui:back')){
  try{if(wechat)platform.setStorageSync('pot2-guide-v1',1)}catch{}
 }
 if(mode==='home'&&id==='guide'){front.reset();start(true);lessonStep(0);return}
 if(lessonRun){
  if(id==='skipGuide'){home();return}
  if(id==='tryBout'&&lessonRun.step===4){firstBout=true;start();return}
  if(id==='restart'){start(true);lessonStep(0);return}
  if(id==='practice'||id==='layout')return;
  if(mode==='play'&&['jab','heavy','dash','super','guard','parry'].includes(id)){
   if(id!==['','jab','dash','super'][lessonRun.step])return;
   if(id==='dash'&&duel.lesson.phase==='windup')lessonRun.rolled=true
  }
 }
 if(mode==='home'&&id.startsWith('ui:')){
  if(wechat&&id==='ui:friends'){lobby(syncSave?'':'暂未连接排位服务器');return}
  const hall=front.inHall();
  front.handle(id.slice(3));
  if(!hall||!front.inHall())buttons=[];
  return
 }
 if(id==='online'&&mode==='home'){lobby();return}
 if(mode==='play'&&id==='heavy'&&duel.comboRules)heavySince=now;
 if(net&&id!=='audio'){
  if(mode==='result'){
   if(id==='home'||id==='pause'||id==='exit')id='leave';
   if(id==='start'&&(net.ranked||!net.gone&&net.vote!==net.seat))id='again';
   if(id!=='leave'&&id!=='again')return
  }
  arenaAction(id);return
 }
 if(lockedFinish()&&['restart','home','layout','start','back'].includes(id))return;
 if(id==='menuBook'&&mode==='home'){cookbook=true;change('help');return}
 if(mode==='help'&&cookbook&&/^sample[0-6]$/.test(id)){start(true);taste(Number(id.slice(-1)));return}
 if(duel.tasting&&mode==='play'){
  if(id==='nextTaste'){taste((duel.tasteIndex+1)%7);return}
  if(id==='tasteAgain'){taste(duel.tasteIndex);return}
  if(id==='zoomTaste'){duel.closeTaste=!duel.closeTaste;return}
 }
 if(id==='practice'){
  if(mode==='play'&&duel.training&&!cut){
   duel.setPractice((duel.practice+1)%(duel.shieldLift?4:3));
   kick=0;fx=[];drill=null;first=true;clear()
  }
  return
 }
 if(id==='settings'&&mode==='home'){change('settings');return}
 if(miniMode&&mode==='settings'&&id==='quality'){
  hd=pref.hd=!hd;save();
  sizeScene();
  first=true;reportedMode=null;return
 }
 if(mode!=='settings'&&['finishCam','slow','motion'].includes(id))return;
 if(id==='finishCam'){pref.finishCam=!pref.finishCam;save();return}
 if(id==='slow'){
  pref.slowMo=!pref.slowMo;syncFocus();save();
  return
 }
 if(id==='layout'){openEditor();return}
 if(id==='replay'&&pref.finishCam&&mode==='result'){openCut(true);return}
 if(id==='music'){pref.music=!pref.music;if(mixer&&!pref.music)mixer.stopVoices(true);mixLevels();save();return}
 if(id==='audio'){pref.audio=!pref.audio;audioOn();mixLevels();save();note(880,660,.13);return}
 if(id==='motion'){pref.reduce=!pref.reduce;reduced=pref.reduce;syncFocus();save();return}
 if(id==='pause'){if(mode==='pause'){change(pausedFrom);timeIn=pausedAt}else pause();return}
 if(id==='home'){home();return}
 if(id==='help'){cookbook=false;change('help');return}
 if(id==='back'){change('home');return}
 if(id==='restart'){start(duel.training,false,bot);return}
 if(mode==='home'){
  if(id==='arts'){previewArts(0);return}
  if(id==='demo'){demoCut(1);return}
  if(id==='swap')front.handle('swap')
  if(id==='level'){pref.level=(pref.level+1)%3;save()}
  if(id==='start')start();
  if(id==='train')start(true);
 }else if(mode==='result'&&id==='start'){
  if(bot&&done){home();front.handle('search')}
  else{if(done)firstBout=false;start(false,!done)}
 }
 else if(mode==='play'){
  recordTap(id);
  duel.input(id,0,id==='dash'?moveAxis():null,id==='jab'&&defending())
 }
}
function rounded(x,y,w,h,r){c.roundRect(x,y,w,h,r)}
function box(x,y,w,h,r,color,border,thick=2){
 rounded(x,y,w,h,r);c.fillStyle=color;c.fill();
 if(border){c.strokeStyle=border;c.lineWidth=thick;c.stroke()}
}
function grad(y,h,...colors){
 const g=c.createLinearGradient(0,y,0,y+h);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
}
function text(x,y,txt,size=22,fill=cream,stroke=null,width=4,align='center'){
 c.text(x,y,txt,size,fill,stroke,width,align)
}
function caption(label,kind,tone,x,y,width,age,life,side,dismiss){
 comic(c,W,reduced,label,kind,tone,x,y,width,age,life,side,dismiss)
}
function endCall(reason,side,age,life){
 const ko=reason==='击倒',out=reason==='落锅';
 const label=ko?'K.O.':out?'下锅！':'时间到';
 const dock=ko&&side&&!reduced?smooth(cut?.41:.24,cut?.91:.66,age):1;
 const full=cut?min(.79*W,1010):min(.69*W,876);
 const w=ko?mix(full,min(.486*W,748),dock):min(.39*W,529);
 const y=out?254:mix(cut?497:548,315,dock*dock);
 caption(label,ko?'ko':'headline',0,C+side*C*.446*dock,y,w,age,life,-side||1)
}
function line(points,col,w){
 c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=col;c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.stroke()
}
function star(x,y,r,color,n=4,a=0,inner=.29){
 const pts=[];for(let i=0;i<n*2;i++){const t=a+PI*i/n,s=i%2?r*inner:r;pts.push([x+s*cos(t),y+s*sin(t)])}
 poly(c,pts,color)
}
function hot(id,x,y,w,h){buttons.push({id,x,y,w,h})}
function pill(id,x,y,w,h,txt,style='dark',size=23){
 const a=style==='red',b=style==='teal',d=style==='dark';
 const scheme=a?['#f75428','#c62718','#870f17']:b?['#20b2a8','#087278','#043445']:d?['#173c4b','#071722']:['#ffefc4','#efaa56'];
 const selected=Object.values(fingers).includes(id);if(selected)y+=3;
 relief.frame(x-w/2,y-h/2,w,h,h*.44,grad(y-h/2,h,...scheme),b?'#a6f3d8':gold,selected?1:4);
 if(d||a||b)relief.type(x,y-1,txt,size);
 else text(x,y-1,txt,size,ink);
 hot(id,x,y,w,h+6)
}
function panel(title,w,h){
 const close=mode==='pause'?'pause':net?(net.quit||net.page==='keypad'?'exit':null):'back';
 if(close)dialog={w,h,close};
 if(mode!=='settings')rect(c,0,0,W,H,'#160e1ed1');
 const t=360-h/2;
 relief.frame(C-w/2,t,w,h,41,grad(t,h,'#143e4a','#0b2532','#061327'),gold,8);
 for(const s of [-1,1]){
  const x=C+s*w*.43;
  engraving.nick(c,x,t+56,-s*w*.22,5,2.9,'#efa753');
  engraving.nick(c,x-s*w*.04,t+63,-s*w*.145,2,1.6,'#ffdd8b');
  star(x,t+55,7,gold)
 }
 relief.type(C,t+62,title,41)
}
function help(){
 panel('招式表',820,590);
 const lines=[
  ['移动','W A S D  /  摇杆','自动面向对手，可后退或横移'],
  ['轻拳','J × 3','直拳 → 摆拳 → 升龙，连按衔接'],
  ['专属','J · J · K','两拳命中后按重 · '+finishNames[pref.skin]],
  ['重拳','K','点按出拳，长按蓄力自动出拳破防'],
  ['闪避','方向 + L','亮圈可二闪，精准闪避后按重反击'],
  ['格挡','按住 U',wechat?'按住防再按拳破防':'按住防再按拳，触屏也可按防后上滑'],
  ['奥义','I','脚下金格从正前方亮起，满圈可放'],
  ['护盾','松开防御恢复','精准格挡后按拳追击，按重击退'],
  ['锅沿','蒸汽救场','体力超过 35 可弹回一次，奥义无视救场'],
  ['胜负','三局两胜','落锅或体力耗尽算负，超时比剩余体力']
 ];
 if(wechat)lines.push(['弹反','防键上滑','接第三击或闪避反击，再点处决或改接拳']);
 lines.forEach(([a,b,d],i)=>{let y=170+i*(wechat?36:40);
  if(mobile&&i<10)b=['左摇杆','拳 × 3','拳 · 拳 · 重','重','方向 + 闪','按住防','绝','松开防御恢复','蒸汽救场','三局两胜'][i];
  text(C-363,y,a,22,gold,null,0,'left');text(C-250,y,b,20,'#9deee2',null,0,'left');text(C-65,y,d,19,cream,null,0,'left')
 });
 pill('back',C,595,200,52,'知道了','red')
}
function settingsPanel(){
 panel('游 戏 设 置',704,630);
 const option=(id,y,label,hint,on)=>{
  const x=C+230,pressed=Object.values(fingers).includes(id);
  box(C-310,y-35,620,70,19,pressed?'#7e423b':'#321725a8','#965448',1.4);
  text(C-287,y-12,label,23,cream,null,0,'left');
  text(C-287,y+15,hint,17,'#f1c295',null,0,'left');
  box(x-54,y-21,108,42,21,on?'#0a8b81':'#532438',on?'#73f4d5':'#c29281',2);
  circle(c,x+(on?31:-31),y,15,on?'#fff2bd':'#d9b9a0');
  text(x+(on?-15:15),y,on?'开':'关',20,cream);
  hot(id,C,y,620,70)
 };
 option('finishCam',180,'最后一击动画',pref.finishCam?'决胜时播放特写，结算后可以回看':'跳过特写，普通攻击击倒，奥义击飞',pref.finishCam);
 option('slow',258,'战斗慢放',reduced?'震屏关闭时暂停慢放，保留你的选择':'精准防御、救场和伤势特写时放慢速度',pref.slowMo);
 option('motion',336,'震屏与动效','关闭后画面不再推近，减少翻转和残影',!reduced);
 option('audio',414,'总声音','控制打击音效、按键提示音和配乐',pref.audio);
 option('music',492,'背景配乐',pref.audio?'大厅、对战和结算时播放背景音乐':'总声音已关，开启后恢复配乐设置',pref.music);
 if(miniMode){
  pill('layout',C-212,596,192,60,'按键布局','paper',24);
  pill('quality',C,596,200,60,hd?'画质 · 高清':'画质 · 流畅','teal',23);
  pill('back',C+212,596,192,60,'完 成','red',27)
 }else{
  pill('layout',C-148,596,245,60,'按键布局','paper',24);
  pill('back',C+140,596,274,64,'完 成','red',27)
 }
}
function panelMenu(){
 if(mode==='pause'){
  panel('比 赛 暂 停',544,450);
  pill('audio',C-111,284,198,56,pref.audio?'声音 开':'声音 关','dark',22);
  pill('music',C+111,284,198,56,pref.music?'配乐 开':'配乐 关','dark',22);
  pill('pause',C,387,336,72,'继续游戏','red',30);
  if(lockedFinish()){text(C,494,'继续后将从暂停处播放决胜一击',20,cream);return}
  pill('restart',C-111,490,198,56,'重新开始','paper',21);
  pill('home',C+111,490,198,56,'返回首页','dark',21);
 }
}
function menuIcon(k,x,y,size){
 c.model('Food'+k,x-size/2,y-size/2,size,size)
}
function menuBook(){
 panel('沸腾开饭',1020,656);
 text(C,144,'靠近自动拾取  ·  吞咽需 0.35 秒  ·  出拳或闪避会放弃食材，挨打会吐出  ·  同类效果刷新时间',20,cream);
 for(let k=0;k<7;k++){
  const [name,label,hint,col]=dishes[k],rare=k===6,instant=k===3||k===4;
  const x=C-470+(rare?0:k%2*476),y=173+Math.floor(k/2)*99;
  const w=rare?940:464;
  box(x,y,w,89,22,rare?grad(y,89,'#a45819','#673312'):'#321824da',rare?'#ffd661':'#8f5146',2);
  circle(c,x+51,y+44,37,'#190e1e99');menuIcon(k,x+51,y+44,81);
  const start=x+101;
  text(start,y+28,name,24,col,null,0,'left');
  text(start+(rare?117:84),y+28,label,18,gold,null,0,'left');
  text(start,y+61,hint,19,cream,null,0,'left');
  const end=x+w-48;
  box(end-32,y+14,64,29,14,rare?'#ffdb68':'#603134');
  text(end,y+29,instant?'即时':'5 秒',17,rare?ink:cream);
  if(rare)text(x+w-106,y+46,'稀有掉落  5%',24,'#fff698',ink,3,'right')
 }
 text(C,580,'点选食材可进入试吃训练。实战中，食材落地 6 秒后消失。',18,'#f2caa0');
 for(let k=0;k<7;k++)hot('sample'+k,k===6?C:C-238+k%2*476,217+Math.floor(k/2)*99,k===6?940:464,89);
 pill('back',C-135,633,233,55,'返回首页','paper',22);
 pill('sample0',C+135,633,233,55,'试吃训练','red',23)
}
function taste(k){
 const f=duel.p[0];
 if(f.eat||duel.food.length||duel.practice)return;
 duel.tasting=true;duel.tasteIndex=k;
 if(k===3||k===6)f.hp=f.trail=MAX_HP-30;
 if(k===4)f.chi=70;
 duel.popFood(k,f.x,f.z,atan2(f.x,f.z));
}
function buffet(f){
 if(duel.winner!==null)return;
 const right=hudRight(f.i),s=right?-1:1;let x=right?W-137:137;
 const info=f.flavour,age=info?duel.time-info.at:Infinity;
 let shown=0;
 for(let i=0;i<7;i++){
  const left=f.buff[i],flash=age<1.24&&info.k===i;
  if(!left&&!flash)continue;
  const col=dishes[i][3],end=x+s*76;
  const inc=flash?(i===3?info.hp:Math.round(info.chi)):0;
  const label=left?dishes[i][4]+' '+Math.ceil(left):i===4&&f!==own()?'回气':inc?'+'+inc:'已满';
  const y=shown>=3?207:160;
  box(min(x,end)-19,y-18,112,38,18,'#281323e9',col,1.8);
  menuIcon(i,x,y,43);text(x+49*s,y,label,18,cream);
  if(left)box(min(x,end)+16,y+14,60*(left/BUFF),3,1,col);
  shown++;x+=s*(shown===3?-240:120)
 }
 if(f.eat||age<1.02){
  const k=f.eat?f.eat.k:info.k,[name,label,,col]=dishes[k];
  const X=right?W-193:193,Y=shown>3?255:shown?210:161;
  const tag=f.eat?'吃'+name:label;
  box(X-77,Y-18,154,36,18,'#351a26f2',col,2);
  menuIcon(k,X-53,Y,38);text(X+14,Y,tag,19,col);
  if(f.eat)box(X-60,Y+18,120*(1-f.eat.left/BITE),4,2,col)
 }
}
function dinnerCall(){
 if(duel.tasting){
  const k=(duel.tasteIndex+1)%7;
  const close=duel.closeTaste,x=C+196;
  pill('zoomTaste',x,164,148,45,close?'返回全景':'特效近看','paper',19);
  if(!duel.food.length&&!duel.p[0].eat){
   pill('nextTaste',close?x:C,close?222:164,204,45,'试吃  ·  '+dishes[k][0],'teal',19);
   if(close)pill('tasteAgain',x,280,151,45,'再吃一次','red',19)
  }
  return
 }
 if(duel.training)return;
 // If a fighter obscures a landed dish, keep a small marker over its plate.
 for(const d of duel.food){
  if(d.age<d.air+.32)continue;
  const [x,y]=project(d.x,.6,d.z);
  if(duel.p.some(f=>{
   const [X,Y,k]=bodyPoint(f,1.18);
   return f.z>d.z&&Math.abs(X-x)<.9*k&&Math.abs(Y-y)<1.26*k
  })){
   circle(c,x,y,20,ink);circle(c,x,y,18,dishes[d.k][3]);menuIcon(d.k,x,y,39)
  }
 }
 // A full network snapshot may contain an airborne dish but no boil event.
 if(net)for(const d of duel.food)if(d.age<d.air+.44&&!fx.some(e=>(e.type==='boil'||e.type==='spit')&&e.k===d.k)){
  caption(d.toss?'掉出来了，快抢！':dishes[d.k][0]+'出锅啦！','meal',0,C,201,322,d.age,d.air+.44);
  break
 }
}
// Leave space for the WeChat capsule and portrait on both sides.
function gaugeEdge(){
 return wechat?max(82,menuInset+60):82
}
function gauge(f){
 let right=hudRight(f.i),skin=f.skin,b=skin===1,s=right?-1:1,edge=gaugeEdge(),x=right?W-edge:edge,y=73;
 c.save();c.translate(x,y);c.scale(s,1);
 const w=min(C-edge-166,548),p=f.hp/duel.maxHp;
 // Double lip and a dark trough. Retain the exact life and damage
 // widths and mirror the whole gauge using the existing side selection.
 box(11,-17,w+9,39,13,'#130c16',ink,4);
 box(12,-20,w+7,37,12,grad(-20,37,'#180d16','#462128'),grad(-20,37,'#ffe9b3','#f6ac4a','#9b512a'),3.2);

 if(f.trail>0)box(17,-15,max(1,w*f.trail/duel.maxHp-3),27,10,'#fff5bc');
 if(f.hp>0){
  const width=max(1,(w-3)*p);
  box(17,-15,width,27,8,b?grad(-15,27,'#75f8d9','#12baaf','#047987','#014556'):grad(-15,27,'#ffb162','#f34821','#c4201b','#861027'));
  if(width>22){
   line([[24,-12],[14+width,-12]],'#fff2c9ba',1.5);
   engraving.nick(c,14+width,-13,-13,23,2.55,'#fffbc784');
   engraving.nick(c,8+width,-12,-9,15,.9,'#fffbd999')
  };
  for(let i=1;i<10;i++){
   const px=17+i*(w-3)/10;
   poly(c,[[px-6,12],[px-4,12],[px+5,-15],[px+3,-15]],'#210f1b6a')
  }
 }
 circle(c,0,3,52,'#100a13');circle(c,0,0,51,ink);
 circle(c,0,0,48.5,grad(-48,96,'#fff3c2','#ffbc5b','#984420'));
 circle(c,0,0,45.5,ink);circle(c,0,0,43.5,b?'#136a70':'#aa271d');
 c.restore();
 c.save();c.beginPath();c.arc(x,y,44,0,T);c.clip();
 const dressed=front.portrait(skin,outfitCode(f.i,skin));
 c.translate(x,y);c.scale(s*(b?-1:1),1);
 if(skin===2)c.model('Jade0',-62,-58,124,124,dressed);
 else c.model('Hero'+skin,b?-51:-75,-59,126,126,dressed);
 c.restore();
 const align=right?'right':'left';
 const name=net?.names?.[f.i];
 const label=name||hero[skin]+'   '+(net?(f.i===net.seat?'我方':net.bot?'陪练':'对手'):(f.i?'CPU':'玩家'));
 const size=name?min(22,max(90,w-148)/c.measure(name,1)):22;
 text(x+s*59,33,label,size,cream,ink,4,align);
 if(!duel.training&&f.lifeline&&f.hp>35){
  const ax=x+s*min(name?83+c.measure(name,size):229,w-65);
  for(let j=-1;j<=1;j++)line([[ax+9*j,41],[ax+9*j+3,34],[ax+9*j-2,28],[ax+9*j,22]],'#ffe892',3)
 }
 for(let i=0;i<2;i++){
  const px=x+s*(w-11-i*28);
  star(px,34,12,ink,4,0,.72);star(px,33,10,gold,4,0,.72);
  star(px,33,8,i<scores[f.i]?'#ffe576':'#3e1725',4,0,.72);
  if(i<scores[f.i])star(px,32,6,'#fff5d4')
 }
}
function shieldMeter(f){
 if(duel.winner===null&&(f.guard||f.shield<100)){
  const right=hudRight(f.i),s=right?-1:1,edge=gaugeEdge(),x=right?W-edge:edge,w=min(C-edge-166,548);
  const lock=f.guardLock>0,q=lock?1-f.guardLock/GUARD_LOCK:f.shield/100;
  const tint=lock?'#ff6b51':q<=.40?'#ffb347':'#62f2cf';
  const gx=x+s*(w-148),left=right?gx-140:gx;
  box(left-1,118,142,13,6,ink,ink,2.2);
  box(left,119,140,10,5,'#331528',gold,1.4);
  if(q>0)box(left+2+(right?136*(1-q):0),121,136*q,6,3,grad(121,6,'#ffefc6',tint,lock?'#ab3423':'#117879'));
  text(gx-s*8,124,lock?'破防 '+f.guardLock.toFixed(1)+'s':'盾 '+Math.ceil(f.shield),16,tint,ink,4,right?'left':'right')
 }
}
// The editor and combat share the same geometry in 720-unit landscape space.
// Preserve distances to either edge for thumb controls on other aspect ratios.
let editor=null,livePad=null;
const padDefs=[
 ['stick','移动轮盘','',135,567,91],['jab','拳','J',-101,592,65],
 ['heavy','重','K',-149,465,51],['dash','闪','L',-232,617,50],
 ['super','绝','I',-265,493,47],['guard','防','U',-343,585,44]
];
const padNames=['移动轮盘','轻拳','重拳','闪避','奥义','防御'];
function boundButton(p){
 const pad=p.r+16;
 p.x=clamp(p.x,pad,W-pad);p.y=clamp(p.y,154+pad,H-pad)
}
function intersects(p,other){
 return hypot(p.x-other.x,p.y-other.y)<p.r+other.r+9-.01
}
function arrange(items,priority=0){
 // Keep the selected button under the thumb. Only shift colliding neighbors.
 const order=[items[priority],...items.filter((p,i)=>i!==priority)],placed=[];
 for(const p of order){
  boundButton(p);
  if(placed.some(o=>intersects(p,o))){
   let best=Infinity,target=null;
   const tryPoint=(x,y)=>{
    const pt={x,y,r:p.r};boundButton(pt);
    const dist=(pt.x-p.x)**2+(pt.y-p.y)**2;
    if(dist<best&&placed.every(o=>!intersects(pt,o))){target=pt;best=dist}
   };
   for(const o of placed){
    const angle=atan2(p.y-o.y,p.x-o.x);
    for(let j=0;j<64;j++){
     const a=angle+j*PI/32,gap=p.r+o.r+9;
     tryPoint(o.x+cos(a)*gap,o.y+sin(a)*gap)
    }
   }
   if(!target)for(let y=154;y<=H+15;y+=16)for(let x=0;x<=W+15;x+=16)tryPoint(x,y);
   if(target)Object.assign(p,target)
  }
  placed.push(p)
 }
 return items
}
function readPad(data){
 const width=data&&Number.isFinite(data.width)&&data.width>=1280&&data.width<=1692?data.width:W;
 // Undo only the previous six-button preset, preserving custom layouts.
 const shifted=wechat&&data?.parry&&padDefs.slice(1).every(([id,,,x,y])=>{
  const a=data[id];return a?.[0]===width+x+16&&a[1]===y-36&&a[2]===1
 });
 return arrange(padDefs.map(([id,tag,key,x,y,r])=>{
  const a=data&&(!shifted||id==='stick')&&data[id];
  if(Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)){
   const left=a[0],right=width-left;
   x=left<390?left:right<390?W-right:390+(left-390)*(W-780)/(width-780);
   y=a[1];r*=clamp(a[2],.65,1.5)
  }else if(x<0)x+=W;
  return {id,tag,key,x,y,r}
 }))
}
function packPad(items,width){
 const data={width};
 items.forEach((p,i)=>{data[p.id]=[p.x,p.y,p.r/padDefs[i][5]]});
 return data
}
function currentPad(){
 if(editor){
  if(editor.width!==W){
   editor.items=readPad(packPad(editor.items,editor.width));editor.width=W;editor.drag=null
  }
  return editor.items
 }
 if(!livePad||livePad.width!==W)livePad={width:W,items:readPad(pref.pad)};
 return livePad.items
}
function openEditor(){
 if(mode!=='settings')return;
 editor={from:mode,selected:0,items:readPad(pref.pad),width:W,drag:null};
 change('layout')
}
function leaveEditor(commit){
 const from=editor.from;
 if(commit){
  pref.pad=packPad(arrange(currentPad(),editor.selected),W);
  livePad=null;save()
 }
 editor=null;change(from)
}
function resizeSelected(factor){
 const e=editor,p=currentPad()[e.selected];
 p.r=padDefs[e.selected][5]*clamp(Math.round(factor*20)/20,.65,1.5);
 boundButton(p)
}
function editPointer(id,x,y,kind){
 const e=editor,items=currentPad();
 if(e.drag){
  const d=e.drag;
  if(id!==d.id)return;
  if(kind<0){arrange(items,e.selected);e.drag=null;return}
  if(d.slider)resizeSelected(.65+.85*sat((x-C+146)/292));
  else{
   const p=items[e.selected];p.x=x-d.ox;p.y=y-d.oy;boundButton(p)
  }
  return
 }
 if(kind!==1)return;
 const button=buttons.find(b=>abs(x-b.x)<b.w/2+3&&abs(y-b.y)<b.h/2+3);
 if(button){
  const k=button.id;
  if(k==='apply'||k==='cancel'){leaveEditor(k==='apply');return}
  if(k==='default'){e.items=readPad(null);e.selected=0;return}
  if(k==='mirror'){for(const p of items)p.x=W-p.x;return}
  if(k==='minus'||k==='plus'){
   const i=e.selected;
   resizeSelected(items[i].r/padDefs[i][5]+(k==='plus'?.05:-.05));arrange(items,i)
  }
  return
 }
 if(abs(x-C)<=160&&abs(y-103)<34){
  e.drag={id,slider:true};resizeSelected(.65+.85*sat((x-C+146)/292));return
 }
 const i=closestPad(items,x,y);
 if(i<0)return;
 const p=items[i];e.selected=i;e.drag={id,ox:x-p.x,oy:y-p.y}
}
function closestPad(items,x,y){
 let index=-1,nearest=Infinity;
 items.forEach((p,i)=>{
  const d=hypot(x-p.x,y-p.y)-p.r;
  if(d<=10&&d<nearest){nearest=d;index=i}
 });
 return index
}
function layoutScreen(){
 const e=editor,items=currentPad(),i=e.selected,p=items[i],scale=p.r/padDefs[i][5];
 const collides=items.some(o=>o!==p&&intersects(p,o));
 rect(c,0,0,W,H,'#1d101ecc');
 for(let x=C%48;x<W;x+=48)for(let y=178;y<H;y+=48)circle(c,x,y,1.45,'#ffdfac4a');
 line([[C,154],[C,H]],'#fff0be37',1.5);
 rect(c,0,0,W,153,grad(0,153,'#472431','#211421'));
 line([[0,153],[W,153]],'#ffce796b',2);
 text(40,46,'按键布局',34,gold,ink,3,'left');
 pill('cancel',270,46,117,45,'取消','dark',21);
 pill('default',102,108,141,46,'恢复默认','dark',20);
 pill('mirror',261,108,141,46,'左右互换','dark',20);
 text(C,44,padNames[i]+'    '+Math.round(scale*100)+'%',27,cream);
 pill('minus',C-197,102,57,54,'−','paper',34);
 pill('plus',C+197,102,57,54,'+','paper',32);
 box(C-146,97,292,11,6,'#170e1c','#83575a',1.5);
 const u=sat((scale-.65)/.85)*292;
 if(u>0)box(C-146,97,u,11,5,'#ffbd54');
 const knob=C-146+u;
 circle(c,knob,103,17,cream);circle(c,knob,103,11,'#f57126');
 pill('apply',W-138,102,206,62,'保存布局','red',25);
 text(C,193,collides?'松手后，相邻按键会自动让开':'拖动调整位置，选中后滑动上方滑杆调大小',21,cream,ink,4);
 pad();
 const ringCol=collides?'#ff9968':'#ffdf84';
 ring(p.x,p.y,p.r+9,1,ringCol,3);
 for(let j=0;j<4;j++){
  const a=j*PI/2,x=p.x+cos(a)*(p.r+9),y=p.y+sin(a)*(p.r+9);
  circle(c,x,y,5.8,ringCol);circle(c,x,y,3,'#fffdf4')
 }
}
// Retain static labels, strokes and controls in their own GPU buffers.
// Only rebuild a list when its geometry or content changes.
// Keep the live thumb, cooldown arcs, flashes and combat effects per-frame.
const hudArt=new Map();
function cachedArt(id,key,draw){
 if(editor||cut){draw(c);return}
 let slot=hudArt.get(id);
 if(!slot){slot={layer:paper.layer()};hudArt.set(id,slot)}
 if(slot.key!==key){
  const main=c,before=buttons.length;
  c=slot.layer.ctx;c.clearRect();
  try{draw(c)}finally{c=main}
  slot.key=key;slot.hot=buttons.slice(before)
 }else if(slot.hot.length)buttons.push(...slot.hot);
 c.insert(slot.layer)
}
function stickPlate(){
 circle(c,0,3,93,'#110a16a8');circle(c,0,0,89,'#a4714d4d');
 ring(0,0,89,1,'#ffd790d6',2);ring(0,0,83,1,'#080812a3',2.4);
 ring(0,0,52,1,'#09081266',4);
 for(let i=0;i<8;i++){
  const t=PI*i/4;c.save();c.translate(70*cos(t),70*sin(t));c.rotate(t);
  poly(c,[[10,1],[-5,-9],[-5,10]],ink);
  poly(c,[[8,0],[-4,-6],[-4,6]],'#ffe6b9d9');c.restore()
 }
}
const finishBase=['#a51e11','#075099','#00644e'];
function finishEmblem(skin,x,y,r){
 c.save();c.translate(x,y);c.scale(r/50,r/50);
 if(skin===0){
  // Three tapered flames around a white-hot core.
  poly(c,[[-22,4],[-25,-12],[-10,-4],[-1,19],[-14,15]],'#ff9e22');
  poly(c,[[-14,7],[1,-25],[13,-5],[9,15],[-4,19]],'#ffbf27');
  poly(c,[[2,17],[21,-15],[20,6],[12,15]],'#ff9223');
  poly(c,[[-9,11],[2,-10],[5,4],[10,1],[6,15],[-3,19]],'#fff8af');
  star(15,-20,6,'#ffffef')
 }else if(skin===1){
  c.rotate(-.48);
  crescent(0,0,27,.57,-.35,4.35,10,'#68f8ff');
  crescent(0,0,23,.58,2.85,3.17,8,'#ffffff');
  crescent(1,0,15,.51,-.74,3.08,6,'#d6ffff');
  star(21,1,8,'#fffde3')
 }else{
  for(let i=0;i<3;i++){
   c.rotate(T/3);
   crescent(0,0,23,1,.2,1.69,6,'#7dffbc');
   teaLeaf(12,-3,14,.89,false)
  }
  star(0,0,7,'#fff69b')
 }
 c.restore()
}
function canExecute(f){
 return duel.shieldLift&&duel.p[1-f.i].knee===1&&!f.atk&&!f.dash&&!f.eat&&!f.hit&&!f.guardLock
}
// Fade the enamel, not the touch target. Reuse the cached vector batches
// while a fighter passes behind the controls on a narrow phone.
const keyTracks=padDefs.map(()=>({x:0,y:0,s:1,a:1}));
function padExposure(x,y,r,p){
 const dy=max(0,abs(y-p[1])-.61*p[2]);
 return smooth(-.30,1.36,(hypot(x-p[0],dy)-r)/p[2])
}
function pad(){
 const items=currentPad(),base=items[0],j=stick||base;
 const [a,b]=duel.p,live=!editor&&!cut;
 const pa=bodyPoint(a,1.19),pb=bodyPoint(b,1.19);
 const light=(x,y,r)=>live?min(padExposure(x,y,r,pa),padExposure(x,y,r,pb)):1;
 const plate=light(j.x,j.y,base.r);
 c.save();c.translate(j.x,j.y);c.scale(base.r/91,base.r/91);
 c.globalAlpha*=.36+.64*plate;
 stickPlate();
 c.globalAlpha*=.34+.66*plate;
 const u=(j.dx||0)*55,v=(j.dz||0)*55;
 circle(c,u,v+4,39,'#160c17ce');circle(c,u,v,37,ink);
 circle(c,u,v,34,grad(v-34,68,'#ffeab5','#d58a48','#7e3529'));
 circle(c,u,v,30,ink);circle(c,u,v,28,grad(v-29,57,'#40636d','#163b48','#041928'));
 crescent(u,v,24,1,-1.72,1.56,2.4,'#ffe6a1');
 ring(u,v,18,1,'#b8eddd49',1.4);
 c.restore();
 const f=own();
 for(let i=1;i<items.length;i++){
  const {id,tag,key,x,y}=items[i];
  const lift=!editor&&id==='guard'&&duel.shieldLift;
  const execute=lift&&canExecute(f);
  const pursuit=!editor&&duel.dodgeChoice&&f.perfect>0&&!f.parried&&id==='heavy';
  const follow=!editor&&id==='dash'&&f.dashWindow>0;
  const chain=!editor&&duel.comboRules&&!f.perfect&&!f.hit&&!f.dash&&f.chainTime>0;
  const nextJab=chain&&id==='jab'&&f.chain===1&&f.guard<.14;
  const finish=chain&&id==='heavy'&&f.chain===2&&f.atk?.id!=='fin';
  const hint=execute?'#ffcd46':follow?'#68ffed':pursuit?'#ffdb52':nextJab?'#fff3a7':finish?finishInk[f.skin]:
   !editor&&duel.comboRules&&f.perfect&&f.parried&&(id==='jab'||id==='heavy')?'#ffdb52':null;
  const r=items[i].r*(hint?1.05:1);
  const visible=light(x,y,r),layer=keyTracks[i];
  layer.a=.055+.945*visible*visible;
  const alpha=c.globalAlpha;
  c.globalAlpha*=.30+.70*visible;
  if(hint){
   circle(c,x,y,r+10+(reduced?0:3*sin(now*17)),hint+'52');ring(x,y,r+5,1,hint,4);
   if(!reduced)star(x+(r+5)*cos(now*6),y+(r+5)*sin(now*6),9,'#ffffe5',4,now*5)
  }
  const ready=id==='super'&&(editor||f.chi>=100);
  const down=Object.values(fingers).includes(id)||net?.pressed?.[id]>now;
  const cooling=!editor&&id==='dash'&&!follow&&f.cd>0&&(f.secondDash||net?.coolUntil>now);
  const dark=id==='super'&&!ready;
  if(ready&&!editor)circle(c,x,y,r+11+5*sin(now*9),'#ffbf418a');
  const prompt=execute?'处决':follow?'二闪':pursuit?'反':!editor&&id==='guard'&&f.guardLock?'裂':!editor&&id==='jab'?(f.perfect&&(f.parried||!duel.dodgeChoice)?'反':f.guard>=.14?'破':''):'';
  const sub=cooling?(Math.ceil(f.cd*10)/10).toFixed(1)+'s':!editor&&(!mobile||dark)?(dark?Math.floor(f.chi)+'%':key):'';
  cachedArt(id,[x,y,r,ready,prompt,sub,finish?f.skin:-1].join(),()=>{
   if(live)c.track(layer);
   circle(c,x,y+5,r+3,'#0c0913e6');circle(c,x,y,r+3,ink);
   circle(c,x,y,r,grad(y-r,2*r,'#ffedbb',ready?'#ffda52':'#e1a462','#884735'));circle(c,x,y,r-2.5,ink);
   if(execute){
    circle(c,x,y,r-3,grad(y-r,2*r,'#ffc328','#d13a17','#851325'));
    text(x,y,prompt,r*.54,cream,ink,4);
    return
   }
   if(finish){
    circle(c,x,y,r-3,grad(y-r,2*r,hint,finishBase[f.skin],ink));
    finishEmblem(f.skin,x,y-r*.16,r);
    text(x,y+r*.49,mobile?'重':key,r*.36,cream,ink,3);
    return
   }
   const pigment=id==='jab'?['#f86433','#c32a1c','#800f15']:id==='heavy'?['#d34a25','#992017','#570d1d']:
    id==='dash'?['#14b6ab','#05656b','#073345']:ready?['#ffdc54','#fc8315','#c52b11']:['#355867','#102a36','#091926'];
   circle(c,x,y,r-4.5,grad(y-r,2*r,...pigment));
   crescent(x,y,r-7,1,-2.36,1.77,r*.048,'#fff9c49e');
   crescent(x,y,r-6.5,1,.75,1.89,r*.085,'#1d0d218c');
   for(let j=0;j<3;j++){
    const offset=j*r*.082;
    engraving.nick(c,x-r*.752+offset,y+r*.26,-.01*r+r*.21,-r*(j===1?.34:.26),1.1,'#150b1bc5')
   }
   relief.type(x,y-(editor||mobile&&!dark&&!cooling?0:min(7,.15*r)),prompt||tag,r*.60);
   if(sub)text(x,y+r*.49,sub,min(18,r*.36),gold)
  });
  if(visible<1){
   c.save();c.globalAlpha=alpha*.62*(1-visible);
   ring(x,y,r,1,cream,2.2);
   text(x,y,prompt||tag,r*.54,cream,ink,2);
   c.restore()
  }
  if(finish){
   const end=T*sat(f.chainTime/duel.chainWindow)-PI/2;
   ring(x,y,r-5,1,ink,7);
   c.beginPath();c.arc(x,y,r-5,-PI/2,end);c.lineWidth=5;c.strokeStyle=hint;c.stroke();
   if(!reduced)star(x+(r-5)*cos(end),y+(r-5)*sin(end),7,cream)
  }
  if(lift&&(f.liftCD>0||execute)){
   const k=sat(execute?duel.p[1-f.i].hit/duel.kneelDuration:1-f.liftCD/LIFT_CD);
   c.beginPath();c.arc(x,y,r-3,-PI/2,T*k-PI/2);c.lineWidth=5;c.strokeStyle=execute?'#fff88c':'#75fff6';c.stroke()
  }
  if(!editor&&(id==='super'||id==='dash')){
   const k=id==='super'?f.chi/100:follow?f.dashWindow/DASH_WINDOW:1-f.cd/f.dashCooldown;
   c.beginPath();c.arc(x,y,r-3,-PI/2,T*k-PI/2);c.lineWidth=6;c.strokeStyle=id==='super'?'#ffca39':cooling&&f.secondDash?'#ffac56':'#89fff0';c.stroke()
  }
  if(down)circle(c,x,y,r-5,'#ffffbb55');
  if(!editor&&id==='heavy'&&f.atk?.charged&&!f.atk.fired){
   c.beginPath();c.arc(x,y,r+4,-PI/2,T*f.atk.age/f.atk.m[0]-PI/2);
   c.lineWidth=6;c.strokeStyle='#ffdd58';c.stroke()
  }
  if(prompt&&!hint)ring(x,y,r+4,1,f.perfect?'#73fff2':'#ffcd54',4);
  c.globalAlpha=alpha;
 }
}
function coaching(){
 const t=duel.lesson,r=duel.report;
 let line;
 if(t.phase==='ready')line='准备接重拳   '+t.left.toFixed(1)+' 秒';
 else if(t.phase==='windup'){
  const move=duel.p[1].atk,remain=move?move.m[0]-move.age:moves.heavy[0];
  line=remain>.135?'等拳靠近…':'现在按防或闪！'
 }else if(t.phase==='reply')line=own().atk?'反击出手':(own().parried?'按拳或重反击  ':'按重反击  ')+own().perfect.toFixed(2)+' 秒';
 else if(t.phase==='success'){
  const ms=Math.round(1000*t.press);
  line=t.defense+(t.heavy?'重拳':'')+'反击命中   ·   '+(ms<0?'提前出招 '+(-ms)+' 毫秒':ms?'出招用时 '+ms+' 毫秒':'同帧出招')
 }else if(t.phase==='early'){
  const delay=10*Math.round((t.lead-.09)*100);
  line='格挡偏早   ·   下次晚按约 '+delay+' 毫秒'
 }
 else line={light:'拳可接连招，精准闪避后按重反击',hit:'被击中，试着提前按防或闪',interrupt:'先接招，再出拳',evade:'已躲开，靠近对手试试精准回避',late:t.defense==='闪避'?'错过反击，精准闪避后立即按重':'错过反击，精准格挡后按拳或重',offAxis:'对手已侧移，试试提前反击',short:'反击距离不够，靠近后再试'}[t.phase];
 text(C,137,line,23,t.phase==='success'?'#87ffdf':gold,ink,5);
 text(C,166,'来拳 '+r.attempts+'    精准 '+r.perfect+'    反击命中 '+r.converts+'    最佳连续 '+r.best,17,cream,ink,4)
}
function scoreboard(){
 rect(c,0,0,W,143,grad(0,143,'#23173198','#35153000'));
 duel.p.forEach(gauge);
 circle(c,C,72,55,ink);circle(c,C,69,54,ink);
 circle(c,C,69,51,grad(18,102,'#fff4c3','#f4af4c','#99532c'));circle(c,C,69,48,ink);
 circle(c,C,69,45,grad(24,90,'#773531','#3b1722','#1d101f'));
 crescent(C,69,43,1,-2.06,1.57,1.7,'#ffcd8e9c');
 const sec=max(0,Math.ceil(duel.duration-duel.time));
 if(lessonRun){
  text(C,55,'入门',23,cream);text(C,86,Math.min(4,lessonRun.step+1)+' / 4',19,gold)
 }else if(duel.training){
  text(C,56,duel.tasting?'试吃':['木桩','持防','反击','弹反'][duel.practice],25,cream);
  text(C,85,mobile?'点此切换':'G 切换',15,gold);
  if(mode==='play')hot('practice',C,69,96,94)
 }else{
  relief.type(C,61,String(sec),44,sec<=10?'#ff9b67':cream);
  text(C,96,'第 '+round+' 局',15,gold)
 }
 if(mode==='play'&&duel.winner===null){
  pill('audio',C-99,67,55,42,pref.audio?'声':'静','dark',19);
  pill('pause',C+99,67,55,42,net?'退':'Ⅱ','dark',21)
 }
}
function hud(){
 const [a,b]=duel.p;
 const active=mode==='play'&&duel.winner===null;
 if(active&&!duel.training&&a.hp===a.trail&&b.hp===b.trail){
  const held=Object.values(fingers);
  const key=[W,gaugeEdge(),a.skin,b.skin,outfitCode(0,a.skin),outfitCode(1,b.skin),a.hp,b.hp,a.lifeline,b.lifeline,...scores,
   round,Math.ceil(duel.duration-duel.time),
   net?net.seat:-1,net?.bot,net?.vs,pref.audio,held.includes('audio'),held.includes('pause')].join();
  cachedArt('score',key,scoreboard)
 }else scoreboard();
 duel.p.forEach(shieldMeter);duel.p.forEach(buffet);
 if(active){
  pad();
  if(lessonRun){
   const {step,hits}=lessonRun,cue=step===2&&duel.lesson.phase==='windup';
   const tip=['向右推摇杆，靠近对手','连续点「拳」命中两次  '+hits+' / 2',cue?'现在点「闪」！':'对手抬拳时，点「闪」躲开重击','点「绝」把对手打下锅','学成出师！来一场新手挑战'][step];
   box(C-282,136,564,63,30,cue?'#902e18':'#082535ed',gold,3);
   text(C,167,tip,27,cue?gold:cream);
   pill('skipGuide',C+389,166,170,57,step===4?'回到大厅':'跳过引导','dark',23);
   if(step===4)pill('tryBout',C,274,312,80,'开始第一场','red',32);
   else{
    const pad=currentPad(),p=step?pad.find(q=>q.id===['','jab','dash','super'][step]):pad[0];
    if(p)ring(p.x,p.y,p.r+12+(reduced?0:6*sin(now*7)),1,cue?'#fff9ae':gold,5)
   }
   return
  }
  dinnerCall();
  if(duel.practice===2)coaching();
  else if(duel.practice===3){
   const label=b.knee===1?'再点处决旋踢，或接拳拳、重、绝':b.knee===2?'再接一拳':
    drill&&now<drill.until?drill.label:a.liftLock&&!a.liftWin&&a.liftLock<=LIFT_MISS?'举盾过早':
    a.hit&&['upper','fin'].includes(a.impact?.id)?'第三击命中，下次提早一点':
    duel.lesson.phase==='ready'?'接前两拳，第三击将至时上滑防键':'注意第三击，对手也会停手';
   text(C,137,label,21,gold,ink,5)
  }
  else if(duel.practice===1&&(!drill||now>=drill.until))text(C,137,'长按重拳蓄力破防，或按住防再按拳',20,gold,ink,5);
  else if(duel.training&&!duel.tasting&&drill&&now<drill.until)text(C,137,drill.label,20,cream,ink,5);
  if(duel.training&&!duel.tasting&&duel.practice!==2){
   const line=tapLabel();if(line)text(C,165,line,17,'#baffee',ink,4)
  }
  if(!mobile){
   box(C-352,671,704,37,17,'#160c18bc','#ffc5769c',1.4);
   text(C,689,'WASD 移动   J 连拳   K 重击   L 闪避   U 格挡   I 满圈放奥义   Esc '+(net?'离开':'暂停'),17,cream,ink,4)
  }else if(duel.practice===2)text(C,673,'精准格挡按拳或重，精准闪避按重反击',18,cream,ink,4);
  else if(duel.practice===3)text(C,673,'弹反成功  '+duel.report.perfect+' / '+duel.report.attempts,18,cream,ink,4);
  else if(duel.training&&max(a.z,b.z)<duel.radius-.92)text(C,673,'拳拳拳  ·  拳拳重  ·  长按重破防  ·  满圈点绝',18,cream,ink,4)
 }
}

function ring(x,y,r,sy,color,w){
 c.save();c.translate(x,y);c.scale(1,sy);
 c.beginPath();c.arc(0,0,r,0,T);c.strokeStyle=color;c.lineWidth=w;c.stroke();c.restore()
}
// Hand-cut screen accents around the volumetric Blender impact. Each
// plate is triangular or convex; leave the centre open as the hit ages.
// No random draws: a paused frame and a replay share the exact silhouette.
const printColors=[
 ['#55101b','#ed3618','#ffb72d','#fff8cc'],
 ['#072040','#1377bc','#52e8ff','#f6fff7'],
 ['#082839','#058454','#99f866','#faffd5'],
 ['#10203c','#097593','#59ffea','#edffff']
];
function impactPrint(x,y,r,t,skin,sign,guard=false){
 if(reduced||t<0||t>=1)return;
 const strong=r>=110,small=quality.tier>=2;
 const [shadow,mid,hot,white]=printColors[guard?3:skin]||printColors[0];
 const n=guard?6:strong?11:8,fade=1-smooth(.2,.95,t),spread=1-(1-t)**3;
 const scale=r*(.35+.76*spread);
 c.save();c.translate(x,y);c.scale(sign<0?-1:1,1);
 c.rotate(guard?.2*t:-.15+.11*t);c.globalAlpha*=fade;
 for(let i=0;i<n;i++){
  const a=i*T/n+(guard?0:.13*sin(4*i+1)),dx=cos(a),dy=sin(a);
  const radius=scale*(guard?1.04:.71+.23*sin(i*2.14)+.29*Math.abs(dx));
  const w=(guard?.12:strong?.092:.105)*scale*(1-.66*t);
  const front=guard?.64:.18+.46*t,tail=guard?.93:.51+.37*t;
  const p=[dx*radius*front,dy*radius*front],q=[dx*radius,dy*radius];
  const u=dx*radius*tail,v=dy*radius*tail;
  poly(c,[p,[u-dy*w,v+dx*w],q,[u+dy*w,v-dx*w]],ink);
  const tip=[dx*radius*.915,dy*radius*.915];
  poly(c,[p,[u-dy*w*.72,v+dx*w*.72],tip],i%3?hot:mid);
  poly(c,[p,[u+dy*w*.59,v-dx*w*.59],tip],i%3?white:hot);
  if(!small){
   const j=radius*(1.07+.23*t),q=(i%2?.35:.62)*radius;
   engraving.nick(c,j*dx+dy*6,j*dy-dx*6,-q*dx,-q*dy,2.1*(1-t),shadow);
   if(guard){
    const b=a+T/n,p=[dx*scale*.83,dy*scale*.83],q=[cos(b)*scale*.83,sin(b)*scale*.83];
    line([p,q],ink,5.7*(1-t));line([p,q],white,2*(1-t))
   }else if(strong&&i%3===0){
    for(let h=1;h<5;h++)circle(c,j*dx+dy*12+h*dx*6,j*dy-dx*12+h*dy*6,2.64-h*.46,ink)
   }
  }
 }
 if(t<.5){
  const k=r*(.25+.42*spread)*(1-2*t);
  star(0,0,k*1.39,shadow,guard?6:5,-.42,.33);
  star(0,0,k*1.23,hot,guard?6:5,-.42,.34);
  star(0,0,k,white,guard?6:5,-.25,.42)
 }
 c.restore()
}
function spray(x,y,r,n,t,col,up){
 const color=['#fff6af',col,'#ffffff'];
 c.save();c.translate(x,y);c.globalAlpha*=sat((1-t)*1.8);
 for(let i=0;i<n;i++){
  const a=i*2.4,l=r*(.35+.65*abs(sin(87*i+4))),v=1-(1-t)**3;
  let dx=l*cos(a)*v,dy=l*sin(a)*v;
  if(up)dy=-(abs(sin(i*72))+.3)*r*3*t+3*r*t*t;
  if(i%4===0){
   const s=(1-t)*(9+i%9);
   star(dx+1,dy+1,s+1.4,ink,4,a+t*6,.36);
   star(dx,dy,s,color[i%3],4,a+t*6,.32)
  }
  else{
   const w=2+(i%3);
   engraving.nick(c,dx*1.02,dy*1.02,-dx*.66,-dy*.66,w+1,ink);
   engraving.nick(c,dx,dy,-dx*.59,-dy*.59,w*.72,color[i%3])
  }
 }
 c.restore()
}
// The vector layer triangulates convex paths. Split the curved ribbon into
// adjacent quads so a fan cannot fill the hollow centre across a fighter.
function crescent(x,y,r,aspect,from,arc,width,color){
 const n=reduced||quality.tier>=2?8:16;
 let x0=x+r*cos(from),y0=y+aspect*r*sin(from),i0=x0,j0=y0;
 c.fillStyle=color;
 for(let i=1;i<=n;i++){
  const a=from+arc*i/n,s=r-width*sin(PI*i/n),dx=cos(a),dy=aspect*sin(a);
  const x1=x+r*dx,y1=y+r*dy,i1=x+s*dx,j1=y+s*dy;
  c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.lineTo(i1,j1);c.lineTo(i0,j0);c.closePath();c.fill();
  x0=x1;y0=y1;i0=i1;j0=j1
 }
}
// Wrist positions come from the rendered mesh. A miss gets only this trail.
function counterWake(f){
 const a=f.atk,t=a.age/a.m[0],impact=recentCounter(f.i,.36);
 const fade=counterFocus(f)*(impact?1-smooth(0,.092,now-impact.born):1);
 if(fade<=0)return;
 const j=finishJoints[f.i],[x,y,k]=project(j[0],j[1],j[2]);
 const [cx,cy]=bodyPoint(f,1.15),[bx,by]=project(f.x,.04,f.z);
 const skin=f.skin,hot=counterInk[skin],pale=counterPale[skin],s=sin(a.dir)<0?-1:1;
 const small=reduced||quality.tier>=2,q=min(t,1);
 c.save();c.globalAlpha=fade*(reduced?.48:1);
 if(skin===0){
  const r=k*(.27+.17*q);
  ring(bx,by,k*(.45+.78*q),.33,'#ffb332bc',5);
  for(let i=0;i<(small?3:6);i++){
   const h=(i%3-1)*r*.67,reach=k*(.36+.95*q+.31*cos(i*7));
   poly(c,[[x,y+h-r*.24],[x-s*reach,y+h*1.34+sin(i*3)*r*.4],[x-s*r*.28,y+h+r*.23]],i<3?'#ff4314b7':'#ffca52cd')
  }
  ring(x,y,r,1,hot,6);ring(x,y,r*.93,1,pale,3);
  for(let i=0;i<3;i++){
   const b=i*T/3+q*1.4;
   line([[x+r*cos(b),y+r*sin(b)],[x+.58*r*cos(b+.37),y+.58*r*sin(b+.37)],[x+.27*r*cos(b-.23),y+.27*r*sin(b-.23)]],pale,3)
  }
 }else if(skin===1){
  const cap=bodyPoint(f,2.24+.23*q);
  if(!small)for(let i=0;i<5;i++)star(cap[0]+k*.34*sin(i*7),cap[1]+k*.38*cos(i*2.4),5+5*sin(i+q*4)**2,pale,4,q*2);
  for(let i=0;i<(small?2:5);i++){
   const h=k*(i-2)*.23,r=k*(.64+.15*i+.44*q);
   poly(c,[[cx-s*r,cy+h],[cx+s*.27*k,cy+h-5],[cx+s*.54*k,cy+h+3]],i%2?'#fff59dc7':'#ffc30abb')
  }
  for(const d of [-1,1]){
   const yy=cy+d*k*.19;
   line([[cx-s*k*.39,yy],[cx+s*k*.28,yy-d*k*.21],[cx+s*k*.35,yy],[x,y-.22*q*k]],hot,6);
   line([[cx+s*k*.35,yy],[x,y-.22*q*k]],'#fffce3',3)
  }
  star(x,y,27,pale,4,q)
 }else{
  const r=k*(.76+.92*q),angle=atan2(y-cy,x-cx);
  c.translate(cx,cy);c.rotate(-.22*s);
  crescent(0,0,r,.43,angle-3.95*s,4.27*s,.36*k,'#00ae86b9');
  crescent(0,0,r,.43,angle-3.65*s,3.99*s,.19*k,'#58ffb0');
  crescent(0,0,r*.98,.43,angle-3.23*s,3.5*s,.069*k,'#f1ffae');
  if(!small)crescent(0,.19*k,r*.79,.42,angle-4*s,4.9*s,.072*k,pale);
  for(let i=1;i<=(small?2:6);i++){
   const b=angle-s*i*.72;
   teaLeaf(r*cos(b),r*.48*sin(b),k*.096,b+.7,i%3===0)
  }
 }
 c.restore()
}
function counterBurst(e,x,y,age){
 const skin=e.skin,col=counterInk[skin],pale=counterPale[skin],s=e.rx<0?-1:1;
 const small=reduced||quality.tier>=2,t=sat(age/.32),p=1-(1-t)**3;
 impactPrint(x,y,155,t,skin,s);
 c.save();
 if(t<1){
  c.globalAlpha=(1-t)*(reduced?.46:1);
  const size=(reduced?.66:1)*(.81+.35*p);
  c.translate(x,y);c.scale(s*size,size);
  if(skin===0){
   // Four staggered knuckles and a curled thumb inside a shock front.
   ring(18,0,49+91*p,.85,'#ff4a19',13*(1-t));ring(18,0,55+87*p,.85,pale,4);
   c.rotate(-.17);c.translate(34*p,0);
   for(let d=-1;d<=1;d+=2){
    poly(c,[[-141,d*63],[11,d*48],[-56,d*23]],'#ff3c11');
    line([[-128,d*57],[-56,d*44],[4,d*46]],'#ffe551',4)
   }
   poly(c,[[-95,-28],[20,-46],[20,40],[-115,32],[-52,4]],'#ff6211be');
   for(let i=0;i<4;i++){
    const u=20+12*sin(i*.91),v=-36+i*23;
    circle(c,u,v,17,'#df3c0b');circle(c,u,v,14,'#ffbb1f');circle(c,u+3,v-2,10,'#fffaba')
   }
   line([[-34,26],[-6,40],[17,21],[9,9],[-11,14]],'#fff38b',11);
   star(56,-9,44,'#fffad6',5,.4)
  }else if(skin===1){
   for(const d of [-1,1]){
    c.save();c.rotate(d*.83-.12);
    const r=89+p*69;
    poly(c,[[-r,0],[2,-14],[r,0],[2,14]],'#ff9d00');
    poly(c,[[-r,0],[0,-6],[r,0],[0,6]],'#fffdeb');
    if(!small)for(const b of [-1,1]){
     const points=[[0,0],[b*43,d*37],[b*51,d*19],[b*r*.62,d*(32+15*p)],[b*r*.60,d*27],[b*r,d*53]];
     line(points,'#ffac00',6);line(points,pale,3)
    }
    c.restore()
   }
   star(0,0,59,'#ffffec',8,t*.81);
   ring(0,0,51+75*p,1,pale,3*(1-t))
  }else{
   for(let i=0;i<(small?3:7);i++){
    const b=i*2.4+p*.93;
    crescent(0,0,58+p*(58+22*sin(3*i)),.83,b,.62,19*(1-t),i%2?col:pale)
   }
   star(0,0,63,'#eaffc0',6,t)
  }
 }
 c.restore();
 if(skin===2){
  scatterLeaves(x,y,age/.64,173);
  const [u,v]=project(e.x,0,e.z);
  c.save();c.globalAlpha=.78*(1-age/.64);
  crescent(u,v,68+age*132,.36,age*9,4.84,10,col);c.restore()
 }else spray(x,y,171,small?6:16,sat(age/.53+.08),col,false);
 damageType(e,x,y,age)
}
function finishWake(f){
 const a=f.atk,u=a.age/a.m[0],post=a.age-a.m[0];
 if(post>.19)return;
 const j=finishJoints[f.i],[x,y,k]=project(j[0],j[1],j[2]);
 const [cx,cy]=bodyPoint(f,1.02),s=sin(a.dir)<0?-1:1;
 const fade=smooth(0,.42,u)*(1-smooth(.025,.19,post));
 const small=reduced||quality.tier>=2;
 c.save();c.globalAlpha=fade;
 if(a.charged||f.skin===0){
  const r=k*(.32+.27*min(u,1)),p=smooth(.59,.99,u);
  for(let i=0;i<(small?3:7);i++){
   const w=r*(.96+.25*sin(i*7+u*11)),dy=(i%3-1)*w*.58;
   const dx=s*(1+1.5*p)*w;
   poly(c,[[x,y+dy-.22*w],[x-dx*(.8+.31*cos(i*4)),y+dy-w*(.32+.35*sin(i*3))],[x-.35*dx,y+dy+.21*w]],i%2?'#ffdf52ec':'#ff3613d9')
  }
  ring(x,y,r,.94,'#ff5017',6);ring(x,y,r*.93,.94,'#ffe66a',3);
  if(!small)for(let i=0;i<6;i++){
   const b=i*2.4+u*4;
   star(x+cos(b)*r*1.17,y+sin(b)*r*1.17,4+i%3*2,i%2?'#ffffc2':'#ff731a',4,b)
  }
  if(!small)star(x+s*r*.8,y-.4*r,12,'#fffcc1',4,u*4)
 }else if(f.skin===1){
  const r=k*(.78+.68*min(1,u)),h=cy-.25*k;
  const ang=2.23-2.36*min(u,1.22);
  c.translate(cx,h);c.scale(s,1);
  crescent(0,0,r,.85,ang-.48,2.53,k*.28,'#1398ffb5');
  crescent(0,0,r*.98,.85,ang-.35,2.22,k*.15,'#68fcff');
  crescent(0,0,r*.93,.85,ang-.25,1.86,k*.071,'#f5ffff');
  if(!small)star((x-cx)*s,y-h,18,'#eaffff',4,u*7)
 }else{
  const r=k*(.87+.84*min(1,u)),angle=u*T*s;
  crescent(cx,cy,r,.34,angle,4.4*s,k*.29,'#0cce80b8');
  crescent(cx,cy,r,.34,angle,3.9*s,k*.12,'#d6ff7c');
  crescent(cx,cy+.3*k,r*.83,.35,angle+PI,3.74*s,k*.16,'#5effbc');
  for(let i=0;i<(small?3:9);i++){
   const t=angle+i*2.4,dist=r*(.92+.15*sin(i*3));
   teaLeaf(cx+dist*cos(t),cy+.37*dist*sin(t)+k*.18*cos(i*4),k*.115,t+1,i%4===0)
  }
 }
 c.restore()
}
function kickWake(f,x,y,k){
 const {age,air,turn,after,extend}=kickMotion(f.atk);
 const land=after>=.19,t=(land?after-.19:age-.05)/.18;
 if(t>0&&t<1&&!reduced){
  c.save();c.globalAlpha=.84*(1-t);
  const radius=k*(.44+1.08*t);
  ring(x,y,radius,.36,'#ffcf55',9-6*t);
  ring(x,y,radius*.9,.36,'#fffce4',3);
  if(quality.tier<2)spray(x,y,k*.76,10,t,'#ffbd3d',true);
  c.restore()
 }
 if(!air)return;
 const j=finishJoints[f.i],[u,v]=project(...j);
 const dx=j[0]-f.x,dz=j[2]-f.z,side=sin(f.dir)<0?-1:1;
 c.save();c.globalAlpha=air*(1-smooth(.03,.18,after));
 if(!reduced){
  // Sweep back from the actual boot in world space, tapering to a point.
  const n=quality.tier>=2?8:16,arc=side*min(turn*T,4.2);
  let px=u,py=v,pw=0;
  for(let i=1;i<=n;i++){
   const q=i/n,a=arc*q,b=cos(a),d=sin(a);
   const [cx,cy]=project(f.x+dx*b-dz*d,j[1]+q*(.82*extend-.58),f.z+dz*b+dx*d);
   const w=k*(.075+.135*extend)*sin(PI*q);
   poly(c,[[px,py-pw],[cx,cy-w],[cx,cy+w],[px,py+pw]],'#260f20');
   poly(c,[[px,py-pw*.82],[cx,cy-w*.82],[cx,cy+w*.82],[px,py+pw*.82]],q>.66?'#db3916':'#ff8711');
   poly(c,[[px,py-pw*.64],[cx,cy-w*.64],[cx,cy+w*.01],[px,py+pw*.01]],'#fff8b3');
   if(quality.tier<2&&i%6!==0){
    line([[px,py+pw*1.35],[cx,cy+w*1.35]],ink,4);
    line([[px,py+pw*1.35],[cx,cy+w*1.35]],'#ffd651',1.9)
   }
   px=cx;py=cy;pw=w
  }
  star(u,v,k*(.12+.22*extend),'#fff8b0',4,.28+turn*PI,.28)
 }
 ring(u,v,k*(.1+.17*extend),.94,'#fffadb',3);
 c.restore()
}
function wake(f){
 if(duel.winner!==null&&duel.after>=WIN_START)return;
 const [x,y,k]=project(f.x,.045,f.z);
 if(!reduced&&f.speed>.27&&!f.dash&&f.y<.02){
  for(let i=0;i<6;i++){
   let age=(now*3.1+i/6)%1;
   circle(c,x+sin(i*47)*k*(.35+.55*age),y-23*age+9*sin(i*67),age*13,'rgba(255,244,202,'+((1-age)*.51*f.speed)+')')
  }
 }
 const [cx,cy]=bodyPoint(f,1.57);
 if(f.atk?.id==='execute'){
  kickWake(f,x,y,k)
 }else if(f.atk?.dodgeCounter){
  if(!cut&&duel.winner===null&&!f.atk.recoil)counterWake(f)
 }else if(f.atk&&duel.comboRules&&(f.atk.id==='fin'||f.atk.charged)){
  if(!cut&&duel.winner===null&&!f.atk.recoil)finishWake(f)
 }else if(f.atk&&!f.atk.fired&&f.atk.m[3]>12){
  let r=f.atk.age/f.atk.m[0];
  c.save();c.globalAlpha=.65*r;
  if(f.skin===2){
   for(let i=0;i<(reduced?3:9);i++){
    const a=i*T/9+2*r,l=(1.4-.84*r)*k;
    teaLeaf(cx+cos(a)*l,cy+sin(a)*l*.61,13,a+1,i%3===0)
   }
  }else{
   const color=f.skin?'#5ffbff':'#ffef64';
   ring(x,y,98-53*r,.42,color,4);
   if(!reduced)for(let i=0;i<13;i++){
    const a=i*2.4+3*r,l=(104+41*cos(i*54))*(1-r)+38;
    const dx=cos(a),dy=sin(a);
    engraving.nick(c,cx+dx*l,cy+dy*l,dx*31,dy*31,4.5,ink);
    engraving.nick(c,cx+dx*l,cy+dy*l,dx*25,dy*25,2.3,color)
   }
  }
  c.restore()
 }
 if(duel.winner===null&&hypot(f.x,f.z)>duel.radius-.70&&mode==='play'){
  text(x,min(704,y+45),'锅沿！',18,'#fff9bc','#ae2616',5)
 }
}
// A folded leaf has a bright leading edge and a darker reverse.
function teaLeaf(x,y,r,a,goldTip=false){
 const dx=r*cos(a),dy=r*sin(a);
 const tip=[x+dx,y+dy],stem=[x-dx,y-dy];
 if(r>6)poly(c,[[x-dx*1.16,y-dy*1.16],[x-.52*dy,y+.52*dx],
  [x+dx*1.14,y+dy*1.14],[x+.45*dy,y-.45*dx]],goldTip?'#552215':'#06281e');
 poly(c,[stem,[x-.38*dy,y+.38*dx],tip],goldTip?'#ffbd39':'#00de97');
 poly(c,[stem,[x+.32*dy,y-.32*dx],tip],goldTip?'#fffeb1':'#caff94')
}
function scatterLeaves(x,y,age,r){
 if(age<0||age>1)return;
 c.save();
 const reach=r*(1-(1-age)**3);
 for(let j=0;j<(reduced?4:16);j++){
  const a=j*2.4+age*.67,d=reach*(.54+.61*abs(sin(7*j)));
  c.globalAlpha=(1-age)*.98;
  teaLeaf(x+d*cos(a),y+d*sin(a)+r*.31*age*age,(.13-.06*age)*r,a+age*5,j%3===0)
 }
 c.restore()
}
function galeWake(p){
 const {model:m,clock:t,alpha}=p;
 const [x,y,k]=project(m[12],m[13],m[14]);
 const [u,v]=project(m[12]-m[8],m[13]-m[9],m[14]-m[10]);
 const r=k*hypot(m[8],m[9],m[10]);
 c.save();c.translate(x,y);c.rotate(atan2(y-v,x-u));
 const glow=c.createRadialGradient(0,0,.07*r,0,0,1.08*r);
 glow.addColorStop(0,'#ceff7f2b');glow.addColorStop(.58,'#29ff9d28');glow.addColorStop(1,'#13ff9900');
 c.globalAlpha=alpha;circle(c,0,0,1.1*r,glow);
 if(!reduced)for(let i=0;i<12;i++){
  const b=i*2.4+12*t,q=(i*.618+t*1.42)%1;
  c.globalAlpha=alpha*(.68+.31*cos(b));
  const u=(.38-q*2.45)*r,h=sin(b)*(.48+.5*q)*r;
  if(i%2===1){
   const l=r*(.33+q*.47),d=r*cos(b)*.12;
   engraving.nick(c,u,h,-l,d,r*.043,'#101829');
   engraving.nick(c,u,h-r*.008,-l*.89,d,r*.021,'#a8ff89')
  }
  teaLeaf(u,h,r*(.074+q*.08),cos(b)*.89,i%4===1)
 }
 c.restore()
}
// Project the wake from the cuff. It follows both the real 3D aim and camera.
function phantomWake(){
 for(const p of apparitions){
  if(p.echo)continue;
  if(p.skin===6){galeWake(p);continue}
  const {model:m,alpha,skin,clock:t}=p;
  const [x,y,k]=project(m[12],m[13],m[14]);
  const [u,v]=project(m[12]-m[8],m[13]-m[9],m[14]-m[10]);
  const r=k*hypot(m[8],m[9],m[10]);
  const hot=skin?'#84ffff':'#fff599',mid=skin?'#0eefff':'#ffae0a',outer=skin?'#375dff':'#ff3d05';
  const len=clamp(hypot(u-x,v-y),r*.44,r);
  c.save();c.translate(x,y);c.rotate(atan2(y-v,x-u));
  const glow=c.createRadialGradient(-.47*len,0,.08*r,-.47*len,0,1.35*r);
  glow.addColorStop(0,mid+'24');glow.addColorStop(.54,outer+'20');glow.addColorStop(1,outer+'00');
  c.globalAlpha=alpha;circle(c,-.47*len,0,1.35*r,glow);
  if(!reduced){
   c.globalAlpha=.86*alpha;
   for(const side of [-1,1]){
    for(let j=0;j<3;j++){
     const phase=16*t+2.35*j+side;
     const w=(.32+.07*j)*r,tail=(1.25+.29*j+.14*sin(phase))*len;
     const h=side*(w+.085*r*cos(phase));
     const base=-.55*len;
     const bend=skin?-r*.39*side:r*.12*sin(phase);
     if(j===2){
      const u=base-.14*len,d=h+bend*.42-side*w;
      engraving.nick(c,u,side*w,-tail,d,.066*r,skin?'#081435':'#360f24');
      engraving.nick(c,u,side*w,-tail*.87,d*.85,.039*r,mid);
      engraving.nick(c,u,side*w,-tail*.52,d*.48,.019*r,hot);
      engraving.nick(c,u-.54*tail,side*(w+.092*r)+d*.54,-tail*.31,d*.3,.012*r,hot);
      continue
     }
     const g=c.createLinearGradient(base,0,base-tail,0);
     g.addColorStop(0,hot);g.addColorStop(.3,mid);g.addColorStop(.75,outer+'a0');g.addColorStop(1,outer+'00');
     c.beginPath();c.moveTo(base,side*w);
     c.quadraticCurveTo(base-tail*.39,side*(w+.19*r)+bend,base-tail,h+bend);
     c.quadraticCurveTo(base-tail*.46,h-.15*r*side+bend,base,side*w);
     c.fillStyle=g;c.fill()
    }
   }
   for(let j=0;j<13;j++){
    const a=(t*2.65+j*.618)%1,l=sin(j*81)*(.48+a*.43);
    const xx=-len*(.78+a*1.59),yy=r*l;
    c.globalAlpha=alpha*(1-a);
    if(j%4)line([[xx,yy],[xx-len*.16,yy+l*4]],j%2?hot:mid,1.3+2*(1-a));
    else star(xx,yy,5+6*(1-a),hot,4,t*6)
   }
  }
  // Two helical half-rings. The fore portion flashes across the wrist only.
  c.translate(-len*(skin?1.08:.83),0);c.scale(.37,1);
  for(let j=0;j<2;j++){
   const a=t*9+j*PI;
   c.globalAlpha=alpha*.81;
   c.beginPath();c.arc(0,0,r*(skin?.57:.51),a,a+2.23);
   c.strokeStyle=skin?'#071639':'#481121';c.lineWidth=11;c.stroke();
   c.strokeStyle=mid;c.lineWidth=7;c.stroke();
   c.beginPath();c.arc(0,0,r*(skin?.57:.51),a,a+1.82);c.strokeStyle=cream;c.lineWidth=3;c.stroke()
  }
  c.restore()
 }
}
// Capture sockets before the other player can reuse the same rig. Keep
// silhouettes readable: the bright part follows the outside of the fist.
function gearEffects(){
 for(const {kit,alpha,cap,fist,punch,hand} of gearLights){
  c.save();c.globalAlpha=alpha;
  if(kit.aura&&quality.tier<2){
   const [x,y,k]=cap,n=kit.look===5?8:4;
   for(let j=0;j<n;j++){
    const a=j*2.4+now*1.2,t=(now*.59+j*.618)%1;
    const u=x+(j%2?1:-1)*k*(1+.21*sin(a)),v=y+k*(.79-1.35*t);
    const size=k*.047*sin(PI*t);
    if(kit.role===2)teaLeaf(u,v,size,a);
    else if(kit.role)star(u,v,size*1.25,kit.aura,4,a);
    else line([[u,v],[u+size*cos(a),v-size*2]],kit.aura,size*.74+.1)
   }
  }
  if(fist&&kit.hand>=3){
   const [x,y,k]=fist,r=k*(.33+.095*punch),t=now*3*hand,tint=kit.light;
   const g=c.createRadialGradient(x,y,0,x,y,r*1.56);
   g.addColorStop(0,tint+'00');g.addColorStop(.59,tint+(punch>.3?'91':'40'));g.addColorStop(1,tint+'00');
   circle(c,x,y,r*1.56,g);
   if(quality.tier<2){
    for(let i=0;i<3;i++){
     const a=t+i*T/3,u=x+cos(a)*r,v=y+sin(a)*r;
     if(kit.hand===3)star(u,v,r*.23,tint,4,a,.32);
     if(kit.hand===4)line([[u,v],[u+cos(a+.35)*r*.2,v-r*(.24+.38*punch)]],tint,r*.096);
     if(kit.hand===5){
      crescent(x,y,r,1,a,1.47,2+3*punch,tint);
      star(u,v,r*.17,cream,4,t)
     }
    }
   }
  }
  c.restore()
 }
}
function liftBurst(e,x,y,age){
 const stomp=e.type==='impact',t=sat(age/.41),spread=1-(1-t)**3;
 const r=(stomp?150:131)*spread+14,accent=stomp?'#ffae23':'#36ffe9';
 c.save();
 c.globalAlpha=(1-t)*(reduced?.42:1);
 const halo=c.createRadialGradient(x,y,0,x,y,r);
 halo.addColorStop(0,'#fffce5b0');halo.addColorStop(.36,stomp?'#ffbb3573':'#38ffe768');halo.addColorStop(1,stomp?'#ff620000':'#17efdb00');
 circle(c,x,y,r,halo);
 if(stomp){c.save();c.translate(x,y);c.rotate((e.rx<0?-1:1)*.32)}
 const u=stomp?0:x,v=stomp?0:y;
 ring(u,v,r,stomp?.43:.9,ink,15*(1-t)+1);
 ring(u,v,r,stomp?.43:.9,accent,9*(1-t)+1);
 ring(u,v,r-6,stomp?.43:.9,'#fff9c7',3);
 if(stomp)c.restore();
 if(!reduced&&t<1){
  const low=quality.tier>=2;
  if(stomp){
   const side=e.rx<0?-1:1;
   c.save();c.translate(x,y);c.scale(side,1);c.rotate(.32);
   crescent(0,0,r*1.32,.69,-1.99,3.32,34*(1-t),ink);
   crescent(0,0,r*1.28,.69,-1.95,3.24,26*(1-t),'#ff721e');
   crescent(0,0,r*1.25,.69,-1.95,3.24,13*(1-t),'#fff69c');
   for(let i=-2;i<=2;i++){
    const l=r*(i%2?1.22:1.56),h=i*r*.41;
    engraving.nick(c,0,0,l,h,12,ink);
    engraving.nick(c,0,0,l*.91,h*.91,7,i%2?'#ffb322':'#fffee1')
   }
   c.restore()
  }else{
   // The six shield facets open outwards, leaving the kneeling fighter visible.
   for(let i=0;i<6;i++){
    const a=i*PI/3+.48*t,dx=cos(a),dy=sin(a);
    const l=r*(1.05+.23*t),w=min(15,r*.15)*(1-t);
    const tip=[x+dx*l,y+dy*l],left=[x+dx*r-dy*w,y+dy*r+dx*w];
    const right=[x+dx*r+dy*w,y+dy*r-dx*w],tail=[x+dx*r*.62,y+dy*r*.62];
    engraving.nick(c,tip[0]+dx*3,tip[1]+dy*3,-dx*(l-r*.58),-dy*(l-r*.58),w*1.51,ink);
    poly(c,[tip,left,tail],'#fcffff');poly(c,[tip,right,tail],accent);
    if(!low){
     line([left,[x+r*.91*cos(a+.52),y+r*.91*sin(a+.52)],[x+r*cos(a+PI/3),y+r*sin(a+PI/3)]],'#fff2a2',3);
     star(tip[0],tip[1],12*(1-t),'#ffffec',4,a,.28)
    }
   }
  }
  spray(x,y,r*1.52,low?10:22,t,accent,false);
  star(x,y,95*(1-t)**3,accent,4,.35,.18);
  star(x,y,79*(1-t)**3,'#fffff1',4,-.38,.17)
 }
 c.globalAlpha=1;
 impactPrint(x,y,stomp?163:121,age/.32,stomp?0:1,e.rx,!stomp);
 c.restore();
 if(stomp)damageType(e,x,y,age,.54)
}
function damageType(e,x,y,age,life=.64){
 if(!(e.dealt>0)||e.retired!==undefined&&age>=e.retired+.096)return;
 const chip=e.type==='block',heavy=e.big||e.superHit||e.charged||e.dodgeCounter;
 const prefix=e.broken?'破防':!chip&&!e.dodgeCounter&&(e.id==='counter'||e.reply)?'反击':'';
 const size=chip?37:heavy?58:48,digits=String(e.dealt).length;
 const w=size*(.68+digits*.98+(prefix?1.72:0)),side=e.rx<0?-1:1;
 const u=reduced?0:sat(age/life);
 const px=clamp(x+side*(55+u*46+w*.22),16+w*.57,W-16-w*.57);
 const py=y-(camera.unit===1?97:79)-size*.32-64*u*(2-u);
 caption(prefix+'−'+e.dealt,'amount',chip?1:0,px,clamp(py,164,525),w,age,life,side,e.retired)
}
// A crossover swaps the caps on screen, not the players' HUD lanes. Keep
// the plate above or beside BOTH fighters, ignoring transient camera shake.
function captionRoom(f,side,inset,base,span){
 const [x,y,k]=bodyPoint(f,1.49);
 const beside=C+side*(x-C-camera.sx)-inset-.86*k;
 const above=(y-camera.shakeY-base-(f.skin===1?1.57:1.16)*k-8)/(2*span);
 return max(above,beside)
}
function announcements(){
 // Each lane is outside the head-to-head contact area. Leave room for
 // shields, food buffs, the tutor's instructions and the mobile pad.
 const end=duel.winner!==null?duel.after:0;
 if(end>=.31)return;
 let lowL=341,lowR=341;
 const middle=fx.some(e=>e.card?.side===0&&e.card.kind==='meal'&&now-e.born<e.card.life+e.card.delay);
 for(const e of fx){
  if(!e.card)continue;
  const card=e.card,{label,kind,tone,life,side}=card,age=now-e.born-card.delay;
  const dismiss=min(card.retired??Infinity,end?age-end+.18:Infinity);
  if(age<0||age>=life||age>=dismiss+.096)continue;
  const food=kind==='meal',art=kind==='art',guard=kind==='guard';
  // Size the entire die before positioning it, so the plate, letters and
  // combo lane stay together. Do not shrink meals, damage or KO titles.
  const scale=food ? 1 : kind==='small' ? .9 : .84;
  if(!side){
   caption(label,kind,tone,C,food?178:545,food?min(W*.18,297):248*scale,age,life,1,dismiss);
   continue
  }
  const f=duel.p[side===1?localSeat():1-localSeat()],guarded=f.guard||f.shield<100;
  const since=f.flavour?duel.time-f.flavour.at:Infinity;
  let badges=0;
  for(let j=0;j<f.buff.length;j++)if(f.buff[j]||since<1.24&&f.flavour.k===j)badges++;
  const rows=Math.ceil(badges/3)+Number(!!f.eat||since<1.02);
  const training=duel.training&&mode!=='showcase';
  const base=training?185:mode==='showcase'?70:rows?141+48*min(3,rows):guarded?145:109;
  const width=(art?e.type==='super'?min(W*.456,651):407:guard?
   e.type==='block'?272:label==='弹反！'?314:min(W*.327,464):food?min(W*.399,568):285);
  const span=guard?.276:food?.183:.163;
  const inset=side>0?max(15,leftInset):17;
  const floor=f.combo>=2?354:398;
  const lane=(middle?.38:.46)*W-inset;
  const room=min(captionRoom(duel.p[0],side,inset,base,span),captionRoom(duel.p[1],side,inset,base,span));
  const space=max(art?275:food?280:204,(food?.96:.88)*room);
  const target=min(width*scale*(training?.87:rows?.81:1),(floor-base)/(2*span),lane*scale,space);
  // A shield can drop or a dish can be swallowed while the word is
  // already visible. Ease the rack instead of snapping its origin.
  const tween=card.last===undefined||reduced?1:1-exp(-22*(now-card.last));
  card.last=now;
  const w=card.w=mix(card.w??target,target,tween);
  const y=card.y=mix(card.y??base,base,tween);
  const x=side>0?inset+w*.5:W-inset-w*.5;
  const below=y+2*w*span+50;
  if(side>0)lowL=max(lowL,below);else lowR=max(lowR,below);
  caption(label,kind,tone,x,y+w*span,w,age,life,side,dismiss)
 }
 for(const f of duel.p)if(f.combo>=2&&f.comboTime>0){
  const side=hudRight(f.i)?-1:1,age=1.16-f.comboTime;
  caption(f.combo+'连击','combo',0,side>0?max(113,leftInset+85):W-113,
   min(409,side>0?lowL:lowR),f.combo>=10?163:143,age,1.16,side,end?age-end+.18:Infinity)
 }
 // Actionable coaching is separate from the decorative title. Keep the
 // original input window and don't cover the tutor's own feedback.
 const f=own();
 if(f.perfect&&duel.practice!==2&&duel.winner===null){
  const hint=f.parried&&duel.comboRules?'拳 / 重 反击':duel.dodgeChoice?'拳 连招 / 重 反击':'按拳反击';
  const age=(f.parried?.83:.77)-f.perfect;
  c.save();c.globalAlpha=smooth(0,.084,age)*smooth(0,.081,f.perfect);
  text(C,538,hint,25,cream,ink,6);c.restore()
 }
}
function effects(){
 if(resultPlayers)return;
 gearEffects();
 const burst=active('super',1.08);
 if(burst>0&&!reduced){
  const boot=apparitions.length&&apparitions[0].skin;
  const green=fx.some(e=>e.type==='super'&&e.skin===2&&now-e.born<1.08);
  const shade=c.createRadialGradient(C,340,149,C,342,C);
  shade.addColorStop(0,'#1b0b1600');shade.addColorStop(1,green?'#042912cf':boot?'#081235cf':'#50091bcb');
  c.save();c.globalAlpha=min(1,1.6*burst);rect(c,0,0,W,H,shade);
  for(let i=0;i<32;i++){
   const a=T*i/32,t=(now*3+i*.577)%1;
   c.globalAlpha=(1-t)*.71*burst;
   if(green){teaLeaf(C+cos(a)*C*(.65+.5*t),360+sin(a)*360*(.7+.48*t),10+17*t,a+2*t,i%4===0);continue}
   poly(c,[[C+cos(a)*W,360+sin(a)*H],[C+cos(a)*C*(.51+.39*t),360+sin(a)*(.65+.25*t)*360],[C+cos(a+.018)*W,360+sin(a+.018)*H]],boot?'#c7ffff':'#ffe994')
  }
  c.restore()
 }
 phantomWake();
 for(const f of duel.p)if(!flownOut(f)&&!arenaKO(f))wake(f);
 for(let e of fx){
  const age=now-e.born,col=e.skin===2?'#67ff99':e.skin?'#4cfff4':'#ffac26';
  const [x,y]=project(e.x,e.y||1.26,e.z);
  const [u,v]=project(e.x,0,e.z);
  if(e.type==='deflect'||e.type==='impact'&&e.id==='execute'){
   if(age<.54)liftBurst(e,x,y,age);
   const t=(age-(e.type==='deflect'?.18:.34))/.26;
   if(!reduced&&t>0&&t<1){
    const victim=duel.p[1-e.i],[px,py]=project(victim.x,.035,victim.z);
    c.save();c.globalAlpha=1-t;
    ring(px,py,34+92*t,.38,'#ffdf92',6-4*t);
    if(e.type==='impact')ring(px,py,30+127*t,.38,'#fffad9',4-3*t);
    spray(px,py,93,9,t,'#ffe1a5',false);c.restore()
   }
   continue
  }
  if(e.type==='perfect'&&e.dodge&&duel.dodgeChoice&&age<.2&&!reduced){
   spray(x,y,106,quality.tier>=2?4:10,age/.2,counterInk[e.skin],false)
  }
  if(e.type==='block'&&!e.parry||e.type==='perfect'&&!e.dodge)
   impactPrint(x,y,e.type==='perfect'?121:89,age/.24,e.skin,e.rx,true);
  if(e.type==='perfect'&&!e.dodge&&age<.33){
   const t=age/.33;
   c.save();c.globalAlpha=1-t;
   ring(x,y,48+85*t,.88,'#ffda43',8*(1-t));ring(x,y,36+85*t,.88,'#fffadb',3);
   if(!reduced)spray(x,y,141,13,t,'#ffcd41',false);
   c.restore()
  }
  if(e.type==='block'&&!e.parry){
   if(age<.32)spray(x,y,117,22,age/.32,'#95fff8',false);
   if(age<.54)damageType(e,x,y,age,.54)
  }
  if(e.type==='rescue'&&age<.78){
   const t=age/.78;
   for(let i=0;i<16;i++){
    circle(c,u+sin(i*71)*t*96,v-t*(118+123*abs(cos(i*5))),t*42+7,'rgba(255,249,226,'+(.42*(1-t))+')')
   }
   ring(u,v,115*t,.39,'#ffefaf',6*(1-t));
  }
  if(e.type==='super'&&age>.09&&age<.9){
   const t=(age-.09)/.81;
   const [xx,yy,k]=project(e.x,.04,e.z);
   c.save();c.globalAlpha=(1-t)*.75;
   if(e.skin===2){
    for(let j=0;j<(reduced?4:18);j++){
     const a=j*2.4+t*4,r=k*(.66+.73*t);
     teaLeaf(xx+r*cos(a),yy+.35*r*sin(a)-t*k*(1.4+cos(3*j)),k*.12,a+.8,j%5===0)
    }
    c.restore();continue
   }
   ring(xx,yy,(.6+t*2.4)*k,.405,col,6*(1-t));
   for(let j=0;j<12;j++){
    const a=j*T/12+.57*t,r=(.74+t*2.4)*k;
    const dx=r*cos(a),dz=r*sin(a)*.405;
    line([[xx+dx,yy+dz],[xx+dx*1.08,yy+dz*1.08]],cream,3)
   }
   c.restore()
  }
  if(e.type==='dash'&&age<.27){
   const t=age/.27;const f=duel.p[e.i],[xx,yy]=bodyPoint(f,1.2);
   if(e.skin===2){scatterLeaves(x,y,t,84);continue}
   c.save();c.globalAlpha=.81*(1-t);
   for(let i=0;i<9;i++){
    const d=sin(78*i)*67;
    const u=x+cos(i)*47;
    engraving.nick(c,u,y+d+2,xx-u,yy-y,i%3+2,ink);
    engraving.nick(c,u,y+d,xx-u,yy-y,i%3+1,i%2?col:'#fffaca')
   }
   ring(u,v,t*117,.4,cream,6);c.restore()
  }
  if(e.type==='splash'&&age<.75){
   spray(u,v,190,58,age/.75,'#ff6b1e',true);
   ring(u,v,180*age,.45,'#fff6bd',6*(1-age))
  }
  if(e.type==='impact'&&age<.64){
   if(e.dodgeCounter){counterBurst(e,x,y,age);continue}
   const r=(e.superHit?185:e.id==='fin'||e.charged?146:e.big?115:78)*(camera.unit===1?1:.71);
   c.save();
   if(age<.21){
    const t=age/.21;
    c.globalAlpha=(1-t)*(reduced?.19:.43);
    const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'#ffffe4');g.addColorStop(.3,col);g.addColorStop(1,'#ff891000');circle(c,x,y,r,g);
   }
   if(e.id==='fin'&&duel.comboRules&&age<.31){
    const t=age/.31;
    c.globalAlpha=1-t;
    if(e.skin===0){
     ring(x,y,28+108*t,.93,'#ff6c20',13*(1-t));ring(x,y,28+91*t,.93,'#fff399',5*(1-t))
    }else if(e.skin===1){
     const s=e.rx<0?-1:1;
     for(let i=-1;i<2;i++)line([[x+s*(i*19-25),y+36],[x+s*(i*23+46*t),y-112*t]],i?'#48dcff':'#ffffff',6-4*t)
    }
   }
   c.globalAlpha=1;
   impactPrint(x,y,r*1.16,age/(e.superHit?.32:e.big?.27:.195),e.skin,e.rx);
   if(e.skin===2)scatterLeaves(x,y,age/.64,r*(e.big?1.05:.67));
   else spray(x,y,r*1.18,reduced?5:e.big?23:12,age/.64,col,false);
   c.restore();
   damageType(e,x,y,age)
  }
 }
 announcements()
}
function ambient(){
 const light=quality.tier>=2&&mode==='play';
 c.save();
 for(let i=0;i<(light?13:29);i++){
  const a=(now*.29+i*.47)%1,sg=i%2?1:-1;
  let x=C+sg*(C*.79+sin(i*3.1)*61+sin(5*a+i)*31);
  c.globalAlpha=.084*sin(PI*a);
  circle(c,x,460+123*sin(i*63)-a*164,4+30*a,'#fff9de')
 }
 c.restore();
 for(let j=0;j<(light?10:22);j++){
  const x=(j*977+now*26)%(W+80)-40,y=(j*229+now*34)%570;
  c.save();c.translate(x+sin(now+j)*18,y);c.rotate(now*1.7+j);c.scale(1,.43);
  const s=j%2?5:7;
  circle(c,0,0,s,'#552439cb');circle(c,0,-1,s*.87,'#ffb3bfed');
  engraving.nick(c,-s*.78,1,s*1.36,-2,1,'#ffdfc9');c.restore()
 }
}
function overlay(dt){
 dialog=null;
 c.clearRect(0,0,W,H);buttons=[];
 if(portrait){rect(c,0,0,W,H,'#241028ef');text(C,360,'请横屏继续',54,cream);return}
 if(mode==='layout'){layoutScreen();return}
 if(cut){
  cutOverlay();
  if(mode==='pause')panelMenu();
  else if(lockedFinish())pill('pause',W-64,44,64,46,'Ⅱ','dark',21);
  else if(mode==='play'&&mobile){c.save();c.globalAlpha=.36;pad();c.restore()}
  return
 }
 if(mode==='home'||mode==='result'){
  const seat=net?net.seat:0;
  front.draw(W,mode==='result'?timeIn:now,dt,mode==='result'?{
   player:resultPlayers[seat],online:net,bot,round,done,difficulty:duel.level,reason:duel.reason,age:()=>timeIn,
   winner:duel.winner<0?-1:duel.winner===seat?0:1,scores:[scores[seat],scores[1-seat]],stats,
   replay:!net&&pref.finishCam&&duel.finishShot?.move!=='execute'&&duel.finishShot
  }:null,menuInset,match,leftInset);
  return
 }
 if(mode==='settings'){
  c.model('Gym',0,0,W,H);rect(c,0,0,W,H,'rgba(4,15,33,.45)');
  c.track(front.sheet());settingsPanel();c.track(null);return
 }
 ambient();
 if(mode==='lobby'){c.track(front.sheet());arenaMenu();c.track(null);return}
 if(mode==='help'){if(cookbook)menuBook();else help();return}
 if(mode==='showcase'){
  effects();
  rect(c,0,0,W,59,'#160f21e8');rect(c,0,661,W,59,'#160f21e8');
  text(38,31,'奥义演示    '+(artPage+1)+' / '+hero.length+'    '+hero[own().skin]+'  ·  '+skill[own().skin],22,gold,null,0,'left');
  text(W-36,691,mobile?'轻触退出':'空格退出',19,cream,null,0,'right');
  rect(c,0,661,W*(artPage+sat(timeIn/2.26))/hero.length,3,own().skin===2?'#63ff88':own().skin?'#18ffe7':'#ffb837');
  return
 }
 effects();hud();
 if(net){arenaOverlay();return}
 if(mode==='intro'){
  if(timeIn<.72){
   c.save();c.globalAlpha=smooth(0,.118,timeIn)*(1-smooth(.54,.72,timeIn));
   text(C,318,(bot?'进阶人机  ·  ':'')+'第 '+round+' 局',78,gold,ink,14);c.restore()
  }else caption('开锅！','headline',0,C,318,448,timeIn-.72,.49)
 }else if(mode==='pause')panelMenu();
 else if(duel.winner!==null&&duel.after>.31)
  endCall(duel.reason,duel.winner<0?0:winSide(),duel.after-.31,1.15)
}
const controlPose=()=>net?.play?net.play.view.p[net.seat]:own();
function resolveGuardSwipe(id,x,y){
 const g=swipes[id];
 if(!g)return;
 if(wechat){
  const up=g.y-y;
  if(!(up>=g.threshold&&abs(x-g.x)<up*.85))return;
  // One gesture per touch. A failed lift cannot turn back into a held guard.
  delete swipes[id];
  if(!duel.canLift(own().i))return;
  fingers[id]='parry';
  if(g.tap&&taps[taps.length-1]===g.tap)taps.pop();
  action('parry');return
 }
 if(!g.pending)return;
 const f=controlPose();
 if(f.hit||f.dash||f.atk||f.buffer||duel.winner!==null){g.pending=false;return}
 if(f.perfect||f.guard>=.14){
  delete swipes[id];action('jab')
 }
}
let lastMenuTap=null;
function thumbZone(base,x,y){
 return (base.x<=C?x:W-x)<C*.82&&y>248
}
function steerPad(j,x,y){
 const r=91*j.scale,m=r+10;
 // Only the floating start may be nearer the bezel than its drawn centre.
 // Dragging into the phone's black bars must not move the neutral point
 // behind the visible pad and reverse the stick on the way back.
 x=clamp(x-j.offsetX,0,W);y=clamp(y-j.offsetY,154,H);
 // Leash the base using only the area where the plate can actually fit.
 // Normal drags stay anchored; a long swipe can still reverse locally.
 const px=clamp(x,m,W-m),py=clamp(y,154+m,H-m);
 const away=hypot(px-j.homeX,py-j.homeY),leash=clamp(3.2*r-away,1.1*r,1.6*r);
 const tx=px-j.x,ty=py-j.y,d=hypot(tx,ty);
 if(away<=9*j.scale){j.x=j.homeX;j.y=j.homeY}
 else if(d>leash){
  j.x=px-tx*leash/d;j.y=py-ty*leash/d
 }
 const dx=x-j.x,dz=y-j.y,l=hypot(dx,dz);
 // Soften the first few millimetres without adding a velocity filter:
 // a reversal or release still reaches the very next simulation tick.
 const travel=sat((l/j.scale-9)/46);
 const speed=travel?travel*(.62+.38*travel)/l:0;
 j.dx=dx*speed;j.dz=dz*speed
}
function releasePad(id,cancel){
 const guard=fingers[id]==='guard',thumb=stick&&stick.id===id;
 delete fingers[id];delete swipes[id];
 if(thumb)stick=null;
 if(!net&&cancel&&guard&&!defending())own().guardTap=0;
 if(net&&(thumb||guard))sendKeys()
}
function pointer(id,x,y,kind){
 if(portrait||hidden||graphicsLost)return;
 if(kind!==0)dirty=true;
 const X=(x-fit[0])/fit[2],Y=(y-fit[1])/fit[2];
 if(front.crossing()){
  if(kind<0)delete fingers[id];
  return
 }
 if(mode==='home'&&front.picking()){
  // The picker owns both turntable and rail until the panels have returned.
  if(kind<0)delete fingers[id];
  const command=front.gesture(id,X,Y,kind);
  if(command){
   const hit='ui:'+command;
   audioOn();uiSound(hit);front.flash(X,Y,false);menuAction(hit)
  }
  dirty=true;return
 }
 if(mode==='layout'){editPointer(id,X,Y,kind);return}
 // A quick flick can reach its threshold only in the final touch sample.
 if(wechat&&kind===-1&&swipes[id]&&mode==='play')resolveGuardSwipe(id,X,Y);
 if(kind<0){
  releasePad(id,kind===-2);
  return
 }
 if(!Number.isFinite(X+Y))return;
 if(kind===0&&swipes[id]&&mode==='play'){
  if(wechat)return resolveGuardSwipe(id,X,Y);
  const g=swipes[id],up=g.y-Y,f=controlPose();
  // Accept a deliberate swipe up to 60 ms before break readiness.
  // It stays armed only while held above the threshold with this finger.
  g.pending=up>g.threshold&&abs(X-g.x)<up*.85&&(f.perfect||f.guard>=.08);
  resolveGuardSwipe(id);
  return
 }
 if(kind===1){
  if(fingers[id]!==undefined||stick&&stick.id===id)return;
  audioOn();
  if(mode==='showcase'){home();return}
  if(mode==='cinema'){
   if(cut.demo||cut.replay&&cut.t>.31)closeCut();
   else if(lockedFinish()&&abs(X-W+64)<35&&abs(Y-44)<26)pause();
   return
  }
  const b=buttons.find(b=>abs(X-b.x)<b.w/2+3&&abs(Y-b.y)<b.h/2+3);
  // Douyin can deliver the opening touch again against the new backdrop.
  const prev=lastMenuTap,ms=Date.now();
  if(douyin&&mode!=='play'&&prev&&ms-prev.ms<250&&abs(prev.x-X)<12&&abs(prev.y-Y)<12)return;
  const menu=['home','settings','help','lobby','pause','result'].includes(mode)||net?.quit;
  if(menu){
   const outside=dialog&&(abs(X-C)>dialog.w/2||abs(Y-360)>dialog.h/2);
   const hit=b?.id||(outside?dialog.close:mode==='home'&&front.dismiss(X,Y)?'ui:back':null);
   const immediate=wechat&&hit!=='audio'&&mode!=='pause';
   if(immediate)uiSound(hit);
   if(hit!=='ui:swap'||!front.atHome())front.flash(X,Y,!hit);
   if(hit){
    const before=mode,page=front.current();
    fingers[id]=hit;menuAction(hit);
    if(douyin&&(before!==mode||page!==front.current()||before==='settings'))
     lastMenuTap={ms,x:X,y:Y}
   }
   if(!immediate)uiSound(hit);
   lobbyMusic();return
  }
  if(b){fingers[id]=b.id;note(522,670,.095);action(b.id);return}
  if(mode!=='play'&&mode!=='intro'||duel.winner!==null||net&&(net.quit||net.wait))return;
  const items=currentPad(),base=items[0],i=closestPad(items,X,Y);
  if(i>0){
   if(mode==='intro')return;
   const hit=items[i].id;
   if(hit!=='guard'&&Object.values(fingers).includes(hit))return;
   fingers[id]=hit;
   if(hit==='guard'){
    if(wechat&&canExecute(own())){fingers[id]='parry';action('parry');return}
    // A very short tap must survive a display frame with zero physics ticks.
    recordTap('guard');if(net)sendKeys('guard');else duel.tapGuard(0);
    swipes[id]=wechat?{x:X,y:Y,threshold:max(20,items[i].r*.65),tap:taps[taps.length-1]}:
     {x:X,y:Y,threshold:max(30,items[i].r*.92)}
   }else action(hit);
   return
  }
  if(!stick&&(i===0||thumbZone(base,X,Y))){
   const m=base.r+10,sx=i===0?base.x:clamp(X,m,W-m),sy=i===0?base.y:clamp(Y,154+m,H-m);
   stick={id,x:sx,y:sy,homeX:sx,homeY:sy,offsetX:i===0?0:X-sx,offsetY:i===0?0:Y-sy,dx:0,dz:0,scale:base.r/91};
  }
 }
 if(stick&&stick.id===id){
  steerPad(stick,X,Y);
  if(wechat&&net&&kind===0)sendKeys()
 }
}
function loseGraphics(e){
 if(e&&e.preventDefault)e.preventDefault();
 if(graphicsLost)return;
 graphicsLost=true;blur();
}
function restoreGraphics(){
 if(!graphicsLost)return;
 hudArt.clear();friendsBoard?.reset();buildGraphics();resize();clear();graphicsLost=false;mixLevels();
 // Keep paused until the player explicitly resumes. Do not start a second loop.
}
if(typeof screen.addEventListener==='function'){
 screen.addEventListener('webglcontextlost',loseGraphics);
 screen.addEventListener('webglcontextrestored',restoreGraphics)
}
function blur(){
 if(match){front.handle('rank');buttons=[];dirty=true}
 if(editor){arrange(currentPad(),editor.selected);editor.drag=null}
 pause();clear();if(net)sendKeys();mixLevels()
}
if(miniMode){
 const isThumb=p=>{
  const pad=currentPad(),x=(p.clientX-fit[0])/fit[2],y=(p.clientY-fit[1])/fit[2];
  const i=closestPad(pad,x,y);
  return i===0||i<0&&thumbZone(pad[0],x,y)
 };
 const input=kind=>e=>{
  const changed=e.changedTouches?.length;
  let touches=changed?e.changedTouches:kind>=0&&e.touches||[];
  // Some hosts drop the final changedTouches sample. The live contact list
  // can retire a lost owner but must NEVER synthesize a tap, lift or dash.
  if((mode==='play'||mode==='intro')&&e.touches&&(kind<0||e.touches.length)){
   // The common one- and two-finger move path needs no Set or array copy.
   const alive=id=>{
    for(const p of e.touches)if(String(p.identifier)===id)return true;
    if(kind<0)for(const p of touches)if(String(p.identifier)===id)return true;
    return false
   };
   if(stick&&!alive(String(stick.id)))releasePad(stick.id,true);
   for(const id in fingers)if(!alive(id))releasePad(id,true)
  }
  if(kind<0&&!touches.length){
   if(kind===-2&&!e.touches?.length){clear();if(net)sendKeys()}
   else if(!e.touches){
    if(stick)releasePad(stick.id,true);
    for(const id in fingers)releasePad(id,true)
   }
   if(!e.touches?.length)front.release();
   return
  }
  // Some phones deliver a NEW stick and action in one event, in either order.
  // Resolve the stick first while keeping all action taps in original order.
  if(kind===1&&changed&&(mode==='play'||mode==='intro')){
   // A fresh TouchStart can reuse a vanished thumb's identifier before
   // any intervening move/end. Reset its obsolete origin only on the pad:
   // a duplicate start must never fire a second button with this finger.
   for(const p of touches)if(stick&&stick.id===p.identifier&&isThumb(p))releasePad(stick.id,true)
  }
  if(kind===1&&mode==='play'&&!stick&&touches.length>1){
   const all=Array.from(touches),thumb=all.findIndex(isThumb);
   if(thumb>0){all.unshift(all.splice(thumb,1)[0]);touches=all}
  }
  // Some devices report a moved thumb in touches alongside a new action.
  if(stick&&e.touches)for(const p of e.touches)
   if(p.identifier===stick.id)pointer(stick.id,p.clientX,p.clientY,0);
  const before=mode;
  for(const p of touches){
   if(kind===0&&e.touches?.length&&stick&&p.identifier===stick.id)continue;
   pointer(p.identifier,p.clientX,p.clientY,kind);
   if(kind===1&&mode!==before)break
  }
 };
 platform.onTouchStart(input(1));platform.onTouchMove(input(0));platform.onTouchEnd(input(-1));platform.onTouchCancel(input(-2));
 function invitation(options){
  const code=options?.query?.room;
  if(!wechat||mode!=='home'||match||!/^\d{6}$/.test(code))return;
  lobby('','keypad');net.code=String(code)
 }
 platform.onHide(()=>{hidden=true;blur()});
 platform.onShow(options=>{hidden=false;resize();clear();invitation(options);mixLevels()});
 if(wechat)invitation(platform.getLaunchOptionsSync?.());
 if(platform.onWindowResize)platform.onWindowResize(resize)
}else{
 window.addEventListener('resize',resize);
 window.addEventListener('keydown',e=>{
  if(portrait||hidden||graphicsLost)return;
  const map={Space:'start',Enter:'start',Tab:'swap',KeyT:'train',KeyG:'practice',KeyJ:'jab',KeyK:'heavy',KeyL:'dash',KeyI:'super',KeyP:'pause',Escape:'pause',KeyM:'audio',KeyH:'help',KeyR:'restart'};
  const k=e.code;
  if(front.crossing()){
   if(k==='Escape'&&!e.repeat)front.reverse();
   e.preventDefault();return
  }
  if(arenaKeys(e))return;
  const picking=front.picking();
  if(mode==='home'&&!front.atHome()&&!e.repeat&&front.key(/^Digit|^Numpad/.test(k)?e.key:k,id=>menuAction('ui:'+id))){
   audioOn();uiSound(k==='Escape'?'back':front.current()==='search'?'ui:search':'key');
   if(!front.crossing()&&!picking)buttons=[];
   e.preventDefault();dirty=true;return
  }
  if(mode==='layout'){
   if(k==='Escape'||k==='Enter'){e.preventDefault();if(!e.repeat)leaveEditor(k==='Enter')}
   return
  }
  if(!map[k]&&!['KeyU','KeyA','KeyD','KeyW','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))return;
  e.preventDefault();if(e.repeat)return;audioOn();keys[k]=true;
  if(k==='KeyU'&&mode==='play'){recordTap('guard');if(net)sendKeys('guard');else duel.tapGuard(0)}
  if(mode==='showcase'){if(k==='Space'||k==='Enter'||k==='Escape')home();return}
  if(mode==='cinema'){
   if((k==='Space'||k==='Enter')&&(cut.demo||cut.replay&&cut.t>.31))closeCut();
   if(k==='Escape'||k==='KeyP')pause();
   return
  }
  if(mode==='settings'){
   if(['Escape','Enter','Space'].includes(k))menuAction('back');
   else if(k==='KeyM')action('audio');
   return
  }
  if(mode==='help'&&(k==='Escape'||k==='Space')){action('back');return}
  if(k==='Escape'&&mode==='result'){action('home');return}
  if(map[k]&&(!['train','swap','help'].includes(map[k])||mode==='home')&&(k!=='KeyR'||mode!=='home'))action(map[k])
 });
 const held=new Set(),deactivate=()=>{held.clear();blur()};
 const release=(e,kind=-2)=>{if(held.delete(e.pointerId))pointer(e.pointerId,e.clientX,e.clientY,kind)};
 window.addEventListener('keyup',e=>delete keys[e.code]);window.addEventListener('blur',deactivate);
 document.addEventListener('visibilitychange',()=>{hidden=document.hidden;if(hidden)deactivate();else mixLevels();last=0});
 screen.onpointerdown=e=>{
  held.add(e.pointerId);
  try{screen.setPointerCapture(e.pointerId)}catch(_){}
  pointer(e.pointerId,e.clientX,e.clientY,1)
 };
 screen.onpointermove=e=>{
  if(!held.has(e.pointerId))return;
  if(e.pointerType==='mouse'&&!e.buttons)release(e);
  else pointer(e.pointerId,e.clientX,e.clientY,0)
 };
 screen.onpointerup=e=>release(e,-1);
 screen.onpointercancel=screen.onlostpointercapture=e=>release(e);
 // WKWebView may reject capture as a system gesture starts outside the pad.
 for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{
  if(e.target!==screen)release(e)
 });
 window.addEventListener('pagehide',deactivate);
 screen.oncontextmenu=e=>e.preventDefault();
}
function moveAxis(){
 const x=stick?stick.dx:Number(!!(keys.KeyD||keys.ArrowRight))-Number(!!(keys.KeyA||keys.ArrowLeft));
 const z=stick?stick.dz:Number(!!(keys.KeyS||keys.ArrowDown))-Number(!!(keys.KeyW||keys.ArrowUp));
 return perspective.input(localSeat(),x,z)
}
function update(dt){
 if(portrait||hidden||graphicsLost)return;
 if((mode==='home'||front.crossing())&&front.step(dt))dirty=true;
 if(mode==='result'){if(!reduced)timeIn+=dt;return}
 if(mode==='pause'||mode==='settings'||mode==='help'||mode==='layout')return;
 now+=dt;timeIn+=dt;kick=max(0,kick-dt*4.6);
 if(heavySince!==null){
  const a=mode==='play'&&controlPose().atk;
  if(mode!=='play'||!keys.KeyK&&!Object.values(fingers).includes('heavy')||a?.id==='fin'||a?.boost||a?.recoil||a?.punish)heavySince=null;
  else if(now-heavySince>=.18&&a?.id==='heavy'&&!a.fired&&a.age>=.11){
   heavySince=null;
   if(net)sendKeys('charge');else duel.input('charge')
  }
 }
 if(net){
  if(net.wait)return;
  if(mode==='lobby')duel.fxTime+=dt;
  else if(mode==='play'){
   if(net.page==='fight'){
    if(!net.quit)sendKeys();
    net.play.advance(dt,net.axis,net.link.estimate,event);
    for(const id in swipes)if(swipes[id].pending)resolveGuardSwipe(id)
   }else if(duel.winner!==null){
    duel.advance(dt);for(const e of duel.events)event(e);duel.events.length=0;
    // Short inter-round pauses and forfeits keep their original controls.
    if(net.page==='finished'&&!net.forfeit&&now-net.resultAt>=1.18)change('result')
   }
   groove()
  }
  fx=fx.filter(e=>now-e.born<1.5);
  return
 }
 if(mode==='cinema'){stepCut(dt);return}
 if(mode==='showcase'){
  if(timeIn>=2.26){if(artPage+1<hero.length)previewArts(artPage+1);else home();return}
  if(timeIn-dt<.34&&timeIn>=.34)duel.input('super');
  duel.advance(artTime(dt));
  for(const e of duel.events)event(e);
  duel.events.length=0;return
 }
 if(mode==='intro'&&timeIn>=1.21){change('play');note(330,660,.24)}
 if(mode==='play'){
  groove();
  const axis=moveAxis();
  if(lessonRun&&lessonRun.step>0)axis[0]=axis[1]=0;
  axis.push(!lessonRun&&defending());
  // Only the part of a hitch inside a mid-round insert runs at 16%.
  const insertTime=cut?min(dt,max(0,cut.length-cut.t)):0;
  if(cut){
   stepCut(dt);
   if(mode!=='play')return
  }
  duel.advance(dt-insertTime*.84,axis);
  for(const id in swipes)if(swipes[id].pending)resolveGuardSwipe(id);
  for(const e of duel.events)event(e);
  duel.events.length=0;
  if(lessonRun)checkLesson();
  if(!cut&&duel.winner!==null&&duel.after>1.46)change('result')
 }else duel.fxTime+=dt;
 fx=fx.filter(e=>now-e.born<1.5);
}
function render(dt){
 if(graphicsLost)return;
 if(cut||portrait||!inRing())return paint(dt);
 const game=duel,events=fx;
 const shown=net?.page==='fight'&&mode==='play'&&game.winner===null?net.play.view:game;
 duel=perspective.scene(game,localSeat(),shown,events);
 fx=perspective.effects;
 try{paint(dt)}finally{duel=game;fx=events}
}
let menuStamp='',refreshMenu=true;
function paint(dt){
 const artClock=mode==='result'?timeIn:now;
 paper.frame(W,artClock,!reduced);
 if(!cut&&(mode==='home'||mode==='result')){
  gl.clearColor(.09,.05,.09,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  if(mode==='result')setCamera(dt);
  if(portrait){
   overlay(dt);front.effects(dt);ui.draw();
   first=false;refreshMenu=true;return
  }
  const stamp=match?Math.floor((match.ms-(match.entered||0))/1000)+':'+match.label:'';
  const refresh=first||refreshMenu||!buttons.length||menuStamp!==stamp||front.entering();
  if(refresh){
   overlay(dt);menuStamp=stamp;refreshMenu=false;
   if(mode==='home'&&front.inHall())warmSlot=0
  }
  ui.draw();
  if(!reduced||front.animating()){
   c=motionLayer.ctx;
   try{c.clearRect(0,0,W,H);front.motion(c,artClock,dt)}finally{c=ui.ctx}
   motionLayer.draw()
  }
  // Build the other two cabinets on separate idle frames, not on the
  // first swipe. All three portraits reuse the corresponding actor GPU data.
  if(mode==='home'&&!refresh)front.warm(studio);
  if(mode==='home'&&front.inHall()&&!front.crossing()&&!refresh&&warmSlot<hero.length-1&&timeIn>.08+.1*warmSlot){
   const role=(pref.skin+(++warmSlot))%hero.length;
   studio.prepare(role===2?'Jade0':'Hero'+role,front.portrait(role))
  }
  first=false;return
 }
 refreshMenu=true;
 // Settings shares the lobby camera. Do not boot a combat arena (or
 // resize the mobile drawing buffer) behind a full-height options sheet.
 if(mode==='settings'){
  gl.clearColor(.09,.05,.09,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  overlay(dt);front.effects(dt);ui.draw();first=false;return
 }
 setCamera(dt);
 gl.clearColor(.09,.05,.09,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 if(first)background(bg.ctx);
 const omit=(!cut&&engraving.covered(stageView(),W,BASE_R)?1:0)|(quality.tier>=2?2:0);
 bg.draw(cut?(1-cut.frame.opening)*(1-cut.frame.wide*.8):camera.counter*.09,omit);
 // Independent orthographic and gameplay cameras share a single colour buffer.
 gl.clear(gl.DEPTH_BUFFER_BIT);
 world();drawFeast();drawBoil(stageView(),stageModel,true);drawGuard();showArts();contacts();
 gl.clear(gl.DEPTH_BUFFER_BIT);
 overlay(dt);front.effects(dt);ui.draw();first=false
}
if(!miniMode)window.hotpotBack=()=>{
 if(portrait||graphicsLost)return true;
 if(front.crossing()){front.reverse();return true}
 if(mode==='layout'){leaveEditor(false);return true}
 if(mode==='settings'){menuAction('back');return true}
 if(mode==='home'){
  if(front.atHome())return false;
  menuAction('ui:back');return true
 }
 if(mode==='help'){action('back');return true}
 if(net){menuAction('exit');return true}
 if(mode==='pause'&&lockedFinish())action('pause');
 else if(mode==='pause'||mode==='result')home();else pause();
 return true
};
let menuDue=0;
function frame(ms){
 const view=mode==='home'?front.current():mode;
 if(mode==='home'&&front.rollover()){buttons=[];dirty=true}
 // In the Douyin simulator distinguish preview changes from a saved
 // fighter change. Never log pointer samples or request device data per frame.
 const choice=traceChoices&&mode==='home'?front.previewKey():'';
 if(douyin&&(view!==reportedMode||reportedSkin!==pref.skin||reportedChoice!==choice)){
  reportedMode=view;reportedSkin=pref.skin;reportedChoice=choice;
  console.log('[Hotpot] mode='+view+' training='+!!(duel&&duel.training)+' audio='+!!context+
   ' hd='+hd+' screen='+screen.width+'x'+screen.height+' art=mesh skin='+reportedSkin+(choice?' preview='+choice:''));
 }
 if(!hidden&&!graphicsLost){
  warmSound();
  // Keep music independent of the reduced-motion result redraw rate.
  if(mode==='result')groove();
  if(!Number.isFinite(ms))ms=Date.now();
  tickQueue(ms);
  const still=mode==='pause'||mode==='settings'||mode==='result'||mode==='help'||portrait;
  // Keep the event loop responsive, but do not upload an identical HUD and
  // redraw every mesh on each high-refresh callback while the match is idle.
  const travel=!portrait&&(front.crossing()||mode==='home'&&front.travelling());
  const animated=!portrait&&(front.animating()||!reduced&&(mode==='home'||mode==='result'));
  if((!still&&mode!=='home')||dirty||first||travel||ms<lastPaint||(animated?ms+.5>=menuDue:ms-lastPaint>=200)){
   // Carry fractional refresh time forward instead of missing every other
   // vsync on a 59.94 Hz screen. Never delay a newly delivered input.
   if(animated&&ms+.5>=menuDue)menuDue=(ms-menuDue>17?ms:menuDue)+1000/60;
   else if(!animated||ms<lastPaint)menuDue=ms;
   dirty=false;lastPaint=ms;
   const dt=last?clamp((ms-last)/1000,0,.12):0;pace(dt);last=ms;update(dt);render(dt)
  }
 }
 requestAnimationFrame(frame)
}
if(miniMode&&platform.login&&platform.request){
 syncSave=require('./cloud.js').connect(platform,pref,(raw)=>{
  if((mode!=='home'&&!(wechat&&mode==='lobby'&&net?.page==='keypad'))||editor||match)return false;
  delete pref.pad;
  Object.assign(pref,loadSettings(raw));livePad=null;reduced=pref.reduce;hd=pref.hd;resize();if(mode==='home')home(false);
  return true
 },undefined,()=>setTimeout(()=>{
  if(!match)return refreshBoard();
  const auth=rankAccess();
  if(auth&&!net&&!match.error&&!match.retryAt)joinRank(auth)
 },0),!douyin,{read:front.wallet,published:publishNickname,restore:w=>{front.restoreWallet(w);buttons=[];dirty=true}})
}else if(!miniMode)refreshBoard();
ranks.network=wechat&&!!syncSave;ranks.offline=wechat&&!syncSave;
requestAnimationFrame(frame);

})();


