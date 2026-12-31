'use strict';
// The interface is a retained triangle list, not an image of a canvas.
// Rounded plates, controls, trails, sparks and the OFL letter outlines share
// one streaming buffer per layer. Models interrupt the list in painter order.
module.exports=function vector(gl,program,raw,makeCanvas){
 const {min,max,cos,sin,PI,hypot}=Math,T=PI*2;
 const identity=[1,0,0,1,0,0];
 const font=new Map(),inks=new Map(),dv=new DataView(raw);
 if(dv.getUint32(0)!==0x47454f31)throw Error('Type format');
 let offset=4;
 const u16=()=>dv.getUint16((offset+=2)-2,true);
 while(offset<raw.byteLength){
  const id=u16(),advance=u16(),n=u16(),rings=u16(),m=u16();
  const xy=new Int16Array(n*2),border=[],ix=new Uint16Array(m);
  for(let i=0;i<n*2;i++)xy[i]=u16();
  for(let j=0,i=0;j<rings;j++){
   const end=u16(),start=border.length/4;
   for(let v=i;v<end;v++){
    const a=(v===i?end-1:v-1)*2,b=v*2,c=(v+1===end?i:v+1)*2;
    let x=xy[b]-xy[a],y=xy[b+1]-xy[a+1],u=xy[c]-xy[b],w=xy[c+1]-xy[b+1];
    const r=hypot(x,y)||1,s=hypot(u,w)||1;
    x/=r;y/=r;u/=s;w/=s;
    // Round convex joins, intersect adjacent offsets at inside corners.
    const turn=Math.atan2(x*w-y*u,x*u+y*w);
    if(turn>.2){
     const steps=Math.ceil(turn/.64);
     for(let j=0;j<=steps;j++){
      const a=turn*j/steps;
      border.push(v,cos(a)*y+sin(a)*x,sin(a)*y-cos(a)*x,0)
     }
    }else{
     const k=1/max(.46,1+x*u+y*w);
     border.push(v,(y+w)*k,-(x+u)*k,0)
    }
   }
   border[border.length-1]=start-border.length/4+1;i=end
  }
  for(let i=0;i<m;i++)ix[i]=n<=256?dv.getUint8(offset++):u16();
  font.set(id,{advance,xy,border:new Float32Array(border),ix,n})
 }
 // Names can contain Han characters outside the prebuilt UI font. Cache
 // compact horizontal spans once per missing glyph, without a GL texture.
 const extraFont=new Map();
 let pen;
 function lookup(id){
  if(font.has(id))return font.get(id);
  if(id<0x4e00||id>0x9fff||!makeCanvas)return font.get(63);
  if(extraFont.has(id))return extraFont.get(id);
  let result=font.get(63);
  try{
   if(!pen){
    const canvas=makeCanvas();canvas.width=canvas.height=64;
    pen=canvas.getContext('2d');pen.font='bold 58px sans-serif';
    pen.textAlign='center';pen.textBaseline='middle'
   }
   pen.clearRect(0,0,64,64);pen.fillText(String.fromCharCode(id),32,32);
   const pixels=pen.getImageData(0,0,64,64).data,runs=[];
   for(let y=0;y<64;y++){
    let start=-1;
    for(let x=0;x<=64;x++){
     if(x<64&&pixels[4*(64*y+x)+3]>=96){if(start<0)start=x}
     else if(start>=0){runs.push(start,x,y);start=-1}
    }
   }
   if(runs.length)result={advance:1000,runs:new Uint8Array(runs)}
  }catch{}
  if(extraFont.size>=64)extraFont.delete(extraFont.keys().next().value);
  extraFont.set(id,result);return result
 }
 function color(s){
  if(typeof s!=='string')return s;
  const old=inks.get(s);if(old!==undefined)return old;
  let r,g,b,a=255;
  if(s[0]==='#'){
   const v=s.length===4?s.slice(1).replace(/./g,'$&$&'):s.slice(1);
   r=parseInt(v.slice(0,2),16);g=parseInt(v.slice(2,4),16);b=parseInt(v.slice(4,6),16);
   if(v.length===8)a=parseInt(v.slice(6),16);
   const c=r|g<<8|b<<16|a<<24;inks.set(s,c);return c
  }
  const q=s.slice(s.indexOf('(')+1,-1).split(',');
  return +q[0]|+q[1]<<8|+q[2]<<16|(q.length===4?min(255,max(0,+q[3]*255)):255)<<24
 }
 function blend(a,b,u){
  let v=0;
  for(let i=0;i<32;i+=8){
   const x=(a>>>i)&255,y=(b>>>i)&255;
   v|=(x+(y-x)*u+.5)<<i
  }
  return v
 }
 function gradient(x,y,u,v,radial=false,r0=0){
  const d=u*u+v*v||1,stops=[];
  function weight(a,b){return ((a-x)*u+(b-y)*v)/d}
  function at(t){
   for(let i=1;i<stops.length;i++){
    const a=stops[i-1],b=stops[i];
    if(t<=b[0])return t<=a[0]?a[1]:blend(a[1],b[1],(t-a[0])/(b[0]-a[0]))
   }
   return stops[stops.length-1][1]
  }
  return {addColorStop(t,c){stops.push([t,color(c)])},stops,at,weight,radial,x,y,r0,r1:u}
 }
 let p,xy,rgba,view,opacity,studio,W,time,animate,order,epoch=0;
 function reset(art){
  studio=art;epoch++;
  // Stipple only solid enamel and type. Glass, fades and additive effects
  // retain the alpha of the original control. No extra layers or samplers.
  p=program(`attribute vec2 pos;attribute vec4 ink;uniform vec4 view;
   varying vec4 col;varying vec2 sheet;
   void main(){gl_Position=vec4(pos*view.xy+view.zw,0.,1.);col=ink;sheet=pos;}`,
   `varying vec4 col;varying vec2 sheet;uniform float opacity;
    ${require('./ink.js').paper}
    void main(){
     vec3 c=col.rgb;
     if(col.a>.995&&max(c.r,max(c.g,c.b))>.133){
      float dotInk=fleck(floor(sheet*1.23))-.5;
      float fibre=fleck(floor(sheet*.39))-.5;
      float tooth=cuts(sheet*1.44);
      float value=max(c.r,c.g);
      c+=vec3(.037*dotInk+.032*fibre);
      c-=tooth*(.14+.15*value)*vec3(1.,.82,.64);
     }
     gl_FragColor=vec4(c,col.a*opacity);
    }`);
  xy=gl.getAttribLocation(p,'pos');rgba=gl.getAttribLocation(p,'ink');view=gl.getUniformLocation(p,'view');opacity=gl.getUniformLocation(p,'opacity')
 }
 function frame(width,t,move){W=width;time=t;animate=move;order=0}
 function layer(){
  let vb,ib,version=-1,dirty=true;
  let verts=new Float32Array(3072),cols=new Uint32Array(verts.buffer),index=new Uint16Array(3072);
  let count=0,n=0,start=0,page=0,commands=[],track=null;
  let points=[],closed=false,clip=null,bounds=null,arc=null,t=identity;
  const saves=[];
  function flush(){
   if(count>start)commands.push({start,count:count-start,page,track});
   start=count
  }
  function reserve(v,i){
   if(n-page+v>65535){flush();page=n}
   if((n+v)*3>verts.length){
    const dst=new Float32Array(max((n+v)*3,verts.length*2));
    // Keep packed colours (including all-ones bit patterns) as bytes.
    cols=new Uint32Array(dst.buffer);cols.set(new Uint32Array(verts.buffer));verts=dst
   }
   if(count+i>index.length){
    const dst=new Uint16Array(max(count+i,index.length*2));dst.set(index);index=dst
   }
  }
  function vertex(x,y,col){
   if(typeof col!=='number')col=col.at(col.weight(x,y));
   if(ctx.globalAlpha!==1)col=col&16777215|((col>>>24)*ctx.globalAlpha)<<24;
   const i=n++*3;
   verts[i]=t[0]*x+t[2]*y+t[4];verts[i+1]=t[1]*x+t[3]*y+t[5];cols[i+2]=col
  }
  function triangle(i,j,k){index[count++]=i;index[count++]=j;index[count++]=k}
  function quad(a,b,c,d){triangle(a,b,c);triangle(c,d,a)}
  function fan(points,col){
   if(points.length<3||typeof col==='number'&&!(col>>>24))return;
   let x=0,y=0;
   for(const v of points){x+=v[0];y+=v[1]}
   const l=points.length;
   reserve(l+1,l*3);
   const q=n-page;
   vertex(x/l,y/l,col);
   for(let i=0;i<l;i++){
    vertex(points[i][0],points[i][1],col);triangle(q,q+i+1,q+1+(i+1)%l)
   }
  }
  // Split the polygon exactly at gradient stops, including an oblique sheen.
  function fillShape(p,style){
   const col=color(style);
   if(typeof col==='number'||col.stops.length===2){fan(p,col);return}
   let remaining=p;
   for(let i=1;i<col.stops.length-1;i++){
    if(!remaining.length)return;
    const w=col.stops[i][0],l=[],r=[];
    let prev=remaining[remaining.length-1],a=col.weight(...prev);
    for(const v of remaining){
     const b=col.weight(...v);
     if((a<w)!==(b<w)){
      const f=(w-a)/(b-a),pt=[prev[0]+(v[0]-prev[0])*f,prev[1]+(v[1]-prev[1])*f];
      l.push(pt);r.push(pt)
     }
     (b<w?l:r).push(v);a=b;prev=v
    }
    fan(l,col);remaining=r
   }
   fan(remaining,col)
  }
  function radial(g,limit=0){
   const size=max(12,min(72,Math.ceil(g.r1*.36)));
   const stops=g.stops.map(s=>[g.r0+(g.r1-g.r0)*s[0],s[1]]);
   const outer=stops[stops.length-1];
   if(limit>g.r1)stops.push([limit,outer[1]]);
   else if(!limit&&outer[1]>>>24)stops.push([W+720,outer[1]]);
   reserve(1+size*stops.length,6*size*stops.length);
   const q=n-page;
   vertex(g.x,g.y,stops[0][1]);
   for(const [r,col] of stops){
    if(r<=.0001)continue;
    const base=n-page;
    for(let i=0;i<size;i++){
     const a=i*T/size,u=base+i,v=base+(i+1)%size;
     vertex(g.x+cos(a)*r,g.y+sin(a)*r,col);
     if(base===q+1)triangle(q,u,v);else quad(u-size,u,v,v-size)
    }
   }
  }
  function pathCircle(x,y,r,from,to){
   const span=min(T,to-from),m=max(3,Math.ceil(min(88,max(13,sqrtSegments(r)))*span/T));
   closed=span>=T-.00001;
   for(let i=0;i<(closed?m:m+1);i++){
    const a=from+i*span/m;
    points.push([x+r*cos(a),y+r*sin(a)])
   }
   arc=[x,y,r];bounds=[x,y,r,r,r]
  }
  function sqrtSegments(r){return 6.2*Math.sqrt(max(.01,r))}
  function roundRect(x,y,w,h,r){
   r=max(0,min(r,w*.5,h*.5));arc=null;closed=true;
   bounds=[x+w/2,y+h/2,w/2,h/2,r];points=[];
   if(r<.01){points=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];return}
   const m=max(3,Math.ceil(sqrtSegments(r)/4));
   for(let i=0;i<4;i++){
    const u=x+(i===0||i===3?w-r:r),v=y+(i<2?h-r:r);
    for(let j=0;j<=m;j++){
     const a=(i+j/m)*PI/2;
     const X=u+r*cos(a),Y=v+r*sin(a);
     const prev=points[points.length-1];
     if(!prev||Math.abs(prev[0]-X)+Math.abs(prev[1]-Y)>.001)points.push([X,Y])
    }
   }
   if(h-2*r<.001)points.pop()
  }
  function stroke(){
   const l=points.length,c=color(ctx.strokeStyle),r=ctx.lineWidth/2;
   if(l<2||r<=0)return;
   reserve(2*l,6*l);
   const origin=n-page;
   for(let i=0;i<l;i++){
    let [x,y]=points[i],a=points[(l+i-1)%l],b=points[(i+1)%l];
    let u=x-a[0],v=y-a[1],w=b[0]-x,z=b[1]-y;
    if(i===0&&!closed){u=w;v=z}
    if(i===l-1&&!closed){w=u;z=v}
    const d=hypot(u,v)||1,e=hypot(w,z)||1;
    u/=d;v/=d;w/=e;z/=e;
    const k=r/max(.5,1+u*w+v*z),ox=(v+z)*k,oy=-(u+w)*k;
    const q=n-page;
    vertex(x+ox,y+oy,c);vertex(x-ox,y-oy,c);
    if(i)quad(q-2,q-1,q+1,q)
   }
   if(closed)quad(n-page-2,n-page-1,origin+1,origin);
   else if(r>.72){
    for(const [x,y] of [points[0],points[l-1]]){
     const p=[];for(let j=0;j<10;j++)p.push([x+r*cos(j*T/10),y+r*sin(j*T/10)]);
     fan(p,c)
    }
   }
  }

  function glyph(g,x,y,s,ink,edge,outline){
   if(g.runs){
    const unit=s*1000/64,r=g.runs;
    for(let pass=edge?1:0;pass>=0;pass--){
     const pad=pass*outline,col=pass?edge:ink;
     reserve(r.length/3*4,r.length*2);
     for(let i=0;i<r.length;i+=3){
      const l=x+r[i]*unit-pad,h=x+r[i+1]*unit+pad,t=y+(r[i+2]-32)*unit-pad,b=t+unit+2*pad,j=n-page;
      vertex(l,t,col);vertex(h,t,col);vertex(h,b,col);vertex(l,b,col);quad(j,j+1,j+2,j+3)
     }
    }
    return
   }
   const {xy:p,border,ix,n:v}=g;
   if(!v)return;
   const extra=edge?border.length/4:0;
   reserve(v+extra*2,ix.length+6*extra);
   const a=n-page;
   for(let j=0;j<v*2;j+=2)vertex(x+p[j]*s,y+p[j+1]*s,ink);
   if(edge){
    // Give the rim its own inner edge so its colour never interpolates
    // across the glyph body. Round-join triangles may share a corner.
    for(let i=0;i<border.length;i+=4){
     const u=2*border[i],cx=x+p[u]*s,cy=y+p[u+1]*s;
     const q=n-page,r=q+2*(border[i+3]||1);
     vertex(cx,cy,edge);vertex(cx+border[i+1]*outline,cy+border[i+2]*outline,edge);
     quad(q,q+1,r+1,r)
    }
   }
   for(let i=0;i<ix.length;i++)index[count++]=a+ix[i]
  }
  function measure(label,size){
   let w=0;
   for(let i=0;i<label.length;i++)w+=lookup(label.charCodeAt(i)).advance;
   return w*size/1000
  }
  function text(x,y,string,size,fill,border,weight,align){
   const ink=color(fill),edge=border?color(border):null,s=size/1000;
   const label=String(string);
   if(align!=='left')x-=measure(label,size)*(align==='right'?1:.5);
   for(let i=0;i<label.length;i++){
    const g=lookup(label.charCodeAt(i));
    glyph(g,x,y,s,ink,edge,weight*.5);
    x+=g.advance*s
   }
  }
  function transform(a,b,c,d,e,f){
   const [A,B,C,D,E,F]=t;
   t=[A*a+C*b,B*a+D*b,A*c+C*d,B*c+D*d,A*e+C*f+E,B*e+D*f+F]
  }
  function curve(x1,y1,x2,y2,x3,y3){
   const [x,y]=points[points.length-1];
   for(let i=1;i<=13;i++){
    const a=i/13,b=1-a;
    points.push([b*b*b*x+3*b*b*a*x1+3*b*a*a*x2+a*a*a*x3,b*b*b*y+3*b*b*a*y1+3*b*a*a*y2+a*a*a*y3])
   }
  }
  const ctx={
   globalAlpha:1,lineWidth:1,fillStyle:'#000000',strokeStyle:'#000000',
   clearRect(){
    n=count=start=page=0;commands.length=saves.length=0;
    t=identity;clip=track=null;dirty=true;ctx.globalAlpha=1
   },
   // Retain a single transform for a whole panel (type, frame and 3D
   // inserts). Travel and fades never rebuild its glyphs or vertex buffers.
   track(next){if(next!==track){flush();track=next}},
   save(){saves.push([t,clip,ctx.fillStyle,ctx.strokeStyle,ctx.lineWidth,ctx.globalAlpha])},
   restore(){if(saves.length)[t,clip,ctx.fillStyle,ctx.strokeStyle,ctx.lineWidth,ctx.globalAlpha]=saves.pop()},
   translate(x,y){transform(1,0,0,1,x,y)},scale(x,y){transform(x,0,0,y,0,0)},
   rotate(a){transform(cos(a),sin(a),-sin(a),cos(a),0,0)},transform,
   beginPath(){points=[];bounds=arc=null;closed=false},
   moveTo(x,y){points.push([x,y])},lineTo(x,y){points.push([x,y])},
   closePath(){closed=true},roundRect,stroke,arc:pathCircle,
   bezierCurveTo:curve,
   quadraticCurveTo(x,y,u,v){
    const [a,b]=points[points.length-1];curve((a+2*x)/3,(b+2*y)/3,(u+2*x)/3,(v+2*y)/3,u,v)
   },
   fillRect(x,y,w,h){
    if(ctx.fillStyle.radial)radial(ctx.fillStyle);
    else fillShape([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],ctx.fillStyle)
   },
   fill(){
    if(ctx.fillStyle.radial)radial(ctx.fillStyle,arc?arc[2]:0);
    else fillShape(points,ctx.fillStyle)
   },
   createLinearGradient(x,y,u,v){return gradient(x,y,u-x,v-y)},
   createRadialGradient(x,y,r,u,v,R){return gradient(u,v,R,0,true,r)},
   text,measure,
   clip(){
    const [a,b,c,d,e,f]=t,[x,y,w,h,r]=bounds;
    clip=[x*a+y*c+e,x*b+y*d+f,Math.abs(w*a),Math.abs(h*d),r*min(Math.abs(a),Math.abs(d))]
   },
   model(name,x,y,w,h,dye=null,style=0,breathe=false,right=false){
    flush();commands.push({name,t,x,y,w,h,clip,dye,style,opacity:ctx.globalAlpha,breathe,right,track})
   },
   insert(layer){flush();commands.push({layer})}
  };
  function draw(focus=0,omit=0){
   if(version!==epoch){
    vb=gl.createBuffer();ib=gl.createBuffer();version=epoch;dirty=true
   }
   if(dirty){
    flush();
    if(n){
     gl.bindBuffer(gl.ARRAY_BUFFER,vb);
     gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(verts.buffer,0,n*12),gl.DYNAMIC_DRAW);
     gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
     gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index.subarray(0,count),gl.DYNAMIC_DRAW)
    }
    dirty=false
   }
   for(const cmd of commands){
    const g=cmd.track;
    if(g&&g.a<=0)continue;
    if(cmd.name){studio.draw(cmd,W,order++,focus,time,animate,omit);continue}
    if(cmd.layer){cmd.layer.draw();continue}
    gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p);
    if(g){gl.uniform4f(view,2*g.s/W,-g.s/360,2*g.x/W-1,1-g.y/360);gl.uniform1f(opacity,g.a)}
    else{gl.uniform4f(view,2/W,-1/360,-1,1);gl.uniform1f(opacity,1)}
    gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
    gl.enableVertexAttribArray(xy);gl.enableVertexAttribArray(rgba);
    gl.vertexAttribPointer(xy,2,gl.FLOAT,false,12,cmd.page*12);
    gl.vertexAttribPointer(rgba,4,gl.UNSIGNED_BYTE,true,12,cmd.page*12+8);
    gl.drawElements(gl.TRIANGLES,cmd.count,gl.UNSIGNED_SHORT,cmd.start*2);
    gl.disableVertexAttribArray(xy);gl.disableVertexAttribArray(rgba)
   }
  }
  return {ctx,draw}
 }
 return {frame,reset,layer}
};
