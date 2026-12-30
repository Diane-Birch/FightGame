'use strict';

// A die is a set of triangulated contours, not a pre-rendered word. Compose
// a phrase once, then move the plate and each character in one draw call.
const {min,max,round}=Math;
const sat=t=>min(1,max(0,t));
function dies(raw){
 const v=new DataView(raw),catalog=new Map();
 if(v.getUint32(0)!==0x53504c31)throw Error('Strike format');
 let i=4;
 const word=()=>v.getUint16((i+=2)-2,true);
 while(i<raw.byteLength){
  const code=word(),n=v.getUint8(i++),layers=[];
  for(let j=0;j<n;j++){
   const ink=v.getUint8(i++),size=word(),count=word();
   const xy=new Float32Array(size*2),idx=new Uint16Array(count);
   for(let k=0;k<xy.length;k++)xy[k]=v.getInt16((i+=2)-2,true)/24;
   for(let k=0;k<count;k++)idx[k]=size<=256?v.getUint8(i++):word();
   layers.push({ink,xy,idx})
  }
  catalog.set(code,layers)
 }
 return catalog
}

// Sides, three letter planes, bevels, then the rim, plate and lightning.
// Paper white is used just for the secondary syllables inside a callout.
const colors=[
 [0x650716,0xd7320d,0xfff8c2,0xffcc20,0xff8015,0xffec61,0xd24b08,
  0x590817,0xfb3c17,0xf02716,0xa30610,0xff6020,0x750812,0xff3310,0xffcd21],
 [0x051c51,0x0d63cd,0xf7ffff,0x59f7ff,0x00bce9,0xb1ffff,0x1464ad,
  0x040e35,0x198aff,0x115be2,0x071f88,0x26d9ff,0x060f49,0x1773ff,0x08f7ff],
 [0x064144,0x57f775,0xffffe4,0xb0ff56,0x2bdda0,0xeaff96,0x10845c,
  0x022630,0x16c39c,0x068a5d,0x00453c,0x78ed51,0x02372e,0x0bc67e,0xeaff50],
 [0x402237,0xeeaf63,0xffffff,0xffefcf,0xe4b690,0xfffbe6,0xb06546,
  0x301226,0xa45060,0x824052,0x3d1a2e,0xef9757,0x31202e,0xd3644c,0xffe3ad],
 [0x181934,0x6ea4be,0xffffff,0xf4fcff,0x94abc4,0xe8fbff,0x516a81,
  0x081229,0x476b9c,0x36558c,0x11223f,0x63a8d0,0x09132e,0x388eba,0xc0f8ff]
];
function mix(a,b,t){
 const u=1-t;
 return round((a>>16)*u+(b>>16)*t)<<16|round((a>>8&255)*u+(b>>8&255)*t)<<8|round((a&255)*u+(b&255)*t)
}
function paint(tag,p,t){
 switch(tag){
  case -3:return p[0];
  case -2:return p[1];
  case 2:return p[6];
  case 3:return t<.48?mix(p[2],p[3],t/.48):mix(p[3],p[4],(t-.48)/.52);
  case 4:return mix(p[3],p[6],.52+.4*t);
  case 5:return mix(0xffffff,p[5],t);
  case 9:return p[7];
  case 10:return p[8];
  case 11:return mix(p[9],p[10],t);
  case 12:return p[11];
  case 13:return p[12];
  case 14:return 0xffc620;
  case 15:return p[13];
  case 16:return p[14];
  case 17:return 0xfffee2;
  default:return 0x100916
 }
}

// The first four dies are the silhouettes; 5..7 are the giant K, O and
// knuckle stops, 8 is the split impact flare. Others are keyed by character.
function compose(catalog,label,kind,tone){
 const chunks=[];
 let vertices=0,count=0;
 let l=Infinity,r=-Infinity,top=Infinity,bottom=-Infinity;
 const pieces=(code,palette,phase,move,weight=1)=>{
  const layers=catalog.get(code);
  if(!layers)throw Error('Missing comic glyph: '+String.fromCharCode(code));
  for(const part of layers){
   const put=(tag,dy=0,dx=0)=>{
    chunks.push({part,move,tag,phase,palette,dx:dx*weight,dy:dy*weight});
    vertices+=part.xy.length/2;count+=part.idx.length
   };
   if(part.ink===8)put(8,7,-2);
   if(part.ink===1){
    put(1,9,-1.6);put(-3,5.4,-1);put(-2,2.27,-.6)
   }
   put(part.ink)
  }
 };
 const plate=(id,h,sx=1)=>pieces(id,tone,-1,(x,y)=>[x*sx,y,sat(y/h)]);
 const n=label.length;
 const letter=(i,x,y,w,h,p=tone,slope=.122,slant=.28)=>{
  pieces(label.charCodeAt(i),p,(i+.5)/n,(u,v)=>[
   x+(u-50)*w*.01-(v-50)*slant*h*.01,
   y+(v-50)*h*.01-(u-50)*w*.01*slope,sat((v-7)*.0113)])
 };
 const flow=(x,y,w,height,weights,inks=[])=>{
  const total=weights.reduce((a,b)=>a+b,0);
  let at=0;
  for(let i=0;i<n;i++){
   const share=weights[i]/total;
   const u=at+share*.5,bang=label[i]==='！';
   const h=height*(bang?.98:.44+.56*weights[i]);
   letter(i,x+w*u,y-.108*(u-.5)*w,share*w*(bang?1.96:.96),h,inks[i]??tone);
   at+=share
  }
 };
 if(kind==='ko'){
  plate(4,244);
  for(const [code,x,y,k] of [[5,-7,0,0],[6,7,0,2],[7,441,176,1],[7,726,165,3]]){
   pieces(code,tone,.14+.22*k,(a,b)=>[a+x,b+y,code===7?sat(.5+b/38):sat((b-35)/161)],code===7?1:1.55)
  }
 }else if(kind==='art'){
  plate(1,206);
  if(n===5){
   [[109,111,92,91],[200,103,79,83],[281,94,81,81],[362,85,75,79],[476,82,132,131]]
    .forEach((q,i)=>letter(i,...q))
  }else flow(56,97,495,100,[1,.86,.92,1.36])
 }else if(kind==='guard'){
  plate(2,230);
  if(n===5){
   const lead=tone===1?4:3;
   [[67,132,61,78],[132,125,62,76],[211,121,89,125],[307,104,97,128],[391,94,78,113]]
    .forEach((q,i)=>letter(i,...q,i<2?lead:tone,.142,.29))
  }else if(n===4)flow(44,108,354,101,[.84,.83,1.16,1.13]);
  else if(n===3)flow(51,109,350,118,[1.02,1.11,.5]);
  else flow(68,107,303,135,[.96,1.16])
 }else if(kind==='meal'){
  plate(3,180);
  if(n===6){
   [[90,103,83,79],[169,95,73,75],[237,88,58,62],[300,84,60,62],[384,76,107,106],[463,66,75,90]]
    .forEach((q,i)=>letter(i,...q,i===2||i===3?3:tone))
  }else{
   const weights=Array(n).fill(.88),ink=[];
   if(label.endsWith('出锅啦！')){
    weights.splice(-4,4,.74,.74,1.39,.56);ink[n-4]=ink[n-3]=3
   }else{
    weights.splice(-1,1,.52);
    if(label.includes('，'))weights[label.indexOf('，')]=.36
   }
   flow(46,84,442,72,weights,ink)
  }
 }else if(kind==='headline'){
  const two=n===2,sx=two?.534:.72;
  plate(4,244,sx);
  if(two){
   letter(0,150,124,155,159,tone,.124,.24);
   letter(1,307,113,166,181,tone,.124,.24)
  }else flow(106,120,434,143,label.endsWith('！')?[1,1.19,.52]:[.91,1,1.08])
 }else if(kind==='amount'){
  // A very short read at phone size: small qualifier, low lightning dash
  // and staggered, hand-cut digits. Keep the burst behind ALL the counters.
  const prefix=label.indexOf('−'),width=prefix*73+46+(n-prefix-1)*76;
  pieces(8,tone,-1,(x,y)=>[width*(.5+(x-50)*.009),y*1.12-2-(x-50)*.16,sat(y/100)]);
  let at=0;
  for(let i=0;i<n;i++){
   const pre=i<prefix,minus=i===prefix,w=pre?73:minus?46:76,x=at+w*.5;
   const last=i===n-1;
   letter(i,x,52-(x-width*.5)*.111-(last?2:0),w*(pre?1:.92),
    pre?72:minus?88:last?116:103,pre?3:tone,last?.113:.063,pre?.25:last?.31:.26);
   at+=w
  }
 }else if(kind==='combo'){
  plate(4,244,.49);
  const wide=n===4;
  for(let i=0;i<n-2;i++)letter(i,(wide?83:123)+i*80,112,wide?87:117,167);
  letter(n-2,wide?246:228,126,91,93,3);letter(n-1,wide?330:320,113,87,101,3)
 }else{
  const weights=Array(n).fill(.96);weights[0]=1.05;weights[n-1]=1.14;
  if(label.endsWith('！')){weights[n-2]=1.23;weights[n-1]=.48}
  plate(3,180);
  flow(56,87,411,n>=5?79:93,weights)
 }
 if(vertices>=65536)throw Error('Comic batch limit');
 const vb=new ArrayBuffer(vertices*16),pos=new Float32Array(vb),rgba=new Uint8Array(vb),idx=new Uint16Array(count);
 let base=0,io=0;
 for(const {part,move,tag,phase,palette,dx,dy} of chunks){
  const {xy}=part;
  for(let j=0;j<part.idx.length;j++)idx[io++]=base+part.idx[j];
  for(let i=0;i<xy.length;i+=2){
   const [x,y,t]=move(xy[i]+dx,xy[i+1]+dy);
   const color=paint(tag,colors[palette],t),k=base++*4,b=k*4+8;
   l=min(l,x);r=max(r,x);top=min(top,y);bottom=max(bottom,y);
   pos[k]=x;pos[k+1]=y;pos[k+3]=phase;
   rgba[b]=color>>16;rgba[b+1]=color>>8;rgba[b+2]=color;
   rgba[b+3]=tag>=3&&tag<=5?255:tag===11?100:tag>=14?172:0
  }
 }
 const x=(r+l)*.5,y=(top+bottom)*.5;
 for(let i=0;i<pos.length;i+=4){pos[i]-=x;pos[i+1]-=y}
 return {data:rgba,idx,count,w:r-l,h:bottom-top}
}

// Motion ages are derived from the event (or the result clock), never from
// the number of rendered frames. A short hint can still complete its exit.
function motion(age,life,reduced,kind,dismiss=Infinity){
 const duration=min(life*.32,kind==='amount'?.105:kind==='headline'||kind==='ko'?.264:.193);
 const leave=min(life*.29,kind==='amount'?.133:.189);
 // On interruption, ease out from the current pose. Shortening the whole
 // clip instead would jump both its entrance and its exit on that frame.
 const out=sat(max((age-life+leave)/leave,(age-dismiss)/.096));
 return [sat(age/duration),out*out*(3-2*out),reduced?0:1,sat((age-.052)/.49)]
}
module.exports=function comic(gl,program,buffer,assetBytes){
 const cache=new Map();
 let catalog;
 const shader=program(`
 attribute vec2 p;
 attribute vec4 ink;
 attribute float phase;
 uniform vec4 pin,timing,view;
 varying vec2 paperPoint;
 varying vec4 paint;
 varying float alpha;
 void main(){
  float plate=1.-step(-.5,phase);
  float delay=plate>0.?0.:(.075+.195*phase)*timing.z;
  float u=clamp((timing.x-delay)/(1.-delay),0.,1.);
  float hit=smoothstep(.0,.74,u);
  float pull=(1.-hit)*(1.-hit);
  float spring=sin(3.14159*smoothstep(.39,1.,u));
  float leave=timing.y,anim=timing.z;
  float side=view.z;
  float power=anim*view.w;
  vec2 xy=p*pin.z;
  float slide=pin.w*power*side;
  xy.x+=slide*(.022*spring-.27*pull+.19*leave);
  xy.y+=pin.w*power*(.037*pull-.048*leave-.005*spring);
  float smash=(plate>.5?.043:.119)*spring;
  xy*=1.+power*vec2(smash-.17*pull+.062*leave,smash-.51*pull-.15*leave);
  float rot=power*side*(.041*pull-.027*spring-.04*leave);
  xy+=vec2(-xy.y,xy.x)*rot;
  gl_Position=vec4((pin.xy+xy)*view.xy+vec2(-1.,1.),0.,1.);
  paint=ink;
  paperPoint=p*pin.z;
  alpha=smoothstep(.002,.626,u)*(1.-leave);
 }`,`
 varying vec2 paperPoint;
 varying vec4 paint;
 varying float alpha;
 uniform vec4 timing,pin;
 ${require('./ink.js').paper}
 void main(){
  if(alpha<.002)discard;
  vec3 c=paint.rgb;
  if(paint.a>.05){
   vec2 q=paperPoint;
   float grit=fleck(floor(q*1.1))-.5;
   float cut=cuts(q*1.66);
   float slash=cuts(q*vec2(.74,1.13)+31.);
   if(paint.a>.94){
    // Letterpress nicks, hard diagonal facets and a single travelling
    // catch-light, masked by the actual glyphs including their counters.
    float chisel=fract(.012*q.x+.023*q.y);
    float sheen=1.-smoothstep(.01,.095,abs((q.x+.36*q.y)/pin.w+.83-1.72*timing.w));
    c+=vec3(.07*grit+.096*step(.86,chisel)+.19*slash+.34*sheen*timing.z);
    c-=vec3(.27,.34,.30)*cut;
   }else if(paint.a<.54){
    float dotScreen=1.-smoothstep(.14,.29,length(fract((q+vec2(q.y*.53,0.))*.223)-.5));
    c*=1.-(.15*dotScreen+.43*cut+.33*slash);
    c+=vec3(.074,.057,.039)*grit;
   }else c+=vec3(.097*grit-.22*cut);
  }
  gl_FragColor=vec4(c,alpha);
 }`);
 const attrs=['p','ink','phase'].map(name=>gl.getAttribLocation(shader,name));
 const locate=name=>gl.getUniformLocation(shader,name);
 const pin=locate('pin'),view=locate('view'),timing=locate('timing');
 // Keep dynamic damage totals and combo counters from growing GPU memory
 // without bound during a long session.
 function batch(label,kind,tone){
  const key=kind+tone+label;
  if(cache.has(key)){
   const hit=cache.get(key);cache.delete(key);cache.set(key,hit);return hit
  }
  if(!catalog)catalog=dies(assetBytes('Strike.bin'));
  const {data,idx,count,w,h}=compose(catalog,label,kind,tone);
  const item={vb:buffer(data),ib:buffer(idx,gl.ELEMENT_ARRAY_BUFFER),count,w,h};
  if(cache.size>=40){
   const old=cache.keys().next().value,slot=cache.get(old);
   gl.deleteBuffer(slot.vb);gl.deleteBuffer(slot.ib);cache.delete(old)
  }
  cache.set(key,item);return item
 }
 function show(ctx,W,reduced,label,kind,tone,x,y,width,elapsed,life=1e6,side=1,dismiss=Infinity){
  ctx.insert({label,draw(){
   const age=typeof elapsed==='function'?elapsed():elapsed;
   if(age<=0||age>=life||age>=dismiss+.096)return;
   const art=batch(label,kind,tone);
   gl.useProgram(shader);gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.bindBuffer(gl.ARRAY_BUFFER,art.vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,art.ib);
   for(const slot of attrs)gl.enableVertexAttribArray(slot);
   gl.vertexAttribPointer(attrs[0],2,gl.FLOAT,false,16,0);
   gl.vertexAttribPointer(attrs[1],4,gl.UNSIGNED_BYTE,true,16,8);
   gl.vertexAttribPointer(attrs[2],1,gl.FLOAT,false,16,12);
   gl.uniform4f(pin,x,y,width/art.w,width);
   gl.uniform4f(view,2/W,-1/360,side,kind==='amount'?.82:kind==='headline'?.69:1);
   gl.uniform4f(timing,...motion(age,life,reduced,kind,dismiss));
   gl.drawElements(gl.TRIANGLES,art.count,gl.UNSIGNED_SHORT,0);
   for(const slot of attrs)gl.disableVertexAttribArray(slot)
  }})
 }
 return show
};
module.exports.dies=dies;
module.exports.compose=compose;
module.exports.motion=motion;
