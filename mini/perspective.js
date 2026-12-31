// Fixed ringside view: 2P reflects X once, including input. A walk,
// crossover or prediction correction can never turn the world or the pad.
'use strict';
const {atan2,min,max,hypot}=Math;

module.exports=class Perspective{
 constructor(){
  this.cache=new WeakMap();this.flip=1;
  this.sparks=[]
 }
 input(seat,x,z){
  if(!x&&!z)return [0,0];
  const k=1/max(1,hypot(x,z));
  return [(seat?-x:x)*k,z*k]
 }
 copy(o){
  let q=this.cache.get(o);
  if(!q){q={};this.cache.set(o,q)}
  return Object.assign(q,o)
 }
 // Copy only records that carry coordinates. Other state (including the
 // animation clock on an existing callout) is shared, not reset per draw.
 place(o){
  const q=this.copy(o);
  if(o.x!==undefined)q.x=this.flip*o.x;
  if(o.sx!==undefined)q.sx=this.flip*o.sx;
  if(o.rx!==undefined)q.rx=this.flip*o.rx;
  if(o.dir!==undefined)q.dir=this.flip*o.dir;
  return q
 }
 fighter(f){
  const q=this.place(f);
  q.ringOwner=f;
  q.dx=this.flip*f.dx;q.mx=this.flip*(f.mx||0);
  if(f.eat)q.eat=this.place(f.eat);
  if(f.impact)q.impact=this.place(f.impact);
  if(f.atk){
   const a=q.atk=this.place(f.atk),p=f.atk.point;
   if(p){
    let tip=this.cache.get(p);
    if(!tip){tip=[];this.cache.set(p,tip)}
    tip[0]=this.flip*p[0];tip[1]=p[1];tip[2]=p[2];a.point=tip
   }
  }
  return q
 }
 scene(game,seat,shown,events){
  this.flip=seat?-1:1;
  const [a,b]=shown.p;
  const x=b.x-a.x,z=b.z-a.z;
  let ox=0,oz=0;
  // Network poses are sampled at different ticks. During a double roll
  // they can coincide or even cross for a frame. Enforce a small spacing
  // along the confirmed bearing, fading out between Duel's dash and walk
  // separation radii. Correct ONLY our predicted pose, never the remote.
  if(shown!==game&&x*x+z*z<1.68*1.68){
   const [u,v]=game.p,dx=v.x-u.x,dz=v.z-u.z,d=hypot(dx,dz);
   if(d>1e-4){
    const gap=(x*dx+z*dz)/d;
    const k=max(0,min(.96,d)-gap)/d*min(1,(1.68-hypot(x,z))/.60);
    ox=dx*k;oz=dz*k
   }
  }
  if(!seat&&!ox&&!oz){this.effects=events;return shown}
  if(shown!==this.source){
   this.source=shown;
   this.stage=Object.assign(Object.create(shown),{p:[],food:[]})
  }
  const stage=this.stage;
  stage.p[0]=this.fighter(a);stage.p[1]=this.fighter(b);
  if(ox||oz){
   const [l,r]=stage.p,me=stage.p[seat];
   me.x-=ox;me.z-=this.flip*oz;
   // Match facePair for free movement; never retarget a committed strike.
   if(!l.atk)l.dir=atan2(r.x-l.x,r.z-l.z);
   if(!r.atk)r.dir=atan2(l.x-r.x,l.z-r.z)
  }
  const shot=shown.finishShot;
  stage.finishShot=shot&&this.copy(shot);
  if(shot){
   const q=stage.finishShot;
   q.ax=this.flip*shot.ax;q.bx=this.flip*shot.bx;q.ex=this.flip*shot.ex
  }
  const food=shown.food;
  stage.food.length=food.length;
  for(let i=0;i<food.length;i++)stage.food[i]=this.place(food[i]);
  this.effects=this.sparks;this.sparks.length=events.length;
  for(let i=0;i<events.length;i++)this.sparks[i]=this.place(events[i]);
  return stage
 }
};
