// Offline animation inspection. No Douyin shell, server, sound or save data.
// The real game shader + the same Blender exports, without buttons covering them.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),out=path.join(root,'work','Motion.html');
const read=(n,enc='utf8')=>fs.readFileSync(path.join(root,'mini',n),enc);
const sources={'Cabinet.bin':read('Cabinet.bin','base64'),'Terraces.bin':read('Terraces.bin','base64')};

function viewer(files,createStudio){
 const $=id=>document.getElementById(id),canvas=$('art'),gl=canvas.getContext('webgl',{alpha:false,antialias:true});
 if(!gl){$('status').textContent='未能启动 WebGL，请在开启硬件加速的浏览器中打开。';return}
 function program(v,f){
  const p=gl.createProgram();
  function add(type,s){
   const shader=gl.createShader(type);
   gl.shaderSource(shader,s);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(p,shader);gl.deleteShader(shader)
  }
  add(gl.VERTEX_SHADER,v);add(gl.FRAGMENT_SHADER,'precision highp float;\n'+f);gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  return p
 }
 function buffer(data,target=gl.ARRAY_BUFFER){
  const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b
 }
 const studio=createStudio(gl,program,buffer,n=>Uint8Array.from(atob(files[n]),c=>c.charCodeAt(0)).buffer,null,['Cabinet','Terraces']);
 const shade=program('attribute vec2 p;uniform vec4 T;varying vec2 uv;void main(){uv=p;gl_Position=vec4(T.xy+p*T.zw,0.,1.);}',
   'varying vec2 uv;void main(){gl_FragColor=vec4(.17,.05,.08,.77*(1.-smoothstep(.08,1.,length(uv))));}');
 const vb=buffer(new Float32Array([-1,-1,1,-1,-1,1,1,1])),xy=gl.getAttribLocation(shade,'p'),T=gl.getUniformLocation(shade,'T');
 let scene='Gym',hero='clear',focus='all',time=.35,previous=0,step=1,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let request=0;
 function plan(){
  if(!request&&!document.hidden)request=requestAnimationFrame(render)
 }
 function render(ms){
  request=0;
  if(!paused&&previous)time+=Math.min(.12,(ms-previous)/1000)*step;
  previous=ms;
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.clearColor(.04,.07,.1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const W=scene==='Dali'?1672*720/941:1440;
  const presets={all:[1,W/2,360],bag:[2.47,236,257],tree:[2.9,244,105],
    lake:scene==='Dali'?[2.35,W*.52,205]:[2.24,735,246],
    pot:scene==='Inn'?[2.65,720,334]:[2.86,822,370]};
  const [zoom,cx,cy]=presets[focus]||presets.all;
  const dx=Math.max(W*(1-zoom),Math.min(0,W/2-cx*zoom)),dy=Math.max(720*(1-zoom),Math.min(0,360-cy*zoom));
  studio.draw({name:scene,x:0,y:0,w:W,h:720,t:[zoom,0,0,zoom,dx,dy]},W,0,0,time);
  function actor(index,right){
   const close=focus==='face',both=hero==='pair',y=close?990:scene==='Stage'?511:scene==='Inn'?582:551;
   const x=close?W*.51:W*(right?.778:.336),h=close?942:scene==='Stage'?386:417,w=h*(index?556/586:606/580);
   gl.useProgram(shade);gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.enableVertexAttribArray(xy);gl.vertexAttribPointer(xy,2,gl.FLOAT,false,0,0);
   gl.uniform4f(T,2*x/W-1,1-(y-7)/360,h*1.15/W,h*.102/360);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(xy);
   studio.draw({name:'Hero'+index,x:-w/2,y:-h,w,h,t:[index&&!both?-1:1,0,0,1,x,y],breathe:true,right},W,right?2:1,0,time)
  }
  if(focus==='all'||focus==='face'){
   if(hero==='pair'){actor(0,false);actor(1,true)}
   else if(hero!=='clear')actor(Number(hero),false)
  }
  if(!paused)plan()
 }
 function refresh(){
  previous=0;
  const w=scene==='Dali'?1672:1440,h=scene==='Dali'?941:720;
  if(canvas.width!==w){canvas.width=w;canvas.height=h}
  document.querySelectorAll('[data-scene]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.scene===scene));
  document.querySelectorAll('[data-hero]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.hero===hero&&(focus==='all'||focus==='face')));
  for(const option of $('focus').options)option.disabled=(option.value==='bag'&&scene!=='Gym')||
    (option.value==='lake'&&scene!=='Dali'&&scene!=='Gym')||
    (option.value==='pot'&&scene!=='Inn'&&scene!=='Gym');
  $('focus').value=focus;$('play').textContent=paused?'播放':'暂停';
  $('slow').setAttribute('aria-pressed',step!==1);
  $('status').textContent=paused?'定格':step===1?'实时':'慢放';
  plan()
 }
 document.querySelectorAll('[data-scene]').forEach(b=>b.onclick=()=>{
  scene=b.dataset.scene;focus='all';refresh()
 });
 document.querySelectorAll('[data-hero]').forEach(b=>b.onclick=()=>{
  hero=b.dataset.hero;if(focus!=='face'||hero==='pair'||hero==='clear')focus='all';refresh()
 });
 $('focus').onchange=()=>{
  focus=$('focus').value;if(focus==='face'&&hero!=='1')hero='0';refresh()
 };
 $('play').onclick=()=>{paused=!paused;refresh()};
 $('slow').onclick=()=>{step=step===1?.25:1;paused=false;refresh()};
 $('blink').onclick=()=>{
  if(hero!=='1')hero='0';
  focus='face';time=1.65;paused=true;refresh()
 };
 $('next').onclick=()=>{paused=true;time+=1/60;refresh()};
 document.addEventListener('visibilitychange',()=>{previous=0;plan()});
 document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&e.target===document.body){e.preventDefault();$('play').click()}
 });
 canvas.addEventListener('webglcontextrestored',()=>location.reload());
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;$('status').textContent='图形恢复中'});
 refresh()
}

const page=`<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>一拳下锅 · 模型动效</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:22px;
color:#fff3d9;background:radial-gradient(ellipse at 45% -15%,#25495a,#102435 56%,#0b1726);font:600 15px/1.45 system-ui,"Microsoft YaHei",sans-serif}
main{width:min(100%,1440px,calc((100svh - 193px)*2));min-width:min(100%,740px)}
header,nav,.tools,.panel,.title{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
header,.panel{justify-content:space-between;gap:12px}header{margin-bottom:20px}
h1{color:#fff4b9;letter-spacing:.02em;font-size:31px;font-style:italic;line-height:1.25;margin:0 14px 4px 2px;
text-shadow:0 3px #ae2116,0 6px #50131d,2px 0 #a41d1b,-2px 0 #a41d1b,0 -2px #a41d1b}
small{color:#ffe2ac;letter-spacing:.15em;font-size:14px;border-left:1px solid #aa986c;padding-left:16px}
button,select{font:inherit;color:inherit;cursor:pointer;border-radius:11px;padding:9px 14px;border:1px solid transparent;background:none}
button:hover,select:hover{background:#ffffff15}button:focus-visible,select:focus-visible{outline:3px solid #ffc961}
button[aria-pressed=true]{color:#172b38;background:linear-gradient(#ffe9a6,#ffbd52);box-shadow:0 3px #9b4c27}
figure{margin:0;border:2px solid #e4ac62;border-radius:22px;overflow:hidden;box-shadow:0 6px 0 #5e3625,0 16px 32px #0004}
canvas{display:block;width:100%;height:auto}.panel{margin-top:23px}
nav{padding:3px;border:1px solid #496074;border-radius:15px;background:#0b1f2f}
nav button{padding:7px 16px;color:#c1d9e3}
.tools button,select{border-color:#526c7a;background-color:#183044}select{color-scheme:dark}
#play{background:linear-gradient(#23c3ae,#0c948d);padding-inline:22px;color:white;border-color:#89f7db;box-shadow:0 3px #004c56}
#status{color:#99ecdc;display:flex;align-items:center;font-size:13px;gap:6px;margin:0 10px}
#status:before{content:'';width:7px;height:7px;border-radius:50%;background:#83f4d9}
@media(max-width:970px){body{padding:14px}main{width:100%}button,select,nav button{font-size:14px;padding:7px 10px}.panel{margin-top:18px}header{margin-bottom:12px}}
@media(max-height:540px){body{padding:5px 10px}main{width:min(100%,calc((100svh - 114px)*2));min-width:0}h1{font-size:21px}small,#status{display:none}header{margin:0 0 6px}
button,nav button,select,#play{font-size:12px;padding:4px 6px}.panel{margin-top:10px;gap:6px}nav,.tools{gap:1px}}
</style></head><body><main>
<header><div class="title"><h1>一拳下锅</h1><small>模型动效</small></div>
<nav aria-label="场景"><button data-scene="Gym">洱海拳馆</button><button data-scene="Inn">月下客栈</button>
<button data-scene="Stage">落日擂台</button><button data-scene="Dali">大理小院</button></nav></header>
<figure><canvas id="art" aria-label="拳手与场景的实时模型"></canvas></figure>
<div class="panel"><nav aria-label="拳手"><button data-hero="pair">双人</button><button data-hero="0">牛肝菌</button>
<button data-hero="1">羊肚菌</button><button data-hero="clear">仅场景</button></nav>
<div class="tools"><span id="status" role="status"></span><select id="focus" aria-label="镜头">
<option value="all">全景</option><option value="lake">苍山洱海特写</option><option value="face">拳手特写</option><option value="bag">沙包特写</option>
<option value="tree">樱花特写</option><option value="pot">火锅特写</option></select>
<button id="blink">定格眨眼</button><button id="slow">0.25×</button><button id="next">下一帧</button><button id="play">暂停</button></div>
</div></main><script>const module={};
const require=path=>{if(path!=='./ink.js')throw Error(path);const module={};${read('ink.js')}return module.exports};
${read('studio.js')}
;(${viewer})(${JSON.stringify(sources)},module.exports);</script></body></html>`;
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,page);
console.log('模型动效预览',out);
