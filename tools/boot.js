// Exercise actual entry points without injecting code into the game. The host
// event loop, device storage, WebGL and drawing APIs are instrumented doubles.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const root=process.argv[2]||'.',baseline=process.argv.includes('--baseline');
const read=n=>fs.readFileSync(root+'/'+n,'utf8'),noop=()=>{};
const stub=x=>new Proxy(x,{get:(o,k)=>k in o?o[k]:noop});
for(const host of ['offline','wx','tt'])for(const bad of [false,true]){
 const wxMode=host!=='offline';
 const handlers={},images=[],files=[],labels=new Set(),layers=[];
 let queue=[],draws=0,clock=0,screens=0,audioStarts=0;
 const bind=(k,f)=>{assert(!handlers[k],'duplicate '+k);handlers[k]=f};
 const gl=stub({getShaderParameter:()=>true,getProgramParameter:()=>true,getExtension:()=>null,
  clear(){draws++;labels.clear()},uniformMatrix4fv(l,t,m){assert(m.every(Number.isFinite),'matrix')},
  uniform4f(l,...v){assert(v.every(Number.isFinite),'uniform')}});
 // A cached Canvas2D layer contributes its labels again on drawImage,
 // even though its text was only rasterized on a previous frame.
 const canvas=()=>{
  const drawn=new Set();
  const ctx2=stub({createLinearGradient:()=>stub({}),createRadialGradient:()=>stub({}),
   measureText:x=>({width:String(x).length*16}),clearRect(){drawn.clear()},
   fillText(v){drawn.add(String(v));labels.add(String(v))},
   drawImage(image){if(image.drawn)for(const s of image.drawn)labels.add(s)}});
  return {drawn,style:{},addEventListener:bind,getContext:t=>t==='webgl'?gl:ctx2}
 };
 const screen=canvas(),storage=()=>bad?'{"skin":9,"played":7,"level":99,"best":null,"wins":"oops","pad":{"jab":false}}':'{';
 const save=()=>{throw Error('simulated quota')};
 class Image{set src(url){images.push(url);this.onload()}}
 const ctx={console,innerWidth:1280,innerHeight:720,devicePixelRatio:1,Image,atob,
  navigator:{maxTouchPoints:2},matchMedia:()=>({matches:true}),addEventListener:bind,
  localStorage:{getItem:storage,setItem:save},requestAnimationFrame:f=>queue.push(f),
  document:{addEventListener:bind,createElement:canvas,querySelector:()=>screen,body:{appendChild(){screens++}}}};
 if(wxMode){
  let n=0;
  ctx.wx={createCanvas:()=>n++?canvas():screen,createImage:()=>new Image(),
   getStorageSync:storage,setStorageSync:save,getWindowInfo:()=>({windowWidth:1280,windowHeight:720,pixelRatio:1}),
   getFileSystemManager:()=>({readFileSync(name){files.push(name);return Uint8Array.from(fs.readFileSync(root+'/mini/'+name)).buffer}})};
  for(const e of ['TouchStart','TouchMove','TouchEnd','TouchCancel','Hide','Show','WindowResize'])ctx.wx['on'+e]=fn=>bind(e,fn);
  if(host==='tt'){
   ctx.tt=ctx.wx;delete ctx.wx;
   // A phone may only expose gain.value, unlike the desktop simulator.
   const audio={state:'running',sampleRate:48000,get currentTime(){return clock/1000},
    createGain:()=>({gain:{value:1},connect:noop,disconnect:noop}),
    createBuffer(_,n){const pcm=new Float32Array(n);return {getChannelData:()=>pcm}},
    createBufferSource:()=>({playbackRate:{value:1},connect:noop,disconnect:noop,stop:noop,
     start(t){assert(Number.isFinite(t));audioStarts++}})};
   ctx.tt.getAudioContext=()=>audio;
   ctx.tt.getSystemInfoSync=()=>({windowWidth:1280,windowHeight:720,pixelRatio:bad?3:1.5});
   delete ctx.tt.getWindowInfo;
   ctx.tt.createCanvas=()=>{
    if(!n++)return screen;
    const layer=canvas();layers.push(layer);return layer
   };
   ctx.tt.getMenuButtonBoundingClientRect=()=>({left:1160});
   delete ctx.document;delete ctx.navigator;
  }
  ctx.require=path=>require(require('node:path').resolve(root,'mini',path))
 }else ctx.window=ctx;
 vm.createContext(ctx);
 const scripts=wxMode?[read('mini/game.js')]:Array.from(read('Play.html').matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]);
 assert.equal(scripts.length,wxMode?1:2);
 for(const script of scripts)vm.runInContext(script,ctx,{timeout:20000});
 const advance=(count=1)=>{for(let i=0;i<count;i++){
  assert.equal(queue.length,1);queue.shift()(clock+=1000/60)
 }};
 const tap=(x,y)=>{
  const p={identifier:5,pointerId:5,clientX:x,clientY:y};
  if(wxMode){handlers.TouchStart({changedTouches:[p]});handlers.TouchEnd({changedTouches:[p]})}
  else{screen.onpointerdown(p);screen.onpointerup(p)}
 };
 const seen=x=>assert(labels.has(x),x+' missing: '+Array.from(labels).join(','));
 advance();seen('自由训练');
 if(!baseline)assert(![...labels].some(v=>/undefined|NaN|null|oops/.test(v)),'corrupt storage surfaced in UI');
 assert.equal(images.length,baseline?3:4);assert.equal(files.length,wxMode?(baseline?7:15):0);
 if(!wxMode)assert(images.every(v=>v.startsWith('data:image/')));
 if(!baseline){
  seen('游戏设置');tap(127,57);advance();seen('最后一击动画');seen('战斗慢放');seen('按键布局');
  if(host==='tt'){
   const height=bad?1200:1080;
   const verify=()=>{
    assert.equal(screen.height,height);
    assert.equal(screen.width,Math.round(height*16/9));
    assert.equal(layers.length,2);
    for(const layer of layers)assert.deepEqual([layer.width,layer.height],[screen.width,height])
   };
   verify();seen('画质 · 高清');tap(640,596);advance();seen('画质 · 流畅');
   assert.equal(screen.height,749);assert.equal(layers[1].height,720);
   tap(640,596);advance();seen('画质 · 流畅');
   tap(680,596);advance();verify();handlers.WindowResize();advance();verify()
  }
  tap(870,180);advance();seen('跳过特写，普通攻击击倒，奥义击飞');
  tap(870,336);advance();seen('震屏关闭时暂停慢放，保留你的选择');
  tap(870,336);advance();tap(870,180);advance();seen('决胜时播放特写，结算后可以回看');
  tap(780,596);advance();seen('自由训练')
 }
 tap(640,657);advance(5);seen('木桩');tap(640,69);advance();seen('持防');
 if(host==='tt'&&!baseline)assert(audioStarts>=3,'training music not scheduled');
 tap(739,67);advance();seen('继续游戏');
 const before=draws,pausedAudio=audioStarts;advance(120);
 assert.equal(audioStarts,pausedAudio,'audio played during pause');
 console.log(host,'bad fields',bad,'paused draws / 120 callbacks',draws-before);
 if(baseline)continue;
 assert(draws-before<=12);
 for(const item of ['最后一击动画','战斗慢放','震屏与动效','按键布局'])assert(!labels.has(item));
 seen('声音 开');seen('配乐 开');
 tap(751,284);advance();seen('配乐 关');tap(751,284);advance();seen('配乐 开');
 tap(640,387);advance();seen('持防');
 if(host==='tt')assert(audioStarts>pausedAudio,'music did not resume');
 handlers.webglcontextlost({preventDefault:noop});const stopped=draws;
 advance(30);assert.equal(draws,stopped);
 handlers.webglcontextrestored();advance();seen('继续游戏');
 assert.equal(screens,wxMode?0:1);assert.equal(files.length,wxMode?23:0);
  for(const name of ['ChargeRing.bin','Boiling.bin'])assert.equal(files.filter(n=>n===name).length,wxMode?1:0);
 tap(640,387);advance();seen('持防');
 if(wxMode)handlers.Hide();else{ctx.document.hidden=true;handlers.visibilitychange()}
 const background=draws;advance(50);assert.equal(draws,background);
 if(wxMode)handlers.Show();else{ctx.document.hidden=false;handlers.visibilitychange()}
 advance();seen('继续游戏');tap(751,490);advance();seen('自由训练');
 tap(640,566);advance(85);seen('第 1 局');assert.equal(queue.length,1);
 tap(739,67);advance();seen('继续游戏')
}
