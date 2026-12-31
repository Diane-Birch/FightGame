/* Simulation in metres on the XZ plane. Positive Z points toward the camera.
   No rendering or wall-clock calls. All input is resolved at 120 Hz. */
'use strict';
const {sin,cos,abs,min,max,hypot,atan2,exp,PI}=Math;
// Combat metres keep the same glove reach, body radius and movement cadence.
// The new ring has twice the diameter; mixed-version games use the old metre.
const clip=(n,l,h)=>min(h,max(l,n)),BASE_R=4.42,R=BASE_R*2,MAX_HP=140,DASH=.285,STEP=1/120;
const ROLL=1.86,travel=t=>t*t*(3-2*t);
const tuck=(t,span)=>t>0?min(1,(span-t)/.06,t/.09):0;
// A neutral backstep should not roll in place against the lip. Keep the
// nearest heading whose landing is inside the walking circle. An explicit
// direction is never turned, even when it would run straight into the rim.
function clearLip(f,radius){
 const r=hypot(f.x,f.z),goal=radius-.14;
 if(r+ROLL<=goal)return;
 const nx=f.x/r,nz=f.z/r,limit=(goal*goal-r*r-ROLL*ROLL)/(2*r*ROLL);
 if(f.dx*nx+f.dz*nz<=limit)return;
 const side=nx*f.dz-nz*f.dx<-.03?-1:1,along=side*Math.sqrt(max(0,1-limit*limit));
 f.dx=nx*limit-nz*along;f.dz=nz*limit+nx*along
}
// Equal opposing speeds cancel exactly on contact. Give a walking fighter
// a way back in from the outer metre, not an impulse or a free shove.
function clearance(f,x,z,radius,half){
 const r=hypot(x,z);
 if(r<=radius-1)return 0;
 const step=((x-f.x)*x+(z-f.z)*z)/r;
 return step>.0001?max(0,half-step*.35)*min(1,(r-radius+1)/.65):0
}
// A walk into a planted opponent spends the WALKER'S closing distance.
// Do not spread it over both bodies. Brake head-on pressure rather than
// redirecting a tiny offset into an endless orbit; keep deliberate strafes.
function plant(f,x,z,nx,nz,step,fraction){
 if(step<=0)return;
 const dx=f.x-x,dz=f.z-z,side=dz*nx-dx*nz;
 const brake=clip((.70-abs(side)/hypot(dx,dz))/.16,0,1);
 f.x-=(step*nx-side*nz*brake)*fraction;
 f.z-=(step*nz+side*nx*brake)*fraction
}
function footwork(a,b,ax,az,bx,bz,limit){
 const x=bx-ax,z=bz-az,d=hypot(x,z);
 if(d<limit-1e-7)return; // real overlap, e.g. unfolding at the end of a roll
 const nx=x/d,nz=z/d,da=(a.x-ax)*nx+(a.z-az)*nz,db=(bx-b.x)*nx+(bz-b.z)*nz;
 const closing=max(0,da)+max(0,db);
 if(!closing)return;
 const fraction=clip((limit-d+da+db)/closing,0,1);
 plant(a,ax,az,nx,nz,da,fraction);
 plant(b,bx,bz,-nx,-nz,db,fraction)
}
const GUARD_LOCK=1.5,DASH_WINDOW=DASH+.24;
const LIFT=.185,LIFT_MISS=.38,LIFT_RECOVER=.16,LIFT_CD=1.8,KNEEL=1.2;
const PARRY_RULES=5,HOOK_STUN=.50;
// A kick is only reachable through a second button edge after a confirmed lift.
const execution=[.22,.45,2.68,18,6.1,1.34,.34,.39];
// Give takeoff another 80 ms without extending the full move.
const flyingKick=[.30,.37,...execution.slice(2)];
const slowKick=[.39,.43,...execution.slice(2)];
function ender(id){return id==='upper'||id==='fin'}
function defenseOpen(f){
 // Keep the original 180 ms before defensive cancels, even with longer stun.
 return f.hit>0&&f.hit<=(f.impact?.third?HOOK_STUN-.18:.20)&&f.impact?.id==='hook'&&!f.knee
}
function awaitingThird(f,e){
 return f.impact?.third&&(e.chain===2||e.atk&&!e.atk.fired&&ender(e.atk.id))
}
function dashDelay(second,carrot,oldPace){
 if(second)return carrot?1.44:1.8;
 if(oldPace)return carrot?.832:1.04;
 return carrot?.68:.85
}
function shieldStage(value){return value<=0?5:value<=20?4:value<=40?3:value<=60?2:value<100?1:0}
// Slot numbers also address the Blender atlas and the first seven Feast meshes.
const dishes=[
 ['辣椒','火力全开','普通攻击伤害 +25%','#ff8561','拳力'],
 ['胡萝卜','健步如飞','移速 +25%  ·  闪避冷却 −20%','#bbf976','疾行'],
 ['牛肉','大力出奇迹','击退距离 +35%','#ffc580','击退'],
 ['白菜','回春妙菜','恢复 20 点体力','#aeff97','回血'],
 ['玉米','能量爆棚','恢复 30 点奥义能量','#ffe066','回气'],
 ['土豆','铜墙铁壁','受伤 −25%  ·  护盾损耗减半','#f5bf93','坚甲'],
 ['金色松茸','菌王降临','体力 +15  ·  伤害 +20%  ·  移速 +15%','#fff087','菌王']
];
const BITE=.35,BUFF=5,PLATE=.94;
function flavour(roll){return roll<.05?6:min(5,Math.floor((roll-.05)*6/.95))}
// Voluntary cancellation consumes the reserved serving, not its benefits.
// A rejected roll shouldn't cost a dish. Getting hit still uses spit().
function interruptsBite(f,id){
 return !!f.eat&&!f.hit&&(id==='jab'||id==='heavy'||id==='dash'&&(f.dashWindow>0||f.cd<=.095))
}
function canEat(f){return !f.eat&&!f.hit&&!f.atk&&!f.dash&&!f.guardHeld&&!f.iframes&&!f.liftLock&&f.y<.06&&f.hp>0}
function looseDish(k,sx,sy,sz,x,z,radius,toss=false){
 const r=max(1,hypot(x,z)/(radius-.79));
 return {k,sx,sy,sz,x:x/r,z:z/r,age:0,air:toss?.46:.72,toss}
}
const marks={bruise:70,tooth:45,nose:20};
const classicMoves={
 //       windup, recovery, reach, damage, launch, half-angle, lift, step
 jab:    [.096,.19,2.06,7,1.55,.70,.035,.19],
 hook:   [.118,.22,2.14,8,2.01,1.05,.09,.23],
 upper:  [.156,.36,2.28,13,7.7,.80,.74,.34],
 heavy:  [.335,.36,2.39,17,8.4,.66,.38,.43],
 counter:[.106,.33,2.35,10,5.1,.89,.28,1.02],
 crush:  [.236,.45,1.97,11,4.7,.76,.18,.19],
 fin:    [.205,.42,2.5,20,10.25,.95,.64,.5],
 flare:  [.265,.58,2.88,24,11.5,.88,.88,.83],
 cyclone:[.20,.65,2.75,21,10.5,1.21,.98,.55],
 gale:   [.235,.615,2.8,22,10.9,1.04,.93,.67]
};
// Startup, recovery, reach, damage, impulse, half-angle, lift, travel.
// Keep the same input and move ID across all three kits.
const finishers=[
 [.275,.43,2.53,17,10.25,.82,.36,.49],
 [.208,.29,2.46,15,7.55,1.23,.95,.42],
 [.25,.38,2.35,14,8.7,PI,.51,.31]
];
const charged=[.69,.46,2.51,22,10.4,.72,.46,.47];
const riposte=[.157,.39,2.51,12,10.2,.92,.53,.54];
// Build these once. Only timing changes, so range, damage and travel stay authored.
const slower=m=>[m[0]*1.23,m[1]*1.14,...m.slice(2)];
const moves=Object.fromEntries(Object.entries(classicMoves).map(([id,m])=>[id,slower(m)]));
const pacedFinishers=finishers.map(slower),pacedReply=slower(riposte);
const quickFinishers=pacedFinishers.map(([startup,...rest])=>[startup*.85,...rest]);
// Ten more simulation ticks to read the third strike. Keep the link, travel,
// recovery, damage and character-specific timing differences intact.
const telegraph=([startup,...rest])=>[startup+10*STEP,...rest];
const delayedUpper=telegraph(moves.upper),delayedFinishers=quickFinishers.map(telegraph);
const CHAIN_WINDOW=.85,CHAIN_BUFFER=.45;
const classicDash=.234;
function fighter(i,skin){
 const s=i?-1:1;
 return {i,skin,x:-s*1.88,z:s*.25,y:0,vy:0,vx:0,vz:0,dir:s*PI/2,
 hp:MAX_HP,trail:MAX_HP,chi:0,combo:0,best:0,comboTime:0,chain:0,chainTime:0,
 atk:null,hit:0,flash:0,dash:0,dodgeStyle:-1,cd:0,dx:0,dz:0,walk:0,speed:0,
 liftLock:0,liftCD:0,liftWin:false,knee:0,
 perfect:0,buffer:null,ai:0,orbit:1,pace:0,braced:0,iframes:0,guard:0,guardHeld:0,guardTap:0,
  buff:[0,0,0,0,0,0,0],buffAt:Array(7).fill(-10),eat:null,flavour:null,dashCooldown:.85,dashWindow:0,secondDash:false,shield:100,guardLock:0,rest:0,braceHit:0,
 plan:0,read:null,habits:0,feints:0,lifeline:true,launched:false,sore:0,impact:null};
}
// Movement and aim are separate. At coincident points keep the last
// valid heading until collision separation provides a direction again.
function bearing(f,e){
 const x=e.x-f.x,z=e.z-f.z;
 return x*x+z*z>1e-12?atan2(x,z):f.dir
}
class Duel{
 constructor(skin=0,level=1,random=Math.random,cosmetic=Math.random,foodRandom=Math.random){
  this.radius=R;this.footwork=true;this.cosmetic=cosmetic;this.foodRandom=foodRandom;this.food=[];this.nextBoil=3;
  this.comboRules=true;this.comboV2=true;this.dodgeChoice=true;this.shieldLift=true;this.paced=true;this.doubleDash=true;this.maxHp=MAX_HP;this.dashSpan=DASH;
  this.longThird=true;this.wideLift=true;this.longKneel=true;this.parryRules=PARRY_RULES;
  this.skin=skin;this.level=level;this.rand=random;this.time=0;this.events=[];
  this.p=[fighter(0,skin),fighter(1,skin===0?1:0)];this.freeze=0;this.slow=0;this.normalAt=0;this.focusEnabled=true;
  this.winner=null;this.reason='';this.splash=false;this.after=0;this.acc=0;
  this.lastContact=[null,null];this.finishShot=null;
  this.cpu=true;this.training=level===-1;this.practice=0;this.duration=60;this.fxTime=0;this.facePair();
 }
 get wideRing(){return this.radius===R}
 get liftWindow(){return this.wideLift?LIFT:.11}
 get kneelDuration(){return this.longKneel?KNEEL:.82}
 event(type,f,data={}){this.events.push({type,i:f.i,x:f.x,z:f.z,...data})}
 // One gate for both players. Rejected cues are discarded, never deferred.
 focus(seconds,kind='defense'){
  if(!this.focusEnabled||this.winner!==null||this.fxTime<this.normalAt||this.slow>0)return false;
  this.normalAt=this.fxTime+seconds+3.2;
  if(kind==='detail')return true;
  this.slow=seconds;return true
 }
 clearPlayerInput(){
  const f=this.p[0];f.buffer=null;f.guardTap=0;f.guard=f.guardHeld=0
 }
 // An attack commits to one direction, like the original stance.
 // Both fighters otherwise track each other, including while circling.
 facePair(){
  const [a,b]=this.p;
  if(!a.atk)a.dir=bearing(a,b);
  if(!b.atk)b.dir=bearing(b,a)
 }
 abandonBite(i,id){
  const f=this.p[i];
  if(this.biteCancel===false||!interruptsBite(f,id))return false;
  f.eat=null;f.buffer=null;
  return true
 }
 tapGuard(i){
  if(this.p[i].liftLock)return;
  // Keep a tap alive for the same window as a held parry, without refreshing guardHeld.
  this.p[i].guardTap=this.comboRules?.16:.067
 }
 get chainBuffer(){return this.comboV2?CHAIN_BUFFER:this.paced?.305:.245}
 get chainWindow(){return this.comboV2?CHAIN_WINDOW:this.comboRules?.6:.595}
 liftable(a){
  return this.shieldLift&&(ender(a.id)||this.parryRules>=5&&a.dodgeCounter)
 }
 canLift(i){
  const f=this.p[i],e=this.p[1-i];
  if(!this.shieldLift||f.dash||f.eat||f.guardLock||f.liftCD||f.liftLock||f.knee||f.hit&&f.impact?.id!=='hook')return false;
  // An immediate dodge counter lands before the missed punch has recovered.
  // Only that evaded strike can be committed to a lift, including a baited one.
  return !f.atk||!!(this.parryRules>=5&&f.atk.evaded&&
   (e.perfect&&!e.parried||e.atk?.dodgeCounter&&!e.atk.fired))
 }
 input(id,i=0,axis=null,guarded=false){
  if(this.winner!==null)return;
  const f=this.p[i],e=this.p[1-i];
  if(id==='parry'){
   if(!this.shieldLift||f.dash||f.eat||f.guardLock)return;
   if(e.knee===1&&!f.hit&&!f.atk){
    if(!f.buffer){
     f.buffer={id:'execute',ttl:.22};
     // Both seats can commit on the last kneeling tick, even when the
     // opponent's motion runs first. act() covers the kick startup.
     if(this.longKneel)e.hit=max(e.hit,2*STEP)
    }
    return
   }
   // Never buffer a timed lift through stun, cooldown, or a dodge.
   if(!this.canLift(i))return;
   if(f.atk){f.atk=null;f.iframes=0}
   f.liftCD=LIFT_CD;f.liftLock=this.liftWindow+LIFT_MISS;f.liftWin=false;
   f.hit=f.chain=f.perfect=f.guard=f.guardTap=f.guardHeld=f.braced=f.dashWindow=0;
   f.buffer=null;this.event('lift',f);return
  }
  if(f.liftLock&&!f.liftWin||f.buffer?.id==='execute')return;
  // Don't let a queued punch replace a dodge or trade with a delayed finisher.
  if(id!=='dash'&&awaitingThird(f,e))return;
  // Committing a light uses up the choice. A super cannot be inserted
  // between the two protected lights, even with a pre-buffered press.
  if(e.knee&&(f.atk?.id==='jab'||e.knee===2)&&id!=='jab')return;
  if(id==='charge'){
   const a=this.p[i].atk;
   if(this.comboRules&&a?.id==='heavy'&&!a.punish&&!a.boost&&!a.fired&&!a.charged&&a.age>=.10&&a.age<a.m[0]){
    a.m=charged;a.charged=true;this.event('charge',this.p[i])
   }
   return
  }
  if(!['jab','heavy','dash','super'].includes(id))return;
  this.abandonBite(i,id);
  const head=f.buffer;
  // Only dodges remember the stick. Buffered punches pick up the target
  // at the start of each move, even if it moved during hit-stop.
  const entry={id,guarded,issued:this.fxTime,ttl:this.paced?.22:.195,axis:id==='dash'&&axis?[axis[0],axis[1]]:null};
  if(id==='dash'){
   if(f.dashWindow>0){
    // Capture a new stick direction, but finish the first roll before turning.
    if(head?.id==='dash')return;
    entry.ttl=f.dash+.06
   }else if((!i||this.online)&&f.cd>.095)return;
   else if(this.doubleDash&&head?.id==='dash'){
    if(!head.next)head.next=entry;
    return
   }
  }
  if((!i||this.online)&&id==='super'&&f.chi<100&&head){this.event('empty',f);return}
  // Buffer only legal continuations of the two light attacks. The second
  // press cannot erase the first when they arrive before the same fixed tick.
  const afterDash=this.dodgeChoice&&(f.dash||head?.id==='dash'||f.perfect&&!f.parried);
  if((!i||this.online)&&(id==='jab'||id==='heavy')&&!f.hit&&(afterDash||!f.perfect&&!f.dash)){
   // Preserve a roll (or both rolls) and its first attack even within one tick.
   // The usual hit confirmation still gates each follow-up in act().
   if(afterDash&&head?.id==='dash'){
    let tail=head.next?.id==='dash'?head.next:head;
    for(let n=0;n<2&&tail.next?.id==='jab';n++)tail=tail.next;
    if(!tail.next)tail.next=entry;
    return
   }
   if(afterDash&&head?.id==='heavy')return;
   if(afterDash&&f.dash)entry.ttl=max(entry.ttl,f.dash+.05);
   const a=f.atk;
   if(head&&(head.id==='dash'||head.id==='heavy'&&head.parent))return;
   if(head&&head.id==='jab'&&(!a||a.id==='jab'||a.id==='hook')){
    const depth=a?(a.id==='hook'?2:1):f.chain;
    if(depth>=2)return;
    if(!head.next)head.next=entry;
    else if(!depth&&head.next.id==='jab'&&!head.next.next)head.next.next=entry;
    return
   }
   if(a&&(a.id==='jab'||a.id==='hook')&&(!a.fired||a.connected)){
    entry.parent=a;entry.ttl=this.chainBuffer
   }
  }
  f.buffer=entry;
 }
 setPractice(mode){
  if(!this.training||!Number.isInteger(mode)||mode<0||mode>(this.shieldLift?3:2))return;
  this.food.length=0;this.tasting=false;this.practice=mode;
  this.report={attempts:0,perfect:0,converts:0,streak:0,best:0};
  this.events.length=0;this.resetPractice()
 }
 resetPractice(){
  this.p=[fighter(0,this.skin),fighter(1,this.skin===0?1:0)];
  this.lastContact=[null,null];this.slow=this.freeze=0;
  // Respawning a dummy changes neither the shared focus clock nor its gate.
  const [a,b]=this.p;a.chi=100;
  if(this.practice){a.x=-.94;b.x=.94;a.z=b.z=0}
  this.facePair();this.lesson={phase:'ready',left:1.4}
 }
 train(dt){
  const t=this.lesson,[a,b]=this.p;
  if(this.practice===1){b.braced=.3;return}
  if(this.practice===3){
   t.left-=dt;
   if(t.left>0)return;
   if(t.phase==='ready'){
    t.phase='chain';t.left=.16;
    t.end=this.report.attempts?['jab','heavy',null][Math.floor(this.rand()*3)]:'jab';
    this.report.attempts++;
    this.input('jab',1);this.event('cue',b)
   }else if(t.phase==='chain'&&b.atk?.id==='jab'){
    this.input('jab',1);t.phase='second';t.left=.27
   }else if(t.phase==='second'){
    if(t.end)this.input(t.end,1);
    t.phase='finish';t.left=2.85
   }else this.resetPractice();
   return
  }
  if(this.practice!==2)return;
  t.left-=dt;
  if(t.left>0)return;
  if(t.phase==='ready'){
   t.phase='windup';t.left=moves.heavy[0]+.125;
   if(b.hit||b.atk){t.phase='interrupt';t.left=1;return}
   this.input('heavy',1);this.event('cue',b)
  }else if(t.phase==='windup'||t.phase==='reply'){
   if(t.phase==='reply')this.report.streak=0;
   t.phase=t.phase==='reply'?'late':'interrupt';t.left=.92
  }else this.resetPractice()
 }
 judge(){
  const t=this.lesson,r=this.report,[a,b]=this.p;
  if(t.phase==='windup'){
   if(b.hit&&!a.hit){t.phase='interrupt';t.left=1;return}
   if(!b.atk||!b.atk.fired)return;
   r.attempts++;
   if(a.perfect||a.guard){
    t.defense=a.dash?'闪避':'格挡';
    t.lead=a.dash?this.dashSpan-a.dash:a.guard;
   }
   if(a.perfect){r.perfect++;t.phase='reply';t.at=this.fxTime;t.left=a.perfect+.15;return}
   r.streak=0;t.left=1.05;
   t.phase=a.hit?'hit':a.guard&&this.lastContact[0]?.blocked?'early':'evade'
  }else if(t.phase==='reply'){
   if(a.atk&&(a.atk.id==='counter'||a.atk.reply)){
    if(a.atk.fired){
     if(a.atk.connected){
      r.converts++;r.streak++;r.best=max(r.streak,r.best);t.phase='success'
     }else{t.phase=a.atk.offAxis?'offAxis':'short';r.streak=0}
     t.left=1.18
    }
   }else if(!a.perfect){t.phase=t.defense==='闪避'&&a.atk?.id==='jab'?'light':'late';r.streak=0;t.left=1}
  }
 }
 // Keep a dish reserved through the bite. A hit returns the same slot to play.
 popFood(k,x,z,angle){
  if(this.winner!==null||this.slots()>=2)return;
  const unit=this.radius/BASE_R;
  const d=looseDish(k,5.11*unit*sin(angle),-.29*unit,5.11*unit*cos(angle),x,z,this.radius);
  this.food.push(d);this.event('boil',this.p[0],{k,x:d.sx,z:d.sz});return d
 }
 slots(){return this.food.length+Number(!!this.p[0].eat)+Number(!!this.p[1].eat)}
 spit(f,rx,rz){
  const d=f.eat;if(!d)return;
  f.eat=null;
  // Pop toward the attacker with a lateral offset, clear of the hurt fighter.
  const side=f.x*rz-f.z*rx>0?-1:1;
  this.food.push(looseDish(d.k,f.x+sin(f.dir)*.56,1.18,f.z+cos(f.dir)*.56,
   f.x-rx*1.5+rz*side*.93,f.z-rz*1.5-rx*side*.93,this.radius,true));
  this.event('spit',f,{k:d.k})
 }
 swallow(f,k){
  f.eat=null;
  const hp=f.hp,chi=f.chi;
  if(k===3||k===6){
   f.hp=min(this.maxHp,hp+(k===3?20:15));f.trail=max(f.trail,f.hp);
   if(f.hp>marks.bruise)f.sore=0
  }
  if(k===4)f.chi=min(100,chi+30);
  if(k===1&&f.cd>0&&!f.buff[1]){
   const delay=dashDelay(f.secondDash,true,this.paced&&!this.doubleDash);
   if(f.dashCooldown>delay){f.cd*=delay/f.dashCooldown;f.dashCooldown=delay}
  }
  if(k!==3&&k!==4)f.buff[k]=BUFF;
  f.buffAt[k]=this.time;
  f.flavour={k,at:this.time,hp:f.hp-hp,chi:f.chi-chi};
  this.event('swallow',f,{k})
 }
 simmer(dt){
  for(const f of this.p){
   if(f.eat&&(f.eat.left-=dt)<1e-8)this.swallow(f,f.eat.k)
  }
  if(!this.training&&this.time+1e-8>=this.nextBoil){
   this.nextBoil=this.time+4+this.foodRandom()*3;
   if(this.slots()<2&&this.foodRandom()<.7){
    const a=this.foodRandom()*2*PI,r=(1.28+this.foodRandom()*1.96)*(this.radius/BASE_R);
    this.popFood(flavour(this.foodRandom()),sin(a)*r,cos(a)*r,a+(this.foodRandom()-.5)*.73)
   }
  }
  for(let j=this.food.length-1;j>=0;j--){
   const d=this.food[j];d.age+=dt;
   const t=d.age-d.air;
   if(t<0)continue;
   if(t<dt)this.event('land',this.p[0],{k:d.k,x:d.x,z:d.z});
   if(t>=6){this.food.splice(j,1);continue}
   if(t<.32)continue; // two short hops
   let who=null,best=PLATE;
   for(const f of this.p){
    if(!canEat(f)||this.training&&f.i||awaitingThird(f,this.p[1-f.i]))continue;
    const dist=hypot(f.x-d.x,f.z-d.z);
    if(dist<best||who&&dist===best&&this.foodRandom()<.5){best=dist;who=f}
   }
   if(!who)continue;
   this.food.splice(j,1);
   who.eat={k:d.k,x:d.x,z:d.z,left:BITE};
   who.chain=who.perfect=who.braced=who.plan=0;
   this.event('bite',who,{k:d.k})
  }
 }
 pursue(f,e,dist,rate){
  if(!this.food.length||f.hit||f.atk||f.dash||f.braced||f.perfect||f.buffer||e.eat)return;
  if(dist<2.62&&e.atk&&!e.atk.fired)return;
  let goal,score=0;
  for(const d of this.food){
   if(d.age<.22||d.k===3&&f.hp===this.maxHp||d.k===4&&f.chi>=98||f.buff[d.k]>3)continue;
   const dx=d.x-f.x,dz=d.z-f.z,r=hypot(dx,dz);
   const worth=d.k===6?6:d.k===3&&f.hp<60?5:3.7;
   const urgency=worth-r-(dist<2.18&&r>1.55?1.8:0)-(hypot(d.x-e.x,d.z-e.z)<r-.7?1:0);
   if(urgency>score){score=urgency;const s=r<.66?0:rate/r;goal=[dx*s,dz*s]}
  }
  return goal
 }
 intent(f,e,dt){
  if(!this.cpu||this.training||f.eat)return [0,0];
  const level=this.level,rx=e.x-f.x,rz=e.z-f.z,d=max(.01,hypot(rx,rz)),u=rx/d,v=rz/d;
  const r=hypot(f.x,f.z),danger=r>this.radius-1.30,rate=[.59,.79,.95][level];
  const strike=id=>this.input(id,1);
  const target=this.pursue(f,e,d,rate);
  if(target)return target;
  f.ai-=dt;
  if(level&&e.eat&&e.eat.left<.29&&d<2.2&&!f.hit&&!f.dash&&!f.atk&&!f.buffer&&f.ai<.25){
   f.braced=f.plan=0;strike('jab');f.ai=.42;return [0,0]
  }f.pace-=dt;
  if(f.pace<=0){f.orbit=this.rand()<.5?-1:1;f.pace=.5+this.rand()*1.1}
  let side=f.orbit*(d>2.85?.34:.61),forward=d>2.02?1:d<1.73?-.26:.08;
  if(this.footwork){
   // Close in steps, not a full-speed tether to the other fighter. Observe
   // actual retreat (not the player's stick), and plant between approaches.
   const chase=clip((d-1.92)/2.35,0,1);
   // At contact a sub-millimetre correction can precede the first stride.
   const away=e.mx===undefined?0:clip((e.mx*u+e.mz*v)/3.4,0,1)*e.speed;
   const pause=clip((.35-f.pace)*6,0,1)*(1-chase);
   forward=d<1.78?-.19:d<1.95?0:(.38+.62*chase)*(1-.46*pause)*(1-.26*away);
   side=f.orbit*(.29-.18*chase)*(1-pause)*(1-.55*away)
  }
  if(danger){side=(f.x*v-f.z*u>0?1:-1)*.98;forward+=.22}
  // Respond only to visible actions. Each new windup gets one defensive roll,
  // not a fresh roll every 1/120 s. A baited response remains committed.
  const attack=e.atk,free=!f.hit&&!f.atk&&!f.dash&&!f.liftLock;
  const liftOnly=f.atk?.evaded&&attack?.dodgeCounter&&this.canLift(f.i);
  if(this.shieldLift&&e.knee===1&&!f.atk&&!f.buffer&&e.hit<this.kneelDuration-.27){
   strike(f.chi===100&&hypot(e.x,e.z)>this.radius-1.45?'super':'parry');return [0,0]
  }
  f.feints=max(0,f.feints-dt*.23);
  f.habits=max(0,f.habits-dt*.42);
  if(attack&&attack!==f.read){
   f.read=attack;f.observed=false;
   if(attack.id==='jab'||attack.id==='hook'||attack.id==='upper')f.habits=min(4,f.habits+1);
   else f.habits=0
  }
  if(f.hit||f.atk||f.dash)f.plan=0;
  if(f.plan){
   f.plan=max(0,f.plan-dt);side=0;forward=d>1.86?.9:0;
   if(!f.plan){
    if(d<2.14&&f.guard>=.14)strike('jab');
    f.ai=.66;f.braced=.025
   }
  }else if(level&&f.perfect>0&&!f.hit&&!f.atk&&d<3.20&&
           f.perfect<(level===2?.665:.56)&&!f.buffer){
   strike(this.dodgeChoice&&!f.parried?'heavy':'jab');f.ai=.5;f.braced=0
  }else if((free||liftOnly||this.shieldLift&&defenseOpen(f))&&level&&attack&&!f.observed&&!attack.fired&&d<2.8&&
       attack.age>=(level===2?.12:.15)&&attack.m[0]-attack.age<(this.longThird&&this.shieldLift&&ender(attack.id)?.10:.127)){
   f.observed=true;
   const n=this.rand(),unblockable=attack.m[3]>=20;
   if(this.liftable(attack)&&this.canLift(f.i)&&n<.07*level){
    strike('parry');f.ai=.45
   }else if(!liftOnly&&!f.cd&&n<(unblockable?.34:.16)*level){
    const lateral=f.x*v-f.z*u;
    this.input('dash',1);side=abs(lateral)>.45?Math.sign(lateral):f.orbit;forward=danger?.35:0;f.ai=.31
   }else if(!liftOnly&&!unblockable&&n<.32*level+.12){
    f.braced=.275;f.ai=.32
   }
  }else if(f.ai<=0&&free){
   const n=this.rand();
   if(level&&e.guard>.32&&d<2.04&&f.chi<100&&n<(level===2?.83:.54)){
    // Commit to a real guard hold before the break. A late re-guard still parries.
    f.plan=level===2?.17:.24;f.braced=f.plan+.06;f.ai=.34
   }else if(level&&e.dash&&f.feints>.6&&d<3.2){
    side*=.25;forward=.48;f.ai=e.dash+.025
   }else if(level&&attack&&attack.fired&&!attack.connected&&d<2.21&&
            attack.m[0]+attack.m[1]-attack.age>.125){
    strike('jab');f.ai=.32
   }else if(level&&f.habits>1.3&&d<2.39&&!e.guard&&n<level*.21){
    // Predict a repeated chain; do not read a queued button.
    f.braced=.20;f.ai=.23;f.habits=0
   }else if(d<2.19||f.chi>=100&&d<2.9){
    let id=f.chi>=100?'super':n<(.31+level*.07)||f.chain===2?'heavy':'jab';
    strike(id);f.ai=(id==='jab'&&this.rand()<.37+level*.27?.3:.51+this.rand()*.4)+[.32,.05,-.025][level];
   }
  }
  if(f.braced&&free){
   if(!f.plan||d<=1.86)return [0,0];
   return [u*rate*.9,v*rate*.9]
  }
  let x=u*forward-v*side,z=v*forward+u*side;
  if(danger){const k=.17*(BASE_R/this.radius);x-=f.x*k;z-=f.z*k}
  const k=rate/max(1,hypot(x,z));return [x*k,z*k];
 }
 act(f,e,mx,mz,defend){
  const b=f.buffer;if(!b||f.eat||f.liftLock)return;
  if(f.hit&&!(this.shieldLift&&b.id==='dash'&&defenseOpen(f)))return;
  if(f.atk?.recoil)return;
  if(b.parent&&(b.parent!==f.atk||b.parent.fired&&!b.parent.connected)){
   f.buffer=null;return
  }
  if(b.id==='dash'&&f.cd>0&&!f.dashWindow)return;
  const dodge=this.dodgeChoice&&f.perfect>0&&!f.parried;
  if(f.dash){
   if(!f.perfect||!(b.id==='jab'||dodge&&b.id==='heavy')||f.dash>(this.paced?.186:.153))return;
   f.dash=0;f.iframes=0
  }
  if(f.atk){
   const a=f.atk;
   if(b.id==='dash'&&!f.cd&&a.id==='heavy'&&!a.punish&&a.age<.155){
    f.atk=null;this.event('feint',f);
    if(!f.i&&this.cpu&&!this.training)e.feints=min(2,e.feints+1)
   }else{
    // Only a confirmed hook can skip the last 42 ms into its unique finish.
    const link=this.comboV2&&a.id==='hook'&&b.id==='heavy'&&f.chain===2;
    const delay=link?.075:this.paced?.117:.095;
    if(!a.connected||a.age<a.m[0]+delay||!(a.id==='jab'||a.id==='hook'||a.reply&&a.id==='counter'))return
   }
  }
  const dir=bearing(f,e);
  let id=b.id;f.buffer=null;
  if(id==='dash'){
   f.hit=0;
   if(f.impact?.third)f.impact=null;
   const second=f.dashWindow>0;
   if(b.axis)[mx,mz]=b.axis;
   let l=hypot(mx,mz);
   if(this.wideRing){
    // A committed roll replaces the tail of a previous hit, never adds to it.
    f.vx=f.vz=0;
    // Settle a launch or steam rescue through the tuck, not in mid-roll.
    // Keep the current height on takeoff instead of snapping to the floor.
    if(f.y>0)f.vy=min(f.vy,-f.y/.105);
    if(l<.14)l=0
   }
   // Without a direction, step straight away from the opponent.
   f.dx=l?mx/l:-sin(dir);f.dz=l?mz/l:-cos(dir);
   if(this.wideRing){
    if(!l)clearLip(f,this.radius);
    f.retreat=sin(dir)*f.dx+cos(dir)*f.dz<-.12
   }
   f.dashX=f.x;f.dashZ=f.z;f.dash=this.dashSpan;
   f.secondDash=second;f.dashWindow=this.doubleDash&&!second?DASH_WINDOW:0;
   f.cd=f.dashCooldown=dashDelay(second,f.buff[1],this.paced&&!this.doubleDash);
   f.atk=null;f.iframes=f.dash;f.chain=0;
   if(b.next&&(b.next.id==='dash'?f.dashWindow:this.dodgeChoice)){f.buffer=b.next;f.buffer.ttl=f.dash+.06}
   // Choose once per accepted dash. Rendering never consumes the AI random stream.
   const pick=this.cosmetic();
   f.dodgeStyle=f.dodgeStyle<0?Math.floor(pick*3):(f.dodgeStyle+1+Math.floor(pick*2))%3;
   this.event('dash',f);return;
  }
  if(id==='execute'){
   if(e.knee!==1)return
  }else if(id==='super'){
   if(f.chi<100){if(!f.i||this.online)this.event('empty',f);return}
   id=f.skin===2?'gale':f.skin===1?'cyclone':'flare';f.chi=0;f.iframes=.25;
   this.event('super',f,{id,focus:this.focus(0)});this.freeze=.11;
  }else if(dodge&&id==='heavy')id='counter';
  else if(id==='jab'){
   if(f.perfect>0&&!dodge)id='counter';
   else if((defend||b.guarded)&&f.guard>=.14)id='crush';
   else id=['jab','hook','upper'][f.chain]
  }
  else if(f.chain===2&&(!this.comboRules||!f.perfect))id='fin';
  if(this.practice===2&&!f.i&&(id==='counter'||id==='heavy'&&f.perfect&&f.parried)&&this.lesson.phase==='reply'){
   // Record only the command that was executed. A negative offset is an
   // intentional buffered response, not an instantaneous reaction.
   this.lesson.press=b.issued-this.lesson.at;this.lesson.heavy=b.id==='heavy'
  }
  f.dir=dir;
  f.dashWindow=0;
  const m=id==='execute'?(this.parryRules>=5?slowKick:this.wideLift?flyingKick:execution):(this.paced?moves:classicMoves)[id];
  f.atk={id,age:0,m,dir,fired:false,connected:false,boost:f.perfect>0&&(!dodge||b.id!=='jab')};
  // A choice made before the deadline covers startup, not an extra combo.
  if(e.knee===1||e.knee===2&&id==='hook'){
   f.atk.punish=true;
   e.hit=max(e.hit,f.atk.m[0]+STEP)
  }
  if(dodge&&id==='counter')f.atk.dodgeCounter=true;
  if(this.comboRules){
   const delayed=this.shieldLift&&this.longThird;
   if(id==='upper'&&delayed)f.atk.m=delayedUpper;
   if(id==='fin')f.atk.m=(delayed?delayedFinishers:this.comboV2?quickFinishers:this.paced?pacedFinishers:finishers)[f.skin];
   if(f.perfect&&f.parried&&(id==='heavy'||id==='counter')){
    f.atk.reply=true;
    if(id==='heavy')f.atk.m=this.paced?pacedReply:riposte
   }
  }
  f.perfect=0;f.chain=0;
  if(b.next&&(id==='jab'||id==='hook')&&(!f.atk.punish||id==='jab'&&b.next.id==='jab')){
   f.buffer=b.next;f.buffer.parent=f.atk;f.buffer.ttl=this.chainBuffer
  }
  this.event('start',f,{id,dodgeCounter:f.atk.dodgeCounter});
 }
 // Never consume client equipment in authoritative or predicted Arena play.
 localGlove(f){return !this.online&&f.i===0?this.trainingGlove:0}
 motion(f,e,mx,mz,dt,defend=false){
  f.liftLock=max(0,f.liftLock-dt);f.liftCD=max(0,f.liftCD-dt);
  if(!f.liftLock)f.liftWin=false;
  for(const k of ['hit','flash','dash','dashWindow','cd','comboTime','chainTime','perfect','iframes','braced','braceHit'])f[k]=max(0,f[k]-dt);
  for(let i=0;i<7;i++)if(f.buff[i])f.buff[i]=f.buff[i]<=dt+1e-8?0:f.buff[i]-dt;
  if(f.guardTap>0){
   defend=true;f.guardTap=max(0,f.guardTap-dt)
  }
  if(!f.comboTime)f.combo=0;
  if(!f.chainTime)f.chain=0;
  if(f.buffer&&(f.buffer.ttl-=dt)<0)f.buffer=null;
  const l=hypot(mx,mz);if(l>1){mx/=l;mz/=l}
  // The break timer also gates buffered guard taps and defensive AI plans.
  if(f.guardLock>0){
   f.guardLock=max(0,f.guardLock-dt);
   if(!f.guardLock)f.shield=60
  }
  if(this.longKneel&&f.knee===1&&f.hit<1e-8)f.hit=0;
  if(!f.hit)f.knee=0;
  this.act(f,e,mx,mz,defend||f.braced);
  f.guardHeld=!f.liftLock&&!f.eat&&(defend||f.braced)?f.guardHeld+dt:0;
  f.guard=!f.guardLock&&!f.atk&&(!f.hit||this.shieldLift&&defenseOpen(f))&&!f.dash?f.guardHeld:0;
  // Tapping or holding guard never restores durability between hits.
  f.rest=f.guardHeld||f.guardLock||f.hit?0:f.rest+dt;
  if(f.rest>.6&&f.shield<100)f.shield=min(100,f.shield+dt*36*(this.localGlove(f)===2?1.03:1));
  let x=0,z=0;
  if(f.dash){
   // Integrate the distance curve, not a sampled speed. Both ends have zero
   // velocity, including the last fractional tick. No carry into walking.
   const u=1-f.dash/this.dashSpan;
   const rush=this.wideRing?ROLL*(travel(min(1,u+dt/this.dashSpan))-travel(u))/dt:
    1.24*(4.9+4.1*sin(f.dash/this.dashSpan*PI))*(this.paced?classicDash/DASH:1);
   x=f.dx*rush;z=f.dz*rush;
  }else if(f.atk){
   const a=f.atk; a.age+=dt;
   const t=(a.age/a.m[0]-.47)/.53;
   if(t>=0&&t<1){
    const l=sin(t*PI)*a.m[7]*PI/(1.06*a.m[0]);
    x=l*sin(a.dir);z=l*cos(a.dir);
   }
   if(a.recoil?a.age>=a.m[0]+.25:a.age>=a.m[0]+a.m[1])f.atk=null;
  }else if(!f.hit&&!f.liftLock&&!awaitingThird(f,e)){
   const k=(f.skin===1?3.99:3.72)*(f.eat?.23:f.guard?(this.comboRules?.5:.34):1)*(this.localGlove(f)===3?1.02:1)*(1+(f.buff[1]?.25:0)+(f.buff[6]?.15:0));x=mx*k;z=mz*k;
  }
  if(!this.wideRing){
   if(x*x+z*z>.01){f.mx=x;f.mz=z}
   f.speed+=(min(1,hypot(x,z)/3.3)-f.speed)*min(1,dt*23);f.walk+=dt*f.speed*16
  }
  // Walking and lunging stop at the lip. Knockback may push through it.
  let px=f.x+x*dt,pz=f.z+z*dt,r=hypot(px,pz);
  const edge=this.radius-(f.dash?.055:.14);
  if(r>edge){
   // A dash or shove can leave us outside the walking radius. Only clip outward travel.
   const cap=max(edge,hypot(f.x,f.z));
   if(r>cap){const k=cap/r;px*=k;pz*=k}
  }
  // Stop sub-centimetre drift at the lip before it can cause a delayed loss.
  if(f.vx*f.vx+f.vz*f.vz<.0001)f.vx=f.vz=0;
  f.x=px+f.vx*dt;f.z=pz+f.vz*dt;
  f.vx*=exp(-5.7*dt);f.vz*=exp(-5.7*dt);
  f.vy-=24*dt;f.y=max(0,f.y+f.vy*dt);if(!f.y)f.vy=0;
  if(!f.flash)f.trail=max(f.hp,f.trail-dt*59);
 }
 // Animate only progress along the requested direction, not collision,
 // recoil or a blocked push. The walk phase now stops with the feet.
 stride(f,mx,mz,x,z,dt){
  const dx=f.x-x,dz=f.z-z,l=hypot(mx,mz);
  const moving=l>.01&&!f.dash&&!f.hit&&!f.atk&&!f.liftLock&&(dx*mx+dz*mz)>0;
  const dist=moving?min(hypot(dx,dz),dt*5.8):0;
  if(dist>.0001){
   // Reflect the phase on a reversal. The supporting boot stays planted
   // instead of teleporting to the opposite end of its stride.
   if(this.footwork&&f.speed>.1&&dx*f.mx+dz*f.mz<-.7*dist*hypot(f.mx,f.mz))
    f.walk=3*PI-f.walk%(2*PI);
   f.mx=dx/dt;f.mz=dz/dt
  }
  f.speed+=(min(1,dist/(dt*3.3))-f.speed)*min(1,dt*(dist?28:46));
  f.walk+=dist*PI/(.626*max(.53,Math.sqrt(f.speed)))
 }
 contact(f,e,a,blocked){
  // Keep both directions. A same-tick counter may be resolved after this strike.
  this.lastContact[e.i]={time:this.time,attacker:f.i,move:a.id,blocked,
   ax:f.x,az:f.z,bx:e.x,bz:e.z,before:e.hp,skin:f.skin,other:e.skin};
 }
 damage(f,e,amount){
  const shot=this.lastContact[e.i];
  e.hp=max(0,e.hp-amount);
  if(!e.sore&&e.hp<=marks.bruise)e.sore=abs(e.x-f.x)>.14?Math.sign(e.x-f.x):(f.i?-1:1);
  // Healing may cross a threshold again. Play each detail once per fighter.
  if(shot.blocked||!e.hp)return;
  const moment=shot.before>marks.nose&&e.hp<=marks.nose?'nose':
   shot.before>marks.tooth&&e.hp<=marks.tooth?'tooth':'';
  if(moment&&!e[moment]){e[moment]=true;this.event('detail',f,{moment,shot:{...shot,after:e.hp}})}
 }
 rewardDodge(f,a){
  if(this.shieldLift&&this.parryRules>=5)a.evaded=true;
  f.parried=false;f.chi=min(100,f.chi+24);f.perfect=.77;this.focus(.23);this.event('perfect',f,{dodge:true})
 }
 deflect(f,e,a){
  // No retaliatory hit, damage, or automatic follow-up. The original
  // attacker stays in reach until the punish or the timeout.
  f.atk=f.buffer=null;f.combo=f.chain=f.perfect=f.braced=f.guardTap=f.plan=0;
  f.hit=this.kneelDuration;f.knee=1;f.vx=f.vz=f.vy=f.y=0;f.impact=null;
  e.liftWin=true;e.liftLock=LIFT_RECOVER;e.chi=min(100,e.chi+12);
  if(this.practice===3&&!e.i)this.report.perfect++;
  e.vx=e.vz=0;this.freeze=max(this.freeze,.09);
  this.event('deflect',e,{id:a.id,x:e.x+sin(e.dir)*.92,y:1.36,z:e.z+cos(e.dir)*.92});
 }
 resolve(f,e,pending){
  const a=f.atk;
  if(!a||a.fired||a.age<a.m[0])return;
  a.fired=true;const m=a.m,rx=e.x-f.x,rz=e.z-f.z,d=max(.001,hypot(rx,rz));
  const cosDist=(rx*sin(a.dir)+rz*cos(a.dir))/d;
  if(d>m[2]||m[5]<PI&&cosDist<cos(m[5])){
   // A lateral dodge can leave the cone during invulnerability. Check that
   // its starting point really was threatened by this particular strike.
   const sx=e.dashX-f.x,sz=e.dashZ-f.z,sd=hypot(sx,sz);
   if(e.dash&&!e.perfect&&sd>0&&sd<=m[2]&&
      sx*sin(a.dir)+sz*cos(a.dir)>=sd*cos(m[5])){
    this.rewardDodge(e,a);return
   }
   if(this.training&&!f.i){
    a.offAxis=cosDist<cos(m[5]);
    this.event('miss',f,{id:a.id,gap:max(0,d-m[2]),offAxis:a.offAxis})
   }
   return
  }
  // A live dash is untouchable on every physics tick, including both edges.
  if(e.dash||e.iframes){
   if(e.dash&&!e.perfect)this.rewardDodge(e,a)
   return;
  }
  const final=this.shieldLift&&ender(a.id);
  if(final&&e.impact?.third){e.hit=0;e.impact=null}
  if(!e.liftWin&&e.liftLock>LIFT_MISS&&this.liftable(a)){this.deflect(f,e,a);return}
  const blockable=this.comboRules?m[3]<=17||a.charged:m[3]<20;
  if(e.guard&&blockable&&(-rx*sin(e.dir)-rz*cos(e.dir))/d>.1){
   const parry=e.guard<(this.comboRules?.16:.138);
   const prior=shieldStage(e.shield);
   const cost=a.charged?200:a.id==='crush'?100:m[3]>12?36:a.id==='counter'?28:20;
   if(!parry)e.shield=max(0,e.shield-cost*(e.buff[5]?.5:1));
   const stage=shieldStage(e.shield);
   if(stage!==prior)this.event('fracture',e,{prior,stage,dir:e.dir,y:e.y});
   if(!e.shield){
    e.guardLock=GUARD_LOCK;e.braceHit=e.rest=0;
    a.connected=true;
    pending.push({f,e,a,rx:rx/d,rz:rz/d,broken:true});
    return
   }
   this.contact(f,e,a,true);
   a.point=[e.x+sin(e.dir)*1.025,e.y+1.24,e.z+cos(e.dir)*1.025];
   const shield={x:a.point[0],y:a.point[1],z:a.point[2],rx:rx/d,rz:rz/d};
   e.braceHit=.18;
   if(parry){
    e.perfect=final?0:.83;e.parried=true;
    if(this.comboRules){a.recoil=true;f.buffer=null}
    this.focus(.175);
    this.event('perfect',e,shield)
   }
   e.chi=min(100,e.chi+(parry?(this.comboRules?15:22):6));
   const heavy=a.id==='heavy'||a.id==='fin';
   const chip=this.comboRules?(heavy&&!final?m[3]*.2:0):(m[3]>12?4:1);
   this.damage(f,e,parry?0:Math.round(chip*(e.buff[5]?.75:1)));
   const push=this.comboRules?(parry?0:1.85*.3):(parry?.4:1.85);
   e.vx=rx/d*push;e.vz=rz/d*push;
   this.lastContact[e.i].speed=hypot(e.vx,e.vz);
   this.freeze=this.comboRules?max(this.freeze,parry?.12:.045):.045;
   this.event('block',e,{...shield,parry,durability:e.shield,id:a.id,dealt:this.lastContact[e.i].before-e.hp});return;
  }
  a.connected=true;
  pending.push({f,e,a,rx:rx/d,rz:rz/d});
 }
 hit({f,e,a,rx,rz,broken=false}){
  this.contact(f,e,a,false);
  const knee=e.knee,execute=a.id==='execute';
  e.liftLock=0;e.liftWin=false;e.knee=0;
  const m=a.m,big=m[3]>10,superHit=m[3]>20&&!a.charged;
  if(e.eat)this.spit(e,rx,rz);
  const power=1+(f.buff[0]&&!superHit?.25:0)+(f.buff[6]?.2:0);
  const damage=Math.round(m[3]*(a.dodgeCounter?1.6:a.boost?1.35:1)*power*(e.buff[5]?.75:1));
  e.atk=null;e.chain=0;e.dash=0;e.dashWindow=0;e.buffer=null;e.combo=0;e.perfect=0;e.plan=0;e.braced=0;e.launched=superHit;
  this.damage(f,e,damage);
  // A fresh opponent can survive a midfield special. The rim stays dangerous.
  const life=e.hp/this.maxHp;
  const launch=execute?.65:superHit?(this.paced?.78-.25*life:1.17):.34+1.04*(1-life)**1.55;
  const force=m[4]*(f.buff[2]?1.35:1)*(a.boost?1.18:1)*launch;
  e.vx=rx*force;e.vz=rz*force;e.vy=Math.sqrt(m[6]*48);
  this.lastContact[e.i].speed=hypot(e.vx,e.vz);
  const third=this.shieldLift&&this.parryRules>=4&&a.id==='hook'&&!a.punish&&!broken;
  const stun=third?HOOK_STUN:this.comboV2&&a.id==='jab'?.30:this.comboV2&&a.id==='hook'?.38:.236;
  e.hit=broken?.46:superHit?.52:big?.347:stun;e.flash=.118;
  if(knee===1&&a.id==='jab'){
   e.knee=2;e.hit=.44;e.vx=e.vy=e.vz=0
  }else if(knee===2&&a.id==='hook')e.hit=.14;
  if(execute)e.hit=e.iframes=.56;
  e.guard=e.guardTap=e.braceHit=0;e.impact={rx,rz,span:e.hit,id:a.id};
  if(third)e.impact.third=true;
  f.combo++;f.best=max(f.best,f.combo);f.comboTime=1.16;
  f.chain=a.id==='jab'||(a.reply&&a.id==='counter')?1:a.id==='hook'&&!a.punish?2:0;
  f.chainTime=this.chainWindow;
  if(!superHit){
   const g=this.localGlove(f);
   f.chi=min(100,f.chi+(big?24:16)*(g===5?1.05:g===4?1.04:1))
  }
  e.chi=min(100,e.chi+damage*1.45);
  const stop=superHit?.15:execute?.115:(a.id==='fin'||a.charged)?.10:big?.07:.04;
  this.freeze=max(this.freeze,this.comboRules?stop:superHit?.128:big?.083:.043);
  a.point=[e.x-rx*.38,e.y+(execute?.84:1.24),e.z-rz*.38];
  this.event('impact',f,{dealt:this.lastContact[e.i].before-e.hp,id:a.id,x:a.point[0],y:a.point[1],z:a.point[2],rx,rz,damage,boost:a.boost,combo:f.combo,big,superHit,broken,charged:a.charged,reply:a.reply,dodgeCounter:a.dodgeCounter});
 }
 finish(winner,reason){
  if(this.winner!==null)return;
  this.food.length=0;for(const f of this.p){f.eat=null;f.buff.fill(0);f.buffAt.fill(-10);f.flavour=null}
  this.winner=winner;this.reason=reason;this.after=0;this.slow=0;
  if(winner>=0&&reason!=='时间到'){
   const f=this.p[1-winner],hit=this.lastContact[f.i];
   // Near the rim, drag can carry a fighter out after hit stun ends.
   // Keep that shot only while the original impulse still explains the fall.
   const age=hit?this.time-hit.time:Infinity;
   const speed=hypot(f.vx,f.vz);
   const carried=hit&&reason==='落锅'&&speed>=.01*exp(-5.7*STEP)&&f.vx*f.x+f.vz*f.z>0&&
    abs(speed-hit.speed*exp(-5.7*age))<1e-6&&
    f.vx*(hit.bx-hit.ax)+f.vz*(hit.bz-hit.az)>0;
   if(hit&&hit.attacker===winner&&(age<=.6+1e-9||carried)){
    this.finishShot={...hit,reason,ex:f.x,ez:f.z,after:f.hp};
   }
  }
  this.event('end',this.p[winner===1?0:1],{reason,winner});
 }
 tick(dt,input){
  this.fxTime+=dt;
  if(this.freeze>0){this.freeze=max(0,this.freeze-dt);return}
  if(this.winner!==null){
   this.after+=dt;
   if(this.winner>=0&&this.reason==='落锅'&&!this.splash&&this.after>.485){
    this.splash=true;this.event('splash',this.p[1-this.winner])
   }
   return;
  }
  if(this.slow>0){
   this.slow=max(0,this.slow-dt);dt*=.4;
   // Hit-stop can extend slow motion in real time. Count the quiet period
   // from its actual last tick, not the nominal duration at the trigger.
   if(!this.slow)this.normalAt=max(this.normalAt,this.fxTime+3.2)
  }
  this.time+=dt;
  if(this.practice)this.train(dt);
  const [a,b]=this.p,radius=this.radius,ax=a.x,az=a.z,bx=b.x,bz=b.z;
  const cpu=this.online?input[3]:this.intent(b,a,dt);
  this.motion(a,b,input[0],input[1],dt,input[2]);this.motion(b,a,cpu[0],cpu[1],dt,cpu[2]);
  // Separate in the ground plane. During a dodge characters can slip past each other.
  let dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz);
  const limit=this.wideRing?1.68-.6*max(tuck(a.dash,this.dashSpan),tuck(b.dash,this.dashSpan)):
   a.dash||b.dash?1.08:1.68;
  if(d<limit){
   let k=(limit-d)/2;
   const grounded=this.wideRing&&!a.dash&&!b.dash&&hypot(a.vx,a.vz,b.vx,b.vz)<.1;
   const walking=grounded&&!a.atk&&!b.atk&&!a.hit&&!b.hit&&!a.liftLock&&!b.liftLock;
   // A live contest at the rim still favours the trapped fighter. An idle
   // rival is not part of such a contest and cannot be steered from afar.
   const press=walking&&(!this.footwork||
    (a.x-ax)*dx+(a.z-az)*dz>.00001&&(bx-b.x)*dx+(bz-b.z)*dz>.00001);
   const shift=press?clearance(a,ax,az,radius,k)-clearance(b,bx,bz,radius,k):0;
   // A stationary wind-up or recovery is planted too. A real attacking
   // lunge, a roll or a knockback must still resolve as an impulse.
   if(this.footwork&&grounded&&!shift&&(!a.atk||a.x===ax&&a.z===az)&&(!b.atk||b.x===bx&&b.z===bz)){
    footwork(a,b,ax,az,bx,bz,limit);
    dx=b.x-a.x;dz=b.z-a.z;d=hypot(dx,dz);k=max(0,(limit-d)/2)
   }
   const ka=k-shift,kb=k+shift;
   a.x-=d?ka*dx/d:ka;b.x+=d?kb*dx/d:kb;
   a.z-=d?ka*dz/d:0;b.z+=d?kb*dz/d:0;
   for(let f of this.p){
    const r=hypot(f.x,f.z);
    // A nearby dodge can end as steam is lifting the rescued fighter.
    // Expanding the collision radius must not undo the inward rescue impulse.
    // A follow-up roll can outlast the rescue invulnerability. Until the
    // next contact, the residual inward velocity is not enemy knockback.
    const rescuing=this.comboRules&&!f.lifeline&&(
     f.iframes>0&&!f.dash||this.comboV2&&!this.lastContact[f.i]&&f.x*f.vx+f.z*f.vz<0);
    if(r>radius-.03&&(rescuing||hypot(f.vx,f.vz)<.1)){
     const nx=f.x/r,nz=f.z/r,over=r-(radius-.03);
     f.x*=(radius-.03)/r;f.z*=(radius-.03)/r;
     // Transfer the blocked share of separation to the inside fighter.
     // Otherwise a pair can ratchet into each other against the rim.
     if(this.wideRing){
      const other=f===a?b:a;
      if(other.x*nx+other.z*nz<radius-limit*.5){
       other.x-=nx*over;other.z-=nz*over
      }
     }
    }
   }
  }
  if(this.wideRing){
   this.stride(a,input[0],input[1],ax,az,dt);
   this.stride(b,cpu[0],cpu[1],bx,bz,dt)
  }
  // Use final positions for shields, not last tick's direction.
  this.facePair();
  const pending=[];this.resolve(a,b,pending);this.resolve(b,a,pending);
  for(let p of pending){this.hit(p);p.e.dir=bearing(p.e,p.f)}
  // Each fighter gets one steam rescue while healthy. A special bypasses it.
  for(const f of this.p){
   const r=hypot(f.x,f.z);
   if(!this.training&&r>=radius&&f.lifeline&&!f.launched&&f.hp>35){
    this.lastContact[f.i]=null;
    f.lifeline=false;
    this.event('rescue',f);
    const x=f.x/r,z=f.z/r;
    f.x=x*(radius-.30);f.z=z*(radius-.30);
    f.vx=-x*12;f.vz=-z*12;f.vy=5.7;f.hit=.27;
    f.atk=null;f.iframes=.52;f.chi=min(100,f.chi+15);
    f.impact=null;this.facePair();this.focus(.17);
   }
  }
  const out=this.p.map(f=>hypot(f.x,f.z)>=radius);
  if(this.training){
   if(this.tasting)this.simmer(dt);else a.chi=100;
   if(this.practice===2||this.practice===3){
    if(this.practice===2)this.judge();
    if(out[0]||out[1]||!a.hp||!b.hp)this.resetPractice();
    return
   }
   if(out[1]||!b.hp){a.buffer=null;a.chain=a.chainTime=a.combo=a.comboTime=0;if(this.practice===1)this.resetPractice();else{this.p[1]=fighter(1,b.skin);this.p[1].x=-a.x*.68;this.p[1].z=-a.z*.68;this.facePair()}this.event('resetDummy',b)}
   return;
  }
  // Resolve both hits first. Zero HP wins over crossing the lip on the same tick.
  if(!a.hp||!b.hp)this.finish(a.hp===b.hp?-1:a.hp?0:1,'击倒');
  else if(out[0]||out[1])this.finish(out[0]&&out[1]?-1:out[0]?1:0,'落锅');
  else if(this.time>=this.duration)this.finish(a.hp===b.hp?-1:a.hp>b.hp?0:1,'时间到');
  else this.simmer(dt);
 }
 advance(seconds,input=[0,0]){
  this.acc+=seconds;
  while(this.acc+1e-9>=STEP){this.tick(STEP,input);this.acc-=STEP}
 }
}
// A light press during the last part of a roll, or a roll just before
// cooldown, can arrive a few ticks before Duel.input can buffer it. Keep
// only this short edge; act() still enforces the normal recovery and hits.
function holdInput(f,id,age){
 if(id==='parry')return false;
 if(id==='charge')return age<.15&&f.atk?.id==='heavy'&&f.atk.age<.10;
 if(age>=.22||f.hit||f.eat||id==='guard'||id==='super')return false;
 // A buffered roll may be waiting for its last few cooldown ticks.
 // Do not let the next punch overwrite it or expire during the roll.
 if(id!=='dash'&&(f.buffer?.id==='dash'||f.dash>.18))return true;
 if(age>=.15)return false;
 if(id==='dash'&&f.cd>.095)return !f.dashWindow&&f.cd<=.18;
 const a=f.atk;
 if(!a)return false;
 if(id==='dash'&&a.id==='heavy'&&a.age<.155)return false; // feint
 if((a.id==='jab'||a.id==='hook')&&(a.connected||id!=='dash'&&!a.fired))return false;
 const left=a.m[0]+a.m[1]-a.age;
 return left>.18&&left<=(a.id==='jab'?.35:.29)
}
// Transport state, never part of an Arena snapshot. Coalesce held movement,
// not button-down edges. A v1 client still receives [x,z,guard,action?].
class ArenaInput{
 constructor(){
  this.held=[0,0,false];this.at=0;this.queue=[]
 }
 push(x,z,g,id,now){
  this.held=[x,z,g];this.at=now;
  if(id&&this.queue.length<8)this.queue.push({keys:[x,z,g,id],at:now})
 }
 sample(f,now){
  const q=this.queue;
  while(q.length&&now-q[0].at>250)q.shift();
  if(q.length&&!holdInput(f,q[0].keys[3],(now-q[0].at)/1000))return q.shift().keys;
  if(now-this.at>500)this.held=[0,0,false];
  return this.held
 }
}
// Both endpoints consume ordered input frames. Only the server advances
// the clock and declares wins. Never consume platform random numbers here.
class Arena extends Duel{
 constructor(skins,seed,paced=true,doubleDash=paced,comboV2=paced,dodgeChoice=comboV2,shieldLift=dodgeChoice,longThird=shieldLift,parryRules=PARRY_RULES,wideRing=paced,footwork=wideRing){
  super(skins[0]);this.radius=wideRing?R:BASE_R;
  this.footwork=wideRing&&footwork;
  this.doubleDash=paced&&doubleDash;this.comboV2=paced&&comboV2;this.dodgeChoice=this.comboV2&&dodgeChoice;
  this.shieldLift=this.dodgeChoice&&shieldLift;
  this.longThird=this.shieldLift&&longThird;
  this.parryRules=this.longThird?parryRules:1;
  this.wideLift=this.parryRules>=2;
  this.longKneel=this.parryRules>=3;
  if(!paced){
   this.paced=false;this.maxHp=125;this.dashSpan=classicDash;
   for(const f of this.p){f.hp=f.trail=this.maxHp;f.dashCooldown=.85}
  }
  this.p[1].skin=skins[1];this.online=true;this.cpu=this.focusEnabled=false;
  this.seed=seed;
  this.foodRandom=this.cosmetic=this.rand=()=>{
   this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
   return this.seed/4294967296
  }
 }
 controls(pair){
  for(let i=0;i<2;i++){
   const axis=pair[i];
   for(const id of axis.slice(3)){
    if(id==='guard')this.tapGuard(i);
    else this.input(id,i,axis,!!axis[2])
   }
  }
  return [pair[0][0],pair[0][1],pair[0][2],pair[1]]
 }
 frame(pair){
  this.advance(2*STEP,this.controls(pair))
 }
 restore(snapshot){
  const {p,...state}=snapshot;
  Object.assign(this,state);
  p.forEach((f,i)=>{
   // Preserve identity for the renderer and the buffered combo's attack.
   if(f.buffer&&f.buffer.parent)f.buffer.parent=f.atk;
   Object.assign(this.p[i],f)
  })
 }
}
module.exports={Arena,ArenaInput,holdInput,interruptsBite,Duel,moves,R,BASE_R,STEP,marks,MAX_HP,DASH,DASH_WINDOW,GUARD_LOCK,shieldStage,dishes,BITE,BUFF,flavour,LIFT,LIFT_MISS,LIFT_RECOVER,LIFT_CD,KNEEL,PARRY_RULES};


// Shared save rules. No clock, I/O or randomness in the simulation module.
// net* and ranked streaks are written only by the arena server.
module.exports.career=(()=>{
 const gifts=[200,300,'g3',400,500,600,'s05'],roles=[0,2000,3500];
 const titles=[
  ['下锅常客','自己落锅','falls',50],['今晚吃菌','击落对手','pots',100],
  ['弹反大师','成功弹反','parries',100],['绝境翻盘','剩余血量≤20%赢下决胜局','clutch',1],
  ['闪电五连鞭','排位连胜','best',5],['不粘锅','连续整场未落锅','dryBest',10]
 ];
 const rankNames=['初出茅庐','菌林新秀','苍山拳师','一拳宗师','菌中之王'];
 const level=x=>Math.min(30,1+Math.floor(x/100));
 // Keep the old counters for save merging, but level the account as a whole.
 const xp=c=>c.xp0+c.xp1+c.xp2+c.net0+c.net1+c.net2;
 const validName=s=>typeof s==='string'&&/^[a-zA-Z0-9\u4e00-\u9fff]{1,8}$/.test(s);
 const rank=c=>rankNames[[5,10,20,30].filter(n=>level(xp(c))>=n).length];
 const title=c=>c.title&&c[titles[c.title-1][2]]>=titles[c.title-1][3]?titles[c.title-1][0]:rank(c);
 const keys=['morel','jade','g1','g2','g3','g4','g5',...['0','1','2'].flatMap(n=>[3,4,5].map(k=>'s'+n+k))];
 const owned=(w,k)=>k[0]==='g'||k[0]==='s'?w?.items?.includes(k):w?.[k];
 const inherit=w=>keys.reduce((mask,k,i)=>owned(w,k)?mask|1<<i:mask,0);
 const gloves=[0,500,500,1500,2500,4000],skins=[0,0,0,800,2500,6000];
 const price=k=>k==='morel'?roles[1]:k==='jade'?roles[2]:k[0]==='g'?gloves[+k[1]]:skins[+k[2]];
 const netKeys=['net0','net1','net2','netBank','rankGold','first','streak','best'];
 function read(w,day){
  const v=w?.career;
  const c={day,free:inherit(w),sign:0,last:0,title:0,soloBank:0,soloGold:0,xp0:0,xp1:0,xp2:0,
   dry:0,dryBest:0,falls:0,pots:0,parries:0,clutch:0};
  for(const k of netKeys)c[k]=0;
  for(const k of Object.keys(c))if(Number.isSafeInteger(v?.[k])&&v[k]>=0&&v[k]<=1e9)c[k]=v[k];
  // Freeze additional level-five rewards already earned before migration.
  c.legacyBonus=[0,200,400].includes(v?.legacyBonus)?v.legacyBonus:
   200*Math.max(0,[0,1,2].filter(i=>c['xp'+i]+c['net'+i]>=400).length-1);
  c.sign=Math.min(7,c.sign);c.title=Math.min(titles.length,c.title);
  if(c.day<day){
   c.soloBank+=Math.min(150,c.soloGold);c.netBank+=c.rankGold;
   c.day=day;c.first=c.rankGold=c.soloGold=0
  }
  return c
 }
 function merge(a,b,base,day){
  if(!a?.career&&!b?.career)return;
  const c=read(a,day),r=read(b,day);
  if(!b?.career){c.free|=r.free;return c}
  for(const k of Object.keys(c)){
   if(netKeys.includes(k)||k==='free'||k==='soloBank'||k==='legacyBonus')c[k]=r[k];
   else if(k==='dry'||k==='title'){if(!base?.career||base.career[k]===c[k])c[k]=r[k]}
   else c[k]=Math.max(c[k],r[k])
  }
  return c
 }
 function balance(w){
  const c=w.career,j=w.journal;
  let n=500+j.bank+(j.mail&2?1000:0)+c.soloBank+c.netBank+c.soloGold+c.rankGold;
  [10,20,30,40,50,60,100].forEach((v,i)=>{if(j.mask&1<<i)n+=v});
  for(const g of gifts.slice(0,c.sign))if(typeof g==='number')n+=g;
  n+=(c.legacyBonus||0)+(xp(c)>=400?200:0);
  keys.forEach((k,i)=>{
   if(owned(w,k)&&!(c.free&1<<i)&&!(k==='g1'&&j.mail&2)&&
    !(k==='g3'&&c.sign>=3)&&!(k==='s05'&&c.sign>=7))n-=price(k)
  });
  return n
 }
 function award(c,i,win,kind){
  const online=kind!=='solo',ranked=kind==='rank';
  const key=(online?'net':'xp')+i,before=level(xp(c)),exp=ranked?(win?50:30):(win?30:15);
  c[key]=Math.min(1e9,c[key]+exp);
  const up=level(xp(c)),money=online?'rankGold':'soloGold';
  // Ranked first win is a separate 100 coins, including after the base cap.
  const first=ranked&&win&&!c.first;
  const bonus=online&&c.first?100:0;
  const gain=Math.min((online?300:150)-(c[money]-bonus),ranked?(win?50:20):win? (online?20:15):0);
  c[money]+=gain+(first?100:0);if(first)c.first=1;
  if(ranked){c.streak=win?c.streak+1:0;c.best=Math.max(c.best,c.streak)}
  return {exp,up,coins:gain+(first?100:0)+(before<5&&up>=5?200:0),first}
 }
 return {gifts,roles,gloves,skins,titles,validName,rank,title,xp,level,read,merge,balance,award,netKeys}
})();
