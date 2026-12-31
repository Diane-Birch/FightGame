// Client-only motion prediction. Game is always the confirmed Arena; view is
// read by paint only. Never feed a speculative hit, pickup, RNG or score back.
'use strict';
const {Arena,STEP,holdInput,interruptsBite}=require('./duel.js');
const {max,min,round,exp,hypot}=Math;
const clamp=(x,a,b)=>max(a,min(b,x));
// Keep a bounded history for jitter and high RTT. Stop on a 200 ms loss of traffic.
const idle=[0,0,false],STALL=24,LIMIT=40,WINDOW=64;

// One outstanding probe per socket: v1 pong packets carry no timestamp.
// The badge reports raw RTT, prediction uses a bounded moving estimate.
class Link{
 constructor(){
  this.sent=null;this.rtt=null;this.estimate=null;this.frameAt=null;this.unstable=0
 }
 probe(now){
  if(this.sent!==null)return false;
  this.sent=now;return true
 }
 pong(now){
  if(this.sent===null)return;
  const ms=max(0,now-this.sent);
  this.sent=null;this.rtt=ms;
  if(this.estimate===null)this.estimate=min(ms,250);
  else this.estimate+=clamp(ms-this.estimate,-80,80)*.35
 }
 frame(now){
  const gap=now-this.frameAt;
  const stalled=this.frameAt!==null&&gap>=250;
  if(stalled)this.unstable=now+1000;
  this.frameAt=now;return stalled
 }
 level(now){
  if(this.frameAt!==null&&now-this.frameAt>=250)return 4;
  if(this.unstable>now||this.sent!==null&&now-this.sent>=500)return 3;
  return this.rtt===null?-1:this.rtt<90?0:this.rtt<160?1:2
 }
}

function copyBuffer(b,attack){
 if(!b)return null;
 const out={...b};
 if(b.parent)out.parent=attack;
 if(b.next)out.next=copyBuffer(b.next,attack);
 return out
}
// Keep immutable move definitions and aim vectors, not mutable combo links.
function copyPlayer(f){
 const atk=f.atk&&{...f.atk};
 return {...f,atk,buffer:copyBuffer(f.buffer,atk),buff:f.buff.slice(),
  buffAt:f.buffAt.slice(),eat:f.eat&&{...f.eat}}
}
class Preview extends Arena{
 constructor(game,seat){
  super(game.p.map(f=>f.skin),game.seed,game.paced,game.doubleDash,game.comboV2,game.dodgeChoice,game.shieldLift,game.longThird,game.parryRules,game.wideRing,game.footwork);
  this.seat=seat
 }
 reset(game){
  this.time=game.time;this.fxTime=game.fxTime;this.duration=game.duration;
  this.comboRules=game.comboRules;this.radius=game.radius;this.footwork=game.footwork;
  this.biteCancel=game.biteCancel;
  this.freeze=game.freeze;this.seed=game.seed;this.nextBoil=game.nextBoil;
  this.events.length=0;this.winner=null;this.finishShot=null;this.after=0;
  this.lastContact=game.lastContact.slice();
  this.food=game.food.map(d=>({...d}));
  this.p[0]=copyPlayer(game.p[0]);this.p[1]=copyPlayer(game.p[1])
 }
 // A guessed incoming strike must never interrupt the player's controls.
 resolve(f,e,hits){
  if(f.i===this.seat)super.resolve(f,e,hits)
 }
}

function sameAxis(a,b=idle){
 return a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2]
}
function sameMove(a,b){
 return a&&b&&a.id===b.id&&a.age+.12>=b.age
}
// Reuse ring slots. These are poses, not full fighter snapshots; meter,
// health, pickups and match outcomes only come from the confirmed game.
function motion(f,out={}){
 out.x=f.x;out.y=f.y;out.z=f.z;out.dir=f.dir;out.speed=f.speed;out.walk=f.walk;
 out.mx=f.mx;out.mz=f.mz;out.dash=f.dash;out.dodgeStyle=f.dodgeStyle;
 out.dx=f.dx;out.dz=f.dz;out.retreat=f.retreat;out.atk=f.atk&&{...f.atk};
 out.guard=f.guard;out.braceHit=f.braceHit;out.cd=f.cd;out.dashCooldown=f.dashCooldown;
 out.dashWindow=f.dashWindow;out.secondDash=f.secondDash;
 out.liftLock=f.liftLock;out.liftWin=f.liftWin;out.knee=f.knee;
 return out
}

class Netplay{
 constructor(game,seat,ordered=false){
  this.game=game;this.seat=seat;this.ordered=ordered;
  this.preview=new Preview(game,seat);
  this.view=Object.create(game);
  this.view.p=game.p.map(f=>({...f}));
  this.clock=this.received=this.lastReceived=0;
  this.acc=STEP*.5;this.cursor=-1;
  this.lead=null;this.target=-1;
  this.history=new Array(WINDOW);
  this.nextPose={};
  this.axes=new Array(WINDOW);
  this.pending=[];this.other=idle;
  this.capture()
 }
 capture(){
  const k=this.received%WINDOW;
  const poses=this.history[k]||(this.history[k]=[{},{}]);
  for(let i=0;i<2;i++){
   const f=this.game.p[i],pose=motion(f,poses[i]);
   pose.hit=f.hit;pose.flash=f.flash;pose.impact=f.impact
  }
 }
 receive(pair){
  // WebSocket delivers accepted action names in order. Only retire one
  // press per echo: two jabs in a single message are two separate presses.
  const mine=pair[this.seat];
  let justPressed=false;
  for(let i=3;i<mine.length;i++){
   const j=this.pending.findIndex(c=>c.id===mine[i]);
   if(j>=0){
    const press=this.pending.splice(j,1)[0];
    if(press.tick>this.clock&&press.id!=='guard')justPressed=true
   }
  }
  const remote=pair[1-this.seat],opponent=this.game.p[1-this.seat];
  // During steady motion the arriving pair often confirms exactly what
  // was replayed. Reuse the tail only when BOTH substeps agree. Opponent
  // attacks are never predictable; rebase on them and on any action.
  const k=this.received+1-this.lead;
  if(this.received+2>this.target||mine.length>3||remote.length>3||
     this.pending.length||opponent.atk||opponent.buffer||!sameAxis(remote,this.other)||
     !sameAxis(mine,this.axes[k%WINDOW])||!sameAxis(mine,this.axes[(k+1)%WINDOW]))this.target=-1;
  this.other=remote;
  const start=this.game.events.length;
  const input=this.game.controls(pair);
  for(let i=0;i<2;i++){
   this.game.advance(STEP,input);
   this.received++;
   this.capture()
  }
  if(this.game.events.length!==start)this.target=-1;
  // Pin this animation's time origin to its actual accepted tick. The echo
  // can differ by a whole packet from the RTT estimate, especially on Wi-Fi.
  const i=this.seat,f=this.game.p[i],shown=this.view.p[i];
  for(let j=start;j<this.game.events.length;j++){
   const e=this.game.events[j];
   if(e.i!==i)continue;
   if(e.type==='dash'&&f.dash&&shown.dash&&f.secondDash===shown.secondDash||
      e.type==='start'&&f.atk?.id===e.id&&shown.atk?.id===e.id){
    const delta=e.type==='dash'?f.dash-shown.dash:shown.atk.age-f.atk.age;
    this.lead=clamp(this.received-this.clock+round(delta/STEP),0,LIMIT-2)
   }else if(justPressed&&(e.type==='dash'||e.type==='start')){
    // A fast reply or slow paint may win the race with the first render.
    // Start at the packet's first substep, not an extra RTT into the move.
    this.lead=clamp(this.received-this.clock-2,0,LIMIT-2)
   }
  }
 }
 sync(state){
  this.target=-1;
  this.game.restore(state);
  this.capture()
 }
 press(id,axis){
  const born=this.clock+1,last=this.pending[this.pending.length-1];
  const tick=this.ordered&&last?max(born,last.tick+2):born;
  if(this.pending.length<WINDOW)this.pending.push({id,axis,tick,born})
 }
 // Rebuild just the short unconfirmed tail. This is a disposable rehearsal
 // of the same 120 Hz physics, not a second sequence of gameplay events.
 predict(gap,steps){
  const sim=this.preview,i=this.seat,prev=this.view.p[i];
  let index=0,dx=0,dz=0;
  const target=this.received+gap;
  if(this.target===target-steps&&this.prevLead===this.lead&&gap>=steps){
   gap=steps;
   while(index<this.pending.length&&this.pending[index].tick<=this.clock-steps)index++
  }else sim.reset(this.game);
  this.target=target;this.prevLead=this.lead;
  const axes=[idle,idle];axes[1-i]=this.other;
  const input=[0,0,false,idle];
  for(let t=this.clock-gap+1;t<=this.clock;t++){
   const local=this.axes[t%WINDOW]||idle;
   axes[i]=local;
   input[0]=axes[0][0];input[1]=axes[0][1];input[2]=axes[0][2];input[3]=axes[1];
   while(index<this.pending.length&&this.pending[index].tick<=t){
    const c=this.pending[index];
    if(this.ordered&&holdInput(sim.p[i],c.id,(t-c.born)*STEP)){
     c.tick=t+1;break
    }
    if(c.id==='guard')sim.tapGuard(i);
    else sim.input(c.id,i,c.axis,c.axis[2]);
    index++;
    if(this.ordered&&index<this.pending.length){
     const next=this.pending[index];
     next.tick=max(next.tick,t+2)
    }
   }
   // Compare two predictions for the SAME instant. Decay only correction
   // error, never low-pass the intended velocity of a dash or a lunge.
   if(t===this.clock-steps+1){dx=prev.x-sim.p[i].x;dz=prev.z-sim.p[i].z}
   sim.tick(STEP,input)
  }
  const f=motion(sim.p[i],this.nextPose),dt=steps*STEP;
  if(hypot(dx,dz)<.8){
   const decay=exp(-dt*28);
   f.x+=dx*decay;f.z+=dz*decay
  }
  // A server tick can fall on either side of a local button edge. Do not
  // replay the wind-up or change the Blender roll variant halfway through.
  if(f.dash&&prev.dash&&f.secondDash===prev.secondDash){
   f.dodgeStyle=prev.dodgeStyle;
   if(!sim.freeze&&f.dash!==prev.dash)f.dash=clamp(f.dash,max(0,prev.dash-1.25*dt),max(1e-6,prev.dash-.75*dt))
  }
  if(sameMove(f.atk,prev.atk)&&f.atk.age!==prev.atk.age){
   const last=prev.atk.age;
   f.atk.age=clamp(f.atk.age,last+(sim.freeze?0:dt*.75),last+dt*1.25)
  }
  return f
 }
 advance(dt,axis,ping,emit){
  this.acc+=dt;
  const steps=Math.floor((this.acc+1e-9)/STEP);
  if(!steps||this.game.winner!==null)return;
  this.acc-=steps*STEP;
  this.clock+=steps;
  // Bound extrapolation during a stall. Rebase after sleep instead of
  // playing several seconds of stale inputs at high speed.
  if(this.received!==this.lastReceived&&Math.abs(this.received-this.clock)>12){
   const lastFrame=this.clock-steps;
   this.clock=max(0,this.received-1);this.cursor=this.clock-1;
   this.target=-1;this.lead=null;this.axes.fill(idle);
   // A tap since the last paint hasn't had a chance to run yet. Keep
   // that edge even when the first packet after resume forces a rebase.
   this.pending=this.pending.filter(c=>c.born>lastFrame);
   for(const c of this.pending)c.born=c.tick=this.clock
  }
  this.lastReceived=this.received;
  for(let j=0;j<min(steps,WINDOW);j++)this.axes[(this.clock-j)%WINDOW]=axis;
  while(this.pending.length&&this.pending[0].tick<=this.clock-LIMIT){
   this.pending.shift();
   // No matching echo: an expired input must also leave the cached tail.
   this.target=-1;this.lead=null
  }
  const i=this.seat,here=this.game.p[i],there=this.game.p[1-i];
  const me=this.view.p[i],them=this.view.p[1-i];
  const delay=clamp(round((Number.isFinite(ping)?ping:45)/(STEP*1000))+1,2,LIMIT-2);
  if(this.lead===null||(!here.atk&&!here.dash&&!me.atk&&!me.dash&&!this.pending.length))this.lead=delay;
  // If an echo misses the estimated packet, do not let the outstanding
  // action slide forward in the replay window and repeat its first pose.
  if(this.pending.length)this.lead=clamp(max(this.lead,this.received+1-this.pending[0].tick),0,LIMIT);
  const gap=clamp(this.clock+this.lead-this.received,0,LIMIT);
  if(this.clock-this.received>STALL){
   this.target=-1;this.pending.length=0;
   return
  }
  // Keep both 120 Hz substeps even when a frame arrives late. Bound the
  // jitter buffer after a stall rather than accumulating input delay.
  this.cursor=clamp(this.cursor+steps,max(0,this.received-6),this.received);
  const past=this.history[this.cursor%WINDOW];
  const discard=here.eat&&this.game.biteCancel!==false&&this.pending.some(c=>interruptsBite(here,c.id));
  let f;
  if(here.hit||here.eat&&!discard)f=past[i].hit?past[i]:motion(here);
  else if(gap===0)f=this.history[(this.clock+this.lead)%WINDOW][i];
  else f=this.predict(gap,steps);
  if(emit){
   if(f.dash&&(!me.dash||f.secondDash!==me.secondDash))emit({i,type:'dash',x:me.x,z:me.z});
   if(f.atk&&!sameMove(f.atk,me.atk))emit({i,type:'start',id:f.atk.id,x:me.x,z:me.z,dodgeCounter:f.atk.dodgeCounter})
  }
  Object.assign(me,here,f);
  if(discard)me.eat=null;
  Object.assign(them,there,past[1-i]);
  this.view.fxTime=this.clock*STEP
 }
}
module.exports={Netplay,Link};
