// A local, orthogonal frame for the circular arena. Never exchange seats or
// feed display coordinates into the simulation, snapshots or prediction.
'use strict';
const {sin,cos,abs,atan2,exp,min,max,hypot,PI}=Math;
const LIMIT=.75; // leave horizontal separation even mid-roll

module.exports=class Perspective{
 constructor(){
  this.cache=new WeakMap();
  this.sparks=[];
 }
 bind(game,seat){
  // Training can respawn a fresh pair in the very same Duel. Network
  // corrections, in contrast, retain the pair and must retain its axes.
  if(game===this.game&&game.p===this.pair&&seat===this.seat)return;
  this.game=game;this.pair=game.p;this.seat=seat;
  this.flip=seat?-1:1;
  this.yaw=this.s=0;this.c=1
 }
 // The turn is common to both seats. Only the horizontal component is
 // reflected for 2P. The scenery, HUD, lettering and pad stay upright.
 x(x,z){return this.flip*(this.c*x+this.s*z)}
 z(x,z){return this.c*z-this.s*x}
 heading(a){
  const angle=this.flip*(a+this.yaw);
  return angle>PI?angle-2*PI:angle< -PI?angle+2*PI:angle
 }
 // Inverse of the basis that was actually visible at touch time. Normalize
 // keyboard diagonals before rotation so no wire component can exceed 1.
 input(game,seat,x,z){
  this.bind(game,seat);
  if(!x&&!z)return [0,0];
  const k=1/max(1,hypot(x,z));
  x*=this.flip;
  return [(this.c*x-this.s*z)*k,(this.s*x+this.c*z)*k]
 }
 follow(x,z,dt){
  const d=hypot(x,z);
  // A coincident snapshot has no heading. Don't derive one from noise.
  if(d<1e-4)return;
  const gap=atan2(this.z(x,z),this.c*x+this.s*z),angle=abs(gap);
  // Keep the opening diagonal and room for sidesteps at range. In close
  // quarters level out completely: leaving a residual angle would make
  // two players holding forward orbit each other indefinitely on contact.
  const rest=min(.30,max(0,(d-2.36)*.32));
  if(angle<=rest+1e-6)return;
  // Use the shortest arc across +/-pi. Ease into turns during ordinary
  // play, but keep a hard safety margin on a dodge or a late correction.
  const margin=LIMIT*min(1,(PI-angle)*2/PI);
  const turn=max(angle-margin,(angle-rest)*(1-exp(-14*dt)));
  if(!turn)return;
  const yaw=this.yaw+(gap<0?-turn:turn);
  this.c=cos(yaw);this.s=sin(yaw);this.yaw=atan2(this.s,this.c)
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
  if(o.x!==undefined&&o.z!==undefined){q.x=this.x(o.x,o.z);q.z=this.z(o.x,o.z)}
  if(o.sx!==undefined&&o.sz!==undefined){q.sx=this.x(o.sx,o.sz);q.sz=this.z(o.sx,o.sz)}
  if(o.rx!==undefined&&o.rz!==undefined){q.rx=this.x(o.rx,o.rz);q.rz=this.z(o.rx,o.rz)}
  if(o.dir!==undefined)q.dir=this.heading(o.dir);
  return q
 }
 fighter(f){
  const q=this.place(f);
  q.ringOwner=f;
  q.dx=this.x(f.dx,f.dz);q.dz=this.z(f.dx,f.dz);
  q.mx=this.x(f.mx||0,f.mz||0);q.mz=this.z(f.mx||0,f.mz||0);
  if(f.eat)q.eat=this.place(f.eat);
  if(f.impact)q.impact=this.place(f.impact);
  if(f.atk){
   const a=q.atk=this.place(f.atk),p=f.atk.point;
   if(p){
    let tip=this.cache.get(p);
    if(!tip){tip=[];this.cache.set(p,tip)}
    tip[0]=this.x(p[0],p[2]);tip[1]=p[1];tip[2]=this.z(p[0],p[2]);a.point=tip
   }
  }
  return q
 }
 scene(game,seat,shown,events,dt){
  this.bind(game,seat);
  const [a,b]=shown.p;
  const x=b.x-a.x,z=b.z-a.z;
  let ox=0,oz=0;
  // Network poses are sampled at different ticks. During a double roll
  // they can coincide or even cross for a frame. Enforce a small spacing
  // along the confirmed bearing, fading out between Duel's dash and walk
  // separation radii. Split it equally so the camera midpoint stays put.
  if(shown!==game&&x*x+z*z<1.68*1.68){
   const [u,v]=game.p,dx=v.x-u.x,dz=v.z-u.z,d=hypot(dx,dz);
   if(d>1e-4){
    const gap=(x*dx+z*dz)/d;
    const k=max(0,min(.96,d)-gap)*.5/d*min(1,(1.68-hypot(x,z))/.60);
    ox=dx*k;oz=dz*k
   }
  }
  this.follow(x+2*ox,z+2*oz,dt);
  if(!seat&&!this.yaw&&!ox&&!oz){this.effects=events;return shown}
  // The predicted pair may be replaced by the confirmed pair on a finish.
  // Keep the camera across that handoff but not across rounds.
  if(shown!==this.source){
   this.source=shown;
   this.stage=Object.assign(Object.create(shown),{p:[],food:[]})
  }
  const stage=this.stage;
  stage.p[0]=this.fighter(a);stage.p[1]=this.fighter(b);
  if(ox||oz){
   const [l,r]=stage.p,sx=this.x(ox,oz),sz=this.z(ox,oz);
   l.x-=sx;l.z-=sz;r.x+=sx;r.z+=sz;
   // Match facePair for free movement; never retarget a committed strike.
   if(!l.atk)l.dir=atan2(r.x-l.x,r.z-l.z);
   if(!r.atk)r.dir=atan2(l.x-r.x,l.z-r.z)
  }
  const shot=shown.finishShot;
  stage.finishShot=shot&&this.copy(shot);
  if(shot){
   const q=stage.finishShot;
   q.ax=this.x(shot.ax,shot.az);q.az=this.z(shot.ax,shot.az);
   q.bx=this.x(shot.bx,shot.bz);q.bz=this.z(shot.bx,shot.bz);
   q.ex=this.x(shot.ex,shot.ez);q.ez=this.z(shot.ex,shot.ez)
  }
  const food=shown.food;
  stage.food.length=food.length;
  for(let i=0;i<food.length;i++)stage.food[i]=this.place(food[i]);
  this.effects=this.sparks;this.sparks.length=events.length;
  for(let i=0;i<events.length;i++)this.sparks[i]=this.place(events[i]);
  return stage
 }
};
