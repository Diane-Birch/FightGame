// Render the shipping menu, not a mock of the easing curves. Included by
// smoke.js only. Works with mini touch events and standalone PointerEvents.
'use strict';
module.exports=function pickerQA(){
 // The Douyin duplicate-tap filter and flick velocity both use wall time.
 // Advance it with synthetic frames even when a GPU runs the test in <250 ms.
 const wall=Date.now;
 let ms=wall();
 Date.now=()=>ms;
 pref.audio=pref.music=pref.reduce=reduced=false;
 pref.skin=0;front.restoreWallet({morel:true,jade:true});home();
 const frames=[],artists=[],original=studio.draw,clearLayer=ui.ctx.clearRect,upload=gl.bufferData;
 let layouts=0,uploads=0;
 ui.ctx.clearRect=(...args)=>{layouts++;clearLayer(...args)};
 gl.bufferData=function(target,data,hint){
  if(hint===gl.STATIC_DRAW)uploads++;
  return upload.apply(gl,arguments)
 };
 studio.draw=(call,...args)=>{
  const g=call.track,s=g?g.s:1;
  const x=call.t[4]*s+(g?g.x:0),y=call.t[5]*s+(g?g.y:0);
  if(call.breathe)artists.push({name:call.name,x,y,h:call.h*s,wear:call.dye?.look,glove:call.dye?.hand,
   angle:g?.jump?.turn,lift:g?.jump?.rise,press:g?.jump?.press,yaw:g?.yaw});
  if(g)frames.push({name:call.name,x:g.x,y:g.y});
  return original(call,...args)
 };
 function shot(t=0){
  ms+=t*1000;
  if(t)tick(t);
  frames.length=artists.length=0;render(t);
  check(gl.getError()===gl.NO_ERROR,'picker GL');
  return artists[0]
 }
 function send(kind,id,x,y){
  ms+=8;
  const p={identifier:id,pointerId:id,clientX:fit[0]+x*fit[2],clientY:fit[1]+y*fit[2]};
  if(miniMode)on[kind]({changedTouches:[p]});
  else screen['onpointer'+kind](p)
 }
 const tap=(x,y,id=1)=>{send('down',id,x,y);send('up',id,x,y)};
 const close=(a,b)=>Math.abs(a-b)<.05;
 const checkPose=(f,name,x,y,h)=>{
  check(artists.length===1&&f.name===name&&close(f.x,x)&&close(f.y,y)&&close(f.h,h),'actor '+JSON.stringify(artists))
 };
 const x=W*.337,confirm=C+Math.min(519,W*.338);
 shot(.32);shot(.34);checkPose(shot(),'Hero0',x,541,406);
 const warm=uploads,first=layouts,hotZones=buttons;
 tap(x,350);
 checkPose(shot(),'Hero0',x,541,406);
 check(front.picking()&&buttons===hotZones,'picker owns input over retained home');
 const early=shot(.175);
 check(early.angle>0&&early.lift>.1,'takeoff while panels are leaving');
 check(early.x>=x&&early.x<x+14,'pan starts after panels');
 const flies=(name,test)=>frames.some(f=>f.name===name&&test(f));
 check(flies('Medal3',p=>p.y>45&&p.x<0)&&flies('Medal1',p=>p.x>100)&&flies('Seal2',p=>p.y< -50),'HUD counter-travel');
 tap(W*.813,283);tap(C,643);
 const apex=shot(.11);
 check(Math.abs(apex.angle-Math.PI)<.19&&apex.lift>.18,'upside down at the apex');
 const middle=shot(.04);
 check(middle.x>early.x+50&&middle.x<C&&middle.h>425&&middle.h<530,'continuous pan');
 const land=shot(.2);
 check(land.lift===0&&land.press>.065&&Math.abs(land.angle-2*Math.PI)<.1,'one full somersault lands on the floor');
 checkPose(shot(.12),'Hero0',C,550,530);
 check(!front.travelling()&&front.picking()&&frames.every(f=>!['Medal3','Medal1','Seal2'].includes(f.name)),'buttons have exited');
 const balance=front.coins();
 send('down',2,C+110,644);send('move',2,C,644);
 tap(confirm,443,4); // a second finger must not select or spend
 shot(.033);
 check(artists.length===2&&artists[0].x<C&&artists[1].x>C,'one opaque model on each side');
 send('cancel',2,0,0);checkPose(shot(.3),'Hero0',C,550,530);
 // Last sample alone can finish a swipe. Queued taps during snap must not fire.
 send('down',2,C+80,597);send('up',2,C-92,597);tap(confirm,443);
 checkPose(shot(.3),'Hero1',C,550,530);
 tap(C+224,636);checkPose(shot(.3),'Jade0',C,550,530);
 tap(C+376,640);checkPose(shot(.3),'Hero0',C,550,530);
 // Inspect the back, then the full circle without rebinding the carousel.
 send('down',3,C-206,282);send('move',3,C+69,288);
 check(close(shot().yaw,Math.PI)&&front.previewKey()==='role:0','half turn on the same fighter');
 tap(confirm,443,4);send('move',3,C+344,290);
 check(close(shot().yaw,2*Math.PI),'complete turn, no second finger confirmation');
 send('cancel',3,0,0);check(close(shot().yaw,0),'cancel restores the initial angle');
 send('down',3,C,282);send('move',3,C+170,288);send('up',3,C+188,294);
 const side=shot(.3);
 checkPose(side,'Hero0',C,550,530);check(side.yaw>2&&side.yaw<3,'hold the inspected angle');
 send('down',3,C,632);send('move',3,C+170,633);send('up',3,C+188,638);
 checkPose(shot(.3),'Jade0',C,550,530);
 check(close(artists[0].yaw,0),'new fighter starts facing forward');
 check(layouts===first&&uploads===warm,'no layout or new static GPU buffers during the shot');
 check(pref.skin===0&&front.coins()===balance,'preview does not commit');
 tap(confirm,443);check(pref.skin===2&&front.travelling(),'confirm');
 checkPose(shot(),'Jade0',C,550,530);
 tap(W*.813,276);tap(315,64);
 const returning=shot(.296);
 check(returning.x<C&&returning.x>x&&returning.h<530&&returning.angle===undefined,'return uses the chosen actor without a second flip');
 checkPose(shot(.36),'Jade0',x,541,406);
 check(front.atHome()&&buttons.some(b=>b.id==='ui:rank')&&front.coins()===balance,'home restored');
 check(layouts===first&&buttons===hotZones,'same menu buffers and hit list all the way home');
 tap(x+37,545);shot(.68);tap(C-224,640);shot(.31);
 tap(69+leftInset,56);checkPose(shot(1),'Jade0',x,541,406);
 check(front.atHome()&&pref.skin===2,'cancel restores original');
 // Interrupt a flight, then test instant navigation, hold cancellation
 // and apparel handoff. Both modes must use the same equipped rig.
 tap(x,350);const pan=shot(.31);front.back();
 check(close(shot().x,pan.x),'Back reverses without popping');
 shot(.4);pref.reduce=reduced=true;
 front.restoreWallet({morel:true,jade:true,items:['s15','g1'],looks:[0,5,0],glove:1});
 buttons=[];shot(); // the cloud restore callback invalidates the wardrobe
 tap(x,350);shot();tap(C-224,640);
 const worn=shot(.02);checkPose(worn,'Hero1',C,550,530);
 check(worn.wear===5&&worn.glove===1&&!front.travelling()&&worn.angle===undefined,'reduced mode preserves outfit without flipping');
 send('down',6,C+170,350);send('up',6,C-105,350);
 check(close(shot().yaw,-Math.PI)&&!front.travelling(),'manual rotation remains with motion disabled');
 send('down',7,C,640);send('move',7,C-162,640);clear();
 send('up',7,C-162,640);checkPose(shot(),'Hero1',C,550,530);
 tap(confirm,443);checkPose(shot(),'Hero1',x,541,406);
 check(pref.skin===1&&front.atHome()&&mode==='home','instant commit');
 pref.reduce=reduced=false;buttons=[];shot(.3);
 tap(x,350);const dressed=shot(.29);
 check(dressed.wear===5&&dressed.glove===1&&Math.abs(dressed.angle-Math.PI)<.2,'equipped rig turns with the fighter');
 checkPose(shot(.38),'Hero1',C,550,530);
 tap(69+leftInset,56);checkPose(shot(.67),'Hero1',x,541,406);
 studio.draw=original;ui.ctx.clearRect=clearLayer;gl.bufferData=upload;
 front.restoreWallet({});pref.skin=0;home();shot(.4);shot(.33);
 Date.now=wall
};
