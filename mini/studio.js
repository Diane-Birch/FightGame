'use strict';
// Orthographic art passes. A library contains editable Blender meshes once,
// then placements referencing them. Expand only the requested model into
// indexed WebGL batches. Never manufacture a framebuffer or a sprite sheet.
module.exports=function studio(gl,program,buffer,assetBytes,libraries=['Cabinet','Terraces','Views','Jade']){
 const gear=require('./gear.js');
 const catalog=new Map(),cameras=new Map();
 function read(file){
  const raw=assetBytes(file+'.bin'),view=new DataView(raw);
  let off=4;
  const u8=()=>view.getUint8(off++),u16=()=>view.getUint16((off+=2)-2,true);
  const u32=()=>view.getUint32((off+=4)-4,true),num=()=>view.getFloat32((off+=4)-4,true);
  const floats=n=>Array.from({length:n},num);
  function name(){
   let s='';
   for(let n=u8();n;n--)s+=String.fromCharCode(u8());
   return s
  }
  if(view.getUint32(0)===0x43414d31){
   while(off<raw.byteLength)cameras.set(name(),floats(12));
   return
  }
  if(view.getUint32(0)!==0x4f424a32)throw Error(file+' format');
  const n=u16(),models=u16(),meshes=[];
  for(let i=0;i<n;i++){
   const vertices=u16(),count=u32(),stride=u8()?9:13,origin=floats(3),step=floats(3);
   const start=off,indices=start+vertices*stride;
   meshes.push({view,vertices,count,stride,origin,step,start,indices});
   off=indices+count*(vertices<=256?1:2)
  }
  for(let i=0;i<models;i++){
   const id=name(),frame=floats(4),length=u16(),start=off;
   off+=length*64;
   catalog.set(id,{frame,load(){
    off=start;
    const parts=[];
    for(let j=0;j<length;j++){
     const mesh=meshes[u16()],finish=u8(),motion=u8(),color=[u8(),u8(),u8(),u8()],m=floats(12);
     parts.push({mesh,finish,color,m,motion,px:num(),py:num()})
    }
    return parts
   }})
  }
  if(off!==raw.byteLength)throw Error(file+' length')
 }
 for(const file of libraries)read(file);
 const white=[255,255,255,255];
 // Match the cameras in Feast.blend and Hotpot-v3.blend, sharing POT2/GLB
 // bytes with combat (including its small-screen triangle index sets).
 function pantry(raw,food){
  for(let i=0;i<7;i++){
   const name='Food'+i,{vo,io,count}=food[i],m=cameras.get(name);
   const mesh={view:new DataView(raw),vertices:(io-vo)/16,count,stride:16,start:vo,
    indices:io,origin:[0,0,0],step:[1/16384,1/16384,1/16384],signed:true};
   catalog.set(name,{frame:[0,0,224,224],load:()=>[{mesh,finish:6,color:white,m}]})
  }
 }
 // Project the same battle geometry and joint-local accessories into a
 // single depth interval. Share base, hat and glove batches across outfits.
 const rigs=[];
 function fitting(role,j,get,lite){
  const slots={},body=[];
  function collect(i,x,y,z){
   const node=j.nodes[i],id=node.name.split('_')[1];
   if(/^(Loose|Grimace|Incisor|Bruise|Cheek|Drip)/.test(id))return;
   const [dx,dy,dz]=node.translation||[0,0,0];
   x+=dx;y+=dy;z+=dz;
   slots[id]=[x,y,z];
   if(node.mesh!=null){
    const prim=j.meshes[node.mesh].primitives[0],a=prim.attributes,low=lite[node.mesh];
    const data=(i,Type)=>{const b=get(i).bytes;return new Type(b.buffer,b.byteOffset,b.byteLength/Type.BYTES_PER_ELEMENT)};
    const idx=low?new Uint16Array(low.bytes.buffer,low.bytes.byteOffset,low.count):data(prim.indices,Uint16Array);
    const mesh={xyz:data(a.POSITION,Float32Array),nor:data(a.NORMAL,Float32Array),rgb:data(a.COLOR_0,Uint16Array),idx,vertices:get(a.POSITION).count,count:idx.length};
    const finish=id.startsWith('Cap')?14:id.startsWith('Glove')?15:/^(Torso|Scarf|Arm|Foot)/.test(id)?16:6;
    body.push({mesh,id,finish})
   }
   for(const k of node.children||[])collect(k,x,y,z)
  }
  collect(j.scenes[0].nodes[0],0,0,0);
  rigs[role]={slots,body,cache:new Map()}
 }
 function dressed(kit,mitt,victory){
  const {role,look,hand}=kit,{slots,body,cache}=rigs[role];
  const pieces=[];
  const group=(key,load)=>{
   const id=(mitt?'m':victory?'v':'b')+key;
   if(!cache.has(id)){
    const asset={load:()=>load().map(({mesh,id,finish})=>{
     let [x,y,z]=slots[id];
     if(mitt){x=y=z=0}
     // Rotate the entire forearm about its shoulder when saluting.
     const arm=(!mitt&&victory&&/^(Arm|Glove)/.test(id))?slots['Arm'+(id.startsWith('Arm')?id[3]:id[5])]:null;
     if(arm){
      const h=y-arm[1],d=z-arm[2];
      y=arm[1]+.6*h+.8*d;z=arm[2]-.8*h+.6*d
     }
     const a=mitt?-.72:.39,u=Math.cos(a),v=Math.sin(a),p=.14,q=Math.sqrt(1-p*p),k=mitt?390:100;
     const m=[k*u,0,k*v,160+k*(u*x+v*z),
      -k*p*v,-k*q,k*p*u,(mitt?160:309)-k*(p*v*x+q*y-p*u*z),
      -k*q*v,k*p,k*q*u,k*(-v*q*x+p*y+q*u*z)];
     if(arm)for(let j=0;j<12;j+=4){
      const y=m[j+1],z=m[j+2];m[j+1]=.6*y-.8*z;m[j+2]=.8*y+.6*z
     }
     const motion=id.startsWith('Lid')?2:id.startsWith('Scarf')?1:0;
     return {mesh,finish,m,motion,px:m[3],py:m[7]}
    })};
    build(asset);cache.set(id,asset)
   }
   pieces.push(cache.get(id))
  };
  group('body',()=>mitt?body.filter(p=>p.id==='GloveL Matte'):body);
  if(!mitt&&look>=3)group('cap'+look,()=>[
   {mesh:gear.ornament(role,look),id:'Cap',finish:17},
   {mesh:gear.ornament(role,look,0,true),id:'Torso',finish:17}
  ]);
  if(hand)group('hand'+hand,()=>(mitt?['GloveL']:['GloveL','GloveR']).map(id=>({mesh:gear.ornament(role,0,hand),id,finish:18})));
  // Fixed per fighter, anchored at the boots. Tallest projected tips sit
  // at y=21, -22 and -11 respectively, before the idle animation.
  const size=mitt?320:[320,348,338][role];
  return {frame:[160-size/2,320-size,size,size],batches:pieces.flatMap(p=>p.batches),far:-500,depth:1000}
 }
 function portrait(name,j,get,lite){
  const parts=[];
  for(const o of j.nodes){
   const m=cameras.get(o.name.split(" ")[0]);
   if(!m||o.mesh==null)continue;
   const p=j.meshes[o.mesh].primitives[0],a=p.attributes;
   const attr=(i,Type)=>{const v=get(i).bytes;return new Type(v.buffer,v.byteOffset,v.byteLength/Type.BYTES_PER_ELEMENT)};
   const xyz=attr(a.POSITION,Float32Array),nor=attr(a.NORMAL,Float32Array),rgb=attr(a.COLOR_0,Uint16Array);
   const low=lite[o.mesh];
   const idx=low?new Uint16Array(low.bytes.buffer,low.bytes.byteOffset,low.count):attr(p.indices,Uint16Array);
   const mesh={xyz,nor,rgb,idx,vertices:get(a.POSITION).count,count:idx.length};
   parts.push({mesh,finish:6,color:white,m})
  }
  if(!parts.length)throw Error('Missing camera for '+name);
  catalog.set(name,{frame:[0,0,196,196],load:()=>parts})
 }
 function build(asset){
  const batches=[];
  let near=-Infinity,far=Infinity;
  const parts=asset.load();
  // Nearest opaque surfaces first for early depth rejection. Blend the
  // glass and soft highlights in the opposite order. Use the actual centre
  // even for custom sculpts built directly in the camera's coordinate space.
  for(const part of parts){
   const {m,mesh}=part;
   let z=m[11];
   if(mesh.origin&&!mesh.signed)for(let i=0;i<3;i++)z+=m[8+i]*(mesh.origin[i]+32767.5*mesh.step[i]);
   part.order=part.finish&128?z:-z
  }
  parts.sort((a,b)=>(a.finish>>7)-(b.finish>>7)||a.order-b.order);
  for(let j=0;j<parts.length;){
   const start=j,alpha=parts[j].finish>=128;
   let nv=0,ni=0;
   while(j<parts.length&&(parts[j].finish>=128)===alpha&&nv+parts[j].mesh.vertices<65536){
    const mesh=parts[j++].mesh;nv+=mesh.vertices;ni+=mesh.count
   }
   if(!nv)throw Error('Studio batch limit');
   const data=new ArrayBuffer(28*nv),pos=new Float32Array(data),bytes=new Uint8Array(data),hinge=new Int16Array(data),ix=new Uint16Array(ni);
   let base=0,io=0;
   for(let k=start;k<j;k++){
    const {mesh,finish,color,m,motion,px,py}=parts[k];
    const phase=Math.round(1024*((px*.679+py*.371)%6.283185));
    const {view:v,origin:o,step:s,vertices:n,stride,signed,xyz,nor,rgb,idx}=mesh;
    // Inverse transpose (also correct for reflected and stretched instances).
    const [a,b,c,d,e,f,g,h,l,r,t,u]=m;
    const ax=f*t-g*r,ay=g*l-e*t,az=e*r-f*l,bx=c*r-b*t,by=a*t-c*l,bz=b*l-a*r;
    const cx=b*g-c*f,cy=c*e-a*g,cz=a*f-b*e,flip=a*ax+b*ay+c*az<0?-127:127;
    for(let i=0,p=mesh.start;i<n;i++,p+=stride){
     const at=(base+i)*7,q=at*4;
     let x,y,z,nx,ny,nz;
     if(xyz){
      x=xyz[3*i];y=xyz[3*i+1];z=xyz[3*i+2];nx=nor[3*i];ny=nor[3*i+1];nz=nor[3*i+2];
      for(let j=0;j<3;j++)bytes[q+16+j]=Math.round(255*(rgb[4*i+j]/65535)**(1/2.2));
      bytes[q+19]=255
     }else{
      x=o[0]+(signed?v.getInt16(p,true):v.getUint16(p,true))*s[0];
      y=o[1]+(signed?v.getInt16(p+2,true):v.getUint16(p+2,true))*s[1];
      z=o[2]+(signed?v.getInt16(p+4,true):v.getUint16(p+4,true))*s[2];
      nx=v.getInt8(p+6);ny=v.getInt8(p+7);nz=v.getInt8(p+8);
      for(let j=0;j<4;j++)bytes[q+16+j]=stride===9||signed&&j===3?color[j]:Math.round(v.getUint8(p+9+j)*color[j]/255)
     }
     pos[at]=a*x+b*y+c*z+d;pos[at+1]=e*x+f*y+g*z+h;pos[at+2]=l*x+r*y+t*z+u;
     far=Math.min(far,pos[at+2]);near=Math.max(near,pos[at+2]);
     const X=ax*nx+ay*ny+az*nz,Y=bx*nx+by*ny+bz*nz,Z=cx*nx+cy*ny+cz*nz;
     const inv=flip/(Math.sqrt(X*X+Y*Y+Z*Z)||1);
     bytes[q+12]=Math.round(X*inv);bytes[q+13]=Math.round(Y*inv);bytes[q+14]=Math.round(Z*inv);
     bytes[q+15]=finish&127;
     if(motion){
      const h=at*2+10;hinge[h]=Math.round((pos[at]-px)*16);hinge[h+1]=Math.round((pos[at+1]-py)*16);
      hinge[h+2]=motion;hinge[h+3]=phase
     }
    }
    for(let i=0;i<mesh.count;i++){
     ix[io++]=base+(idx?idx[i]:n<=256&&!signed?v.getUint8(mesh.indices+i):v.getUint16(mesh.indices+2*i,true))
    }
    base+=n
   }
   batches.push({vb:buffer(bytes),ib:buffer(ix,gl.ELEMENT_ARRAY_BUFFER),count:ni,alpha})
  }
  asset.batches=batches;asset.far=far;asset.depth=Math.max(1,near-far);
  asset.load=null
 }

 const shader=program(`
 attribute vec3 point,normal;
 attribute vec4 paint;
 attribute float finish;
 attribute vec4 joint;
 uniform vec4 wind;
 uniform vec4 X,Y,depth,dye,style,capPaint,mittPaint;
 varying vec4 tint;
 varying vec3 N,coord;
 varying vec2 pixel;
 varying float kind;
 void main(){
  vec3 v=point;
  tint=paint;
  float t=wind.x,k=joint.z,s=joint.w/1024.;
  vec2 d=joint.xy/16.;
  float spin=0.;
  if(abs(k-12.)<.5||abs(k-2.)<.5){
   // A fast downstroke, a tiny hold, and a more relaxed reopening. At
   // closure the cornea folds away and the curved lid takes over.
   float b=mod(t,11.3);
   float delta=b-(b<3.6?1.65:b<5.8?5.64:b<7.6?5.96:9.28);
   float open=wind.y>0.?smoothstep(.018,delta<0.?.084:.134,abs(delta)):1.;
   if(k>11.5){
    float closed=1.-smoothstep(.04,.55,open);
    if(closed<.001)v.xy=vec2(-4096.);
    else v.xy+=d*(closed-1.);
   }else{
    v.y+=(-.97*d.y+.016*d.x*d.x-.85)*(1.-open);
    tint.rgb=mix(vec3(.109,.045,.032),tint.rgb,smoothstep(.16,.75,open));
   }
  }else if(k>.5&&wind.y>0.){
   if(k<1.5){
    // Pin the knot, then propagate the gust down both free hems.
    float u=smoothstep(3.,176.,abs(d.x));
    float flap=sin(3.72*t-.038*abs(d.x)+.019*d.y);
    v.y+=u*(10.7*flap+5.6*sin(t*2.27-u*3.7));
    v.z+=u*10.*sin(3.72*t-u*5.);
    v.x+=sign(d.x)*u*(4.*flap-3.);
   }else if(k<3.5){
    spin=.046*sin(t*2.35)+.009*sin(t*4.7+.8);
   }else if(k<4.5){
    float u=min(1.,length(d)*.0024);
    v.xy+=u*vec2(2.6*sin(t*1.6+d.x*.008),4.9*sin(t*1.67-d.x*.011)+1.52*sin(t*3.72+d.y*.018));
   }else if(k<5.5){
    float u=fract(t*(.090+.005*s)+s);
    v.y+=u*558.-66.;
    v.x+=u*85.+40.*sin(s+t*1.96);
    v.x+=d.x*(.85*cos(t*3.2+s)-1.);d.x*=.85*cos(t*3.2+s);
    tint.a*=smoothstep(0.,.08,u)*(1.-smoothstep(.84,1.,u));
    spin=t*1.74+s;
   }else if(k<6.5){
    float u=clamp(-d.y/115.,0.,1.);
    v.x+=u*(14.*sin(t*1.9-u*4.+s)+6.*sin(3.4*t-u*8.));
    v.y-=u*10.*sin(t*2.36-u*2.);
    tint.a*=.8+.2*sin(t*3.4-u*8.+s);
   }else if(k<7.5){
    float b=fract(t*.79+s);
    v.xy+=d*(sin(3.14159*b)-1.);
    v.y-=b*b*8.;
   }else if(k<8.5){
    v.y+=1.8*sin(t*2.6+s);spin=.088*sin(3.*t+s);
   }else if(k<9.5){
    spin=.07*sin(1.72*t+s*.16);
   }else if(k<10.5){
    v.x+=d.y*.085*sin(3.72*t+s*.48-d.y*.067);
    v.z+=d.y*.15*cos(t*2.8+s);
   }else if(k<11.5){
    v.x+=4.2*sin(.68*t+s);v.y+=1.12*sin(2.4*t+s);spin=.048*sin(2.48*t+s);
   }else if(k<13.5){
    // Rolling waves across the exposed broth. The copper rim stays put.
    float wave=sin(d.x*.135+d.y*.288+t*5.2)+.68*sin(d.x*.31-d.y*.24-t*6.7);
    v.y+=.71*wave;v.z+=wave*1.45;tint.rgb*=1.+.087*wave;
   }else if(k<14.5){
    // A widening wake on the surface follows each disappearing bubble.
    float u=fract(t*.79+s+.028);
    v.xy+=d*(.42+2.05*u-1.);
    tint.a*=smoothstep(.02,.17,u)*(1.-smoothstep(.23,.61,u));
   }else if(k<15.5){
    // Erhai: crossed wave trains on a fixed shoreline, with translucent
    // crest strips and sun glints moving above the actual water mesh.
    float a=sin(point.x*.071+point.y*.41-t*2.13+s);
    float b=sin(point.x*.039-point.y*.79+t*1.54);
    if(finish>8.5){
     float u=smoothstep(.1,19.,d.y);
     v.z+=u*(a+b);v.y+=u*(.59*a+.39*b);
     tint.rgb*=1.+.035*(a+b);
    }else{
     float swash=sin(.048*point.x+.11*point.y-1.89*t+s);
     if(point.z>-270.)swash=sin(s-1.89*t);
     v.x+=4.2*swash;v.y+=.43*sin(2.1*t+s);
     tint.a*=.39+.61*smoothstep(-.9,1.6,swash+sin(3.*t+s));
    }
   }else if(k<16.5){
    float phase=point.y*1.31+s-2.1*t;
    v.x+=smoothstep(.4,12.,d.y)*(3.7*sin(phase)+1.8*sin(.57*phase));
    tint.a*=.75+.22*cos(phase);
   }else{
    // Hull and broken mirror have the same waterline pivot and phase.
    float course=(.119+.009*s)*t;
    float speed=cos(course);
    float heave=sin(t*2.24+s);
    v.xy+=vec2(31.*sin(course),.89*heave+.31*sin(course*3.));
    if(k<17.5){
     spin=.033*sin(2.24*t+s+.74);
     v.x+=.55*sin(3.2*t+s+d.y*.14)*smoothstep(7.,26.,-d.y);
    }else{
     float ripple=sin(d.y*1.2-t*3.2+s);
     v.x+=smoothstep(.5,12.,d.y)*3.3*ripple;
     v.y+=.38*ripple;
     tint.a*=(.94+.06*ripple)*(1.-smoothstep(10.,26.,abs(d.x))*smoothstep(-.9,.8,sign(d.x)*speed));
    }
   }
   if(abs(spin)>.00001)v.xy+=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*d-d;
  }
  if(wind.z>0.)v.y+=(v.y-wind.z)*wind.w;
  vec3 q=vec3(v.xy,1.);
  pixel=vec2(dot(q,X.xyz),dot(q,Y.xyz));
  coord=point;
  if(finish>6.5&&finish<8.5&&dye.w>0.){
   float lo=min(paint.r,min(paint.g,paint.b));
   tint.rgb=vec3(lo)+dye.rgb*(max(paint.r,max(paint.g,paint.b))-lo)*dye.w;
  }
  kind=finish;
  if(abs(k-15.)<.5&&abs(finish-9.)<.5){
   kind=-1.;coord.z=wind.y*t;
  }
  if(finish>13.5){
   float hi=max(paint.r,max(paint.g,paint.b)),lo=min(paint.r,min(paint.g,paint.b));
   if(finish<14.5){
    if(capPaint.w>0.)tint.rgb=mix(paint.rgb,capPaint.rgb*(.4+.76*hi)+.19*lo,.87*smoothstep(.06,.26,hi-lo));
    kind=11.;
   }else if(finish<16.5){
    float mask=dye.w>0.?min(paint.r-1.28*paint.g,paint.b-paint.g+.14):min(paint.g,paint.b)-paint.r;
    if(finish<15.5&&mittPaint.w>0.)tint.rgb=mittPaint.rgb*(.45+.67*hi)+.09*lo;
    else if(dye.w!=0.)tint.rgb=mix(paint.rgb,vec3(lo)+dye.rgb*(hi-lo),smoothstep(.01,.15,mask));
    kind=finish<15.5?3.:6.;
   }else{
    float pulse=wind.y>0.?.5+.5*sin(4.*wind.x+point.y*.08):.55;
    tint.rgb*=1.+(finish>17.5?mittPaint.w:capPaint.w)*pulse*.096;
    kind=paint.r>.8&&paint.b<.55?4.:3.;
   }
  }
  N=normal*vec3(1.,-1.,1.);
  vec2 pos=vec2(pixel.x*X.w-1.,1.-pixel.y*Y.w)*(1.+style.w*.47);
  gl_Position=vec4(pos,depth.x-(v.z-depth.y)*depth.z,1.);
 }`,`
 varying vec4 tint;
 varying vec3 N,coord;
 varying vec2 pixel;
 varying float kind;
 uniform vec4 clip,style;
 float sat(float t){return clamp(t,0.,1.);}
 float grain(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
 }
 void main(){
  if(clip.z>0.){
   vec2 q=abs(pixel-clip.xy)-clip.zw+style.x;
   if(length(max(q,vec2(0.)))>style.x)discard;
  }
  float opacity=tint.a*style.y;
  vec3 col=tint.rgb;
  if(style.z>.1){
   col=style.z>1.5?vec3(.39,.99,1.):mix(vec3(.088,.27,.37),vec3(.01,.087,.18),smoothstep(115.,440.,pixel.y));
  }else if(kind<-.5){
   // Long, sparse facets running across the lake, not screen-space grain.
   float x=coord.x,y=coord.y,t=coord.z;
   float a=sin(x*.049+sin(x*.012+y*.32)+y*1.31-t*1.84);
   float b=sin(x*.088-y*.48+t*1.35+sin(y*.74));
   float c=sin(x*.028+y*2.43+t*1.62);
   col+=vec3(.023,.031,.037)*(.72*a+.38*b+.29*c);
   col+=vec3(.59,.91,1.)*.18*smoothstep(2.09,2.95,a+b+c);
  }else if(kind>.5){
   vec3 n=normalize(N+vec3(.0,.0,.0001));if(n.z<-.025)n=-n;
   vec3 sun=normalize(vec3(-.57,.84,.54));
   float lit=dot(n,sun),side=dot(n,normalize(vec3(.83,.5,.18)));
   float rim=pow(1.-sat(n.z),2.);
   float shine=sat(dot(n,normalize(vec3(-.39,.52,.795))));
   float spec=pow(shine,29.),spot=pow(shine,111.);
   float glow=sat(.33+lit*.74);
   vec3 shade=vec3(.59,.48,.47)+vec3(.58,.674,.704)*glow;
   shade+=vec3(.19,.166,.134)*sat(side);
   if(abs(kind-4.)<.4){
    // A polished gold lip reflects the room in two broad bands and a thin stripe.
    float band=pow(.5+.5*cos(8.*n.y+2.*n.x+2.),5.);
    col*=shade*vec3(1.08,1.,.9);
    col+=vec3(1.,.65,.19)*(.116*band+.13*rim+.053*side);
    col+=vec3(1.,.93,.7)*(.36*spec+.32*spot+.135*band*glow);
    col+=vec3(1.,.81,.48)*pow(sat(side),13.)*.38;
   }else if(abs(kind-5.)<.4){
    float y=coord.y+.92*sin(coord.x*.021+coord.z*.12)+.45*sin(coord.x*.06);
    float w=sin(y*3.7+sin(y*.32))*sin(y*.59+coord.x*.004);
    float pores=grain(floor(vec2(coord.x*.19,y*1.5)));
    col*=mix(shade,vec3(1.),.42)*(.95+.055*w+.092*pores);
    col+=vec3(.16,.098,.059)*spec;
   }else if(kind>12.5){
    // A turned copper floor. The lathe cuts are concentric in the local
    // projection; a narrow stripe of sunset reflects across the grain.
    vec2 d=(coord.xy-vec2(720.,463.))*vec2(.185,1.);
    float r=length(d);
    float band=sin(r*2.1+.24*sin(r*5.1))+sin(r*4.7+.81*cos(r));
    float streak=1.-smoothstep(1.,22.,abs(d.x));
    col*=.993+.018*band+.064*(grain(floor(coord.xy))-.5);
    col+=vec3(.12,.096,.047)*streak+vec3(.05,.028,.012)*(1.-smoothstep(45.,106.,r));
   }else if(kind>11.5){
    // Warm light scatters at the rolled rims of the honeycomb.
    float p=grain(floor(coord.xy*1.59));
    col*=mix(shade,vec3(1.),.49)*(.959+.082*p)*vec3(1.,.982,.93);
    col+=vec3(1.,.79,.46)*(.118*spec+.1*spot+.054*rim*sat(lit+.3));
   }else if(kind>10.5){
    // Freckled chestnut rind with a soft cap edge, not a UV decal.
    float p=grain(floor(coord.xy*1.31));
    col*=shade*vec3(.97,.89,.86)*(.935+.111*p);
    col+=vec3(1.,.7,.55)*(.097*spec+.106*pow(shine,9.));
    col+=vec3(1.,.84,.61)*rim*sat(.25+n.y-.38*n.x)*.69;
   }else if(kind>8.5){
    float p=grain(floor(coord.xy*1.03));
    col*=.975+.05*p;
    if(kind>9.5){
     float stria=coord.x*.31+coord.y*.25+sin(coord.y*.52)+1.7*sin(coord.y*.117+coord.x*.31);
     col*=mix(shade,vec3(1.),.52)*(.98+.045*p+.021*sin(stria)+.015*sin(4.*stria));
    }
   }else{
    bool lacquer=abs(kind-3.)<.4||abs(kind-7.)<.4;
    bool cloth=abs(kind-2.)<.4||abs(kind-8.)<.4;
    col*=shade;
    col+=vec3(1.,.81,.61)*(.34*rim*sat(n.y+.6)+.124*pow(sat(side),8.));
    col+=vec3(1.,.69,.39)*pow(1.-sat(n.z),4.)*sat(n.y-.57*n.x)*.6;
    col+=vec3(1.,.93,.88)*(lacquer?.19*spec+.46*spot:cloth?.038*spec:.082*spec);
    if(lacquer){
     col*=.968+.064*grain(floor(coord.xy*1.68));
     col+=vec3(1.,.87,.72)*rim*sat(.5+n.y)*.43;
     col+=vec3(1.,.88,.78)*.4*pow(shine,375.);
    }else col*=.976+.048*grain(floor(coord.xy*1.45));
   }
  }
  gl_FragColor=vec4(col*(1.-style.w*.45),opacity);
 }`);
 const attr=['point','normal','finish','paint','joint'].map(s=>gl.getAttribLocation(shader,s));
 const loc={};for(const s of ['X','Y','depth','dye','clip','style','wind','capPaint','mittPaint'])loc[s]=gl.getUniformLocation(shader,s);
 function draw(call,W,order,focus=0,time=0,animate=true){
  const {name,t,x,y,w,h,dye,clip,opacity=1,style=0}=call;
  const kit=dye?.style?dye:null;
  const entry=kit?dressed(kit,name==='Mitt',/^(Hero[23]|Jade1)$/.test(name)):catalog.get(name);
  if(!entry)throw Error('Missing sculpture: '+name);
  if(!entry.batches)build(entry);
  const [u,v,sw,sh]=entry.frame,sx=w/sw,sy=h/sh;
  const [a,b,c,d,e,f]=t,dx=x-u*sx,dy=y-v*sy;
  gl.useProgram(shader);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform4f(loc.X,a*sx,c*sy,a*dx+c*dy+e,2/W);
  gl.uniform4f(loc.Y,b*sx,d*sy,b*dx+d*dy+f,2/720);
  // Give each separate camera its own depth interval; no per-icon clears.
  gl.uniform4f(loc.depth,order?.01-order*.012:.99,entry.far,(order?.0119:.98)/entry.depth,0);
  if(kit){
   const s=kit.style;
   gl.uniform4f(loc.dye,s[1]||0,s[2]||0,s[3]||0,kit.look?(kit.role?-1:1):0);
   gl.uniform4f(loc.capPaint,...(kit.cap||[0,0,0]),Math.max(0,kit.look-2));
   gl.uniform4f(loc.mittPaint,...(kit.glove||[0,0,0]),kit.hand);
  }else if(dye)gl.uniform4f(loc.dye,...dye);else gl.uniform4f(loc.dye,0,0,0,0);
  if(clip)gl.uniform4f(loc.clip,clip[0],clip[1],clip[2],clip[3]);else gl.uniform4f(loc.clip,0,0,0,0);
  gl.uniform4f(loc.style,clip?clip[4]:0,opacity,style,focus);
  const breathe=call.breathe&&animate;
  gl.uniform4f(loc.wind,call.right?time+.87:time,animate?1:0,breathe?v+sh-34:0,breathe?.011*Math.sin(time*2.6+(call.right?2:0)):0);
  for(const slot of attr)gl.enableVertexAttribArray(slot);
  for(const batch of entry.batches){
   gl.depthMask(!batch.alpha);
   gl.bindBuffer(gl.ARRAY_BUFFER,batch.vb);
   gl.vertexAttribPointer(attr[0],3,gl.FLOAT,false,28,0);
   gl.vertexAttribPointer(attr[1],3,gl.BYTE,true,28,12);
   gl.vertexAttribPointer(attr[2],1,gl.UNSIGNED_BYTE,false,28,15);
   gl.vertexAttribPointer(attr[3],4,gl.UNSIGNED_BYTE,true,28,16);
   gl.vertexAttribPointer(attr[4],4,gl.SHORT,false,28,20);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,batch.ib);
   gl.drawElements(gl.TRIANGLES,batch.count,gl.UNSIGNED_SHORT,0)
  }
  gl.depthMask(true);
  for(const slot of attr)gl.disableVertexAttribArray(slot)
 }
 return {pantry,portrait,fitting,draw}
};
