// Real WebGL pixels, the running event lane and the frozen result snapshot.
// Used only by smoke.js; no debug controls in shipped clients.
'use strict';
module.exports=function strikeQA(){
 pref.audio=pref.music=pref.reduce=reduced=pref.slowMo=pref.finishCam=false;
 const w=640,h=360;
 check(screen.width>=w&&screen.height>=h,'strike viewport');
 function capture(draw){
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,1);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);draw();
  const px=new Uint8Array(w*h*4);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);
  check(!gl.getError(),'WebGL readback');return px
 }
 function different(a,b){
  let n=0;
  for(let i=0;i<a.length;i+=4)if(abs(a[i]-b[i])+abs(a[i+1]-b[i+1])+abs(a[i+2]-b[i+2])>19)n++;
  return n
 }
 const blank=capture(()=>{});
 function type(age,quiet=false){
  return capture(()=>{
   paper.frame(W,0,!quiet);c.clearRect();
   comic(c,W,quiet,'精准格挡！','guard',1,C,360,432,age,.78);
   ui.draw()
  })
 }
 const mark=type(.35),early=type(.044),late=type(.745);
 const covered=a=>different(a,blank),area=covered(mark);
 check(area>4850&&covered(type(0))===0&&covered(type(.78))===0,'live, before and after the print');
 check(covered(early)>100&&covered(early)<area*.83&&different(mark,early)>area*.51,'plate leads the letters');
 check(different(mark,late)>area*.58&&covered(late)>100,'eased departure');
 check(different(type(.29,true),type(.47,true))===0,'no glint sweep with motion disabled');
 const amount=(e,age=.21)=>capture(()=>{
  paper.frame(W,0,true);c.clearRect();
  damageType(e,C,400,age);ui.draw()
 });
 const jab={type:'impact',id:'jab',i:0,rx:1,rz:0,dealt:7,combo:1};
 const chip={...jab,type:'block',id:'heavy',i:1,dealt:4,durability:55};
 const crack={...jab,id:'heavy',big:true,broken:true,dealt:17};
 const light=amount(jab),heavy=amount(crack);
 check(covered(light)>220&&covered(heavy)>covered(light)*1.7,'slash numbers and break caption');
 check(covered(amount(chip))>100&&covered(amount({...chip,dealt:0}))===0,'chip damage only when HP was lost');
 check(covered(amount(jab,0))===0&&covered(amount({...jab,retired:.11},.25))===0,'number ease-in and early exit');
 for(const name of ['Foil','Curl']){
  const layer=t=>capture(()=>studio.draw({name,x:0,y:0,w:W,h:720,t:[1,0,0,1,0,0]},W,1,0,t,true));
  const a=layer(.12),b=layer(.51);
  check(covered(a)>430&&different(a,b)>850,'rotating foil '+name);
  check(different(a,layer(.12))===0,'deterministic clock '+name)
 }
 function fight(skin=0){
  pref.skin=skin;start();change('play');duel.cpu=false;
  const [a,b]=duel.p;a.x=-1.12;b.x=1.12;a.z=b.z=0;duel.facePair();
  return [a,b]
 }
 fight();event(chip);event({...jab,i:1});tick(.08);
 const [left,right]=fx.filter(e=>e.dealt);
 event(crack);
 check(left.retired>0&&right.retired===undefined,'retire just the previous number for this defender');
 const [a,b]=fight();a.chi=b.chi=100;
 duel.popFood(0,0,.5,.4);duel.input('super',0,[1,0]);duel.input('super',1,[-1,0]);tick(.19);
 const cards=()=>fx.map(e=>e.card).filter(Boolean);
 check(new Set(cards().map(o=>o.side)).size===3&&cards().some(o=>o.label==='辣椒出锅啦！'),'two casts plus food');
 render(0);
 check(cards().filter(o=>o.side).every(o=>o.w<W*.38),'reserve the middle during simultaneous casts');
 pause();const paused=now;tick(.4);check(paused===now,'pause freezes lettering');action('pause');
 const old=cards().find(o=>o.side===1);
 remember({type:'perfect',i:0,dodge:true});tick(.058);
 check(old.retired>0&&cards().some(o=>o.label==='精准闪避！'&&o.delay>0),'interrupt without restarting');
 fight();duel.input('jab');duel.tapGuard(1);tick(.26);
 check(cards().length===1&&cards()[0].side===-1&&cards()[0].label==='精准格挡！','parry has no duplicate guard');
 const [l,r]=duel.p;l.x=1.2;r.x=-1.2;duel.facePair();render(.016);
 check(cards()[0].side===-1&&!hudRight(0)&&hudRight(1),'launched call retains side on crossover');
 check(cards()[0].w>0&&cards()[0].w<=min(W*.327,464)*.841,'compact parry plate');
 remember({type:'super',i:0});check(cards().at(-1).side===1,'new local call stays on the left');
 const [actorAtEdge,other]=fight();remember({type:'super',i:0});tick(.21);render(0);
 for(const f of duel.p){
  const m=meshFor(f.skin).rig.FootL.world;
  check(abs(hypot(m[0],m[1],m[2])-.97*1.18)<.001,'wide match scales the actual rig '+f.i)
 }
 const word=cards()[0],wide=word.w;
 check(wide>min(W*.30,449)&&wide<=min(W*.456,651)*.841,'compact but legible special '+wide);
 actorAtEdge.x=-2.84*R/BASE_R;actorAtEdge.z=-2.75*R/BASE_R;
 tick(.15);render(.15);
 check(word.w<wide-20&&word.w>=275,'make room as the fighter moves into the corner '+[wide,word.w]);
 other.x=actorAtEdge.x;other.z=actorAtEdge.z;actorAtEdge.x=1.25;actorAtEdge.z=0;duel.facePair();
 tick(.16);render(.16);
 check(word.side===1&&word.w<wide-20&&word.w>=275,'make room for the opponent after a crossover');
 for(let skin=0;skin<3;skin++){
  for(const sore of [1,-1])for(const hp of [MAX_HP,marks.bruise,marks.tooth,marks.nose]){
   const {pose}=podiumPose(skin,hp,sore,true,false,.55);
   const ref={};expression(ref,hp,sore);
   for(const key of ['Mouth','Grimace','Incisor','Drip','BruiseL','BruiseR','CheekL','CheekR'])
    check((pose[key]===false)===(ref[key]===false),key+' follows the ring '+[skin,hp,sore]);
  }
  const at=t=>podiumPose(skin,MAX_HP,0,true,false,t-skin*.15);
  const pump=at(.51),bow=at(2.57),closed=at(1.74);
  check(pump.l+pump.r===1&&closed.l+closed.r===2&&bow.l+bow.r===0,'wink, blink, open '+skin);
  for(const key of ['Torso','Scarf','ArmL','ArmR','Cap','Mouth']){
   check(pump.pose[key].some((v,j)=>abs(v-bow.pose[key][j])>.005),'moving socket '+skin+' '+key)
  }
  // Isolate GPU-only movement by keeping every model matrix fixed.
  const actor=meshFor(skin);
  drawPodium(C,626,478,gear.appearance(skin,0),null,true,false,.51);
  const frozen=(t,eye)=>capture(()=>{
   gl.useProgram(meshP);gl.uniform4f(loc.ovation,t,1,eye,eye);
   actor.podium=true;actor(pump.root,pump.pose);actor.podium=false;
   gl.uniform4f(loc.ovation,0,0,0,0)
  });
  const base=frozen(1.11,0);
  const cloth=different(base,frozen(1.69,0)),eyes=different(base,frozen(1.11,1));
  check(cloth>16&&eyes>10,'independent cloth and eyelids '+[skin,cloth,eyes]);
  console.log('STRIKE actor '+skin+': scarf '+cloth+', eyelids '+eyes+' pixels');
 }
 // The low-detail silhouette used to cut right through the cheek as the
 // glove came away. Check the two actual draws of the deformed torso.
 const torso=meshFor(1).rig['Torso Matte'],skinDraw=torso.draw,elements=gl.drawElements;
 const counts=[];
 torso.draw=(...args)=>{
  gl.drawElements=function(...a){counts.push(a[1]);return elements.apply(gl,a)};
  try{skinDraw(...args)}finally{gl.drawElements=elements}
 };
 fight();openCut(true,{ax:-.99,az:0,bx:.99,bz:0,ex:.99,ez:0,move:'heavy',attacker:0,skin:0,other:1,before:4,after:0,reason:'击倒'});
 tick(1.66);render(0);torso.draw=skinDraw;
 check(cut.frame.pressure===1&&counts.length===2&&counts[0]===counts[1],'no coarse stroke across the dent');
 const [winner,loser]=fight();
 winner.hp=marks.nose;winner.sore=-1;winner.best=6;loser.hp=0;
 scores=[1,0];round=2;tick(1.56);
 check(mode==='result'&&resultPlayers[0].sore===-1&&resultPlayers[0].hp===marks.nose,'settled victory');
 const state=()=>JSON.stringify([duel,scores,round,stats,now]);
 const snapshot=state(),paintResult=()=>capture(()=>render(0));
 const firstShot=paintResult();tick(.45);const secondShot=paintResult();
 check(different(firstShot,secondShot)>9500&&state()===snapshot,'live card; immutable game');
 check(activeKit.role===0&&activeKit.code===resultPlayers[0].outfit,'actual victor loadout');
 const has=id=>buttons.some(b=>b.id===id);
 check(has('start')&&has('home'),'local victory controls');action('start');
 check(mode==='intro'&&!done&&scores.join()==='0,0','run it back');
 pref.reduce=reduced=true;
 const [still]=fight(1);still.hp=43;duel.finish(0,'时间到');tick(1.58);
 const stillA=paintResult();tick(1.9);
 check(timeIn===0&&different(stillA,paintResult())===0,'reduced motion result stays still');
 pref.reduce=reduced=false;
 const visible=[],draw=studio.draw;
 studio.draw=(call,...args)=>{visible.push(call.name);return draw(call,...args)};
 for(const index of [-1,1]){
  fight(2);duel.finish(index,'时间到');tick(1.7);visible.length=0;render(0);
  check(!visible.some(k=>k==='Foil'||k==='Curl'),'no streamers on draw or defeat');
  check(has('start'),'continue after draw or defeat')
 }
 lobby();
 const messages=[];
 net.socket={readyState:1,send:s=>messages.push(JSON.parse(s)),close(){}};
 const join={type:'round',seat:1,skins:[0,2],scores:[1,1],round:3,seed:31,duration:60};
 receiveArena(join);receiveArena({type:'go'});
 pref.finishCam=true;
 receiveArena({type:'sync',state:{p:[{hp:0},{hp:38,sore:1,best:5}],winner:1,reason:'击倒'}});
 receiveArena({type:'score',scores:[1,2],done:true});tick(.31);render(0);
 const falling=duel.p[0];
 check(!cut&&!flownOut(falling)&&arenaKO(falling).t>0&&stats===5,'live knockout despite local finish setting');
 tick(1.21);visible.length=0;render(0);
 check(mode==='result'&&has('again')&&has('leave')&&!has('start'),'online controls');
 check(activeKit.role===2&&resultPlayers[1].hp===38&&visible.includes('Foil')&&visible.includes('Curl'),'seat 2 on the podium');
 action('start');check(messages.at(-1).type==='again','rematch goes through the socket');
 receiveArena({type:'vote',seat:1});render(0);check(!has('again')&&has('leave'),'wait for consent');
 receiveArena({...join,round:1,scores:[0,0]});receiveArena({type:'go'});
 check(!resultPlayers&&mode==='play'&&!done&&!stats,'fresh rematch');
 receiveArena({type:'sync',state:{p:[{hp:45},{hp:0,best:4}],winner:0,reason:'击倒'}});
 receiveArena({type:'score',scores:[1,0],done:false});tick(1.3);render(0);
 check(net.page==='break'&&mode==='play'&&!resultPlayers,'the server still owns the round break');
 receiveArena({...join,round:2,scores:[1,0]});receiveArena({type:'go'});
 receiveArena({type:'sync',state:{p:[{hp:45},{hp:0}],winner:0,reason:'击倒'}});
 receiveArena({type:'score',scores:[2,0],done:true});tick(1.35);
 receiveArena({type:'left',complete:true});visible.length=0;render(0);
 check(!has('again')&&has('leave')&&!visible.includes('Foil')&&stats===4,'departure, loss, best combo from first round');
 action('exit');check(mode==='lobby'&&net.page==='menu','device back leaves results');
 studio.draw=draw;resize();home();render(0)
};
