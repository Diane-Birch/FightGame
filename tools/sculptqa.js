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
 const a=image('Gym',0),before=uploads,b=image('Gym',.77);
 test('bag',a,b,285,142,193,289,440);
 test('branches',a,b,95,2,0,520,126);
 test('steam',a,b,25,765,273,900,352);
 test('broth',a,b,8,744,386,917,414);
 check(!changes(image('Gym',.24,false),image('Gym',1.7,false)),'reduced gym');
 check(uploads===before,'wind must not upload any new mesh');
 for(const name of ['Stage','Inn','Dali']){
  const a=image(name,.2),b=image(name,.88);
  test(name,a,b,120)
 }
 gl.bufferData=original;
 sizeScene();home();render(0)
};
