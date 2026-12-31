// Create offline QA fixtures. Simulate wx and tt input and file APIs, not GL.
const fs=require('node:fs');
const html=fs.readFileSync('Play.html','utf8');
fs.mkdirSync('work',{recursive:true});
const shim=`
const wxSocial={exports:{}};
(function(module){${fs.readFileSync('mini/social.js','utf8')}})(wxSocial);
const on={},wx={
 createCanvas(){return this.a++?document.createElement('canvas'):document.querySelector('#game')},a:0,
 createImage(){throw Error('image requested')},
 getWindowInfo(){return {windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:devicePixelRatio}},
 getFileSystemManager(){return {readFileSync(name){return Uint8Array.from(atob(window.pack[name]),c=>c.charCodeAt(0)).buffer}}},
 getStorageSync(k){return k==='pot2-guide-v1'&&window.repeatVisit?1:''},setStorageSync(){},onTouchStart(fn){on.down=fn},onTouchMove(fn){on.move=fn},
 onTouchEnd(fn){on.up=fn},onTouchCancel(fn){on.cancel=fn},onWindowResize(fn){on.resize=fn},onHide(fn){on.hide=fn},onShow(fn){on.show=fn}
};
`;
const touch=`
 const emit=(kind,id,x,y)=>on[kind]({changedTouches:[{identifier:id,clientX:fit[0]+fit[2]*x,clientY:fit[1]+fit[2]*y}]});
 const tap=(x,y)=>{emit('down',91,x,y);emit('up',91,x,y);if(front.crossing())tick(.6);render(0)};
 render(0);check(front.current()==='welcome','new player invitation');
 tap(C-170,517);check(front.atHome(),'skip introduction');
 tap(W*.81,632);tap(W*.714+140,483);check(lessonRun.step===0,'replay guide');
 tap(C+389,166);check(mode==='home','leave lesson');
 tap(W*.81,632);tap(W*.714+224,586);check(cut.demo===1,'preview');
 tick(1.9);render(0);check(cut.moment==='tooth'&&cut.frame.loose,'3D tooth');
 tap(C,320);check(mode==='home'&&pref.played===0,'preview exit');tap(W*.81,632);tap(W*.714-140,483);check(mode==='play'&&duel.training,'training');
 emit('down',1,135,567);emit('move',1,188,539);tick(.47);
 check(duel.p[0].z<0&&duel.p[0].x>-1,'diagonal');
 emit('down',2,W-101,592);tick(.13);check(duel.p[0].atk&&stick,'multitouch');
 emit('up',2,W-101,592);emit('cancel',1,188,539);check(!stick,'cancel');
 on.hide();on.show();check(mode==='pause','auto pause');render(0);tap(C,387);check(mode==='play','resume');
 tick(.6);emit('down',2,W-343,585);tick(.22);check(duel.p[0].guard,'block');emit('up',2,W-343,585);
 tap(W-265,493);tick(.5);check(duel.p[0].atk.id==='flare','super');
 start(true);render(0);emit('down',1,135,567);emit('move',1,135,577);
 check(stick.dz>0&&stick.dz<.03,'smooth deadzone');emit('move',1,135,638);
 tap(W-232,617);emit('up',1,135,638);tick(.05);
 check(duel.p[0].dash&&duel.p[0].dz>.99,'release before next frame preserves dash direction');
 start(true);duel.input('jab');tick(.36);check(drill.label.includes('距离还差'),'whiff feedback');
 duel.p[0].x=-.94;duel.p[1].x=.94;duel.p[1].hp=3;duel.input('jab');tick(.2);
 check(drill.total===3&&duel.p[0].combo===0,'overkill excluded, dummy breaks combo');
 home();render(0);tap(311,66);tap(C+230,258);tap(C+140,596);
 start();change('play');duel.cpu=false;render(0);
 duel.p[0].x=-.94;duel.p[1].x=.94;duel.p[1].hp=52;duel.input('jab');tick(.25);
 check(!cut&&duel.p[1].hp===45&&!duel.focusEnabled,'slow toggle keeps damage');
 home();render(0);tap(311,66);tap(C+230,258);tap(C+140,596);start();check(duel.focusEnabled,'slow restored');
 start(true);render(0);tap(C,69);tick(.25);check(duel.practice===1&&duel.p[1].guard>.14,'guard dummy');
 tap(C,69);tick(1.4+moves.heavy[0]-.095);render(0);check(duel.lesson.phase==='windup','cue');
 emit('down',7,W-343,585);tick(.19);render(0);emit('up',7,W-343,585);
 check(duel.lesson.phase==='reply','perfect defense');tap(C+99,67);tick(.55);tap(C,387);
 tap(W-101,592);tick(.48);render(0);check(duel.lesson.phase==='success'&&duel.report.converts===1,'touch counter after pause');
 tap(C,69);check(duel.practice===3,'parry training');render(0);
 tap(C,69);check(duel.practice===0&&!duel.report.attempts,'free training reset');
 for(const [hp,moment] of [[52,'tooth'],[27,'nose'],[7,'']]){
  start();change('play');duel.cpu=false;
  duel.p[0].x=-.94;duel.p[1].x=.94;duel.p[1].hp=hp;
  render(0);tap(W-101,592);tick(.47);render(0);
  check(cut&&cut.moment===moment,'trigger '+moment);
  if(moment){
   check(mode==='play'&&duel.time<.2,'slow time');
   on.hide();on.show();render(0);tap(C,387);check(mode==='play','slow resume');
   tap(W-101,592);tick(.72);render(0);check(!cut&&duel.p[0].atk.id==='hook','queued attack')
  }else{
   check(mode==='cinema','finish');tap(W-64,44);check(mode==='pause','touch pause finish');
   const stamp=cut.t;tick(.5);tap(C,387);check(mode==='cinema'&&stamp===cut.t,'touch resume finish');
   for(let j=0;j<11;j++){
    tap(W-101,592);tick(.30);check(mode==='cinema'&&cut&&!cut.replay,'button mashing cannot skip')
   }
   tick(.4);render(0);check(mode==='result','result after full cut');
   tap(414,664);tick(1.36);render(0);check(cut.replay,'replay');
   check(cut.frame.pressure>.98,'contact hold');
   tick(.215);render(0);check(cut.frame.pressure===1,'dent through withdrawal');
   tick(.26);render(0);check(cut.frame.pressure===1,'flat after withdrawal');
   tick(.46);render(0);check(cut.frame.fly>0&&cut.frame.fly<1&&cut.frame.pressure===1,'KO launch');
   tick(.53);render(0);check(cut.frame.fly===1&&!cut.out,'KO offscreen');
   tick(CUT_END-2.8);render(0);check(mode==='result'&&scores[0]===1&&camera.dist===18,'one result');
   check(flownOut(duel.p[1])&&!flownOut(duel.p[0])&&!duel.splash,'no return or splash on KO')
  }
 }
 start();change('play');duel.cpu=false;
 duel.p[0].z=duel.p[1].z=0;duel.p[0].x=R-2.13;duel.p[1].x=R-.40;duel.p[1].hp=16;
 render(0);tap(W-101,592);tick(.27);tap(W-101,592);tick(.43);render(0);
 check(cut&&cut.out&&cut.after===1&&cut.move==='hook','last point ring-out');
 tick(2.53);render(0);check(cut.frame.fly===0&&cut.frame.pressure===1&&cut.frame.victim[13]<0,'sink with dent');
 tick(1.3);render(0);check(mode==='result'&&duel.splash&&duel.reason==='落锅','splash');
 tap(414,664);tick(2.82);render(0);check(cut.replay&&cut.out&&cut.frame.fly===0,'replay keeps dunk');
 tap(C,300);check(scores[0]===1,'replay does not score again');
`;
const keys=`
 const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code}));
 const release=code=>window.dispatchEvent(new KeyboardEvent('keyup',{code}));
 for(const skin of [0,1]){
  pref.skin=skin;start(true);duel.p[0].x=-.93;duel.p[1].x=.93;duel.p[0].z=duel.p[1].z=0;
  key('KeyA');release('KeyA');tick(.22);render(0);
  check(sin(duel.p[0].dir)>.999,'subframe tap preserves lock');
  key('KeyA');tick(.08);render(0);
  check(duel.p[0].x<-1.17&&sin(duel.p[0].dir)>.999,'backpedal while facing target');
  key('KeyI');release('KeyI');tick(.47);render(0);
  check(duel.p[1].hp<MAX_HP&&sin(duel.p[0].atk.dir)>.999&&apparitions.length,'ultimate ignores backward input');
  tick(.65);release('KeyA');render(0);
  check(sin(duel.p[0].dir)>.999,'lock retained after cast');
  home()
 }
 const previousMatches=pref.played;
 pref.skin=0;home();action('demo');tick(1.38*3+CUT_END+.1);check(mode==='home'&&pref.played===previousMatches,'demo');
 for(const skin of [0,1])for(const s of [-1,1])for(const dist of [1.98,2.28]){
  // Simulate a finisher after the players have circled each other. The
  // attacker must enter from their HUD side, not the raw world-X side.
  const q={ax:0,az:0,bx:-s*dist,bz:0,ex:-s*dist,ez:0,move:skin?'cyclone':'fin',attacker:s>0?0:1,skin,other:1-skin,before:13,after:0,reason:'击倒'};
  openCut(true,q);tick(.9);const glove=cut.frame.glove[0];
  check(cut.frame.pressure===0,'no premature dent');
  tick(.36);render(0);const peak=cut.frame;
  check(s*peak.cheek[3]>.98&&s*(peak.glove[0]-glove)>.32,'correct side and fist travel');
  check(Math.abs(peak.glove[0]-peak.cheek[0])<.16,'contact alignment');
  tick(.34);check(cut.frame.pressure===1&&s*(peak.glove[0]-cut.frame.glove[0])>.15,'glove clears dent');
  tick(.28);render(0);check(cut.frame.pressure===1&&gl.getError()===gl.NO_ERROR,'no spring');
  const localDent=f=>{
   const origin=mul(mul(f.victim,mat(0,.56)),f.bPose.Torso);
   const u=f.cheek.slice(0,3).map((x,i)=>x-origin[12+i]);
   return [0,3,6].map(j=>u[0]*f.axes[j]+u[1]*f.axes[j+1]+u[2]*f.axes[j+2])
  };
  const ref=localDent(peak);
  for(let j=0;j<20;j++){
   tick(.045);const f=cut.frame;
   check(f.pressure===1&&localDent(f).every((x,i)=>abs(x-ref[i])<.001),'imprint follows head')
  }
  const [x]=project(cut.frame.bx,1,0);
  check(cut.frame.fly===1&&s*(x-C)>C+camera.zoom*2,'offscreen in punch direction');
  home()
 }
 key('Space');tick(1.3);check(mode==='play','start');key('Escape');
 check(mode==='pause','pause');key('Escape');tick(.06);check(mode==='play','resume');
 for(let i=0;i<2;i++){let rng=i?515:60;duel.rand=()=>((rng=rng*16807%2147483647)/2147483647);tick(67);check(mode==='result','result');if(!i){key('Space');tick(1.5)}}
 const snapshot=JSON.stringify([scores,pref.played,pref.wins]);
 action('replay');tick(.48);check(mode==='cinema'&&cut.replay,'replay');key('Escape');
 const mark=cut.t;tick(.7);check(mode==='pause'&&cut.t===mark,'pause cut');
 key('Escape');tick(.06);render(0);key('Space');render(0);
 check(mode==='result'&&camera.dist===18&&snapshot===JSON.stringify([scores,pref.played,pref.wins]),'skip and stats');
 check(done&&scores[1]===2,'best of three');key('Escape');check(mode==='home','return');key('Tab');check(front.current()==='select'&&pref.skin===0,'open selector');
 tick(.68);key('Tab');tick(.3);key('Enter');check(front.current()==='shop','locked fighter');
 front.restoreWallet({...front.wallet(),journal:{...front.wallet().journal,bank:50000}});
 front.handle('item/2');front.handle('buy');front.handle('buy');
 const receipt=localStorage.getItem('pot2-role');
 check(JSON.parse(receipt).jade&&!JSON.parse(receipt).morel,'independent jade unlock');
 front.handle('item/2');front.handle('pick');tick(.68);check(pref.skin===2&&front.atHome(),'jade selected');
 front.handle('swap');front.handle('item/1');front.handle('store');front.handle('item/2');
 front.handle('buy');check(localStorage.getItem('pot2-role')===receipt,'single charge');
 front.handle('item/1');front.handle('buy');front.handle('pick');tick(.68);key('KeyT');tick(.026);check(duel.training&&duel.p[0].skin===1,'swap');
 key('KeyG');check(duel.practice===1,'keyboard trainer');key('KeyG');key('KeyG');check(!duel.practice,'normal trainer');
 key('KeyD');tick(.47);window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyD'}));key('KeyI');tick(.434);
`;
const arts=`
 const tap=(x,y)=>{
  pointer(81,fit[0]+x*fit[2],fit[1]+y*fit[2],1);
  pointer(81,0,0,-1);if(front.crossing())tick(.6)
 };
 const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code}));
 pref.audio=false;pref.skin=0;reduced=false;home();render(0);
 const prior=pref.played;
 tap(W*.81,632);render(0);tap(W*.714+75,586);tick(.74);render(0);
 check(mode==='showcase'&&artPage===0&&apparitions.filter(p=>!p.echo).length===2,'two gauntlets');
 tick(2.27);render(0);
 check(artPage===1&&apparitions.filter(p=>p.skin&&!p.echo).length===2,'two boots');
 tick(2.27);render(0);
 check(artPage===2&&apparitions.filter(p=>p.skin===6&&!p.echo).length===1,'jade single punch');
 tick(1.58);check(mode==='home'&&pref.played===prior,'free demo');
 for(const skin of [0,1,2])for(const facing of [-1,1]){
  pref.skin=skin;start();duel.cpu=false;change('play');
  duel.p[0].chi=100;duel.p[0].x=-facing*3;duel.p[1].x=facing*3;
  duel.input('super',0,[facing,0]);tick(.47);render(0);
  check(apparitions.length===(skin===2?1:6)&&apparitions.every(p=>p.skin===(skin===2?6:skin)),'strike and trails');
  if(facing===1&&typeof gl.drawingBufferWidth==='number'){
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,pixels=new Uint8Array(w*h*4);
   gl.clearColor(.5,.5,.5,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   drawPhantoms(camera,apparitions.map(p=>({...p,echo:1})));
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   let low=255,high=0;
   for(let i=0;i<pixels.length;i+=4){
    low=Math.min(low,pixels[i],pixels[i+1],pixels[i+2]);
    high=Math.max(high,pixels[i],pixels[i+1],pixels[i+2])
   }
   check(low>=126&&high>140,'trails emit light without darkening the background');
   check(gl.getParameter(gl.DEPTH_WRITEMASK)&&gl.getParameter(gl.BLEND_DST_RGB)===gl.ONE_MINUS_SRC_ALPHA,'trail state restored')
  }
  tick(1.1);render(0);check(duel.p[1].hp===MAX_HP&&!apparitions.length,'whiff ends cleanly');
  start();duel.cpu=false;change('play');scores=[1,0];
  duel.p[0].chi=100;duel.p[0].x=-facing;duel.p[1].x=facing;duel.p[1].hp=8;
  duel.input('super',0,[facing,0]);tick(.75);
  check(done&&mode==='cinema'&&cut.special&&!cut.replay&&cut.s===1,'local clinch stays left');
  tick(1.26-cut.t);render(0);check(apparitions.length===1&&cut.frame.pressure===1,'special close-up');
  key('Space');key('Enter');key('KeyR');tap(C,310);check(mode==='cinema','no early result');
  key('Escape');const saved=cut.t;tick(1);check(mode==='pause'&&cut.t===saved,'pause in slow motion');key('Escape');
  tick(CUT_END-cut.t-.035);render(0);tap(W-101,592);
  check(cut&&mode==='cinema'&&!buttons.some(b=>b.id==='start'),'last frames protected');
  tick(.06);render(0);
  check(!cut&&mode==='result'&&done&&scores[0]===2&&flownOut(duel.p[1]),'champion after final frame');
  action('replay');tick(.67);key('Space');
  check(!cut&&mode==='result'&&scores[0]===2,'explicit replay skip')
 }
 // Both fighters share the insert cooldown, but HP, visuals and critical KOs take priority.
 start();change('play');duel.cpu=false;
 // Isolate the cooldown scenario from a random potato, heal or unfinished bite.
 duel.nextBoil=99;
 const strike=(id,hp,move='jab')=>{
  const f=duel.p[id],e=duel.p[1-id];
  for(const p of duel.p){p.z=p.vx=p.vz=p.hit=p.guard=p.dash=p.iframes=p.chain=p.perfect=0;p.atk=null;p.x=p.i?.96:-.96}
  e.hp=hp;f.chi=100;duel.input(move,id,[id?-1:1,0]);tick(move==='jab'?.2:.77);render(0)
 };
 strike(0,52);check(cut&&cut.moment==='tooth','first insert');tick(.9);
 strike(0,27);check(!cut&&duel.p[1].hp===20,'one insert per flurry');
 strike(1,52);check(!cut&&duel.p[0].hp===45,'shared cooldown');
 tick(3.4);strike(1,27);check(cut&&cut.moment==='nose','insert rearmed');tick(.99);
 strike(0,7);check(cut&&!cut.moment&&mode==='cinema','KO bypasses cooldown');
 start();change('play');duel.cpu=false;strike(0,59,'super');
 check(!cut&&duel.p[1].hp<=45,'no second slow shot after ultimate');
 // A decisive event preempts an insert. It owns a fresh full clock.
 start();change('play');duel.cpu=false;
 duel.p[0].x=-.96;duel.p[1].x=.96;duel.p[1].hp=52;
 duel.input('jab');tick(.19);check(cut&&cut.moment==='tooth','insert');
 duel.p[1].hp=0;duel.finish(0,'击倒');tick(.19);
 check(mode==='cinema'&&!cut.moment&&cut.t<.20,'finish takes priority');
 key('Escape');key('KeyR');action('home');check(mode==='pause'&&cut,'pause menu locked');
 window.hotpotBack();check(mode==='cinema','back resumes finish');
 tick(CUT_END-cut.t-.05);check(mode==='cinema'&&cut,'full finish protected');
 tick(.07);check(!cut&&mode==='result'&&scores[0]===1,'single finish result')
`;
const layout=`
 const send=(x,y,kind,id=21)=>pointer(id,fit[0]+x*fit[2],fit[1]+y*fit[2],kind);
 const tap=(x,y)=>{send(x,y,1);send(x,y,-1);if(front.crossing())tick(.6);render(0)};
 const drag=(x,y,u,v)=>{send(x,y,1);send(u,v,0);send(u,v,-1);render(0)};
 pref.audio=false;delete pref.pad;livePad=null;home();render(0);
 tap(311,66);tap(C-148,596);check(mode==='layout'&&currentPad().length===6,'open editor');
 drag(135,567,223,505);drag(C,103,C+146,103);
 check(currentPad()[0].r===136.5&&currentPad()[0].x===223,'resize stick');
 drag(W-101,592,W-460,349);tap(C+197,102);
 check(currentPad()[1].r===68.25,'resize jab');
 tap(W-138,102);check(mode==='settings','save');tap(C+140,596);
 pref.pad=read().pad;livePad=null;
 check(currentPad()[1].x===W-460&&currentPad()[0].r===136.5,'reload stored pad');
 tap(W*.81,632);tap(W*.714-140,483);tick(.1);render(0);send(223,505,1);send(305,505,0);
 check(stick&&stick.x===223&&stick.dx>.98&&stick.dx<=1,'stick distance');
 send(W-460,349,1,22);tick(.06);
 check(duel.p[0].atk.id==='jab'&&stick,'relocated multitouch');
 send(305,505,-1);send(W-460,349,-1,22);tick(.35);render(0);
 tap(C+99,67);check(mode==='pause'&&!buttons.some(b=>['layout','slow','motion','finishCam'].includes(b.id)),'minimal pause');
 const stamp=duel.time;tick(2);check(duel.time===stamp,'pause frozen');
 tap(C+111,490);tap(311,66);tap(C-148,596);
 check(mode==='layout'&&editor.from==='settings','settings editor');
 tap(102,108);check(currentPad()[0].x===135,'reset preview');
 tap(270,46);check(mode==='settings'&&currentPad()[0].x===223,'cancel preserves');
 tap(C-148,596);tap(261,108);tap(W-138,102);tap(C+140,596);tap(W*.81,632);tap(W*.714-140,483);
 check(mode==='play'&&currentPad()[0].x===W-223,'mirror');
 send(460,349,1);check(fingers[21]==='jab'&&!stick,'left hand punch');send(460,349,-1);
 send(W-223,505,1);check(stick&&stick.x===W-223,'right hand stick');send(W-223,505,-1);
 home();render(0);tap(311,66);tap(C-148,596);tap(102,108);
 const savedW=W;
 for(const width of [1280,1692,1480]){
  W=width;
  const list=readPad(pref.pad);
  for(let i=0;i<6;i++){
   const p=list[i];p.x=width-21;p.y=H+33;p.r=padDefs[i][5]*1.5;
   arrange(list,i);
   for(const a of list){
    check(a.x-a.r>=15&&a.x+a.r<W&&a.y-a.r>153&&a.y+a.r<H,'edge');
    check(!list.some(b=>a!==b&&intersects(a,b)),'separate buttons')
   }
  }
 }
 W=savedW;tap(W-138,102);
 check(currentPad()[0].r===91&&currentPad()[1].x===W-101,'saved reset');
 tap(C-148,596);drag(W-101,592,W-120,587);tap(C+197,102);tap(C+197,102);
`;
const audio=`
 pref.audio=true;pref.music=true;audioOn();
 check(context&&mixer,'Web Audio initialization');
 start();change('play');duel.cpu=false;
 duel.p[0].x=-.94;duel.p[1].x=.94;duel.p[0].z=duel.p[1].z=0;
 duel.p[1].braced=1.42;tick(.18);
 duel.input('jab');tick(.17);render(0);
 check(sparks.some(e=>e.skin===3)&&mixer.cache.block,'guard geometry and block sample');
 keys.KeyU=true;tick(.38);duel.input('jab');tick(.32);render(0);
 check(duel.p[1].hp===MAX_HP-11&&sparks.some(e=>e.skin===2)&&mixer.cache.crack,'crush response');
 check(mixer.cache.bass&&mixer.cache.kick&&mixer.cache.lute&&mixer.playing,'score');
 action('music');check(!mixer.playing&&mixer.enabled,'mute music');
 action('audio');check(!mixer.playing&&!mixer.enabled,'mute all');
 action('audio');action('music');check(mixer.playing,'unmute');
 pause();check(!mixer.playing,'pause BGM');action('pause');check(mixer.playing,'resume BGM');
 tick(.61);render(0);check(!sparks.length,'impact cleanup');
 for(let i=0;i<bank.queue.length;i++)warmSound();
 check(bankReady&&Object.keys(bank.pcm).length===bank.queue.length,'pre-rendered samples loaded');
 start(true);tick(.1);check(mixer.style===1,'training arrangement');
 for(const skin of [0,1,2]){
  pref.skin=skin;start(true);own().x=-.95;duel.p[1].x=.95;
  duel.input('jab',1);duel.input('dash',0,[1,0]);tick(.126);duel.input('heavy');tick(.14);
  check(mixer.cache[['ignite','flurry','vortex'][skin]],'counter windup voice');
  tick(.25);
  check(mixer.cache[['detonate','thunder','leafburst'][skin]],'counter impact voice')
 }
 pref.skin=0;
 start();scores=[1,1];change('play');tick(.1);check(mixer.style===2,'tiebreak arrangement');
 start();duel.time=51;change('play');tick(.1);check(mixer.style===2,'last ten seconds arrangement');
 start();change('play');duel.cpu=false;duel.p[0].x=-.94;duel.p[1].x=.94;
 duel.input('jab');tick(.26);duel.input('jab');tick(.30);duel.input('jab');tick(.26);
 check(mixer.cache.jab&&mixer.cache.hook&&mixer.cache.upper,'distinct combo samples');
 start(true);duel.setPractice(2);tick(1.4+moves.heavy[0]-.09);duel.input('dash',0,[0,1]);tick(.15);
 check(mixer.cache.slip&&duel.lesson.phase==='reply','dodge has its own cue');
 start(true);duel.setPractice(1);tick(.3);duel.input('jab');tick(.18);
 check(drill.label.includes('被挡')&&drill.label.includes('伤害 0'),'guard coach');
 start(true);duel.p[0].x=-.94;duel.p[1].x=.94;duel.p[0].z=duel.p[1].z=0;
 duel.input('jab');duel.input('jab');duel.input('heavy');tick(1.04);
 check(mixer.cache.drive&&duel.p[1].hp===MAX_HP-32,'combo ender sound');
 const jadeSounds=[],originalHit=mixer.hit;
 mixer.hit=function(id,...args){jadeSounds.push(id);return originalHit.call(this,id,...args)};
 pref.skin=2;start(true);duel.p[0].x=-.94;duel.p[1].x=.94;
 duel.input('jab');tick(.26);duel.input('jab');tick(.30);duel.input('jab');tick(.26);
 check(['jab','hook','upper'].every(id=>jadeSounds.includes(id)),'Jade shares combo impacts');
 start(true);duel.p[0].x=-1;duel.p[1].x=1;duel.p[0].chi=100;
 duel.input('super');tick(.57);render(0);
 mixer.hit=originalHit;
 check(jadeSounds.includes('gale')&&jadeSounds.includes('finish'),'Jade wind and shared finisher');
 pref.skin=0;
 note(520,680,.17,.2,'sine',.23);pause();check(!mixer.voices.size,'paused voices cleared');
 action('pause');action('home');check(!mixer.voices.size,'no pending stingers');
 start();change('play');duel.cpu=false;duel.p[1].hp=5;duel.p[0].x=-1;duel.p[1].x=1;
 duel.p[0].chi=100;let finishes=0;const hit=mixer.hit.bind(mixer);
 mixer.hit=(id,...rest)=>{if(id==='finish')finishes++;hit(id,...rest)};
 duel.input('super');tick(.7);check(lockedFinish()&&finishes===0,'no early KO boom');
 tick(1.3);check(finishes===1,'one KO contact');tick(3);check(mode==='result'&&finishes===1,'no second KO boom');
 check(mixer.playing,'music active on automatic results');
 const frameRequest=window.requestAnimationFrame;
 window.requestAnimationFrame=()=>{};
 try{
  const mark=duel.fxTime,score=scores.join();
  for(let n=0;n<40;n++){
   const beat=mixer.step;mixer.next=context.currentTime+.01;
   frame(20000+n*16);check(beat!==mixer.step,'music scheduled even between result draws')
  }
  check(duel.fxTime===mark&&score===scores.join(),'music does not advance result simulation')
 }finally{window.requestAnimationFrame=frameRequest}
 action('music');check(!mixer.playing,'result honors music mute');
 action('music');check(mixer.playing,'result unmute');
 hidden=true;blur();check(!mixer.playing,'result hidden stops music');hidden=false;groove();
 check(mixer.playing,'music resumes after return to results');
 action('home');check(mixer.voices.size===0&&!mixer.playing,'result jingle cleared');
 for(const out of [false,true])for(const attacker of [0,1]){
  home();action('settings');
  if(pref.finishCam)action('finishCam');
  check(!loadSettings().finishCam&&pref.slowMo,'finish setting persists separately');
  action('back');start();change('play');duel.cpu=false;
  const a=duel.p[attacker],b=duel.p[1-attacker],side=attacker?-1:1;
  a.z=b.z=0;a.x=side*(out?R-2.09:-.94);b.x=side*(out?R-.15:.94);b.hp=out?19:4;
  duel.input('heavy',attacker);tick(.8);
  check(duel.finishShot&&!cut&&mode==='play'&&mixer.playing,'disabled camera bypass');
  tick(1.6);render(0);action('replay');
  check(mode==='result'&&!cut&&scores[attacker]===1&&mixer.playing,'score and music without camera');
  check(duel.reason===(out?'落锅':'击倒'),'same end condition')
 }
 home();action('settings');action('finishCam');check(loadSettings().finishCam,'re-enable saved');
 action('home');
`;
const gestures=`
 pref.audio=false;
 // The TT menu debounces duplicate deliveries for 250 ms of real time.
 // Advance its clock with the test instead of the CPU's render speed.
 const wallTime=Date.now,epoch=wallTime();
 if(douyin)Date.now=()=>epoch+Math.round(now*1000);
 const point=(identifier,x,y)=>({identifier,clientX:fit[0]+fit[2]*x,clientY:fit[1]+fit[2]*y});
 const send=(kind,id,x,y)=>on[kind]({changedTouches:[point(id,x,y)]});
 const tap=(id,x,y)=>{send('down',id,x,y);send('up',id,x,y)};
 const setup=()=>{start(true);duel.p[0].x=-.94;duel.p[1].x=.94;duel.p[0].z=duel.p[1].z=0;render(0)};
 setup();send('down',10,W-232,617);tick(.35);render(0);
 check(own().dashWindow>0&&!own().dash&&!own().secondDash,'held button only rolls once');
 send('up',10,W-232,617);tap(11,W-232,617);tick(.04);render(0);
 check(own().secondDash&&own().cd>1.7&&!own().dashWindow,'second touch enters long cooldown');
 tap(12,W-232,617);tick(.35);render(0);check(!own().dash&&own().cd>1,'no third roll');
 setup();
 send('down',1,135,567);
 on.down({changedTouches:[point(2,W-232,617)],touches:[point(1,135,489),point(2,W-232,617)]});
 send('up',1,135,489);tick(.04);check(duel.p[0].dz<-.99,'simultaneous stick update and dash');
 for(const reverse of [true,false]){
  setup();const batch=[point(2,W-232,617),point(1,135,491)];
  on.down({changedTouches:reverse?batch.reverse():batch});tick(.03);
  check(duel.p[0].dz<-.99&&abs(duel.p[0].dx)<.001,'stick and dash on same touch start')
 }
 for(const reverse of [true,false]){
  setup();const batch=[point(2,W-101,592),point(1,74,567)];
  on.down({changedTouches:reverse?batch.reverse():batch});
  send('up',1,74,567);send('up',2,W-101,592);tick(.15);render(0);
  check(sin(duel.p[0].dir)>.99&&duel.p[1].hp===MAX_HP-7,'auto-facing jab with backward thumb on same-frame release')
 }
 setup();send('down',1,135,567);send('move',1,92,516);send('up',1,92,516);tick(.28);
 check(sin(duel.p[0].dir)>.999,'diagonal flick preserves lock');
 send('down',4,135,567);send('move',4,138,568);send('up',4,138,568);tick(.05);
 check(sin(duel.p[0].dir)>.999,'no drift in joystick dead zone');
 send('down',5,135,567);
 on.down({changedTouches:[point(6,W-101,592)],touches:[point(5,199,567),point(6,W-101,592)]});
 send('up',5,199,567);send('up',6,W-101,592);tick(.15);render(0);
 check(duel.p[1].hp===MAX_HP-7&&sin(duel.p[0].dir)>.99,'jab faces the opponent with forward input');
 // WX uses guard swipes for the timed lift. TT still breaks a guard
 // with the same gesture. Run the shared suite on both platforms.
 if(wechat){
  setup();duel.setPractice(1);send('down',81,W-343,585);tick(.105);
  send('move',81,W-343,504);send('up',81,W-343,504);tick(.36);render(0);
  check(own().liftCD>0&&!own().atk&&duel.p[1].hp===MAX_HP,'missed lift cannot turn into a guard break');
  for(const sign of [1,-1]){
   start();change('play');duel.cpu=false;duel.focusEnabled=false;
   const [a,b]=duel.p;a.x=-sign*.96;b.x=sign*.96;a.z=b.z=0;
   duel.input('jab',1);tick(.16);duel.input('jab',1);tick(.27);duel.input('heavy',1);
   for(let j=0;j<120;j++){
    if(b.atk?.id==='fin'&&b.atk.m[0]-b.atk.age<=.06)break;
    tick(1/120)
   }
   check(a.hp===MAX_HP-15&&b.atk?.id==='fin'&&!b.atk.fired,'third hit window');
   send('down',82,W-343,585);send('move',82,W-343,503);send('up',82,W-343,503);
   tick(.11);render(0);
   check(b.knee===1&&hudArt.get('guard').key.includes('处决')&&fx.some(e=>e.type==='deflect'),'deflection and execution prompt');
   tick(.25);tap(83,W-343,585);tick(.33);render(0);
   check(a.atk?.id==='execute'&&!hudArt.get('guard').key.includes('处决'),'rotating boot');
   tick(.09);render(0);
   check(a.hp===MAX_HP-15&&b.hp===MAX_HP-18&&fx.filter(e=>e.type==='impact'&&e.id==='execute').length===1,'one kick impact');
   tick(.92);render(0);check(!a.atk&&!b.knee,'recover from lift')
  }
 }else for(const stop of ['hold','up','cancel','back','pause']){
  setup();duel.setPractice(1);send('down',81,W-343,585);tick(.105);
  send('move',81,W-343,504);check(!duel.p[0].atk,'no premature guard break');
  if(stop==='back')send('move',81,W-343,574);
  if(stop==='up'||stop==='cancel')send(stop,81,W-343,504);
  if(stop==='pause'){pause();action('pause')}
  tick(.36);
  check(duel.p[1].hp===(stop==='hold'?MAX_HP-11:MAX_HP),'early swipe '+stop)
 }
 setup();send('down',3,135,567);send('down',3,W-101,592);tick(.03);
 check(!duel.p[0].atk&&stick.id===3,'duplicate touch id cannot own a second button');
 send('down',4,W-101,592);send('down',5,W-101,592);tick(.55);
 check(duel.p[1].hp===MAX_HP-7,'two fingers on same button produce one strike');
 setup();send('down',7,W-343,585);send('down',8,W-343,585);send('cancel',7,W-343,585);
 tick(.2);check(duel.p[0].guard>=.14,'cancel one finger preserves second guard');
 if(wechat)tap(32,W-101,592);
 else{send('move',8,W-343,519);send('move',8,W-343,485)}
 send('up',8,W-343,wechat?585:485);
 tick(.08);check(duel.p[0].atk?.id==='crush'&&!duel.p[0].buffer,'one gesture one break');
 setup();duel.setPractice(1);send('down',9,W-343,585);tick(.22);
 send('move',9,W-350,571);tick(.03);check(!duel.p[0].atk,'small guard jitter ignored');
 if(wechat)tap(33,W-101,592);else send('move',9,W-343,514);
 send('up',9,W-343,wechat?571:514);tick(.36);
 check(duel.p[1].hp===MAX_HP-11,'gesture breaks guard');
 setup();duel.setPractice(2);tick(1.4+moves.heavy[0]-.095);send('down',9,W-343,585);tick(.18);
 if(wechat)tap(34,W-101,592);else send('move',9,W-345,503);
 send('up',9,W-345,wechat?585:503);tick(.44);
 check(duel.report.converts===1&&duel.lesson.phase==='success','touch counter');
 setup();duel.input('jab',1);duel.input('dash',0,[1,0]);tick(.126);render(0);
 check(own().perfect&&hudArt.get('heavy').key.includes('反')&&!hudArt.get('jab').key.includes('反'),'only heavy shows dodge counter');
 tap(11,W-101,592);tap(12,W-101,592);tap(13,W-149,465);tick(1.5);render(0);
 check(duel.p[1].hp===MAX_HP-[32,30,29][own().skin],'normal touch combo after perfect dodge');
 setup();duel.setPractice(2);tick(1.4+moves.heavy[0]-.09);duel.input('dash',0,[0,1]);tick(.15);render(0);
 tap(13,W-149,465);tick(.5);render(0);
 check(duel.lesson.phase==='success'&&duel.lesson.heavy,'tap heavy for dodge counter in training');
 const oldSkin=pref.skin,oldReduced=reduced;
 let haptics=0;
 wx.vibrateShort=()=>{haptics++};
 for(const skin of [0,1,2])for(const miss of [false,true]){
  pref.skin=skin;setup();reduced=false;
  const sign=skin===1?-1:1;
  own().x=-sign;duel.p[1].x=sign;
  duel.input('jab',1);duel.input('dash',0,[sign,0]);tick(.126);render(0);
  if(miss)duel.p[1].x=sign*3.85;
  const before=haptics;
  tap(13,W-149,465);tick(.15);render(0);
  check(own().atk?.dodgeCounter&&camera.counter>0&&fx.some(e=>e.type==='start'&&e.dodgeCounter),'counter load '+skin);
  check(haptics===before&&!recentCounter(0,.6),'never celebrate a predicted hit');
  tick(.175);render(0);
  check(duel.p[1].hp===MAX_HP-(miss?0:16)&&haptics===before+(miss?0:1),'one confirmed counter '+skin);
  check(!!recentCounter(0,.6)!==miss,'counter impact only on contact');
  tick(.14);render(0);tick(.38);render(0);tick(.42);render(0);
  check(!kick&&!camera.counter&&!own().atk,'counter cleanup '+skin)
 }
 setup();reduced=true;own().perfect=.77;tap(15,W-149,465);tick(.16);render(0);
 check(!camera.counter&&!camera.sx&&haptics===3&&recentCounter(0,.6),'reduced motion retains damage only');
 setup();reduced=false;own().perfect=.83;own().parried=true;tap(16,W-101,592);tick(.17);render(0);
 check(!recentCounter(0,.6)&&haptics===3&&own().atk?.reply,'parry retains its original response');
 delete wx.vibrateShort;pref.skin=oldSkin;reduced=oldReduced;
 setup();tap(11,W-343,585);tick(.024);check(duel.p[0].guard>0,'sub-frame guard tap');tick(.16);check(!duel.p[0].guard,'no sticky guard');
 setup();send('down',1,135,567);send('down',2,W-343,585);on.cancel({changedTouches:[]});tick(.02);
 check(!stick&&!defending()&&!duel.p[0].guard,'system cancel all');
 setup();
 const thumb=point(31,206,567),guard=point(32,W-343,585);
 on.down({changedTouches:[guard,thumb],touches:[guard,thumb]});
 check(stick?.dx>.99&&defending(),'two independent contacts');
 on.up({changedTouches:[],touches:[guard]});
 check(!stick&&defending()&&moveAxis().every(v=>!v),'lost thumb end retains held guard only');
 on.move({changedTouches:[guard],touches:[guard]});
 on.up({changedTouches:[guard],touches:[]});
 check(!defending()&&!stick,'last normal touch end clears guard');
 setup();send('down',31,135,567);
 for(const [x,y] of [[-90,567],[0,738],[272,567],[105,390]]){
  send('move',31,x,y);
  const {dx,dz}=stick;
  for(let i=0;i<12;i++)send('move',31,x,y);
  check(abs(dx-stick.dx)+abs(dz-stick.dz)<.00001,'repeated touch samples cannot move the neutral point');
  send('move',31,135,567);
  check(!stick.dx&&!stick.dz,'returning from the phone edge is neutral')
 }
 send('move',31,157,567);check(stick.dx>.18&&stick.dx<.23,'fine thumb pressure');
 send('move',31,73,595);check(stick.dx<-.88&&stick.dz>.4,'diagonal retreat on the next sample');
 send('up',31,73,595);check(moveAxis().every(v=>!v),'no release tail');
 send('down',31,12,396);check(!stick.dx&&!stick.dz,'floating start next to the inset');
 send('move',31,75,396);check(stick.dx>.99,'floating right flick');
 send('move',31,12,396);check(!stick.dx&&!stick.dz,'floating home point');
 send('up',31,12,396);
 setup();send('down',31,206,567);send('move',31,497,503);
 send('move',31,345,503);check(stick.dx<-.55,'reverse a long drag without returning to the bezel');
 send('down',31,135,567);check(!stick.dx&&!stick.dz,'reused id resets an orphaned anchor');
 on.down({changedTouches:[guard],touches:[guard]});
 check(!stick&&defending(),'new contact prunes a thumb when its up was lost');
 on.cancel({changedTouches:[],touches:[]});
 check(!stick&&!defending(),'empty contact list releases all controls');
 setup();change('intro');send('down',33,74,567);tap(34,W-101,592);change('play');tick(.05);
 check(stick?.dx<-.99&&own().x<-.99&&!own().atk,'carry only direction across the countdown');
 send('up',33,74,567);tick(.1);
 check(!stick&&own().speed<.01,'release brakes the walk cycle');
 setup();send('down',3,W-149,465);tick(.26);render(0);
 check(duel.p[0].atk.charged&&!duel.p[0].atk.fired,'held heavy commits to charge');
 send('up',3,W-149,465);tick(.5);check(duel.p[1].hp===MAX_HP-22,'charged heavy releases once');
 setup();tap(3,W-149,465);tick(.46);check(duel.p[1].hp===MAX_HP-17,'short tap stays normal');
 for(const skin of [0,1,2]){
  pref.skin=skin;setup();
  tap(31,W-101,592);tick(.18);render(0);
  check(own().chain===1&&own().chainTime>.75,'first link '+skin);
  tap(32,W-101,592);tick(.34);render(0);
  check(own().chain===2&&hudArt.get('heavy').key.endsWith(','+skin),'finisher badge '+skin);
  tap(33,W-149,465);tick(.14);render(0);
  check(own().atk?.id==='fin'&&fx.some(e=>e.type==='start'&&e.id==='fin'&&e.skin===skin),'finisher callout '+skin);
  tick(.4);render(0);
  check(duel.p[1].hp===MAX_HP-[32,30,29][skin]&&own().chain===0,'unique touch finish '+skin)
 }
 pref.skin=0;
 for(const fps of [12,24,60,120]){
  setup();tap(31,W-101,592);tap(32,W-101,592);tap(33,W-149,465);
  check(tapLabel().includes('拳 › 拳 › 重')&&tapLabel().includes('待出招 3'),'training input display');
  for(let n=0;n<fps;n++)update(1/fps);
  check(duel.p[1].hp===MAX_HP-32&&duel.p[0].best===3,'same-frame touch finisher '+fps)
 }
 setup();send('down',1,135,567);tap(7,W-101,592);tap(7,W-101,592);on.hide();on.show();action('pause');tick(.5);
 check(!stick&&!duel.p[0].atk&&duel.p[1].hp===MAX_HP,'no background buffered attacks');
 const resizeTo=(w,h)=>on.resize({size:{windowWidth:w,windowHeight:h}});
 setup();const old=fit;resizeTo(0,0);check(fit===old,'ignore zero-size transient');
 send('down',2,W-343,585);send('down',3,135,567);
 const t=duel.time;resizeTo(390,844);tick(.61);render(0);
 check(portrait&&mode==='pause'&&duel.time===t&&!stick&&!defending(),'portrait auto-pause');
 resizeTo(844,390);render(0);check(!portrait&&mode==='pause'&&W>1500,'landscape awaits explicit resume');
 tap(5,C,387);tick(.15);check(mode==='play'&&duel.time>t&&!duel.p[0].guard,'resume with clean input');
 start();change('play');duel.cpu=false;duel.p[0].x=-.94;duel.p[1].x=.94;duel.p[1].hp=4;
 duel.input('jab');tick(1.4);render(0);const stamp=cut.t;
 resizeTo(390,844);tick(1);resizeTo(844,390);render(0);
 check(mode==='pause'&&cut.t===stamp,'rotation freezes finish');
 tap(55,C,387);check(mode==='cinema','resume the rotated close-up');
 tick(CUT_END-stamp-.05);check(lockedFinish(),'full duration after rotation');
 tick(.1);check(mode==='result'&&scores[0]===1,'single result after rotation');
 if(douyin)Date.now=wallTime;
`;
const timing=`
 pref.audio=false;
 for(const skin of [0,1,2])for(const style of [0,1,2]){
  pref.skin=skin;start(true);duel.cosmetic=()=>(style+.2)/3;
  duel.input('dash',0,[0,1]);tick(.12);
  check(duel.p[0].dodgeStyle===style,'selected baked clip');render(0);
  tick(.2);check(!duel.p[0].dash,'recovered after dodge')
 }
 for(const dt of [.12,.086,.04,1/60]){
  start();change('play');duel.cpu=false;
  const before=duel.fxTime;
  openCut(false,{attacker:0,skin:0,other:1,ax:-1,az:0,bx:1,bz:0,before:46,after:39,move:'jab'},'tooth');
  cut.t=cut.length-dt*.75;update(dt);
  check(!cut&&abs(duel.fxTime+duel.acc-before-dt*(.75*.16+.25))<1e-6,'insert exit at fractional frame');
 }

 for(const fps of [12,24,30,60,90,120,144,0])for(const attacker of [0,1])
 for(const skin of [0,1])for(const out of [false,true]){
  pref.skin=skin;start();change('play');duel.cpu=false;
  const a=duel.p[attacker],b=duel.p[1-attacker],side=attacker?-1:1;
  a.z=b.z=0;a.x=side*(out?R-2.09:-.94);b.x=side*(out?R-.15:.94);b.hp=out?19:4;
  duel.input('heavy',attacker);
  const rate=fps||30,dt=1/rate;
  const jitter=[.12,.007,.016,.093,.041,.011,.074];
  for(let i=0;i<rate*2&&mode==='play';i++)update(dt);
  check(mode==='cinema'&&cut.out===out&&cut.attacker===attacker&&cut.t===0,'finish starts at zero');
  const snap=JSON.stringify(duel.finishShot);
  let n=0,total=0,lastDt=0,pressure=false,departure=false,paused=false;
  while(mode==='cinema'&&n<rate*5){
   if(!paused&&cut.t>=1.12){
    paused=true;const t=cut.t;pause();update(.12);action('restart');action('home');
    check(mode==='pause'&&cut.t===t,'pause preserves clock');action('pause')
   }
   lastDt=fps?dt:jitter[n%jitter.length];
   closeCut();action('restart');update(lastDt);n++;total+=lastDt;setCamera(lastDt);
   if(cut){
    pressure=pressure||cut.frame.pressure===1;
    departure=departure||(out?cut.frame.victim[13]<0:cut.frame.fly===1);
    check(Number.isFinite(cut.frame.bx+camera.zoom),'finite final pose')
   }
  }
  check(mode==='result'&&pressure&&departure&&paused,'contact and exit before result');
  check(total>=CUT_END-1e-8&&total<=CUT_END+lastDt+1e-8,'full duration at '+fps);
  check(scores[attacker]===1&&JSON.stringify(duel.finishShot)===snap,'single immutable finish');
  render(0);check(!wakes.length&&!apparitions.length,'no frozen trails at result');
  action('replay');update(.12);update(.12);update(.12);closeCut();
  check(mode==='result'&&scores[attacker]===1,'replay has no side effects')
 }
`;
const arena=`
 pref.audio=false;pref.finishCam=true;pref.slowMo=true;pref.reduce=false;reduced=false;
 const tap=(x,y)=>{pointer(65,fit[0]+x*fit[2],fit[1]+y*fit[2],1);pointer(65,0,0,-1);if(front.crossing())tick(.6);render(0)};
 home();render(0);tap(311,66);check(mode==='settings','settings entry');
 tap(C+220,180);check(!loadSettings().finishCam&&pref.slowMo,'persisted finish only');
 tap(C,258);check(!pref.slowMo&&!pref.finishCam,'independent slow');
 tap(C,258);tap(C,336);check(reduced&&!pref.finishCam,'motion separate');
 tap(C,336);window.hotpotBack();tick(.6);check(mode==='home','Android back from settings');
 let n=0;
 for(const skin of [0,1,2])for(const who of [0,1])for(let j=0;j<12;j++)for(const attack of ['jab','heavy','super']){
  pref.skin=skin;start();change('play');duel.cpu=false;
  const a=duel.p[who],b=duel.p[1-who],theta=j*PI/6,dx=sin(theta),dz=cos(theta);
  a.x=-.94*dx;a.z=-.94*dz;b.x=.94*dx;b.z=.94*dz;a.chi=100;b.hp=4;
  a.dir=theta;b.dir=theta+PI;
  duel.input(attack,who);tick(.68);
  const snap=JSON.stringify(duel.finishShot),air=attack==='super';
  check(!cut&&mode==='play'&&duel.winner===who&&duel.reason==='击倒','no cutaway '+attack);
  const pose=arenaKO(b);check(pose&&pose.air===air&&!flownOut(b),'correct arena outcome');
  if(air){
   check(pose.y>.1&&pose.t>0,'in flight');
   if(j===0){pause();tick(.21);check(arenaKO(b).t===pose.t,'pause preserves launch');action('pause')}
  }
  if(j===0&&who===0)render(0);
  tick(.72);
  const lastPose=arenaKO(b);
  if(air){
   const [x,y,k]=project(lastPose.x,lastPose.y+1.11,lastPose.z);
   check(flownOut(b)&&k>0&&(abs(x-C)>846+1.7*k||y<-1.7*k),'full exit even at 2.35:1 '+j+' '+x+' '+y);
   check(abs(dx)<.01||dx*(lastPose.x-b.x)>0,'correct launch side')
  }else check(!flownOut(b)&&lastPose.t===1&&hypot(lastPose.x,lastPose.z)<R-1.3,'on platform');
  tick(1.1);check(mode==='result'&&scores[who]===1&&flownOut(resultPlayers[b.i])===air,'settled result');
  check(snap===JSON.stringify(duel.finishShot),'immutable outcome');n++
 }
 check(n===216,'arena cases');
 start(true);duel.setPractice(1);tick(.26);
 // A settled pepper skips the boiling overlay. A moving guard with carrot
 // speed then draws directly after the particle shader, including at break.
 const defender=duel.p[1];
 duel.food.push({k:0,x:-2.8,z:-1,age:1,air:.7,sx:0,sy:0,sz:0});
 render(0);
 check(defender.guard&&gl.getError()===gl.NO_ERROR,'shield after settled food');
 duel.swallow(defender,1);
 defender.speed=.8;defender.mx=.45;defender.mz=-.89;
 render(0);
 check(drawFeast.sprites>0&&gl.getError()===gl.NO_ERROR,'shield after speed particles');
 for(let i=0;i<5;i++){
  const [a,b]=duel.p;a.x=-.94;b.x=.94;b.vx=0;
  duel.input('jab');tick(.16);render(0);
  check(gl.getError()===gl.NO_ERROR,'shield shards after particles '+i);
  check(b.shield===80-i*20&&fx.some(e=>e.type==='fracture'&&e.stage===i+1),'live damage stage '+i);
  if(i<4)tick(.49)
 }
 const dummy=duel.p[1];
 check(dummy.guardLock>1&&!dummy.guard,'broken shield');tick(.23);render(0);
 pause();const lock=dummy.guardLock;tick(.45);check(dummy.guardLock===lock,'guard lock frozen');action('pause');
 tick(1.8);check(dummy.guard&&dummy.shield===60,'reformed shield');render(0);
 console.log('216 arena outcomes, three super moves, 12 bearings and all 5 shield stages');
`;
const victory=`
 pref.audio=false;pref.slowMo=false;pref.reduce=false;reduced=false;
 const sampleWin=victoryPose,seen=[];
 victoryPose=(...args)=>{
  const m=sampleWin(...args);
  seen.push({skin:args[1],phase:args[2],height:m[13]});
  return m
 };
 let outcomes=0,replays=0;
 for(const skin of [0,1])for(const who of [0,1])for(const cinema of [false,true])for(const out of [false,true]){
  pref.skin=skin;pref.finishCam=cinema;start();change('play');duel.cpu=false;
  const a=duel.p[who],b=duel.p[1-who],sign=who?-1:1;
  a.x=sign*(out?R-2.09:-.96);b.x=sign*(out?R-.15:.96);a.z=b.z=0;
  b.hp=out?19:4;duel.input('heavy',who);seen.length=0;
  const clock=()=>cut?cut.t:duel.after;
  for(let i=0;i<740&&clock()<(cinema?WIN_CUT:WIN_START)+.4;i++)tick(1/120);
  render(0);
  const pose=seen[seen.length-1];
  check(!!cut===cinema&&duel.winner===who&&duel.reason===(out?'落锅':'击倒'),'winner and camera '+outcomes);
  check(pose&&pose.skin===a.skin&&pose.phase>=.399&&pose.phase<.42,'winner pose timing '+outcomes);
  check(a.skin===0?pose.height>.36:Math.abs(pose.height)<.001,'fighter specific pose '+outcomes);
  const stop=clock();pause();tick(.22);check(clock()===stop,'celebration paused');action('pause');
  tick(.64);render(0);
  check(seen[seen.length-1].phase>=1&&seen.every(p=>p.skin===a.skin),'winner only, final key held');
  tick(.3);check(mode==='result'&&scores[who]===1&&scores[1-who]===0,'result timing');outcomes++;
  if(cinema){
   seen.length=0;action('replay');tick(WIN_CUT+.45);render(0);
   check(cut&&cut.replay&&seen.length&&seen.every(p=>p.skin===a.skin),'replay pose');
   tick(.85);check(mode==='result'&&scores[who]===1,'no double score');replays++
  }
 }
 for(const tie of [false,true]){
  start();change('play');duel.cpu=false;duel.duration=.10;
  if(!tie)duel.p[1].hp=80;
  seen.length=0;tick(.83);render(0);
  check(duel.reason==='时间到'&&(tie?duel.winner===-1&&!seen.length:duel.winner===0&&seen.length>0),'timeout and draw')
 }
 console.log(outcomes+' victory poses, '+replays+' replays, pause, timeout and draw');
`;
const feast=`
 pref.audio=false;pref.finishCam=true;pref.slowMo=false;reduced=false;
 function dinnerTap(x,y){
  pointer(73,fit[0]+x*fit[2],fit[1]+y*fit[2],1);pointer(73,0,0,-1);if(front.crossing())tick(.6);render(0)
 }
 for(let i=0;i<7;i++){
  pref.skin=i%2;home();render(0);dinnerTap(W*.81,632);dinnerTap(W*.714-75,586);
  check(mode==='help'&&cookbook&&buttons.some(b=>b.id==='sample6'),'guide');
  dinnerTap(i===6?C:C-238+i%2*476,217+Math.floor(i/2)*99);
  check(duel.training&&duel.tasting&&duel.food[0].k===i,'tap samples '+i);
  tick(.29);render(0);tick(.5);render(0);tick(.36);render(0);
  const a=duel.p[0];check(a.eat&&a.eat.k===i,'open mouth '+i);
  const bite=a.eat.left;
  pause();tick(.52);render(0);check(a.eat.left===bite,'pause bite');action('pause');
  tick(.53);render(0);
  check(!a.eat&&a.flavour&&a.flavour.k===i,'bite complete '+i);
  const stamp=duel.time;pause();tick(.5);check(duel.time===stamp,'pause power up');action('pause');
  if(i===1){duel.input('dash',0,[1,0]);tick(.13);render(0);tick(.27)}
  if(i===3)check(a.hp===MAX_HP-10,'cabbage heal in training');
  if(i===4)check(a.chi===100,'corn refill in training');
  render(0);dinnerTap(C,164);check(duel.food[0]&&duel.food[0].k===(i+1)%7,'next taste');
  action('practice');check(!duel.tasting&&!duel.food.length&&!duel.p[0].buff.some(Boolean),'leave tasting')
 }
 pref.skin=0;start();change('play');duel.cpu=false;
 const [a,b]=duel.p;a.x=-.95;b.x=.95;a.z=b.z=0;
 duel.popFood(6,a.x,0,1).age=1.1;
 tick(.045);check(!!a.eat,'ring pickup');
 duel.input('jab',1);tick(.17);render(0);
 check(a.hit&&!a.eat&&!a.buff[6]&&duel.food.length===1&&duel.food[0].toss,'spat out on hit');
 a.x=-2.7;a.vx=0;b.x=duel.food[0].x;b.z=duel.food[0].z;
 tick(1.35);render(0);check(b.buff[6]>0,'other fighter ate it');
 for(const k of [0,1,2,5])duel.swallow(a,k);
 duel.input('dash',0,[1,0]);tick(.1);render(0);
 tick(.26);duel.input('heavy');tick(.22);render(0);
 home();check(duel.slots()===0&&!duel.p[1].buff[6],'return clears');
 // Real touch selections exercise the optional inspection camera and repeat bite.
 for(const k of [3,4]){
  home();action('menuBook');action('sample'+k);tick(1.75);render(0);
  dinnerTap(C+196,164);tick(.61);render(0);
  check(duel.closeTaste&&camera.zoom>138&&buttons.some(b=>b.id==='tasteAgain'),'inspection camera');
  const old=duel.p[0].buffAt[k];
  dinnerTap(C+196,280);check(duel.food.length===1&&duel.food[0].k===k,'repeat food');
  tick(1.73);render(0);check(duel.p[0].buffAt[k]>old&&drawFeast.sprites>0,'replayed instant '+k);
  dinnerTap(C+196,164);tick(.75);render(0);
  check(!duel.closeTaste&&camera.zoom<116,'restore view');
  action('practice');render(0);check(!drawFeast.sprites,'practice reset')
 }
 start();change('play');duel.cpu=false;duel.nextBoil=99;
 let submits=0,stream;
 const original=gl.bufferSubData;
 gl.bufferSubData=function(target,offset,verts){
  check(verts.every(Number.isFinite),'finite particle coordinates');
  submits++;stream=verts.slice();return original.call(gl,target,offset,verts)
 };
 for(const f of duel.p)for(const k of [0,1,2,5,6,3,4])duel.swallow(f,k);
 tick(.45);render(0);
 const full=drawFeast.sprites,before=stream,stamp=duel.time;
 check(submits===1&&full>180&&full<320&&stream.length===52*full,'two fully stacked fighters, one batch');
 pause();tick(.25);render(0);
 check(stamp===duel.time&&drawFeast.sprites===full&&before.every((x,i)=>x===stream[i]),'paused particles stable');
 action('pause');reduced=true;render(0);const low=drawFeast.sprites;
 check(low<full/2&&low>0,'reduced particles');
 reduced=false;tick(.04);render(0);check(!before.every((x,i)=>x===stream[i]),'particles advance');
 for(let i=0;i<2;i++)duel.input('dash',i,[i?1:-1,0]);
 tick(.108);const clipsSeen=[];
 for(let j=0;j<3;j++){
  for(const f of duel.p){check(f.dash>0,'dash '+j);f.dodgeStyle=j}
  render(0);clipsSeen.push(drawFeast.sprites);check(drawFeast.sprites<320,'no clipping at capacity')
 }
 tick(5.1);render(0);check(!drawFeast.sprites&&duel.p.every(f=>!f.buff.some(Boolean)),'expired effects leave no draws');
 const old=submits;render(0);check(submits===old,'no empty uploads');
 gl.bufferSubData=original;
 start();change('play');duel.cpu=false;
 const striker=duel.p[0];duel.swallow(striker,2);render(0);
 check(drawFeast.sprites===0,'beef has no idle shock');
 duel.input('heavy');tick(moves.heavy[0]-.012);render(0);check(drawFeast.sprites>=12,'beef impact');
 tick(.88);render(0);check(!drawFeast.sprites,'beef impulse ends');
 duel.swallow(striker,6);render(0);check(drawFeast.sprites>0,'crown');
 duel.finish(0,'时间到');render(0);check(!drawFeast.sprites,'no residual on KO');home();
 {
  pref.skin=0;reduced=false;start();change('play');duel.cpu=false;duel.nextBoil=99;
  const [player,other]=duel.p,readRing=()=>ringState(player,duel.time);
  render(0);check(readRing().units===0&&!readRing().ready,'ring starts empty');
  player.chi=35;other.chi=12.4;render(0);tick(.058);render(0);
  check(readRing().units>0&&readRing().units<35,'partial refill');
  const n=readRing().units;pause();tick(.24);render(0);
  check(readRing().units===n,'paused charge');action('pause');
  tick(.17);render(0);check(readRing().units===35&&ringState(other,duel.time).units===12.4,'independent charges');
  for(const [x,z] of [[0,1],[1,0],[0,-1],[-1,0]]){
   player.x=player.z=0;other.x=2*x;other.z=2*z;tick(1/120);render(0);
   check(readRing().units===35&&cos(readRing().dir-Math.atan2(x,z))>.999999&&cos(ringState(other,duel.time).dir-readRing().dir)<-.999999,'rings follow opponents');
  }
  player.chi=99.95;render(0);tick(.23);render(0);
  check(!readRing().ready&&readRing().units<100,'fraction below ready');
  player.chi=100;render(0);
  check(readRing().ready&&readRing().units===100,'ready on first frame');
  duel.input('super',0,[-1,0]);tick(.04);render(0);
  check(player.chi===0&&!readRing().ready&&readRing().units===0&&readRing().flash>.8,'spend pulse');
  check(readRing().dir===player.atk.dir,'cast heading');
  tick(.62);render(0);check(readRing().flash===0,'pulse ends');
  reduced=true;player.chi=100;render(0);
  check(readRing().ready&&readRing().pulse===0&&readRing().flash===0,'reduced mode');
  reduced=false;home();
 }
 {
  start();change('play');duel.cpu=false;duel.nextBoil=99;
  check(drawBoil.emitters>200&&drawBoil.spray>7,'simmer loaded');
  const food=duel.popFood(0,.33,1.32,-.96);
  for(const age of [0,popTime*.55,popTime-.001,popTime,popTime+.001,.33,.61,.72,.86]){
   food.age=age;const point=dishPoint(food);render(0);
   check(point.every(Number.isFinite),'finite pop');
   if(age<=popTime)check(point[0]===food.sx&&point[2]===food.sz,'rise in place');
   if(age===.33)check(point[1]>1.4&&point[0]>food.sx&&point[0]<food.x,'spray to arena');
   if(age===food.air)check(Math.abs(point[0]-food.x)+Math.abs(point[2]-food.z)<.0001,'same landing')
  }
  food.age=.13;const held=now;pause();tick(.22);render(0);
  check(held===now&&food.age===.13,'paused bubbling');
  action('pause');reduced=true;render(0);tick(.24);render(0);
  check(food.age>.34,'reduced flight');reduced=false;
  const spit={...food,toss:true,air:.46,age:.1};
  check(dishPoint(spit)[0]!==spit.sx,'spit never waits for a bubble');
  home()
 }
 console.log('7 menu picks, 7 pauses, 7 retrials, interrupt, replay, stacks '+full+', reduced '+low+', dodge '+clipsSeen);
`;
const online=`
 pref.audio=false;
 front.handle('search');tickQueue(0);
 check(match.wait>=10000&&match.wait<=15000,'bot deadline');
 front.back();tickQueue(16000);
 check(mode==='home'&&!match&&!bot,'cancel prevents bot');
 front.handle('search');tickQueue(0);
 net={ranked:true,page:'queue',seat:0};
 receiveArena({type:'round',seat:0,skins:[0,1],scores:[0,0],round:1,seed:7,duration:60});
 tickQueue(16000);
 check(!match&&net.page==='fight'&&mode==='intro'&&!bot,'human match owns the round');
 receiveArena({type:'go'});
 receiveArena({type:'score',scores:[2,0],done:true,forfeit:true});
 receiveArena({type:'left',complete:true});
 receiveArena({type:'rating',me:{tier:'青铜',points:20,wins:1,losses:0}});
 update(.04);render(.04);
 check(net.page==='finished'&&net.rating.points===20,'opponent disconnected before final snapshot');
 action('leave');check(mode==='home'&&!net,'return from rank');
 home();
 const rings=drawCharge,write=text;
 let bodies=0,labels=0,crossed=0;
 drawCharge=(a,b,v)=>{
  if(net?.page==='fight'){
   const x=f=>project(f.x,f.y,f.z)[0];
   if(first&&mode==='intro')check(x(own())<C&&x(duel.p[1-net.seat])>C,'open with the local fighter on the left');
   if(x(own())>x(duel.p[1-net.seat]))crossed++;
   bodies++
  }
  rings(a,b,v)
 };
 text=(x,y,label,...rest)=>{
  if(y===33&&/我方$|对手$/.test(label)){
   check((x<C)===label.endsWith('我方'),'health label on local side');
   labels++
  }
  write(x,y,label,...rest)
 };
 for(const seat of [0,1]){
  lobby();
  receiveArena({type:'round',seat,skins:[1,1],scores:[1,0],round:2,seed:24,duration:60});
  const [a,b]=duel.p,other=duel.p[1-seat];
  other.chi=100;own().chi=37;
  render(1/120);
  const baseZoom=camera.zoom;
  check(!duel.footwork&&camera.unit===1&&camera.figure===1&&duel.radius===BASE_R&&stageView()===camera,'no offer means old server and old scale');
  check(a.x<0&&b.x>0&&!hudRight(seat)&&hudRight(other.i)&&own().i===seat,'local HUD, unchanged seats');
  keys.KeyD=true;check(moveAxis()[0]===(seat?-1:1),'forward key per seat');delete keys.KeyD;
  check(ringHistory.has(own())&&!ringHistory.has(other),'local meter only');
  receiveArena({type:'go'});
  const state=JSON.stringify(duel),draw=drawCharge;
  const echo=[[0,0,false],[0,0,false]];
  echo[seat]=[0,1,false,'dash'];
  let dash;
  drawCharge=(...args)=>{dash=own().dash;draw(...args)};
  stick={dx:0,dz:1};action('dash');stick=null;
  sendKeys();
  check(net.wire.join()==='0,1,false'&&net.axis[1]===0,'preserve dash direction on release');
  update(1/120);render(1/120);
  check(dash===duel.dashSpan&&!own().dash&&controlPose().z>own().z,'roll before echo');
  update(1/120);render(1/120);
  check(dash>0&&dash<duel.dashSpan,'distinct local substep');
  check(JSON.stringify(duel)===state,'unchanged simulation');
  receiveArena(echo);update(1/120);render(1/120);
  check(own().dash&&fx.filter(e=>e.type==='dash').length===1,'no second roll effect');
  drawCharge=draw;
  check(ringHistory.has(own())&&!ringHistory.has(other),'stable local ring through prediction');
  const [left,right]=net.play.view.p;
  const before=crossed;
  left.x=1;right.x=-1;render(1/60);
  check(crossed>before&&!hudRight(seat)&&hudRight(other.i)&&own().i===seat&&scores[0]===1,'fighters cross but HUD never swaps');
  check(left.x===1&&right.x===-1&&duel===net.play.game,'view coordinates stay out of prediction');
  keys.KeyA=true;check(moveAxis()[0]===(seat?1:-1),'screen left stays left after a crossover');delete keys.KeyA;
  left.x=right.x=3.9;left.z=-.91;right.z=1;render(1/60);
  left.x=-.01;right.x=.01;render(1/60);
  check(!hudRight(seat)&&hudRight(other.i),'no swap on overlap');
  event({type:'super',i:other.i});
  render(1/60);
  check(!ringHistory.has(other),'no remote meter flash');
  for(let i=0;i<125;i++)pace(1/120);
  check(quality.hz===120&&quality.fps===120,'120 Hz pacing');
  const k=fit[2],width=W;
  for(let i=0;i<70;i++)pace(1/30);
  check(quality.tier===3&&fit[2]===k&&W===width,'adaptive resolution keeps touch targets');
  const wide={type:'round',seat,skins:[0,1],scores:[0,0],round:1,seed:25,duration:60,ordered:true,biteCancel:true,comboRules:true,paced:true,wideRing:true};
  receiveArena(wide);
  check(duel.wideRing&&!duel.footwork&&!net.play.preview.footwork,'older wide server retains its contact rules');
  receiveArena({...wide,footwork:true});
  check(duel.footwork&&net.play.preview.footwork,'planted footwork in both simulation and prediction');
  render(1/120);
  const v=stageView();
  check(duel.radius===R&&camera.unit===.5&&baseZoom===84&&camera.zoom===53&&v.zoom===camera.zoom*2,'neutral opening framing');
  check(camera.figure===1.18&&v.figure===camera.figure,'wide fighter and shadow share a separate render scale');
  receiveArena({type:'go'});
  const me=own(),old=[me.x,me.z],idle=duel.p[1-seat],sign=seat?-1:1;
  const mark=()=>{
   const [x,y]=project(0,0,0);
   const point=(u,w)=>{
    const [px,py,k]=project(sign*u,0,w);
    return [(px-x)/camera.zoom,(py-y)/camera.zoom,k/camera.zoom]
   };
   return [x,y,...point(-3.5,2.7),...point(idle.x,idle.z)]
  };
  const anchors=mark();
  const planted=()=>check(camera.figure===1.18&&mark().every((p,j)=>abs(p-anchors[j])<1e-6),'pot centre pinned, drops and idle feet share just the lens scale');
  const preview=net.play.view.p[seat];
  preview.x=idle.x;preview.z=idle.z-1.7;render(.04);
  check(camera.zoom===53,'unconfirmed input cannot move the lens');
  [preview.x,preview.z]=old;
  for(let i=0;i<12;i++){
   const t=i*PI/6;
   me.x=(R-.04)*cos(t);me.z=(R-.04)*sin(t);
   render(1/30);planted()
  }
  check(camera.zoom<50,'separating pulls back');
  for(const [x,z] of [[0,0],[R-.1,.4],[-2.7,6.3]]){
   const k=v.zoom/(1+(v.y*v.s-(z/2-v.z)*v.c)/v.dist);
   const [sx,sy]=project(x,0,z);
   check(abs(sx-C-(x/2-v.x)*k-v.sx)+abs(sy-360-((z/2-v.z)*v.s+v.y*v.c)*k-v.sy)<.001,'shadow contact at both scales')
  }
  me.x=idle.x-sign*1.72;me.z=idle.z;
  for(let i=0;i<60;i++)setCamera(1/60);
  const close=camera.zoom;
  check(close>57&&close<59,'close combat pushes in');planted();
  for(let i=0;i<24;i++){
   me.x=idle.x+1.72*cos(i*PI/12);me.z=idle.z+1.72*sin(i*PI/12);me.y=sin(i*PI/24);
   setCamera(1/60);planted();
   check(abs(camera.zoom-close)<.001,'constant spacing: no pumping on orbit, jump or crossover')
  }
  me.x=-sign*8.6;me.y=0;
  first=true;render(1/120);
  check(camera.zoom<close&&camera.zoom>close-.16,'resize does not snap a moving lens');
  reduced=true;render(1/30);
  check(camera.zoom===53&&camera.sy===0,'reduced motion keeps a fixed view');
  [me.x,me.z]=old;reduced=false;
  const sent=[],pad=currentPad();
  net.socket={readyState:1,send(raw){sent.push(JSON.parse(raw))},close(){}};
  const thumb=pad[0],tap=(i,p,offset=0)=>pointer(i,fit[0]+fit[2]*p.x,fit[1]+fit[2]*(p.y+offset),1);
  const quick=id=>{tap(92,pad.find(p=>p.id===id));pointer(92,0,0,-1)};
  own().eat={k:3,x:own().x,z:own().z,left:BITE};
  tap(91,thumb,thumb.r*.78);quick('dash');pointer(91,0,0,-1);quick('jab');
  check(sent.length===3&&sent[0].a==='dash'&&sent[0].z===1&&sent[2].a==='jab'&&sent[2].z===0,'tap inputs preserve axes');
  check(!sent[1].a&&!sent[1].x&&!sent[1].z&&!sent[1].g,'release immediately neutralizes the server axis');
  update(1/120);render(1/120);
  check(controlPose().dash&&net.pressed.jab>now&&net.pressed.dash>now,'short taps visible with ordered server');
  check(!controlPose().eat&&own().eat,'interrupt eating without mutating the confirmed bite');
  quick('dash');update(1/120);render(1/120);
  check(net.coolUntil>now,'early roll shows remaining cooldown');
  home()
 }
 drawCharge=rings;text=write;
 check(bodies>=12&&labels>=8&&crossed>=2,'projected both seats, crossovers and fixed health labels');
 const rates=[30,60,120].map(hz=>{
  start(true);const [a,b]=duel.p;
  render(0);a.x=-R+.2;
  for(let n=0;n<hz/5;n++)setCamera(1/hz);
  const zoom=camera.zoom;
  pause();setCamera(.12);check(camera.zoom===zoom,'pause freezes the lens');action('pause');
  for(let n=0;n<hz;n++)setCamera(1/hz);
  check(camera.zoom>43&&camera.zoom<45,'bounded long shot');
  a.x=-.84;b.x=.84;a.z=b.z=R-.25;
  for(let n=0;n<hz;n++)setCamera(1/hz);
  check(camera.zoom>49&&camera.zoom<50&&project(0,3*camera.figure,.25-R)[1]>130&&project(0,0,R+1.3)[1]<685,'lip framing clears clock and charge ring');
  home();return zoom
 });
 check(max(...rates)-min(...rates)<1e-6,'same lens response at 30, 60 and 120 Hz');
`;
const signal=`
 lobby();receiveArena({type:'round',ticket:'test',seat:1,skins:[0,1],scores:[0,0],round:1,seed:70,duration:60,ordered:true});
 receiveArena({type:'go'});net.link.rtt=182;net.link.frameAt=null;
 update(.03);render(.03);
 check(net.link.level(Date.now())===2,'high latency warning');
 keys.KeyD=true;sendKeys();keys.KeyD=false;keys.KeyA=true;sendKeys();
 check(net.wire[0]===1,'instant 2P reversal');
 keys.KeyA=false;keys.KeyU=true;sendKeys();keys.KeyU=false;sendKeys();
 check(!net.wire[2]&&!net.wire[0],'instant release')`;
const recovery=signal+`;
 receiveArena({type:'hold',ms:10000});update(.02);render(.02);
 check(net.wait.peer&&!buttons.length,'opponent wait overlay')`;
const names=`
 lobby();
 const players=['七彩野生蘑菇大王','蓝莓芝士小拳手A'];
 receiveArena({type:'round',names:players,seat:1,skins:[0,1],scores:[1,0],round:2,seed:24,duration:60});
 receiveArena({type:'go'});
 const writeName=text;
 let countNames=0;
 text=(x,y,label,...args)=>{
  if(y===33&&players.includes(label)){
   check(players[+(x<C)]===label,'player nickname on correct side');
   countNames++
  }
  writeName(x,y,label,...args)
 };
 update(.04);render(.04);check(countNames>=2,'both game nicknames visible')`;
const wardrobe=`

 pref.skin=0;home();front.handle('shop');front.handle('tab/1');
 const drawKit=studio.draw,uniform4f=gl.uniform4f,frames=new Map();
 studio.draw=function(call,...args){
  if(!/^(Hero|Jade)/.test(call.name))return drawKit(call,...args);
  check(call.dye?.style&&call.w===call.h,'one fitting camera for all colours');
  const key=call.dye.role+'-'+call.h;
  const frame=[];
  gl.uniform4f=function(loc,...v){if(frame.length<2)frame.push(v);return uniform4f.call(gl,loc,...v)};
  try{drawKit(call,...args)}finally{gl.uniform4f=uniform4f}
  // Remove the rail's intentional focus magnification. Compare the actual
  // camera scale and the large preview's planted boot position.
  const zoom=call.track?.s||1;
  const signature=[frame[0][0]/zoom,frame[1][1]/zoom,call.h>100?frame[1][2]:0].map(v=>v.toFixed(6)).join();
  if(frames.has(key))check(signature===frames.get(key),'skin changed body size or footing '+key);
  frames.set(key,signature)
 };
 front.restoreWallet({...front.wallet(),journal:{...front.wallet().journal,bank:50000}});
 const initial=front.coins();
 for(let i=0;i<3;i++){
  front.handle('browse/'+i);
  front.handle('item/0');buttons=[];render(0);
  for(let j=3;j<6;j++){
   front.handle('item/'+j);front.handle('purchase');
   check(front.loadout(i)===j*10,'outfit '+i+j);
   front.handle('purchase');buttons=[];render(0)
  }
 }
 check(frames.size>=6,'full-size and thumbnail previews');
 studio.draw=drawKit;
 front.handle('tab/2');
 for(let j=1;j<6;j++){
  front.handle('item/'+j);front.handle('purchase');buttons=[];render(0);
  check(front.loadout(0)===50+j,'glove '+j)
 }
 check(initial-front.coins()===36900,'one charge per item');
 for(let i=0;i<3;i++){
  pref.skin=i;start(true);render(0);duel.input('jab');tick(.12);render(0);home()
 }
 front.handle('shop');front.handle('tab/1');front.handle('item/5');render(.4);render(0)
`;
const sculpt='('+require('./sculptqa.js').toString()+')();';
const picker='('+require('./pickerqa.js').toString()+')();';
const hall='('+require('./hallqa.js').toString()+')();';
const inkQA='('+require('./inkqa.js').toString()+')();';
const strike='('+require('./strikeqa.js').toString()+')();';
const daily=`
 start(true);duel.p[0].x=-.94;duel.p[1].x=.94;duel.input('jab');tick(.3);
 check(front.wallet().journal.hits===1,'real training punch');
 home();front.handle('daily');front.handle('claim/0');front.handle('claim/0');
 check(front.coins()===510,'first task paid once');
 front.progress('super');render(.4);render(0)`;
const growth=`
 home();front.handle('welcome');render(.4);render(0);action('guide');
 check(lessonRun.step===0,'tutorial');action('skipGuide');check(mode==='home','skip');
 for(let i=0;i<3;i++){
  pref.skin=i;front.handle('training');action('guide');render(0);
  keys.KeyD=true;tick(.92);keys.KeyD=false;
  check(lessonRun.step===1,'approach '+lessonRun.step);action('jab');tick(.24);action('jab');tick(.63);
  check(lessonRun.step===2,'double jab '+lessonRun.hits);
  for(let k=0;k<140&&duel.lesson.phase!=='windup';k++)tick(.025);
  tick(.135);action('dash');tick(.65);
  check(lessonRun.step===3,'dodge '+duel.lesson.phase);action('super');tick(2.3);
  check(lessonRun.step===4,'ultimate '+i);action('tryBout');
  check(mode==='intro'&&duel.level===0,'first challenge');home()
 }
 front.handle('sign');render(.4);render(0)`;
const profile=`
 home();pref.skin=1;
 const w=front.wallet();w.career.xp0=500;w.career.net1=665;w.glove=4;w.items=['g4','s13'];w.looks=[0,3,0];w.morel=true;
 front.restoreWallet(w);ranks.me={name:'拳手5E368E',tier:'青铜',points:0,wins:14,losses:26};
 front.handle('profile');render(.4);render(0);
 check(buttons.some(b=>b.id==='rename'),'rename button');
 let confirmName,cancel;
 wx.showKeyboard=opts=>check(opts.maxLength===8,'nickname size');
 wx.onKeyboardConfirm=fn=>confirmName=fn;wx.onKeyboardComplete=fn=>cancel=fn;
 action('rename');cancel();check(!front.wallet().nickname,'keyboard cancel');
 action('rename');confirmName({value:'蓝莓芝士蘑菇拳王'});render(0);
 check(front.nickname()==='蓝莓芝士蘑菇拳王','rename confirmed');
 action('rename');confirmName({value:'拳手5E368E'});render(0)`;
const titles=`home();front.handle('profile');render(.4);render(0);front.handle('titles');buttons=[];render(.4);render(0)`;
const academy=`home();front.handle('training');render(.4);render(0);action('guide');render(0)`;
const foyer=`home();menuInset=170;render(.4);render(0)`;
const inbox=`home();front.handle('mail');render(.4);render(0)`;
const news=`home();front.handle('news');render(.4);render(0)`;
const article=news+`;action('ui:article/0');render(.4);render(0)`;
const social=`
 const shared=document.createElement('canvas');
 let receive;
 (function(wx){${fs.readFileSync('mini/openDataContext/index.js','utf8')}})({
  getSharedCanvas:()=>shared,onMessage:f=>receive=f,getFriendCloudStorage:o=>o.success({data:[
   {KVDataList:[{key:'arenaV1',value:JSON.stringify({tag:'xyz2345678912345',name:'云岭小霸王',tier:'青铜',wins:12,losses:16,points:80})}]},
   {nickname:'微信用户',KVDataList:[{key:'arenaV1',value:JSON.stringify({tag:'abc1234567891234',name:'苍山拳手',tier:'白银',wins:8,losses:2,points:140})}]}
  ]})
 });
 wx.getOpenDataContext=()=>({canvas:shared,postMessage:receive});
 friendsBoard.share({name:'拳手AB0123',tier:'青铜',points:20,wins:1,losses:0});
 home();front.handle('board');render(.4);render(0);
 check(friendsBoard.available(),'friend texture')`;
const wins=social+`;action('ui:tab/1');render(.4);render(0)`;
for(let [name,s] of Object.entries({growth,profile,names,signal,recovery,titles,academy,foyer,daily,inbox,news,article,social,wins,wardrobe,touch,keys,layout,arts,audio,timing,gestures,ttgestures:gestures,arena,victory,feast,online,sculpt,ink:inkQA,strike,picker,webpicker:picker,ttpicker:picker,hall,webhall:hall,tthall:hall})){
 const qa=`window.addEventListener('error',e=>console.log('QA error: '+e.error?.stack));
 function tick(sec){for(let i=0;i<Math.round(120*sec);i++){update(1/120);setCamera(1/120)}}
 function check(ok,msg){if(!ok)throw Error('QA: '+msg)}
 ${s}
 check(gl.getError()===gl.NO_ERROR,'WebGL drawing');
 console.log('SMOKE PASS ${name}');`;
 const reset="localStorage.removeItem('pot2-role');localStorage.removeItem('pot2');";
 const input=['ttgestures','ttpicker','tthall'].includes(name)?shim+'const tt=wx;':['touch','gestures','social','wins','strike','picker','hall','profile','names','signal','recovery'].includes(name)?shim:'';
 const fixture=html.replace('const module={exports:{}};',reset+'window.repeatVisit='+(name!=='touch')+';'+input+'const module={exports:{}};')
 .replace('function require(path){','function require(path){if(path==="./social.js")return wxSocial.exports;')
 .replace('function frame(ms){',qa+';function frame(ms){').replace('last=ms;update(dt);render(dt)','last=ms;render(0)');
 fs.writeFileSync('work/'+name+'QA.html',fixture
 .replaceAll("'pot2-role'","'pot2-test-"+name+"-wallet'")
 .replaceAll("'pot2-outfits'","'pot2-test-"+name+"-outfits'")
 .replaceAll("'pot2'","'pot2-test-"+name+"'")
 .replace("const inst=gl.getExtension('ANGLE_instanced_arrays');",name==='touch'?'const inst=null;':"$&"));
}
