// Pixel probes run inside the real WebGL program (see smoke.js).
// Separate cameras isolate the eyelids and wind from HUD glints and bobbing.
'use strict';
module.exports=function sculptQA(){
 const w=896,h=448;
 check(screen.width>=w&&screen.height>=h,'viewport for the art probe');
 gl.viewport(0,0,w,h);
 const original=gl.bufferData;
 let uploads=0;
 gl.bufferData=function(...args){uploads++;return original.apply(gl,args)};
 let sx,sy,dx,dy;
 function image(name,time,moving=true){
  const hero=name==='Hero0'||name==='Hero1';
  const [u,v,a,b]=hero?(name==='Hero0'?[16,11,606,580]:[677,2,556,586])
    :name==='Dali'?[0,0,1672,941]:[0,0,1440,720];
  const x=hero?340:0,W=1440;
  sx=(W-2*x)*w/W/a;sy=h/b;dx=x*w/W-u*sx;dy=-v*sy;
  gl.clearColor(.075,.077,.09,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  studio.draw({name,x,y:0,w:W-2*x,h:720,t:[1,0,0,1,0,0]},W,0,0,time,moving);
  const pixels=new Uint8Array(w*h*4);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  check(!gl.getError(),'WebGL '+name);
  return pixels
 }
 function changes(a,b,x=0,y=0,r=1800,d=1200){
  let pixels=0;
  for(let j=Math.max(0,Math.ceil(dy+sy*y));j<Math.min(h,dy+sy*d);j++){
   for(let i=Math.max(0,Math.ceil(dx+sx*x));i<Math.min(w,dx+sx*r);i++){
    const p=((h-1-j)*w+i)*4;
    const diff=Math.abs(a[p]-b[p])+Math.abs(a[p+1]-b[p+1])+Math.abs(a[p+2]-b[p+2]);
    if(diff>30)pixels++
   }
  }
  return pixels
 }
 function test(name,a,b,min,...area){
  const n=changes(a,b,...area);
  console.log('MOTION '+name+' '+n);
  check(n>=min,name+' was static: '+n)
 }
 // Test projected motion, not just the presence of a rig. Isolate bright
 // sailcloth above the hull and sample open water far from any sails.
 function sailCentre(pixels,x,y){
  let sum=0,count=0;
  for(let j=Math.ceil(sy*y);j<sy*(y+20);j++){
   for(let i=Math.ceil(sx*(x-22));i<sx*(x+50);i++){
    const n=((h-1-j)*w+i)*4;
    if(pixels[n]>206&&pixels[n+1]>201&&pixels[n+2]>174){sum+=i;count++}
   }
  }
  check(count>=9,'visible canvas sail at '+x);
  return sum/count/sx
 }
 function regatta(name,x,y,water){
  const first=image(name,0),before=uploads,later=image(name,6);
  const distance=sailCentre(later,x,y)-sailCentre(first,x,y);
  check(distance>14&&distance<36,name+' drift '+distance);
  test(name+' ripples',first,later,86,...water);
  check(!changes(image(name,0,false),image(name,6,false)),name+' reduced motion');
  check(uploads===before,name+' should reuse lake and boat geometry')
 }
 for(const id of [0,1]){
  const name='Hero'+id,a=image(name,1.25),before=uploads,b=image(name,1.65),c=image(name,2.25);
  const eyes=id?[[829,309,855,348],[901,325,934,364]]:[[348,279,384,320],[443,269,469,306]];
  for(const region of eyes){
   test(name+' blink',a,b,86,...region);
   check(!changes(a,c,...region),'eyelid fully reopens')
  }
  const silk=id?[1080,300,1228,470]:[24,165,170,388];
  test(name+' silk',a,c,270,...silk);
  check(!changes(a,c,...(id?[825,457,919,513]:[359,405,411,458])),'stable buckle');
  check(!changes(image(name,1.65,false),image(name,3,false)),'reduced pose');
  check(uploads===before,'pose must reuse the same GPU buffers')
 }
 // Follow the ink itself during a full inhale, not a static screenshot
 // or the whole silhouette. Measure at <1 px per Blender unit, undoing
 // only the vertical stretch around the rig's planted soles.
 const marks=[[451,337,476,363,202],[208,350,264,384,114],[422,470,464,494,165]];
 const traces=marks.map(()=>[]);
 const scaleX=760/1440*w/606,scaleY=h/580,baseX=340*w/1440-16*scaleX;
 for(let frame=0;frame<=8;frame++){
  const phase=frame/4-1,t=Math.asin(phase)/2.6,k=1+.011*phase,baseY=scaleY*(546-557*k);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  studio.draw({name:'Hero0',t:[1,0,0,1,0,0],x:340,y:0,w:760,h:720,breathe:true},1440,0,0,t,true);
  marks.forEach(([x,y,r,b,base],i)=>{
   const left=Math.round(baseX+scaleX*x),top=Math.round(baseY+scaleY*y*k);
   const width=Math.round((r-x)*scaleX),height=Math.round((b-y)*scaleY);
   const rgba=new Uint8Array(width*height*4);
   gl.readPixels(left,h-top-height,width,height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
   let mass=0,mx=0,my=0;
   for(let v=0;v<height;v++)for(let u=0;u<width;u++){
    const ink=Math.max(0,base-rgba[(v*width+u)*4]);
    mass+=ink;mx+=ink*u;my+=ink*(top+height-v-.5)
   }
   traces[i].push([mass,mx/mass,(my/mass-baseY)/k])
  })
 }
 traces.forEach((samples,i)=>{
  const range=j=>Math.max(...samples.map(a=>a[j]))-Math.min(...samples.map(a=>a[j]));
  const minInk=Math.min(...samples.map(a=>a[0]));
  check(minInk>900&&range(0)/minInk<.095,'ink coverage '+i+' '+minInk+' / '+range(0));
  check(range(1)<.6&&range(2)<.6,'ink drift '+i+' '+range(1)+' / '+range(2))
 });
 const a=image('Gym',0),before=uploads,b=image('Gym',.77);
 test('bag',a,b,285,142,193,289,440);
 test('branches',a,b,95,2,0,520,126);
 test('steam',a,b,25,765,273,900,352);
 test('broth',a,b,8,744,386,917,414);
 check(uploads===before,'wind must not upload any new mesh');
 regatta('Gym',477,303,[307,312,410,375]);
 regatta('Dali',912,336,[573,330,661,394]);
 for(const name of ['Stage','Inn','Dali']){
  const a=image(name,.2),b=image(name,.88);
  test(name,a,b,120)
 }
 gl.bufferData=original;
 sizeScene();home();render(0)
};
