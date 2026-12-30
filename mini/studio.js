'use strict';
// Orthographic art passes. A library contains editable Blender meshes once,
// then placements referencing them. Expand only the requested model into
// indexed WebGL batches. Never manufacture a framebuffer or a sprite sheet.
function read(file,raw,catalog,cameras){
 const view=new DataView(raw);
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

// One projection and normal transform for camera props, GLB parts and wearables.
function place(part,pos,bytes,ix,base,io,bounds){
 const {mesh,finish,color,m,motion,px,py}=part;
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
  if(bounds){bounds[0]=Math.min(bounds[0],pos[at+2]);bounds[1]=Math.max(bounds[1],pos[at+2])}
  const X=ax*nx+ay*ny+az*nz,Y=bx*nx+by*ny+bz*nz,Z=cx*nx+cy*ny+cz*nz;
  const inv=flip/(Math.sqrt(X*X+Y*Y+Z*Z)||1);
  bytes[q+12]=Math.round(X*inv);bytes[q+13]=Math.round(Y*inv);bytes[q+14]=Math.round(Z*inv);
  bytes[q+15]=finish&127;
  if(motion||part.bone){
   const hinge=bounds[2],h=at*2+10;hinge[h]=Math.round((pos[at]-px)*16);hinge[h+1]=Math.round((pos[at+1]-py)*16);
   hinge[h+2]=motion+32*(part.bone||0);hinge[h+3]=phase
  }
 }
 for(let i=0;i<mesh.count;i++){
  ix[io++]=base+(idx?idx[i]:n<=256&&!signed?v.getUint8(mesh.indices+i):v.getUint16(mesh.indices+2*i,true))
 }
 return io
}

// Both cameras use the same editable, fully closed Blender solids. Collapse
// all ornaments on a socket into one mesh only when first equipped. Unlike
// a stage there is no 2D clipping or back-face removal for this library.
function finery(assetBytes){
 const cache=new Map(),library=new Map();
 return function ornament(role,look,hand=0,coat=false){
  const key=hand?'Cuff'+hand:(coat?'Coat':'Hat')+role+look;
  if(cache.has(key))return cache.get(key);
  if(!library.size)read('Finery',assetBytes('Finery.bin'),library);
  const asset=library.get(key);
  if(!asset)throw Error('Missing accessory: '+key);
  const [x,y,w,h]=asset.frame,parts=asset.load();
  let vertices=0,count=0;
  for(const {mesh} of parts){vertices+=mesh.vertices;count+=mesh.count}
  if(!vertices||vertices>65535||w!==h)throw Error('Invalid socket '+key);
  const buf=new ArrayBuffer(28*vertices),bytes=new Uint8Array(buf);
  const pos=new Float32Array(buf),normal=new Int8Array(buf),idx=new Uint16Array(count);
  let base=0,io=0;
  for(const part of parts){
   io=place(part,pos,bytes,idx,base,io);
   base+=part.mesh.vertices
  }
  const xyz=new Float32Array(vertices*3),nor=new Float32Array(vertices*3),rgb=new Uint16Array(vertices*4);
  const scale=4/w;
  for(let i=0;i<vertices;i++){
   xyz[i*3]=(pos[i*7]-x-w*.5)*scale;
   xyz[i*3+1]=(y+h*.5-pos[i*7+1])*scale;
   xyz[i*3+2]=pos[i*7+2]*scale;
   for(let j=0;j<3;j++){
    nor[i*3+j]=normal[i*28+12+j]/(j===1?-127:127);
    rgb[i*4+j]=Math.round(65535*(bytes[i*28+16+j]/255)**2.2)
   }
   rgb[i*4+3]=65535
  }
  const mesh={xyz,nor,rgb,idx,vertices,count};
  cache.set(key,mesh);return mesh
 }
}

// The live GLB already contains the shoulders, wrists, cap socket and boots.
// Keep its rest-space engraving and the existing single packed vertex stream.
// Socket transforms also drive every equipped piece. Two short leg links
// unfold from behind the belt on the three-point landing.
const joints=['Torso','Cap','ArmL','ArmR','GloveL','GloveR','FootL','FootR'];
function turntable(slots,role,mat,mul){
 const {sin,cos,asin,atan2,hypot,min,max,PI}=Math;
 const buffer=new Float32Array((joints.length+2)*16);
 const pitch=asin(.14),tilt=mat(0,0,0,0,0,pitch);
 const screen=mul(mat(160,309,0,0,0,0,100,-100,100),mul(tilt,mat(0,0,0,.39)));
 const bind=mul(mat(0,0,0,-.39),mul(mat(0,0,0,0,0,-pitch),mat(-1.6,3.09,0,0,0,0,.01,-.01,.01)));
 const tmp=new Float32Array(16),out=new Float32Array(16);
 const set=(n,m)=>buffer.set(mul(mul(screen,m,tmp),bind,out),n*16);
 const point=(m,[x,y,z],j)=>m[j]*x+m[j+4]*y+m[j+8]*z+m[j+12];
 function pin(m,p,x=p[0],y=p[1],z=p[2]){
  m[12]=x-point(m,p,0);m[13]=y-point(m,p,1);m[14]=z-point(m,p,2);return m
 }
 const rest=['L','R'].map(side=>{
  const arm=slots['Arm'+side],mitt=slots['Glove'+side];
  const [x,y,z]=mitt.map((v,i)=>v-arm[i]),length=hypot(x,y,z);
  return {arm,mitt,length,inv:mul(mat(0,0,0,0,0,asin(y/length)),mat(0,0,0,-atan2(x,z)))}
 });
 const ease=t=>{const u=max(0,min(1,t));return u*u*(3-2*u)};
 const beat=(u,rise,hold,fall)=>ease(u/rise)*(1-ease((u-rise-hold)/fall));
 function bridge(n,rest,base,from,to){
  const x=to[0]-from[0],y=to[1]-from[1],z=to[2]-from[2],span=hypot(x,y,z);
  const link=mul(mat(0,0,0,atan2(x,z),0,-asin(y/span),1,1,span/rest.length),rest.inv);
  set(n,mul(base,pin(link,rest.arm,...from)))
 }
 // A planted forearm must follow BOTH the moving shoulder and the floor
 // contact, not rotate around the middle of the sprite or detach at the cuff.
 return function pose(time,yaw,idle,land,lookUp=0){
  const t=(time+.19*role)%12.8;
  const brace=idle*beat(t-2.08,.24,.02,.16);
  const jab=idle*beat(t-2.3,.125,.034,.202),cross=idle*beat(t-2.58,.159,.054,.279);
  const pose=idle*beat(t-6.65,.45,.61,.49),nod=idle*beat(t-7.19,.127,.025,.204);
  const rock=idle*beat(t-10.22,.41,.03,.51);
  if(!(land||brace||jab||cross||pose||nod||rock)){
   if(!yaw)return null;
   // A drag turns the entire rest rig. No need to solve eight joints
   // separately, or create per-limb arrays, for every touch sample.
   set(0,mat(0,0,0,yaw));
   for(let j=1;j<joints.length;j++)buffer.copyWithin(j*16,0,16);
   return buffer
  }
  const base=mat(0,0,0,yaw);
  const punch=cross-jab;
  const lean=pin(mat(0,0,0,.65*cross+.065*jab-.14*brace+[-.23,.085,-.13][role]*pose+.24*land,
   .108*punch-.068*pose+.225*land,.078*(jab+cross)+(role===2?.09:-.073)*pose+.35*land,1,1-.135*land,1),
   slots.Torso,.104*(jab+cross)-.12*land,.56-.045*brace+.043*pose-.105*land,.12*(jab+cross)+.053*land);
  const chest=mul(base,lean);
  set(0,chest);
  set(1,mul(chest,pin(mat(0,0,0,.16*rock-.064*punch,.115*rock+.067*pose,.133*nod+.081*land-.305*lookUp),slots.Cap)));
  for(let j=0;j<2;j++){
   const {arm,mitt}=rest[j],s=j?-1:1;
   const hit=j?cross:jab,guard=j?jab:cross;
   const lift=role===2?0:(role===1?!j:j)?pose:0,drop=pose-lift,bow=role===2?pose:0;
   const wrist=[
    mitt[0]+s*((j?-.23:.09)*hit-.146*guard+(role?.514:.648)*lift+.11*drop-.565*bow+.098*rock),
    mitt[1]+.28*hit+.185*guard+.105*brace+.866*lift-.117*drop-.076*bow+.051*rock,
    mitt[2]+.71*hit-.045*guard-.089*brace-.33*lift-.061*drop+.388*bow+.079*rock
   ];
   const elbow=[point(lean,arm,0),point(lean,arm,1),point(lean,arm,2)];
   // Near fist bears weight, far arm trails behind the shoulder.
   const floor=j?[-.88,role===2?.274:.30,.955]:[1.14,1.03,-.15];
   const to=wrist.map((_,i)=>point(lean,wrist,i)*(1-land)+floor[i]*land);
   bridge(2+j,rest[j],base,elbow,to);
   const fist=mat(0,0,0,.18*punch-.28*s*lift-.39*s*bow,.43*s*hit-.27*s*lift,(j?.91:-.42)*land-1.25*lift-.13*hit);
   set(4+j,mul(base,pin(fist,mitt,...to)));
   const p=slots[j?'FootR':'FootL'];
   const boot=mat(0,0,0,s*(.31*land+.088*rock),j?.04*land:0,j?1.12*land:-.075*land);
   const ankle=[p[0]+s*(j?.245:.121)*land,p[1]+(j?.099:.013)*land,(j?-.491:.6)*land];
   set(6+j,mul(base,pin(boot,p,...ankle)));
   if(land){
    const knee=j?[-.229,.136,.184]:[.455,.535,.562];
    const hip=j?ankle:[.179,.414,.148];
    const tip=knee.map((v,i)=>v*land+[0,.49,0][i]*(1-land));
    bridge(8+j,rest[j],base,hip,tip)
   }
  }
  return buffer
 }
}

module.exports=function studio(gl,program,buffer,assetBytes,ornament,libraries=['Cabinet','Terraces','Views','Jade']){
 const ink=require('./ink.js');
 const catalog=new Map(),cameras=new Map(),scratch={};
 for(const file of libraries)read(file,assetBytes(file+'.bin'),catalog,cameras);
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
 function fitting(role,j,get,lite,mat,mul){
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
  rigs[role]={slots,body,pose:turntable(slots,role,mat,mul),cache:new Map(),combinations:new Map()}
 }
 function dressed(kit,mitt,victory,warming=false){
  const {role,look,hand}=kit,{slots,body,cache,combinations}=rigs[role];
  const combo=(mitt?200:victory?100:0)+(look>=3?look*10:0)+hand;
  if(combinations.has(combo))return combinations.get(combo);
  const pieces=[];
  let ready=true;
  const group=(key,load)=>{
   const id=(mitt?'m':victory?'v':'b')+key;
   if(!cache.has(id)){
    const asset={load:()=>load().map(({mesh,id,finish,knee})=>{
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
     const bone=mitt||victory?0:knee||1+Math.max(0,joints.indexOf(id.split(' ')[0]));
     return {mesh,finish,m,motion,bone,px:m[3],py:m[7]}
    })};
    cache.set(id,asset)
   }
   const piece=cache.get(id);
   if(!piece.batches){
    if(warming){if(!advance(piece,''))ready=false}
    else build(piece)
   }
   pieces.push(piece)
  };
  // Reuse the Blender limb solids, including their vertex paint. No extra
  // asset, buffer upload or draw call is needed when the knee comes down.
  group('body',()=>mitt?body.filter(p=>p.id==='GloveL Matte'):victory?body:
   body.concat(body.filter(p=>p.id.startsWith('Arm')).map(p=>({...p,knee:p.id[3]==='L'?9:10}))));
  if(!mitt&&look>=3)group('cap'+look,()=>[
   {mesh:ornament(role,look),id:'Cap',finish:17},
   {mesh:ornament(role,look,0,true),id:'Torso',finish:17}
  ]);
  if(hand)group('hand'+hand,()=>(mitt?['GloveL']:['GloveL','GloveR']).map(id=>({mesh:ornament(role,0,hand),id,finish:18})));
  if(!ready)return null;
  // Fixed per fighter, anchored at the boots. Tallest projected tips sit
  // at y=21, -22 and -11 respectively, before the idle animation.
  const size=mitt?320:[320,348,338][role];
  const art={frame:[160-size/2,320-size,size,size],batches:pieces.flatMap(p=>p.batches),far:-500,depth:1000,
   pose:!mitt&&!victory&&rigs[role].pose};
  combinations.set(combo,art);return art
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
 // A new set has tens of thousands of vertices. Expand a small part on
 // each outgoing frame; a cold draw can finish exactly the same job.
 // Suspended jobs must not share the ink pen's mutable staging arrays.
 function warmSet(name,kit){
  return kit?!!dressed(kit,name==='Mitt',false,true):advance(catalog.get(name),name)
 }
 function advance(asset,name){
  if(asset.batches)return true;
  if(!asset.pending)asset.pending=bake(asset,name,{});
  if(!asset.pending.next().done)return false;
  asset.pending=null;return true
 }
 function build(asset,name=''){
  const job=asset.pending||bake(asset,name,scratch);
  while(!job.next().done){}
  asset.pending=null
 }
 function* bake(asset,name,pool){
  const batches=[];
  const frame=name==='Dali'?asset.frame:null;
  const pen=ink.pen(buffer,gl,/^(Gym|Dali|Inn|Stage)$/.test(name),/^(Medal|Seal)/.test(name),pool,frame);
  const bounds=[Infinity,-Infinity,null];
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
  const limit=name==='Dali'?16000:name?9250:5300;
  let slice=0;
  for(let j=0;j<parts.length;){
   const start=j,alpha=parts[j].finish>=128;
   let nv=0,ni=0;
   while(j<parts.length&&(parts[j].finish>=128)===alpha&&nv+parts[j].mesh.vertices<65536){
    const mesh=parts[j++].mesh;nv+=mesh.vertices;ni+=mesh.count
   }
   if(!nv)throw Error('Studio batch limit');
   const data=new ArrayBuffer(28*nv),pos=new Float32Array(data),bytes=new Uint8Array(data),hinge=new Int16Array(data),ix=new Uint16Array(ni);
   bounds[2]=hinge;
   let base=0,io=0;
   for(let k=start;k<j;k++){
    io=place(parts[k],pos,bytes,ix,base,io,bounds);
    const {mesh}=parts[k];
    // The foil has dark bevels on both sides; a fixed screen-space hull
    // would turn inside out when the reverse of a curl faces the camera.
    if(!parts[k].bone&&(!parts[k].motion||parts[k].motion<19))pen.trace(parts[k],pos,ix,base,io-mesh.count);
    base+=mesh.vertices;slice+=mesh.vertices;
    if(slice>=limit){slice=0;yield}
   }
   const span=frame?ink.horizon(bytes,ix,alpha,false,frame,pool):{count:ni};
   if(span.count)batches.push({...span,vb:buffer(bytes),ib:buffer(ix.subarray(0,span.count),gl.ELEMENT_ARRAY_BUFFER),alpha})
  }
  const strokes=pen.finish();
  let last=batches.findIndex(b=>b.alpha);
  batches.splice(last<0?batches.length:last,0,...strokes);
  asset.batches=batches;asset.far=bounds[0];asset.depth=Math.max(1,bounds[1]-bounds[0]);
  if(name==='Foil'||name==='Curl'){asset.far=-64;asset.depth=128}
  asset.load=null
 }

 const shader=program(`
 attribute vec3 point,normal;
 attribute vec4 paint;
 attribute float finish;
 attribute vec4 joint;
 uniform vec4 wind,vault,pivot;
 uniform mat4 bones[10];
 uniform vec4 X,Y,depth,dye,style,capPaint,mittPaint;
 varying vec4 tint;
 varying vec3 N,coord;
 varying vec2 pixel;
 varying float kind;
 mat2 whirl(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
 void main(){
  vec3 v=point,facing=normal;
  tint=paint;
  float bone=floor(joint.z/32.);
  if(bone>8.5&&(pivot.w!=0.||pivot.x<.001)){gl_Position=vec4(-3.,0.,0.,1.);return;}
  float t=wind.x,k=joint.z-32.*bone,s=joint.w/1024.;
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
   }else if(k<18.5){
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
   }else{
    // Linked solids. Rotate the normal as well as the face so the specular
    // streak runs along a curl and disappears when it turns edge-on.
    float nearSheet=step(19.5,k);
    vec2 anchor=point.xy-d;
    float rate=79.+39.*nearSheet+7.2*s;
    float flutter=t*(1.58+.117*s)+s;
    float drift=sin(flutter)+.34*sin(flutter*1.91+s);
    float u=mod(anchor.y+72.+t*rate,864.)-72.;
    vec3 r=vec3(d,point.z);
    mat2 twist=whirl((1.53+.22*s)*t+s+.34*sin(flutter)+.021*d.y);
    mat2 tilt=whirl(.65*cos(flutter*1.38)+.18*sin(t+s));
    mat2 bank=whirl(.64*drift+.24*sin(.77*t+s));
    r.xz=twist*r.xz;facing.xz=twist*facing.xz;
    r.yz=tilt*r.yz;facing.yz=tilt*facing.yz;
    r.xy=bank*r.xy;facing.xy=bank*facing.xy;
    v=vec3(anchor.x+drift*(28.-9.*nearSheet)+8.*sin(t+s),u+7.*cos(flutter),s*5.-16.)+r;
   }
   if(abs(spin)>.00001)v.xy+=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*d-d;
  }
  if(bone>.5&&abs(depth.w)>.5){
   mat4 skin=bones[int(bone)-1];
   v=(skin*vec4(v,1.)).xyz;
   facing=normalize(mat3(skin)*facing+vec3(.00001));
  }
  if(wind.z>0.)v.y+=(v.y-wind.z)*wind.w;
  // Somersault in camera space after local bone poses.
  if(pivot.w!=0.){
   vec3 r=v-vec3(pivot.xy,0.);
   float knee=smoothstep(.06,.45,r.y/pivot.z);
   r.x*=1.-.13*vault.z;
   r.y*=1.-(.10+.24*knee)*vault.z;
   r.z+=knee*pivot.z*.095*vault.z;
   vec3 axis=vec3(-.8,0.,.6*pivot.w);
   float c=vault.x,s=vault.y;
   r=c*r+s*cross(axis,r)+(1.-c)*dot(axis,r)*axis;
   facing=c*facing+s*cross(axis,facing)+(1.-c)*dot(axis,facing)*axis;
   r.y+=vault.w*(.5*pivot.z-r.y);
   v=r+vec3(pivot.xy,0.);
  }
  vec3 q=vec3(v.xy,1.);
  pixel=vec2(dot(q,X.xyz),dot(q,Y.xyz));
  coord=point;
  if(finish>6.5&&finish<8.5&&dye.w>0.){
   float lo=min(paint.r,min(paint.g,paint.b));
   tint.rgb=vec3(lo)+dye.rgb*(max(paint.r,max(paint.g,paint.b))-lo)*dye.w;
  }
  kind=finish;
  if(k>18.5)kind=k+1.;
  if(abs(k-15.)<.5&&abs(finish-9.)<.5){
   kind=-1.;coord.z=wind.y*t;
  }
  if(finish>13.5&&finish<18.5){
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
  if(depth.w<0.){
   // Inverted ink hull in the live pose. A pretraced front outline would
   // otherwise become a dark stripe across the back during a full turn.
   float nib=finish<13.5?0.:finish<14.5?2.4:finish<15.5?1.93:1.64;
   vec2 edge=facing.xy*nib*(1.-smoothstep(.04,.39,facing.z));
   pixel+=vec2(dot(edge,X.xy),dot(edge,Y.xy));
   v.z-=5.;
   kind=19.;tint.rgb=vec3(.079,.033,.066);
  }
  N=facing*vec3(1.,-1.,1.);
  vec2 pos=vec2(pixel.x*X.w-1.,1.-pixel.y*Y.w)*(1.+style.w*.47);
  gl_Position=vec4(pos,depth.x-(v.z-depth.y)*depth.z,1.);
 }`,`
 varying vec4 tint;
 varying vec3 N,coord;
 varying vec2 pixel;
 varying float kind;
 uniform vec4 clip,style,press;
 ${ink.surface}
 float sat(float t){return clamp(t,0.,1.);}
 void main(){
  if(clip.z>0.){
   vec2 q=abs(pixel-clip.xy)-clip.zw+style.x;
   if(length(max(q,vec2(0.)))>style.x)discard;
  }
  float opacity=tint.a*style.y;
  vec3 col=tint.rgb;
  if(style.z>.1){
   // Unrevealed opponent: retain the silhouette and an inked top light,
   // never expose a locked outfit or its unmasked colour.
   if(style.z>1.5)col=vec3(.53,.95,.89);
   else{
    float edge=1.-smoothstep(.05,.32,abs(N.z));
    col=mix(vec3(.073,.231,.32),vec3(.026,.062,.13),smoothstep(115.,440.,pixel.y));
    col+=vec3(.047,.108,.132)*edge*(.7+.3*N.y);
    col=mix(col,vec3(.04,.04,.11),cuts(coord.xy)*.63);
   }
  }else if(kind<-.5){
   // Broken, anisotropic strokes of light along the crest of each wave.
   float x=coord.x,y=coord.y,t=coord.z;
   float a=sin(x*.049+sin(x*.012+y*.32)+y*1.31-t*1.84);
   float b=sin(x*.088-y*.48+t*1.35+sin(y*.74));
   float c=sin(x*.028+y*2.43+t*1.62);
   col+=vec3(.039,.049,.059)*(.91*a+.38*b+.29*c);
   col+=vec3(.77,.85,1.)*.31*smoothstep(2.09,2.95,a+b+c);
  }else if(kind>19.5){
   vec3 n=normalize(N+vec3(0.,0.,.0001));
   float key=dot(n,vec3(.36,.63,.68)),edge=abs(n.z);
   float foil=abs(dot(n,vec3(.21,.52,.827)));
   float glint=smoothstep(.867,.93,foil)+.51*smoothstep(.94,.984,foil);
   col*=.66+.49*smoothstep(-.53,.72,key);
   col+=vec3(1.,.92,.74)*(.46*glint+.21*smoothstep(.67,.8,abs(n.y)));
   col=mix(vec3(.18,.032,.044),col,smoothstep(.05,.28,edge));
   if(kind<20.5)col=mix(col,vec3(.45,.13,.095),.1);
  }else if(kind>18.5){
   // Contour strips are drawn at their source depths, behind the solid.
   col=tint.rgb;
  }else if(kind>.5){
   vec3 n=normalize(N+vec3(.0,.0,.0001));if(n.z<-.025)n=-n;
   n.x*=press.x;
   bool wood=abs(kind-5.)<.4,metal=abs(kind-4.)<.4;
   bool leather=abs(kind-3.)<.4||abs(kind-7.)<.4;
   bool silk=abs(kind-2.)<.4||abs(kind-8.)<.4;
   bool rind=abs(kind-11.)<.4;
   float gloss=metal?1.18:leather?.92:rind?.37:silk?.16:.12;
   if(kind>12.5){
    vec2 d=(coord.xy-vec2(720.,463.))*vec2(.185,1.);
    float r=length(d);
    float band=sin(r*2.1+.24*sin(r*5.1))+sin(r*4.7+.81*cos(r));
    col*=.91+.024*band+.091*(fleck(floor(coord.xy))-.5);
    col+=vec3(.14,.09,.036)*(1.-smoothstep(1.,22.,abs(d.x)));
   }else if(wood){
    float y=coord.y+.72*sin(coord.x*.021+coord.z*.12)+.64*sin(coord.x*.045);
    float w=sin(y*3.7+sin(y*.32))*sin(y*.59+coord.x*.004);
    float pore=fleck(floor(vec2(coord.x*.12,y*1.3)));
    // Sawn planks run right through the penumbra of the railing.
    float slash=1.-smoothstep(.0,.18,abs(w-.32));
    col*=vec3(.99,.924,.864)*(.94+.076*w+.139*pore-.16*slash*pore);
    col*=.67+.43*max(0.,dot(n,vec3(.75,.51,.55)))+.095*n.y;
    if(press.y==1.&&coord.y>475.&&coord.z<191.){
     float u=coord.x+coord.y*1.85;
     float rail=1.-smoothstep(14.,38.,abs(mod(u,296.)-87.));
     col*=1.-vec3(.45,.51,.42)*rail*smoothstep(478.,530.,coord.y);
    }
   }else if(kind>8.5&&kind<10.5){
    float p=fleck(floor(coord.xy*1.03));
    col*=.96+.08*p;
    if(kind>9.5){
     float stria=coord.x*.31+coord.y*.25+sin(coord.y*.52)+1.7*sin(coord.y*.117+coord.x*.31);
     col*=.65+.4*max(0.,dot(n,vec3(.81,.44,.51)))+.05*p+.023*sin(stria)+.016*sin(4.*stria);
    }
   }else{
    float grain=rind||leather||silk?1.:.46;
    vec2 pt=coord.xy+vec2(coord.z*.24,-coord.z*.14);
    if(leather)col=mix(col,vec3(.15,.027,.044),.211);
    if(rind)col*=vec3(.91,.89,.863);
    if(kind>7.5&&kind<8.5)col*=vec3(.85,.84,.84);
    if(metal)col*=vec3(.942,.829,.764);
    if(kind>11.5){
     // The deep amber cells are sculpted and pre-tinted in Blender.
     col*=vec3(.95,.83,.72);
     gloss=.37;
    }
    col=printLight(col,n,pt,gloss,metal?1.:0.,grain,press.z);
    if(press.y==5.){
     // Occlusion of the neutral portrait: overhanging cap, near glove
     // and waistband. Only the stem lies behind these contact planes.
     vec2 d=coord.xy-vec2(244.,364.);
     float glove=1.-smoothstep(.90,1.44,length((d+vec2(8.,-10.))/vec2(83.,75.)));
     float lip=1.-smoothstep(250.,302.,coord.y+(coord.x-367.)*.13);
     float belt=1.-smoothstep(23.,36.,abs(coord.y-427.+(coord.x-342.)*.15));
     if(coord.z<121.&&abs(kind-1.)<.4){
      col*=1.-vec3(.38,.52,.48)*max(max(glove,lip),belt*.87);
     }
    }
   }
  }
  if(press.y>0.&&press.y<4.5&&style.z<.1&&kind<18.5){
   // Keep distant strokes cooler and quieter than the near black key line.
   float farSide=1.-smoothstep(-270.,-60.,coord.z);
   if(kind>=0.&&coord.z>-670.) {
    float lum=dot(col,vec3(.26,.63,.11));
    col=mix(col,vec3(lum),.13+.12*farSide);
    col=col*vec3(.97,.92,.895)-vec3(.012,.01,.011);
    col+=vec3(.005,.025,.062)*farSide;
   }
   if(press.y>1.5&&press.y<3.5)col=mix(col,col*vec3(1.08,.84,.83)+vec3(.015,.004,.025),.5);
  }
  gl_FragColor=vec4(col*(1.-style.w*.45),opacity);
 }`);
 const attr=['point','normal','finish','paint','joint'].map(s=>gl.getAttribLocation(shader,s));
 const loc={};for(const s of ['X','Y','depth','dye','clip','style','wind','capPaint','mittPaint','press','pivot','vault'])loc[s]=gl.getUniformLocation(shader,s);
 loc.bones=gl.getUniformLocation(shader,'bones[0]');
 function prepare(name,dye){
  if((name==='Foil'||name==='Curl')&&!catalog.has(name))read('Jubilee',assetBytes('Jubilee.bin'),catalog);
  const kit=dye?.style?dye:null;
  const entry=kit?dressed(kit,name==='Mitt',/^(Hero[23]|Jade1)$/.test(name)):catalog.get(name);
  if(!entry)throw Error('Missing sculpture: '+name);
  if(!entry.batches)build(entry,name);
  return entry
 }
 function draw(call,W,order,focus=0,time=0,animate=true,omit=0){
  const {name,t,x,y,w,h,dye,clip,opacity=1,style=0,track}=call;
  const kit=dye?.style?dye:null,entry=prepare(name,dye);
  const scale=track?track.s:1,tx=track?track.x:0,ty=track?track.y:0;
  const [u,v,sw,sh]=entry.frame,sx=w/sw,sy=h/sh;
  const jump=animate&&call.breathe&&track?.jump;
  const [a,b,c,d,e,f]=t,dx=x-u*sx,dy=y-v*sy-(jump?jump.rise*h:0);
  gl.useProgram(shader);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform4f(loc.X,a*sx*scale,c*sy*scale,(a*dx+c*dy+e)*scale+tx,2/W);
  gl.uniform4f(loc.Y,b*sx*scale,d*sy*scale,(b*dx+d*dy+f)*scale+ty,2/720);
  // Give each separate camera its own depth interval; no per-icon clears.
  // Leave room for the boots and cap to swing through the depth axis.
  const land=animate&&track?.land||0;
  if(jump){
   gl.uniform4f(loc.pivot,u+sw*.5,v+sh*.5,sh,a<0?-1:1);
   gl.uniform4f(loc.vault,Math.cos(jump.turn),Math.sin(jump.turn),jump.tuck,jump.press)
  }else gl.uniform4f(loc.pivot,land,0,1,0);
  const skin=entry.pose&&call.breathe&&entry.pose(time,(track?.yaw||0)*(a<0?-1:1),animate&&track?.idle||0,land,land*(track?.lift||0));
  const z0=order?.01-order*.012:.99,far=jump?-sh:entry.far,range=(order?.0119:.98)/(jump?2*sh:entry.depth);
  if(skin)gl.uniformMatrix4fv(loc.bones,false,skin);
  gl.uniform4f(loc.depth,z0,far,range,skin?1:0);
  if(kit){
   const s=kit.style;
   gl.uniform4f(loc.dye,s[1]||0,s[2]||0,s[3]||0,kit.look?(kit.role?-1:1):0);
   gl.uniform4f(loc.capPaint,...(kit.cap||[0,0,0]),Math.max(0,kit.look-2));
   gl.uniform4f(loc.mittPaint,...(kit.glove||[0,0,0]),kit.hand);
  }else if(dye)gl.uniform4f(loc.dye,...dye);else gl.uniform4f(loc.dye,0,0,0,0);
  if(clip)gl.uniform4f(loc.clip,clip[0]*scale+tx,clip[1]*scale+ty,clip[2]*scale,clip[3]*scale);else gl.uniform4f(loc.clip,0,0,0,0);
  const set=name==='Gym'?1:name==='Inn'?2:name==='Stage'?3:name==='Dali'?4:!kit&&name==='Hero0'?5:0;
  gl.uniform4f(loc.press,a<0?-1:1,set,name.startsWith('Hero')||name.startsWith('Jade')?1:0,0);
  gl.uniform4f(loc.style,clip?clip[4]*scale:0,opacity*(track?track.a:1),style,focus);
  const breathe=call.breathe&&animate&&!land;
  gl.uniform4f(loc.wind,call.right?time+.87:time,animate?1:0,breathe?v+sh-34:0,breathe?.011*Math.sin(time*2.6+(call.right?2:0)):0);
  for(const slot of attr)gl.enableVertexAttribArray(slot);
  for(const batch of entry.batches){
   const count=(batch.omit&omit)?batch.prefix:batch.count;
   if(!count)continue;
   gl.depthMask(!batch.alpha);
   gl.bindBuffer(gl.ARRAY_BUFFER,batch.vb);
   gl.vertexAttribPointer(attr[0],3,gl.FLOAT,false,28,0);
   gl.vertexAttribPointer(attr[1],3,gl.BYTE,true,28,12);
   gl.vertexAttribPointer(attr[2],1,gl.UNSIGNED_BYTE,false,28,15);
   gl.vertexAttribPointer(attr[3],4,gl.UNSIGNED_BYTE,true,28,16);
   gl.vertexAttribPointer(attr[4],4,gl.SHORT,false,28,20);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,batch.ib);
   gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0)
   if(entry.pose){
    gl.uniform4f(loc.depth,z0,far,range,skin?-1:-.25);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
    gl.uniform4f(loc.depth,z0,far,range,skin?1:0)
   }
  }
  gl.depthMask(true);
  for(const slot of attr)gl.disableVertexAttribArray(slot)
 }
 return {pantry,portrait,fitting,prepare,warmSet,draw}
};
module.exports.finery=finery;
module.exports.turntable=turntable;
