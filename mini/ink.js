'use strict';

// A3: relief lighting + ink. Coordinates are local to the sculpt; strokes
// stay on the leather when a fist travels, not on the screen like a filter.
const paper=`
 float fleck(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
 }
 // Sparse pressure strokes. A tiny related cluster, then a broad rest.
 // Never cover the highlights with a uniform halftone or hatch the sky.
 float cuts(vec2 pt){
  vec2 p=vec2(pt.x*.72-pt.y*.694,pt.y*.72+pt.x*.694)*vec2(.035,.038);
  vec2 cell=floor(p),f=fract(p)-.5;
  float v=fleck(cell);
  float x=f.x*2.,y=f.y*2.+x*(v-.63)*.47+.09*x*x;
  float a=abs(fract(y*3.3+v)-.5);
  return smoothstep(.56,.9,v)*(1.-smoothstep(.23,.86,abs(y)*1.74+abs(x)*.75))*
         (1.-smoothstep(.013,.23,a+.06*abs(x)));
 }
`;
const surface=paper+`
 // Work in display colours for the hand-picked pigments. Cool ambient
 // from the lake, a broad key from the upper right and reflected wood.
 // Continuous grain on the moving display figures. Nearest-cell grain
 // aliases under subpixel breathing, especially on unmultisampled canvases.
 float pulp(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(fleck(i),fleck(i+vec2(1.,0.)),f.x),
             mix(fleck(i+vec2(0.,1.)),fleck(i+1.),f.x),f.y)-.5;
 }
 vec3 printLight(vec3 pigment,vec3 n,vec2 pt,float gloss,float metal,float fiber,float figure){
  vec3 key=normalize(vec3(.86,.77,.48));
  float d=dot(n,key),high=smoothstep(-.32,.88,d);
  float v=clamp(n.z,0.,1.),rim=1.-v;
  float s=max(0.,dot(n,normalize(key+vec3(0.,0.,1.))));
  float spec=s*s;spec*=spec;float soft=spec*spec;
  spec=soft*soft;spec*=spec;
  float back=max(0.,dot(n,vec3(-.885,.44,-.12)));
  float accent=back*back;accent*=accent;
  float tooth=figure>0.?pulp(pt*.46):fleck(floor(pt*1.07))-.5;
  float dry=figure>0.?pulp(pt*.19):fleck(floor(pt*.45))-.5;
  float turn=smoothstep(-.16,.01,d+.05*dry);
  vec3 shade=mix(vec3(.471,.383,.418),vec3(1.085,.998,.913),high*.82+turn*.18);
  shade+=vec3(.12,.093,.080)*max(0.,-n.y)+vec3(.081,.111,.183)*accent;
  vec3 c=pigment*shade;
  c*=1.+(.043+.076*fiber)*tooth+.047*dry;
  c+=vec3(.18,.26,.38)*accent*(.4+rim);
  c+=vec3(1.,.53,.19)*rim*rim*max(0.,d)*.71;
  c+=vec3(1.,.77,.56)*soft*(.056+.091*gloss);
  c+=vec3(1.,.89,.71)*spec*(.042+gloss*(.29+.39*spec))*(.90+.55*tooth);
  if(metal>.05){
   float b=abs(n.y+.11*n.x+.094);
   float tube=1.-smoothstep(.08,.27,b);
   float g=1.-smoothstep(.0,.044,abs(n.y-.22*n.x-.45));
   c*=1.-metal*(.35*tube+.1*(1.-high));
   c+=vec3(1.,.71,.33)*(.29*accent+.19*g+.14*high*high)*metal;
   c+=vec3(.54,.29,.13)*rim*rim*metal;
  }
  // Cabinet already has carved hatching. Never overlay a second set of
  // razor-thin strokes on the breathing leather or stem.
  float h=figure>0.?0.:cuts(pt)*(.39+.63*fiber)*(1.-.42*high);
  c=mix(c,vec3(.077,.036,.059),h);
  // Just the grazing angles, not a flat unlit band.
  return mix(c,vec3(.064,.025,.047),.73*(1.-smoothstep(.035,.215,v)));
 }
 vec3 printLight(vec3 pigment,vec3 n,vec2 pt,float gloss,float metal,float fiber){
  return printLight(pigment,n,pt,gloss,metal,fiber,0.);
 }
`;

// A moving body needs a hull rather than a flat pen. Pick the large
// connected solids once, from the existing compact triangles. A stitch,
// rivet or freckle already carries its own dark inlay; expanding those
// would smear black across the hat as it turns. No second set of vertices.
function shell(points,triangles,size){
 const n=points.length/3,roots=new Int32Array(n).fill(-1);
 function find(i){
  let r=i;
  while(roots[r]>=0)r=roots[r];
  while(i!==r){const parent=roots[i];roots[i]=r;i=parent}
  return r
 }
 for(let i=0;i<triangles.length;i+=3){
  let a=find(triangles[i]);
  for(let k=1;k<=2;k++){
   let b=find(triangles[i+k]);
   if(a===b)continue;
   if(roots[a]>roots[b]){const tmp=a;a=b;b=tmp}
   roots[a]+=roots[b];roots[b]=a
  }
 }
 // Only the referenced vertices matter; LOD triangles may skip entire rows.
 const large=new Uint8Array(n),lo=new Float32Array(n),hi=new Float32Array(n);
 for(let d=0;d<3;d++){
  lo.fill(Infinity);hi.fill(-Infinity);
  for(let j=0;j<n;j++){
   if(roots[j]===-1)continue;
   const r=find(j),p=points[j*3+d];
   if(large[r])continue;
   if(p<lo[r])lo[r]=p;
   if(p>hi[r])hi[r]=p;
   if(hi[r]-lo[r]>=size)large[r]=1
  }
 }
 const keep=new Uint16Array(triangles.length);
 let used=0;
 for(let k=0;k<triangles.length;k+=3)if(large[find(triangles[k])]){
  keep[used++]=triangles[k];keep[used++]=triangles[k+1];keep[used++]=triangles[k+2]
 }
 return used===triangles.length?triangles:keep.subarray(0,used)
}

// Background Dali is always drawn full-bleed. Use a convex patch inside
// the copper deck, never a rectangle guessed from a single screenshot.
// Split at upload time. A draw only changes the index count, so camera
// shake, zoom or a cut can restore every hidden triangle immediately.
const patch=[[.11,.45],[.20,.54],[.20,.82]];
function covered(v,width,radius){
 const h=-v.y,limit=.94*radius;
 for(const [u,y] of patch){
  const py=(720*y-360-v.sy)/v.zoom,k=v.s+py*v.c/v.dist;
  if(k<=0)return false;
  const dz=(py*(1-h*v.s/v.dist)+h*v.c)/k;
  const scale=(1-(h*v.s+dz*v.c)/v.dist)/v.zoom;
  // Invert project() on the ring plane. Both left and right corners
  // must be on the visible side of the eye, well inside the rim.
  const x=Math.abs(v.x-v.sx*scale)+u*width*scale,z=v.z+dz;
  if(!(scale>0&&x*x+z*z<limit*limit))return false
 }
 return true
}
function horizon(vertices,ids,alpha,stroke,frame,pool){
 const n=vertices.byteLength/28;
 const p=new Float32Array(vertices.buffer,vertices.byteOffset,n*7);
 const rig=new Int16Array(vertices.buffer,vertices.byteOffset,n*14);
 const [x,y,w,h]=frame;
 if(!pool.out||pool.out.length<n)pool.out=new Uint8Array(n);
 if(!pool.tail||pool.tail.length<ids.length)pool.tail=new Uint16Array(ids.length);
 const {out,tail}=pool;
 for(let i=0;i<n;i++){
  const motion=rig[14*i+12],u=(p[7*i]-x)/w-.5,v=(p[7*i+1]-y)/h;
  // Cherry tips have a maximum 6.5-unit deflection. Never crop the
  // travelling petals, swinging lamps, boats or rolling waves this way.
  const pad=motion===4?.012:.003;
  let flags=motion&&motion!==4?0:
   (u<-.5-pad?1:u>.5+pad?2:0)|(v<-pad?4:v>1+pad?8:0);
  // Each batch has only one optional suffix. Preserve alpha order.
  if(stroke?motion===4:!motion&&!alpha&&v>=patch[0][1]&&v<=patch[2][1]&&
    Math.abs(u)<=patch[1][0]-Math.max(0,patch[1][1]-v))flags|=16;
  out[i]=flags
 }
 let prefix=0,last=0;
 for(let j=0;j<ids.length;j+=3){
  const a=ids[j],b=ids[j+1],c=ids[j+2],f=out[a]&out[b]&out[c];
  if(f&15)continue;
  if(f&16){tail[last++]=a;tail[last++]=b;tail[last++]=c}
  else{ids[prefix++]=a;ids[prefix++]=b;ids[prefix++]=c}
 }
 ids.set(tail.subarray(0,last),prefix);
 return {count:prefix+last,prefix,omit:stroke?2:1}
}

// Orthographic silhouettes: a static projection means we can find the
// front-facing boundary ONCE. The strips ride the same wind rig as each
// source vertex. No second copy of the scene or screen-sized pass.
// Index the edges in a linked list per vertex; remove internal pairs.
function pen(buffer,gl,scene,medal,pool={},frame){
 // Upload is synchronous; all studio cameras reuse the same staging area.
 let {heads=new Int32Array(0),links,tip,dx,dy,where,bytes,pos,ix}=pool;
 let n=0,count=0;
 const batches=[];
 function flush(){
  if(!count)return;
  const v=bytes.subarray(0,n*28),ids=ix.subarray(0,count);
  const span=frame?horizon(v,ids,false,true,frame,pool):{count};
  if(span.count)batches.push({...span,vb:buffer(v),ib:buffer(ix.subarray(0,span.count),gl.ELEMENT_ARRAY_BUFFER),alpha:false});
  n=count=0
 }
 function edge(a,b){
  let i=heads[b];
  while(i>=0){
   if(tip[i]===a){tip[i]=-1;return}
   i=links[i]
  }
  tip[cursor]=b;links[cursor]=heads[a];heads[a]=cursor++
 }
 let cursor=0;
 function trace(part,src,idx,base,start){
  const {mesh,finish,motion}=part,sz=mesh.vertices;
  if(finish>=128||motion===2||motion===12||finish===9||finish===10||
    (!finish&&!(scene&&(motion===4||motion===5||motion===17)))||sz<6)return;
  // A rail, a fist and a leaf cannot all take the same pen. Don't
  // outline individual grains, distant trees, hills or the deck plane.
  const a=base*7,end=(base+sz)*7;
  let l=1e6,r=-l,t=l,b=r,z=r;
  for(let j=a;j<end;j+=7){
   l=Math.min(l,src[j]);r=Math.max(r,src[j]);
   t=Math.min(t,src[j+1]);b=Math.max(b,src[j+1]);z=Math.max(z,src[j+2])
  }
  const large=Math.max(r-l,b-t),small=Math.min(r-l,b-t);
  if(small<(scene?4.8:2.9)||large<(scene?15:6)||
     scene&&(z<-175&&motion!==17||large>630||!finish&&(sz>125||large<20&&motion!==17)))return;
  if(sz>heads.length||mesh.count>links.length){
   const capacity=Math.max(512,heads.length,sz);
   heads=new Int32Array(capacity);dx=new Float32Array(capacity);
   dy=new Float32Array(capacity);where=new Int32Array(capacity);
   links=new Int32Array(Math.max(mesh.count,capacity*7));tip=new Int32Array(links.length)
  }
  // Reflections and manually wound open surfaces are both legal.
  // Choose the more complete projected side of this individual solid.
  const stop=start+mesh.count;
  let area=0;
  for(let i=start;i<stop;i+=3){
   const u=idx[i]*7,v=idx[i+1]*7,w=idx[i+2]*7;
   area+=(src[v]-src[u])*(src[w+1]-src[u+1])-(src[w]-src[u])*(src[v+1]-src[u+1])
  }
  const sign=area<0?-1:1;
  heads.fill(-1,0,sz);cursor=0;
  for(let i=start;i<stop;i+=3){
   const u=idx[i]*7,v=idx[i+1]*7,w=idx[i+2]*7;
   const cross=(src[v]-src[u])*(src[w+1]-src[u+1])-(src[w]-src[u])*(src[v+1]-src[u+1]);
   if(cross*sign<.00001)continue;
   const A=idx[i]-base,B=idx[i+1]-base,D=idx[i+2]-base;
   edge(A,B);edge(B,D);edge(D,A)
  }
  dx.fill(0,0,sz);dy.fill(0,0,sz);where.fill(-1,0,sz);
  let edges=0;
  for(let i=0;i<sz;i++)for(let k=heads[i];k>=0;k=links[k]){
   const j=tip[k];if(j<0)continue;
   const u=a+i*7,v=a+j*7,x=src[v+1]-src[u+1],y=src[u]-src[v];
   const inv=sign/Math.max(.01,Math.sqrt(x*x+y*y));
   dx[i]+=x*inv;dy[i]+=y*inv;dx[j]+=x*inv;dy[j]+=y*inv;
   where[i]=where[j]=-2;edges++
  }
  if(!edges||edges>7800||sz>16000)return;
  const limit=2*Math.min(sz,edges*2);
  if(bytes&&(n+limit>bytes.length/28||count+edges*6>ix.length))flush();
  if(!bytes||limit>bytes.length/28||edges*6>ix.length){
   const size=Math.max(8192,limit,edges,bytes?bytes.length/28:0);
   bytes=new Uint8Array(28*size);pos=new Float32Array(bytes.buffer);
   ix=new Uint16Array(6*size)
  }
  let w=scene?Math.min(2.26,.73+large*.013):medal?Math.min(3.05,.96+large*.022):Math.min(4.2,1.4+large*.016);
  if(scene&&motion===4)w=Math.min(w,1.42);
  if(scene&&z<30)w*=.6;
  if(finish>=14)w*=.52;
  if(finish===12)w=1.42;
  // The cut marks and marbling on a small food model are on almost
  // coplanar surfaces. Set the nib behind them, not on top of the paint.
  if(mesh.signed)w=2.04;
  const setback=mesh.signed?2.57:mesh.xyz?.77:.37;
  const packed=new Uint8Array(src.buffer,src.byteOffset,src.byteLength);
  for(let i=0;i<sz;i++)if(where[i]===-2){
   const j=a+i*7;
   const scale=w/Math.max(.01,Math.sqrt(dx[i]*dx[i]+dy[i]*dy[i]));
   where[i]=n;
   for(let side=0;side<2;side++){
    const off=scale*(side?.95:-.19),q=n*28;
    pos[n*7]=src[j]+dx[i]*off;pos[n*7+1]=src[j+1]+dy[i]*off;
    pos[n*7+2]=src[j+2]-setback;
    bytes[q+15]=19;
    bytes[q+16]=scene?34:23;bytes[q+17]=scene?19:10;bytes[q+18]=scene?27:17;bytes[q+19]=255;
    for(let h=20;h<28;h++)bytes[q+h]=packed[j*4+h];
    n++
   }
  }
  for(let i=0;i<sz;i++)for(let k=heads[i];k>=0;k=links[k]){
   if(tip[k]<0)continue;
   const u=where[i],v=where[tip[k]];
   ix[count++]=u;ix[count++]=v;ix[count++]=v+1;
   ix[count++]=v+1;ix[count++]=u+1;ix[count++]=u
  }
 }
 return {trace,finish(){
  flush();Object.assign(pool,{heads,links,tip,dx,dy,where,bytes,pos,ix});return batches
 }}
}

// The same gilded negative edge appears on the menu, the HUD and the
// fight cards. Drawn into the existing indexed vector batch.
function press({box,line,text,grad}){
 const ink='#160d15',cream='#ffe7bb';
 function frame(x,y,w,h,r,fill,edge='#ffc358',drop=5){
  const light=h<46?1.45:2.17,depth=Math.min(5,h*.06);
  box(x-1,y+drop+2,w+2,h,r,'#090812a8','#0909126e',3);
  box(x,y+drop,w,h,r,'#21131b','#10090f',3.6);
  box(x,y,w,h,r,fill,ink,5);
  box(x+.8,y+.8,w-1.6,h-1.6,r-1,'#00000000',grad(y,h,'#fff0c0',edge,'#88522f'),light);
  box(x+depth,y+depth,w-depth*2,h-depth*2,Math.max(1,r-depth),'#00000000','#090a1590',1.6);
  if(w>r*2+26&&h>40)
   line([[x+r,y+3.8],[x+r+(w-2*r)*.55,y+3.8]],'#fff1cc40',1.5)
 }
 function type(x,y,s,size,fill=cream,edge=ink){
  const h=size*.48;
  text(x-1,y+.082*size,s,size,ink,ink,size*.154);
  text(x,y,s,size,fill===cream?grad(y-h,2*h,'#fff6d4','#ffe0af','#efbb84'):fill,edge,size*.114);
  // The raised, sunlit chamfer reads even at phone size.
  if(size>=38)text(x+.25,y-.7,s,size,fill===cream?grad(y-h,2*h,'#fff4d3','#ffdfab','#efb779'):fill,
   grad(y-h,2*h,'#fff9db','#d99b60','#834321'),size*.025)
 }
 return {frame,type}
}

function nick(c,x,y,dx,dy,w,color){
 const t=w/Math.max(.01,Math.sqrt(dx*dx+dy*dy)),u=t*dy,v=-t*dx;
 c.beginPath();c.moveTo(x,y);c.lineTo(x+dx*.31-u,y+dy*.31-v);
 c.lineTo(x+dx,y+dy);c.lineTo(x+dx*.56+u*.64,y+dy*.56+v*.64);
 c.closePath();c.fillStyle=color;c.fill()
}

module.exports={paper,surface,pen,shell,press,nick,covered,horizon};
