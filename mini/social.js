'use strict';
// The main context only sends the local player's server result. Friends
// are sorted and drawn inside WeChat's isolated open data context.
module.exports=function social(wx,gl,program,dirty){
 let context,canvas,mesh,active=-1,last=-Infinity,posted='',latest,writing=false,broken=false;
 function upload(){
  if(writing||!latest||posted===latest||!wx.setUserCloudStorage)return;
  const value=latest;
  writing=true;
  const end=ok=>{
   writing=false;
   if(ok)posted=value;
   if(value!==latest)upload()
  };
  try{wx.setUserCloudStorage({KVDataList:[{key:'arenaV1',value}],success:()=>end(true),fail:()=>end(false)})}
  catch{end(false)}
 }
 function share(me){
  const previous=latest;
  if(!me||!me.wins&&!me.losses)latest=null;
  else{
   const {name,tag,tier,points,wins,losses}=me;
   latest=JSON.stringify({name,tag,tier,points,wins,losses});upload()
  }
  if(active>=0&&previous!==latest)show(active,false)
 }
 function show(tab,refresh=true){
  active=tab;
  try{
   if(!context){
    context=wx.getOpenDataContext();
    canvas=context.canvas||wx.getSharedCanvas();
    canvas.width=1976;canvas.height=800
   }
   broken=false;last=-Infinity;upload();
   context.postMessage({type:'board',tab,me:latest,refresh})
  }catch{broken=true}
 }
 function init(){
  const p=program('attribute vec2 uv;varying vec2 t;uniform vec4 rect;void main(){t=uv;gl_Position=vec4(rect.xy+rect.zw*uv,0.,1.);}',
   'varying vec2 t;uniform sampler2D image;void main(){gl_FragColor=texture2D(image,t);}');
  const v=gl.createBuffer(),texture=gl.createTexture();
  gl.bindBuffer(gl.ARRAY_BUFFER,v);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  for(const field of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,field,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  mesh={p,v,texture,attr:gl.getAttribLocation(p,'uv'),rect:gl.getUniformLocation(p,'rect')};
  last=-Infinity
 }
 function draw(width,lift){
  if(broken)return;
  try{
   if(!mesh)init();
   const {p,v,texture,attr,rect}=mesh;
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
   const now=Date.now();
   if(now-last>=250||now<last){
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
    last=now
   }
   gl.useProgram(p);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.uniform4f(rect,-988/width,1-(232+lift)/360,1976/width,-400/360);
   gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.enableVertexAttribArray(attr);
   gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
   gl.disableVertexAttribArray(attr)
  }catch{broken=true;dirty()}
 }
 return {show,hide:()=>{active=-1},share,draw,available:()=>!!canvas&&!broken,reset:()=>{mesh=null}}
};
