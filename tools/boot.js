// Exercise the shipped entry points. Instrument the rendering boundary (also
// in the offline bundle), not game logic, navigation or simulation.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const root=process.argv[2]||'.',baseline=process.argv.includes('--baseline');
const read=n=>fs.readFileSync(root+'/'+n,'utf8'),noop=()=>{};
const stub=x=>new Proxy(x,{get:(o,k)=>k in o?o[k]:noop});
for(const host of process.argv.includes('--wechat')?['wx']:['offline','wx','tt'])for(const bad of [false,true]){
 const wxMode=host!=='offline';
 const handlers={},images=[],files=[],labels=new Set(),layers=[];
 let queue=[],draws=0,clock=0,screens=0,audioStarts=0;
 const taps=[],buffers=[];
 const bind=(k,f)=>{assert(!handlers[k],'duplicate '+k);handlers[k]=f};
 let texture,menuUploads=0;
 const gl=stub({getShaderParameter:()=>true,getProgramParameter:()=>true,getExtension:()=>null,
  COLOR_BUFFER_BIT:16384,DEPTH_BUFFER_BIT:256,
  createTexture:()=>{assert(baseline,'texture allocated');return {}},bindTexture(_,v){texture=v},
  texImage2D(...args){
   const source=args.at(-1);
   if(source===layers[1])menuUploads++;
   texture.labels=source?.drawn?[...source.drawn]:[]
  },
  drawArrays(){if(texture?.labels)for(const s of texture.labels)labels.add(s)},
  clear(mask){if(mask&16384){draws++;labels.clear()}},uniformMatrix4fv(l,t,m){assert(m.every(Number.isFinite),'matrix')},
  uniform4f(l,...v){assert(v.every(Number.isFinite),'uniform')}});
 // Observe text on replay (including scoreboard/pad sub-lists), not only
 // when the vector buffers are initially written.
 const watchVector=create=>(...args)=>{
  const paper=create(...args),layer=paper.layer;
  let serial=0;
  paper.layer=()=>{
   const list=layer(),id=serial++,strings=[];
   const {text,clearRect,insert,track}=list.ctx,draw=list.draw;
   let group=null;
   if(track)list.ctx.track=g=>{group=g;track(g)};
   list.ctx.clearRect=(...a)=>{group=null;strings.length=0;if(id===1)menuUploads++;clearRect(...a)};
   list.ctx.text=(...a)=>{strings.push([String(a[2]),group]);text(...a)};
   list.ctx.insert=layer=>{
    if(layer.label)strings.push([layer.label,group]);
    insert(layer)
   };
   list.draw=(...a)=>{for(const [s,g] of strings)if(!g||g.a>0)labels.add(s);draw(...a)};
   return list
  };
  return paper
 };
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
 const screen=canvas(),storage=key=>key==='pot2-role'?JSON.stringify({journal:{bank:30000}}):bad?'{"skin":9,"played":7,"level":99,"best":null,"wins":"oops","pad":{"jab":false}}':'{';
 const save=(key,value)=>{
  if(key==='pot2-role'&&!JSON.parse(value).morel)return;
  throw Error('simulated quota')
 };
 class Image{set src(url){images.push(url);this.onload()}}
 let tapTime=0;
 const ctx={console,watchVector,Date:class extends Date{static now(){return tapTime}},innerWidth:1280,innerHeight:720,devicePixelRatio:1,Image,atob,
  navigator:{maxTouchPoints:2},matchMedia:()=>({matches:true}),addEventListener:bind,
  localStorage:{getItem:storage,setItem:save},requestAnimationFrame:f=>queue.push(f),
  document:{addEventListener:bind,createElement:canvas,querySelector:()=>screen,body:{appendChild(){screens++}}}};
 if(wxMode){
  let n=0;
  ctx.clearInterval=ctx.clearTimeout=noop;
  ctx.wx={createCanvas:()=>n++?canvas():screen,createImage:()=>new Image(),
   getStorageSync:storage,setStorageSync:save,getWindowInfo:()=>({windowWidth:1280,windowHeight:720,pixelRatio:1}),
   getFileSystemManager:()=>({readFileSync(name){files.push(name);return Uint8Array.from(fs.readFileSync(root+'/mini/'+name)).buffer}})};
  for(const e of ['TouchStart','TouchMove','TouchEnd','TouchCancel','Hide','Show','WindowResize'])ctx.wx['on'+e]=fn=>bind(e,fn);
  // A phone may only expose gain.value, unlike the desktop simulator.
  const audio={state:'running',sampleRate:48000,get currentTime(){return clock/1000},
    createGain:()=>({gain:{value:1},connect:noop,disconnect:noop}),
    createBuffer(_,n){const pcm=new Float32Array(n);buffers.push(pcm);return {getChannelData:()=>pcm}},
    createBufferSource:()=>({playbackRate:{value:1},connect:noop,disconnect:noop,stop(){this.stopped=true},
     start(t){assert(Number.isFinite(t));audioStarts++;taps.push({t,source:this})}})};
  if(host==='wx'&&!baseline)ctx.wx.createWebAudioContext=()=>audio;
  if(host==='wx'&&!baseline&&!bad){
   const pad={width:1280,stick:[135,567,1],jab:[1195,556,1],heavy:[1147,429,1],
    dash:[1064,581,1],super:[1031,457,1],guard:[953,549,1],parry:[887,628,1]};
   ctx.wx.getStorageSync=key=>key==='pot2'?JSON.stringify({pad}):storage(key)
  }
  if(host==='tt'){
   ctx.tt=ctx.wx;delete ctx.wx;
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
  ctx.require=path=>{
   const api=require(require('node:path').resolve(root,'mini',path));
   return path==='./vector.js'?watchVector(api):api
  }
 }else ctx.window=ctx;
 const menuMusic={active:false,plays:0,
  play(){assert(!this.active);this.active=true;this.plays++},
  pause(){assert(this.active);this.active=false}
 };
 if(wxMode)(ctx.tt||ctx.wx).createInnerAudioContext=()=>menuMusic;
 else ctx.Audio=function(){return menuMusic};
 let socket,retry,renewals=0;
 const mobileRank=wxMode&&!bad&&!baseline;
 if(mobileRank){
  const load=ctx.require;
  ctx.require=name=>name==='./cloud.js'?{connect:()=>Object.assign(noop,{renew:()=>renewals++,session:()=>({base:'https://test.invalid',token:'test-session'})})}:load(name);
  Object.assign(ctx,{setTimeout:(f,ms)=>{if(ms===120)retry=f},clearTimeout:noop,setInterval:noop,clearInterval:noop});
  Object.assign(ctx.tt||ctx.wx,{login:noop,request:noop,connectSocket({url}){
   assert.equal(url,'wss://test.invalid/arena/ranked');
   const messages=[];
   socket={messages,onOpen:f=>socket.open=f,onError:f=>socket.error=f,onClose:f=>socket.closed=f,
    onMessage:f=>socket.receive=m=>f({data:JSON.stringify(m)}),
    send:({data})=>messages.push(JSON.parse(data)),close:()=>{}};
   return socket
  }})
 }
 vm.createContext(ctx);
 const scripts=wxMode?[read('mini/game.js')]:Array.from(read('Play.html').matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]);
 assert.equal(scripts.length,wxMode?1:2);
 for(const script of scripts){
  const watched=wxMode||baseline?script:script.replace('function require(path){','vectorModule.exports=watchVector(vectorModule.exports);function require(path){');
  vm.runInContext(watched,ctx,{timeout:20000})
 }
 const advance=(count=1)=>{for(let i=0;i<count;i++){
  assert.equal(queue.length,1);queue.shift()(clock+=1000/60)
 }};
 const tap=(x,y,repeat=false)=>{
  if(!repeat)tapTime+=300;
  const p={identifier:5,pointerId:5,clientX:x,clientY:y};
  if(wxMode){handlers.TouchStart({changedTouches:[p]});handlers.TouchEnd({changedTouches:[p]})}
  else{screen.onpointerdown(p);screen.onpointerup(p)}
 };
 const touch=(kind,x,y)=>handlers['Touch'+kind]({changedTouches:[{identifier:6,clientX:x,clientY:y}]});
 const seen=x=>assert(labels.has(x),x+' missing: '+Array.from(labels).join(','));
 advance();seen(baseline?'自由训练':'排位赛');
 if(!baseline){
  assert(menuMusic.active&&menuMusic.loop&&menuMusic.plays===1);
  assert(wxMode?menuMusic.src==='Cangshan.mp3':menuMusic.src.startsWith('data:audio/mpeg;base64,'));
  if(wxMode)handlers.Hide();else{ctx.document.hidden=true;handlers.visibilitychange()}
  assert(!menuMusic.active);
  if(wxMode)handlers.Show();else{ctx.document.hidden=false;handlers.visibilitychange()}
  assert(menuMusic.active&&menuMusic.plays===2);advance()
 }
 if(!baseline)assert(![...labels].some(v=>/undefined|NaN|null|oops/.test(v)),'corrupt storage surfaced in UI');
 assert.equal(images.length,baseline?3:0);assert.equal(files.length,wxMode?(baseline?7:22):0);
 if(!wxMode)assert(images.every(v=>v.startsWith('data:image/')));
 if(!baseline){
  if(host==='wx'){
   advance(2);
   assert.equal(audioStarts,0,'preparing menu buffers must be silent');
   const count=buffers.length;
   tap(665,320);
   assert.equal(taps.length,1);assert.equal(taps[0].t,0);
   tap(311,66);
   assert.equal(taps.length,3);assert(taps.every(v=>v.t===0));
   assert.equal(buffers.length,count,'touch must not synthesize or allocate PCM');
   advance(37);seen('最后一击动画');tap(40,368);advance(37);seen('训练场')
  }
  if(host==='tt'){
   advance(30);
   const cached=menuUploads,frames=draws;
   tap(665,320);advance(61);
   assert(draws-frames>=58,'menu and tap animation missed 60 Hz frames');
   assert.equal(menuUploads,cached,'tap should reuse the menu vertex buffers');
   seen('排位赛')
  }
  const press=(x,y,label,frames=1)=>{tap(x,y);advance(frames);seen(label)};
  // Include the door hold and the wardrobe landing recovery at 60 Hz.
  const route=(x,y,label)=>press(x,y,label,70);
  const back=()=>route(69,56,'排位赛');
  if(mobileRank){
   route(1030,270,'开始匹配');press(1008,633,'取消匹配');
   socket.open();
   const rank=socket.messages.find(m=>m.type==='rank');assert.equal(rank.token,'test-session');
   if(host==='wx'){assert.deepEqual(socket.messages[0],{type:'rules',resume:1,p:5,auto:true,growth:1,wideRing:true,footwork:true});assert.equal(rank.p,4)}
   else assert.deepEqual(socket.messages[0],{type:'rules',wideRing:true,footwork:true});
   const rules=host==='wx'?{comboRules:true,paced:true,doubleDash:true,comboV2:true,dodgeChoice:true,shieldLift:true,windup:1,p:5,wideRing:true,footwork:true}:{};
   socket.receive({type:'round',seat:0,skins:[0,1],scores:[0,0],round:1,seed:7,duration:60,ticket:host==='wx'?'recovery-test':undefined,...rules});
   advance();seen('匹配成功');seen('左侧 · 牛肝菌    你是 1P');socket.receive({type:'go'});advance(3);
   if(host==='wx'){
    const lost=socket;
    lost.closed({code:1006});advance();assert([...labels].some(v=>v.startsWith('正在重连')));
    retry();socket.open();
    assert.deepEqual(socket.messages[0],{type:'resume',token:'test-session',ticket:'recovery-test'});
    lost.closed({code:1006});
    socket.receive({type:'resumed',state:{p:[{hp:98},{hp:81}]},scores:[0,0],round:1});
    advance(2);assert(![...labels].some(v=>v.startsWith('正在重连')));
    const actions=()=>socket.messages.filter(m=>m.a).map(m=>[m.a,m.g]);
    tap(887,628);assert.deepEqual(actions(),[],'removed button still active');
    touch('Start',937,609);touch('Move',937,594);touch('Move',996,545);touch('End',937,611);
    touch('Start',937,585);touch('Cancel',937,510);
    assert.deepEqual(actions(),[['guard',true],['guard',true]]);
    touch('Start',937,585);advance(12);
    touch('Move',944,550);touch('Move',937,519);touch('End',937,510);
    assert.deepEqual(actions().slice(2),[['guard',true],['parry',false]]);
   }
   socket.receive({type:'score',scores:[2,0],done:true,forfeit:true});advance(3);
   seen('重新匹配');press(769,475,'排位赛');
   // A real finish (as seat 2) uses the living podium instead of the
   // compact forfeit screen. The plate updates, not the entire menu.
   route(1030,270,'开始匹配');press(1008,633,'取消匹配');socket.open();
   socket.receive({type:'round',seat:1,names:['青头菌A','牛肝菌B'],skins:[1,0],scores:[1,1],round:3,seed:8,duration:60,...rules});
   advance();seen('左侧 · 牛肝菌    你是 2P');seen('牛肝菌B   VS   青头菌A');seen('牛肝菌B');seen('青头菌A');
   socket.receive({type:'go'});advance(3);
   touch('Start',207,567);tap(1048,617);touch('End',207,567);
   const roll=socket.messages.find(m=>m.a==='dash');
   assert(roll&&roll.x===-1&&roll.z===0,'2P right thumb rolls toward the opponent');
   socket.receive({type:'sync',state:{p:[{hp:0},{hp:22,sore:-1,best:4}],winner:1,reason:'击倒'}});
   socket.receive({type:'score',scores:[1,2],done:true});advance(28);seen('K.O.');
   advance(55);seen('胜利');seen('牛肝菌B   VS   青头菌A');seen('2 : 1');seen('最高连击  4');seen('正在结算积分…');
   socket.receive({type:'rating',me:{tier:'白银',points:140,wins:8,losses:2}});
   advance();seen('白银  140 分  ·  8 胜 2 负');
   const cached=menuUploads,frames=draws;
   advance(61);seen('胜利');seen('重新匹配');
   assert(draws-frames>=58,'result animation stalled');
   assert.equal(menuUploads,cached,'celebration must reuse the result UI');
   press(145,664,'排位赛')
  }
  const held=menuUploads;
  seen('七日修行');seen('Lv.1 · 初出茅庐');
  tap(440,355);advance(40);seen('选择出战角色');
  assert(!labels.has('排位赛')&&!labels.has('每日挑战')&&!labels.has('七日修行')&&
   !Array.from(labels).some(s=>s.startsWith('Lv.')),'home panels flew out');
  tap(416,643);advance(20);seen('翠旋破风拳');
  assert.equal(menuUploads,held,'camera and rail reuse the menu vertex buffers');
  press(1073,443,'3500 金币');seen('解锁角色');
  press(69,56,'选择出战角色');tap(416,643);advance(20);press(1073,443,'2000 金币',16);seen('解锁角色');
  press(1050,435,'本机存储不可用，未扣款');press(69,56,'选择出战角色');tap(69,56);advance(56);seen('排位赛');
  seen('七日修行');seen('Lv.1 · 初出茅庐');
  route(1030,270,'开始匹配');press(174,638,'前往商店');press(69,56,'开始匹配');
  if(host==='tt')assert(audioStarts>0,'no menu sound on native gain nodes');
  press(1008,633,'取消匹配');press(1008,633,'开始匹配');
  back();
  if(host==='wx'){
   route(1000,496,'创建房间');press(972,590,'输入好友房间号');
   for(let i=1;i<=6;i++)press(480,308,'加入房间');
   if(mobileRank){
    press(640,623,'连 接 中');socket.open();
    assert.deepEqual(socket.messages[0],{type:'rules',p:5,auto:false,growth:1,wideRing:true,footwork:true});
    assert.equal(socket.messages[1].type,'join');assert.equal(socket.messages[1].code,'111111');
    socket.receive({type:'missing'});advance();seen('房间不存在、已满或已关闭')
   }
   press(480,536,'创建房间');
   if(mobileRank){
    let share;
    ctx.wx.shareAppMessage=e=>share=e;
    press(308,590,'连 接 中');socket.open();assert.equal(socket.messages[1].type,'create');
    socket.receive({type:'room',code:'123456'});advance();seen('邀请好友');
    press(640,665,'房间号');assert.equal(share.query,'room=123456');
    press(106,57,'创建房间')
   }
   route(106,57,'排位赛');
   handlers.Show({query:{room:'123456'}});advance();seen('输入好友房间号');
   press(480,536,'创建房间');route(106,57,'排位赛')
  }else{
  route(1000,496,'创建房间');press(915,512,'输入 6 位房号  ·  预览');
  for(let i=1;i<=6;i++)press(475,285,'加入');
  press(805,590,'准备');press(1000,630,'开始对战');press(1000,630,'好友对决');
  advance(20);seen('胜利');
  press(145,664,'好友房');route(1000,496,'创建房间');press(915,395,'等待好友加入');
  press(1000,631,'开始对战');press(390,644,'请多指教！');press(69,56,'创建房间');back();
  }
  route(93,288,'去训练');press(640,630,'去训练');route(45,346,'排位赛');
  route(100,652,'胜场榜');seen('微信好友排行');assert(!labels.has('全服')&&!labels.has('好友'));back();
  route(311,66,'最后一击动画');
  if(host==='tt'){tap(311,66,true);advance();seen('最后一击动画')}
  route(40,368,'训练场');
  route(260,652,'赤焰原色');press(830,643,'穿戴皮肤',20);press(1050,435,'已穿戴');
  press(640,57,'苍岚原色');press(1020,643,'穿戴皮肤',20);press(1050,435,'已穿戴');
  press(474,57,'苍山夜雪');seen('已穿戴');back();
  route(430,653,'角色');press(209,330,'苍山夜雪');press(260,643,'6000 金币',20);seen('购买并穿戴');
  press(1050,435,'购买成功，已穿戴');
  press(209,417,'原装拳套');seen('全角色通用');press(450,643,'回气 +5%',20);press(1050,435,'购买成功，已穿戴');
  assert(!labels.has('道具')&&!labels.has('训练卷'));back();
  route(260,652,'穿戴中');press(209,330,'全角色通用');seen('星河脉冲');seen('已穿戴');back();
  route(95,66,'游戏设置');seen('修改昵称');seen('当前段位');seen('胜场 / 总场次');seen('0%');
  assert(![...labels].some(v=>/最高连击|每位拳手达到|人机  /.test(v)),'legacy profile stats');
  back();route(311,66,'最后一击动画');seen('战斗慢放');seen('按键布局');
  if(wxMode){
   const height=host==='wx'?720:bad?1200:1080;
   const verify=()=>{
    assert.equal(screen.height,height);
    assert.equal(screen.width,Math.round(height*16/9));
    assert.equal(layers.length,0,'only the native screen may be allocated');
   };
   verify();seen('画质 · 高清');tap(640,596);advance();seen('画质 · 流畅');
   assert.equal(screen.height,host==='wx'?720:749);assert.equal(layers.length,0);
   if(host==='tt'){tap(640,596,true);advance();seen('画质 · 流畅')}
   tap(680,596);advance();verify();handlers.WindowResize();advance();verify()
  }
  tap(870,180);advance();seen('跳过特写，普通攻击击倒，奥义击飞');
  tap(870,336);advance();seen('震屏关闭时暂停慢放，保留你的选择');
  tap(870,336);advance();tap(870,180);advance();seen('决胜时播放特写，结算后可以回看');
  route(780,596,'训练场');route(1050,630,'自由训练')
 }
 if(baseline)tap(640,657);else tap(775,483);
 if(host==='wx'&&!baseline)assert(!taps.at(-1).source.stopped,'training reset clipped the menu tap');
 advance(5);seen('木桩');tap(640,69);advance();seen('持防');
 if(host==='wx'&&!baseline){
  let pulses=0;ctx.wx.vibrateShort=()=>pulses++;
  seen('防');assert(!labels.has('弹'));tap(640,69);advance();seen('反击');tap(640,69);advance();seen('弹反');
  advance(127);touch('Start',937,585);
  if(bad)touch('End',937,538);
  else touch('Move',937,551);
  advance(11);seen('处决');seen('弹反！');
  if(!bad){touch('Move',937,511);touch('End',937,511)}
  assert.equal(pulses,1);advance(62);seen('处决');tap(937,585);advance(22);
  assert(!labels.has('旋踢处决')&&!labels.has('−18'));advance(6);
  seen('旋踢处决');seen('−18');advance(44);assert.equal(pulses,1);
  tap(640,69);advance();seen('木桩');
  touch('Start',937,585);advance(12);seen('破');tap(1179,592);touch('End',937,585);
  advance(24);assert([...labels].some(v=>v.startsWith('破防拳')));
  tap(640,69);advance();seen('持防')
 }
 if(!baseline)assert(!menuMusic.active,'lobby music overlaps combat');
 if(host==='tt'&&!baseline)assert(audioStarts>=3,'training music not scheduled');
 if(host==='tt'&&!baseline){
  const full=screen.height;
  const slow=()=>{for(let i=0;i<68;i++){clock+=1000/50;advance()}};
  slow();assert.equal(screen.height,720);assert.equal(layers.length,0);
  advance(1160);assert.equal(screen.height,full,'sustained recovery restores HD');
  slow();assert.equal(screen.height,720)
 }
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
 assert.equal(screens,0);assert.equal(files.filter(n=>n==='Drum.glb').length,host==='wx'?1:0);
 assert.equal(files.filter(n=>!['Drum.glb','Finery.bin','Strike.bin','Jubilee.bin'].includes(n)).length,wxMode?35:0);
 assert.equal(files.filter(n=>n==='Strike.bin').length,wxMode?1:0,'combat lettering loaded once on demand');
 assert.equal(files.filter(n=>n==='Jubilee.bin').length,mobileRank||host==='tt'?1:0,'streamers only for a win');
 assert.equal(files.filter(n=>n==='Finery.bin').length,wxMode?1:0,'costumes load once on first use, even across context restore');
  for(const name of ['ChargeRing.bin','Boiling.bin','Gale.bin'])assert.equal(files.filter(n=>n===name).length,wxMode?1:0);
 tap(640,387);advance();seen('持防');
 if(wxMode)handlers.Hide();else{ctx.document.hidden=true;handlers.visibilitychange()}
 const background=draws;advance(50);assert.equal(draws,background);
 if(wxMode)handlers.Show();else{ctx.document.hidden=false;handlers.visibilitychange()}
 advance();seen('继续游戏');tap(751,490);advance();seen('训练场');
 assert(menuMusic.active,'lobby music resumes');
 if(host==='tt')assert.equal(screen.height,bad?1200:1080,'home restores HD');
 tap(1040,630);advance(37);seen('开始挑战');
 tap(915,364);advance(85);seen('第 1 局');assert.equal(queue.length,1);
 tap(739,67);advance();seen('继续游戏');
 tap(751,490);advance();tap(1030,270);advance(66);tap(1008,633);advance();
 if(host==='wx'&&mobileRank){
  seen('正在连接排位服');
  socket.open();socket.closed({code:1008,reason:'login-required'});advance(55);
  assert.equal(renewals,1);socket.open();socket.receive({type:'waiting',fill:5500});
  advance();seen('已进入排位队列  ·  0 秒  ·  优先真人，超时陪练补位');
  socket.error();advance();seen('排位连接中断，请返回重试');
  tap(1008,633);advance();seen('只等真人');
  tap(657,646);advance();seen('✓ 只等真人');
  tap(1008,633);advance();socket.open();
  assert.equal(socket.messages[0].auto,false);
  socket.receive({type:'waiting'});advance(970);seen('取消匹配');
  socket.closed({code:1008,reason:'already-playing'});advance();
  seen('同一账号已在对局或排队，请返回重试')
  continue
 }
 seen('取消匹配');advance(599);seen('取消匹配');
 for(let i=0;i<310&&labels.has('取消匹配');i++)advance();
 seen('进阶人机  ·  第 1 局');advance(85);seen('羊肚菌   CPU');
 tap(739,67);advance();seen('继续游戏');tap(35,362);advance();seen('羊肚菌   CPU')
}
