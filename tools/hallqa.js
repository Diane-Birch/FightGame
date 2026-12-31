// Drive the real lobby using wx/tt touch events or standalone PointerEvents.
// This test does not fake the navigation clock, the wallet or the WebGL layers.
'use strict';
module.exports=function hallQA(){
 const wall=Date.now;
 let ms=wall(),layouts=0,uploads=0;
 Date.now=()=>ms;
 const clearUI=ui.ctx.clearRect,draw=studio.draw,upload=gl.bufferData;
 const parts=new Map(),actors=[];
 ui.ctx.clearRect=(...a)=>{layouts++;clearUI(...a)};
 gl.bufferData=function(target,data,usage){
  if(usage===gl.STATIC_DRAW)uploads++;
  return upload.apply(gl,arguments)
 };
 studio.draw=(call,...args)=>{
  if(call.track)parts.set(call.name,call.track);
  if(call.breathe)actors.push(call);
  return draw(call,...args)
 };
 function shot(t=0){
  ms+=1000*t;if(t)tick(t);
  actors.length=0;parts.clear();render(t);
  check(!gl.getError(),'lobby WebGL error')
 }
 function touch(kind,x,y,id=9){
  ms+=8;
  const p={identifier:id,pointerId:id,clientX:fit[0]+x*fit[2],clientY:fit[1]+y*fit[2]};
  if(miniMode)on[kind]({changedTouches:[p]});else screen['onpointer'+kind](p)
 }
 function tap(x,y,id){
  ms+=300;touch('down',x,y,id);touch('up',x,y,id)
 }
 const page=()=>mode==='home'?front.current():mode;
 const menu=()=>page()==='home'&&buttons.some(b=>b.id==='ui:rank');
 const back=()=>tap(69+leftInset,56);
 const enter=name=>{
  const b=buttons.find(v=>v.id===(name==='settings'?name:'ui:'+name));
  check(b,'missing lobby button '+name);
  tap(b.x,b.y)
 };
 pref.audio=pref.music=pref.reduce=reduced=false;pref.skin=0;
 front.restoreWallet({journal:{bank:50000}});home();shot(.34);shot(.34);
 const base=actors[0].dye;
 check(base?.code===0&&actors[0].w===actors[0].h,'lobby uses the square dressing rig');
 let seam;
 function doorPixel(){
  const key=hudArt.get('shutter')?.key;
  check(key&&(!seam||seam===key)&&!key.upper.y&&!key.lower.y,'matching retained door halves');
  seam=key;
  const px=new Uint8Array(4);
  gl.readPixels(Math.floor(screen.width*.028),Math.floor(screen.height*.8),1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
  check(px[2]>px[0]+14&&px[0]<52&&px[3]===255,'opaque petrol-blue shutter')
 }
 // Early Back must not mark the announcement read or enter another page.
 enter('news');shot(.15);front.reverse();shot(.18);
 check(menu()&&!front.wallet().journal.news,'cancel before seam');
 for(const name of ['profile','settings','sign','daily','mail','news','board','training','friends','rank','dress','shop']){
  const list=buttons;
  const door=name==='rank'||name==='friends',land=name==='shop'||name==='dress';
  enter(name);shot(.175);
  check(front.crossing()&&buttons===list&&menu(),'retained departure '+name);
  check(parts.get('Medal3')?.y>40&&parts.get('Medal1')?.x>100&&parts.get('Seal2')?.y< -40,'fly '+name);
  tap(W*.337,350,5);
  if(door){
   shot(.306);check(menu()&&front.crossing(),'set retained until full seal');doorPixel();
   shot(.08);doorPixel()
  }else shot(.16);
  const next=name==='friends'&&wechat?'lobby':name;
  check(page()===next&&front.sheet().a>0&&front.sheet().a<1,'arrive '+name);
  tap(69,56,7);
  if(land){
   shot(.175);const off=actors[0].track.y;
   shot(.16);check(off< -70&&actors[0].track.land>.99&&actors[0].dye===base,'drop and brace with the same rig');
   shot(.24);check(actors[0].track.land>0&&actors[0].track.land<.99,'lifting off the planted fist');
   shot(.26);check(!actors[0].track.land,'return to stance')
  }else shot(door?.53:.28);
  check(!front.crossing()&&page()===next&&front.sheet().a===1,'no tap through '+name);
  if(name==='news'){
   enter('newsPage/1');shot(.25);enter('article/4');shot(.3);
   check(page()==='article','open second page announcement');
   back();shot(.3);check(page()==='news','return to announcement list');
   enter('newsPage/0');shot(.3);enter('article/0');shot(.3);
   tap(C,563);shot(.3);check(page()==='news','detail footer returns to list')
  }
  if(mode==='settings')tap(C+140,596);
  else if(mode==='lobby')tap(106,57);
  else if(front.picking())back();else tap(69,56);
  shot(.17);check(front.crossing()&&page()===next,'departure '+name);
  shot(door?.70:.23);check(menu()&&front.crossing()&&parts.get('Medal3')?.y>24,'return flight '+name);
  shot(.22);check(menu()&&!front.crossing()&&parts.get('Medal3')?.y===0,'lobby reset '+name)
 }
 // The money counter is a second entrance to the store.
 enter('shop');shot(.34);front.reverse();shot(.43);check(menu(),'Back after seam');
 const right=C+Math.min(488,W*.32),nav=Math.max(leftInset+115,C-Math.min(474,W*.337));
 const actionY=menuInset?480:435,confirm=()=>tap(right,actionY);
 const funds=front.coins();
 tap(424,645);shot(1.18);
 check(page()==='shop','shop tile');
 tap(nav,330);shot(.26);
 for(let i=0;i<8;i++)shot(.0167);
 const stable=layouts,warm=uploads;
 // A cancelled or interrupted drag, vertical scroll and a stray second
 // finger cannot equip anything. The last touch alone can be a real flick.
 touch('down',C+80,645);touch('move',C-25,650);shot(.017);
 check(actors.length===2,'adjacent fittings visible during drag');
 tap(right,435,6);touch('cancel',C-25,650);shot(.33);
 check(actors.length===1&&actors[0].dye.look===0,'cancel rail');
 touch('down',C,299);touch('move',C-143,306);clear();touch('up',C-143,306);shot(.35);
 check(actors[0].dye.look===0,'interrupt restores original preview');
 touch('down',right,actionY);touch('up',right+3,306);
 touch('down',C,640);touch('up',C+78,641);confirm();shot(.32);
 check(actors[0].dye.look===5&&front.coins()===funds&&front.loadout(0)===0,'flick wraps without purchase');
 tap(C+380,641);shot(.32);
 check(actors[0].dye.look===1,'jump multiple stops');
 tap(C-380,641);shot(.32);
 check(layouts===stable&&uploads===warm,'no relayout or new static uploads during rail gestures');
 confirm();shot(.06);confirm();shot(.16);
 check(front.loadout(0)===50&&front.coins()===funds-6000,'one explicit skin purchase');
 tap(nav,417);shot(.29);
 touch('down',C,296);touch('up',C-185,300);shot(.32);
 check(actors[0].dye.hand===1&&front.loadout(0)===50,'glove preview');
 confirm();shot(.24);
 check(front.coins()===funds-6500&&front.loadout(0)===51&&front.loadout(2)===1,'shared glove');
 tap(nav,460);shot(.24);
 check(front.coins()===funds-6500&&actors[0]?.dye.hand===1,'no props tab');
 back();shot(.68);enter('dress');shot(1.18);
 tap(C+190,640);shot(.33);confirm();shot(.24);
 check(front.loadout(0)===1&&front.coins()===funds-6500,'equip free outfit');
 tap(C,57);shot(.28);tap(C-190,640);shot(.32);confirm();shot(.25);
 check(page()==='shop'&&actors[0].dye.role===1&&actors[0].dye.look===5,'locked costume handoff');
 back();shot(.28);
 check(page()==='dress'&&actors[0].dye.look===5&&front.coins()===funds-6500,'return to same fitting');
 tap(nav,417);shot(.26);tap(C+224,640);shot(.31);
 check(actors[0].name==='Hero3'&&pref.skin===0,'victory previews only');
 back();shot(.62);check(menu(),'exit wardrobe');
 // Keep the fighter that opened the shop, not the currently equipped one.
 tap(W*.337,350);shot(.7);tap(C+224,644);shot(.3);
 tap(C+Math.min(519,W*.338),443);shot(.24);
 tap(nav,330);shot(.27);
 check(page()==='shop'&&actors[0].dye.role===1,'try the highlighted fighter');
 back();shot(.26);
 check(page()==='select'&&actors[0].name==='Hero1'&&pref.skin===0,'return to highlighted fighter');
 back();shot(.7);check(menu(),'cancel nested selection');
 enter('profile');shot(.61);tap(C+39,565);shot(.24);
 tap(C+190,645);shot(.32);confirm();shot(.25);
 check(page()==='titles'&&front.previewKey()==='title:1'&&!front.wallet().career.title,'locked title preview');
 back();shot(.25);check(page()==='profile','titles return to profile');
 tap(69,56);shot(.63);check(menu(),'profile returns through lobby');
 if(!miniMode){
  const key=code=>{
   window.dispatchEvent(new KeyboardEvent('keydown',{code}));
   window.dispatchEvent(new KeyboardEvent('keyup',{code}))
  };
  enter('shop');shot(.12);check(window.hotpotBack(),'system Back handled during takeoff');
  shot(.2);check(menu()&&!front.crossing(),'system Back before seam');
  enter('dress');shot(.37);key('Escape');shot(.44);
  check(menu()&&!front.crossing(),'keyboard Back after seam');
  enter('dress');shot(1.18);key('ArrowRight');key('Enter');shot(.34);
  check(front.previewKey()==='skin:0:1'&&front.loadout(0)===1,'no keyboard equip during snap');
  key('Enter');shot(.25);
  check(front.loadout(0)===11&&front.coins()===funds-6500,'keyboard equip');
  key('Escape');shot(.61);check(menu(),'keyboard return')
 }
 if(wechat){
  enter('board');shot(.12);on.show({query:{room:'123456'}});shot(.7);
  check(mode==='lobby'&&net.page==='keypad'&&net.code==='123456'&&!front.crossing(),'invitation cancels pending route');
  home();shot(.3)
 }
 pref.reduce=reduced=true;enter('shop');shot();check(!front.crossing()&&page()==='shop','instant store');
 tap(C+224,641);shot();check(actors[0].dye.role===1&&!front.travelling(),'instant carousel');
 back();shot();check(menu()&&!front.crossing(),'instant return');
 // Inspect the same reusable pose buffer sent to the GL shader. A full
 // turn should bring the entire rig back to its bind pose, not just the cap.
 for(let role=0;role<3;role++){
  const rig=studio.prepare(role===2?'Jade0':'Hero'+role,gear.appearance(role,0)).pose;
  const bones=rig(0,Math.PI*2,0,0);
  const identity=mat();
  check(bones.length===160&&bones.slice(0,128).every((v,i)=>Math.abs(v-identity[i%16])<.001),'closed full turn');
  check(!rig(2.45,0,0,0),'inactive sequence at rest');
  const jab=rig(2.45-.19*role,0,1,0).slice(64,96);
  const cross=rig(2.76-.19*role,0,1,0).slice(64,96);
  const pose=rig(7.17-.19*role,0,1,0).slice(64,96);
  check(jab.some((v,i)=>Math.abs(v-cross[i])>15)&&pose.some((v,i)=>Math.abs(v-jab[i])>15),'two quick punches and pose '+role);
  const brace=rig(0,0,0,1,0).slice();
  const lift=rig(0,0,0,1,1);
  check(lift===bones&&lift.every(Number.isFinite)&&lift[31]===1,'reused complete rig');
  const moved=(a,b)=>lift.slice(a,b).some((v,i)=>Math.abs(v-brace[a+i])>.001);
  check(moved(16,32)&&!moved(80,160),'cap rises without unplanting the wrist, knees or boots');
 }
 Date.now=wall;studio.draw=draw;gl.bufferData=upload;ui.ctx.clearRect=clearUI;
 pref.reduce=reduced=false;pref.skin=0;front.restoreWallet({});home();shot(.44);
 enter('dress');shot(.68);tap(C-190,645);shot(.34)
};
