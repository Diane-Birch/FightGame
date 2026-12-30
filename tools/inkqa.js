// Real WebGL checks for the A3 plates, actor silhouettes and contact rig.
// Injected by smoke.js, not shipped with the game.
'use strict';
module.exports=function inkQA(){
 const w=640,h=360;
 check(screen.width>=w&&screen.height>=h,'ink viewport');
 gl.viewport(0,0,w,h);
 function impression(skin,guard=false,dir=1,t=.19,low=0){
  quality.tier=low;
  gl.clearColor(.4,.4,.4,1);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  paper.frame(W,now,!reduced);c.clearRect();
  impactPrint(C,H/2,163,t,skin,dir,guard);
  ui.draw();
  const pixels=new Uint8Array(w*h*4);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  let black=0,warm=0,cold=0,leaf=0,white=0,total=0,xsum=0;
  for(let p=0;p<pixels.length;p+=4){
   const r=pixels[p],g=pixels[p+1],b=pixels[p+2];
   if(Math.abs(r-102)+Math.abs(g-102)+Math.abs(b-102)<8)continue;
   if(r<54&&g<48&&b<58)black++;
   if(r>165&&r>g*1.15&&g>b)warm++;
   if(b>164&&g>r*1.32&&b>r*1.45)cold++;
   if(g>162&&g>r*1.32&&g>b*1.34)leaf++;
   if(r>207&&g>208&&b>159)white++;
   xsum+=(p/4)%w+.5-w/2;total++
  }
  check(!gl.getError(),'ink plate');
  return {black,warm,cold,leaf,white,total,xsum}
 }
 reduced=false;
 const flame=impression(0),mirror=impression(0,false,-1),blueHit=impression(1);
 const jadeHit=impression(2),parry=impression(0,true),compact=impression(0,false,1,.19,3);
 for(const shot of [flame,blueHit,jadeHit,parry,compact]){
  check(shot.black>58&&shot.white>80&&shot.total>750,'ink edge and white core '+JSON.stringify(shot))
 }
 check(flame.warm>100&&blueHit.cold>100&&jadeHit.leaf>100&&parry.cold>100,'local pigment identity');
 check(Math.abs(flame.total-mirror.total)<flame.total*.06&&
  Math.abs(flame.xsum+mirror.xsum)<2*flame.total,'ink faces the attacker on either side');
 check(compact.total<flame.total&&compact.total>flame.total*.65,'compact omits secondary cuts only');
 check(impression(0,false,1,1).total===0,'impact has a finite lifetime');
 reduced=true;
 check(impression(0).total===0&&impression(1,true).total===0,'hide additive plates with motion disabled');
 reduced=false;pref.skin=0;quality.tier=0;resize();
 start();change('play');duel.cpu=false;duel.focusEnabled=false;
 const a=duel.p[0],b=duel.p[1];a.x=-.92;b.x=.92;a.z=b.z=0;
 const initial=b.hp;
 duel.input('jab');tick(.175);
 check(b.hp<initial&&fx.some(e=>e.type==='impact'),'actual jab connects');
 // Count only moving inverted hulls, never the scenery or 2D plates.
 const use=gl.useProgram,uniform=gl.uniform2f,draw=gl.drawElements;
 let mesh=false,stroke=false,triangles=0,passes=0;
 gl.useProgram=function(p){mesh=p===meshP;return use.call(gl,p)};
 gl.uniform2f=function(u,x,y){if(u===loc.nib)stroke=y>0;return uniform.call(gl,u,x,y)};
 gl.drawElements=function(...args){
  if(mesh&&stroke){triangles+=args[1]/3;passes++}
  return draw.apply(gl,args)
 };
 const hp=b.hp,clock=duel.time;
 render(0);
 check(sparks.some(s=>s.skin===2&&s.alpha>0),'physical burst on contact');
 check(passes>=8&&triangles>100&&triangles<42000,'hull triangles '+triangles);
 const high=triangles;
 passes=triangles=0;quality.tier=1;render(0);
 check(triangles>0&&triangles<high,'compact hands and body');
 passes=triangles=0;quality.tier=3;render(0);
 check(!passes,'no second mesh pass on the lowest tier');
 gl.useProgram=use;gl.uniform2f=uniform;gl.drawElements=draw;
 check(b.hp===hp&&duel.time===clock,'rendering cannot advance a hit');
 start();change('play');duel.cpu=false;duel.focusEnabled=false;
 duel.p[0].x=-2.7;duel.p[1].x=2.7;
 duel.input('jab');tick(.175);render(0);
 check(!fx.some(e=>e.type==='impact')&&!sparks.some(s=>s.skin===2),'no burst on a miss');
 start();change('play');duel.cpu=false;duel.focusEnabled=false;
 duel.p[0].x=-.92;duel.p[1].x=.92;
 keys.KeyU=true;tick(.375);duel.input('jab',1,[-1,0]);tick(.175);render(0);keys.KeyU=false;
 check(fx.some(e=>e.type==='block')&&sparks.some(s=>s.skin===3),'guard gets its own crystal impact');
 // Draw the real arena, then compare covered and full index ranges
 // at the same instant. Only secondary blossom contours may be dropped.
 gl.viewport(0,0,w,h);
 Object.assign(camera,{unit:.5,x:.08,z:-.18,y:2.24,s:.466,c:Math.sqrt(1-.466**2),zoom:57,dist:36,sx:-3,sy:2});
 check(engraving.covered(stageView(),W,BASE_R),'deck projection covers the central background');
 function backdrop(omit){
  let faces=0;
  gl.drawElements=function(...args){faces+=args[1]/3;return draw.apply(gl,args)};
  gl.clearColor(.07,.08,.11,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  paper.frame(W,now,true);bg.draw(0,omit);gl.drawElements=draw;
  gl.clear(gl.DEPTH_BUFFER_BIT);world();
  const pixels=new Uint8Array(w*h*4);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  check(!gl.getError(),'cover draw');
  return {pixels,faces}
 }
 for(const tier of [0,3]){
  quality.tier=tier;
  const full=backdrop(0),masked=backdrop(1);
  check(full.faces-masked.faces>1000,'suppress covered background triangles '+(full.faces-masked.faces));
  check(full.pixels.every((v,i)=>v===masked.pixels[i]),'nothing visible is cut at tier '+tier);
  if(tier){
   const light=backdrop(3);
   check(masked.faces-light.faces>20000,'omit only secondary contours');
   console.log('INK scenery '+full.faces+' -> '+masked.faces+' -> '+light.faces)
  }
 }
 quality.tier=0;resize();render(0)
};
