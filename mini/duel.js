/* Simulation in metres on the XZ plane. Positive Z points toward the camera.
   No rendering or wall-clock calls. All input is resolved at 120 Hz. */
'use strict';
const {sin,cos,abs,min,max,hypot,atan2,exp,PI}=Math;
const clip=(n,l,h)=>min(h,max(l,n)),R=4.42,MAX_HP=125,DASH=.234,STEP=1/120;
const GUARD_LOCK=1.5;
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
 return !!f.eat&&!f.hit&&(id==='jab'||id==='heavy'||id==='dash'&&f.cd<=.095)
}
function canEat(f){return !f.eat&&!f.hit&&!f.atk&&!f.dash&&!f.guardHeld&&!f.iframes&&f.y<.06&&f.hp>0}
function looseDish(k,sx,sy,sz,x,z,toss=false){
 const r=max(1,hypot(x,z)/(R-.79));
 return {k,sx,sy,sz,x:x/r,z:z/r,age:0,air:toss?.46:.72,toss}
}
const marks={bruise:70,tooth:45,nose:20};
const moves={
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
function fighter(i,skin){
 const s=i?-1:1;
 return {i,skin,x:-s*1.88,z:s*.25,y:0,vy:0,vx:0,vz:0,dir:s*PI/2,
 hp:MAX_HP,trail:MAX_HP,chi:0,combo:0,best:0,comboTime:0,chain:0,chainTime:0,
 atk:null,hit:0,flash:0,dash:0,dodgeStyle:-1,cd:0,dx:0,dz:0,walk:0,speed:0,
 perfect:0,buffer:null,ai:0,orbit:1,pace:0,braced:0,iframes:0,guard:0,guardHeld:0,guardTap:0,
  buff:[0,0,0,0,0,0,0],buffAt:Array(7).fill(-10),eat:null,flavour:null,dashCooldown:.85,shield:100,guardLock:0,rest:0,braceHit:0,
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
  this.cosmetic=cosmetic;this.foodRandom=foodRandom;this.food=[];this.nextBoil=3;
  this.skin=skin;this.level=level;this.rand=random;this.time=0;this.events=[];
  this.p=[fighter(0,skin),fighter(1,skin===0?1:0)];this.freeze=0;this.slow=0;this.normalAt=0;this.focusEnabled=true;
  this.winner=null;this.reason='';this.splash=false;this.after=0;this.acc=0;
  this.lastContact=[null,null];this.finishShot=null;
  this.cpu=true;this.training=level===-1;this.practice=0;this.duration=60;this.fxTime=0;this.facePair();
 }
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
 input(id,i=0,axis=null,guarded=false){
  if(this.winner!==null||!['jab','heavy','dash','super'].includes(id))return;
  this.abandonBite(i,id);
  const f=this.p[i],head=f.buffer;
  // Only dodges remember the stick. Buffered punches pick up the target
  // at the start of each move, even if it moved during hit-stop.
  const entry={id,guarded,issued:this.fxTime,ttl:.195,axis:id==='dash'&&axis?[axis[0],axis[1]]:null};
  if((!i||this.online)&&id==='dash'&&f.cd>.095)return;
  if((!i||this.online)&&id==='super'&&f.chi<100&&head){this.event('empty',f);return}
  // Buffer only legal continuations of the two light attacks. The second
  // press cannot erase the first when they arrive before the same fixed tick.
  if((!i||this.online)&&(id==='jab'||id==='heavy')&&!f.hit&&!f.perfect&&!f.dash){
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
    entry.parent=a;entry.ttl=.245
   }
  }
  f.buffer=entry;
 }
 setPractice(mode){
  if(!this.training||![0,1,2].includes(mode))return;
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
  if(this.practice!==2)return;
  t.left-=dt;
  if(t.left>0)return;
  if(t.phase==='ready'){
   t.phase='windup';t.left=.46;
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
    t.lead=a.dash?DASH-a.dash:a.guard;
   }
   if(a.perfect){r.perfect++;t.phase='reply';t.at=this.fxTime;t.left=a.perfect+.15;return}
   r.streak=0;t.left=1.05;
   t.phase=a.hit?'hit':a.guard&&this.lastContact[0]?.blocked?'early':'evade'
  }else if(t.phase==='reply'){
   if(a.atk&&a.atk.id==='counter'){
    if(a.atk.fired){
     if(a.atk.connected){
      r.converts++;r.streak++;r.best=max(r.streak,r.best);t.phase='success'
     }else{t.phase=a.atk.offAxis?'offAxis':'short';r.streak=0}
     t.left=1.18
    }
   }else if(!a.perfect){t.phase='late';r.streak=0;t.left=1}
  }
 }
 // Keep a dish reserved through the bite. A hit returns the same slot to play.
 popFood(k,x,z,angle){
  if(this.winner!==null||this.slots()>=2)return;
  const d=looseDish(k,5.11*sin(angle),-.29,5.11*cos(angle),x,z);
  this.food.push(d);this.event('boil',this.p[0],{k,x:d.sx,z:d.sz});return d
 }
 slots(){return this.food.length+Number(!!this.p[0].eat)+Number(!!this.p[1].eat)}
 spit(f,rx,rz){
  const d=f.eat;if(!d)return;
  f.eat=null;
  // Pop toward the attacker with a lateral offset, clear of the hurt fighter.
  const side=f.x*rz-f.z*rx>0?-1:1;
  this.food.push(looseDish(d.k,f.x+sin(f.dir)*.56,1.18,f.z+cos(f.dir)*.56,
   f.x-rx*1.5+rz*side*.93,f.z-rz*1.5-rx*side*.93,true));
  this.event('spit',f,{k:d.k})
 }
 swallow(f,k){
  f.eat=null;
  const hp=f.hp,chi=f.chi;
  if(k===3||k===6){
   f.hp=min(MAX_HP,hp+(k===3?20:15));f.trail=max(f.trail,f.hp);
   if(f.hp>marks.bruise)f.sore=0
  }
  if(k===4)f.chi=min(100,chi+30);
  if(k===1&&f.cd>0&&!f.buff[1]&&f.dashCooldown>.68){f.cd*=.8;f.dashCooldown=.68}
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
    const a=this.foodRandom()*2*PI,r=1.28+this.foodRandom()*1.96;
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
    if(!canEat(f)||this.training&&f.i)continue;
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
   if(d.age<.22||d.k===3&&f.hp===MAX_HP||d.k===4&&f.chi>=98||f.buff[d.k]>3)continue;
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
  const r=hypot(f.x,f.z),danger=r>R-1.30,rate=[.59,.79,.95][level];
  const strike=id=>this.input(id,1);
  const target=this.pursue(f,e,d,rate);
  if(target)return target;
  f.ai-=dt;
  if(level&&e.eat&&e.eat.left<.29&&d<2.2&&!f.hit&&!f.dash&&!f.atk&&!f.buffer&&f.ai<.25){
   f.braced=f.plan=0;strike('jab');f.ai=.42;return [0,0]
  }f.pace-=dt;
  if(f.pace<=0){f.orbit=this.rand()<.5?-1:1;f.pace=.5+this.rand()*1.1}
  let side=f.orbit*(d>2.85?.34:.61),forward=d>2.02?1:d<1.73?-.26:.08;
  if(danger){side=(f.x*v-f.z*u>0?1:-1)*.98;forward+=.22}
  // Respond only to visible actions. Each new windup gets one defensive roll,
  // not a fresh roll every 1/120 s. A baited response remains committed.
  const attack=e.atk,free=!f.hit&&!f.atk&&!f.dash;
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
   strike('jab');f.ai=.5;f.braced=0
  }else if(free&&level&&attack&&!f.observed&&!attack.fired&&d<2.8&&
       attack.age>=(level===2?.12:.15)&&attack.m[0]-attack.age<.127){
   f.observed=true;
   const n=this.rand(),unblockable=attack.m[3]>=20;
   if(!f.cd&&n<(unblockable?.34:.16)*level){
    const lateral=f.x*v-f.z*u;
    this.input('dash',1);side=abs(lateral)>.45?Math.sign(lateral):f.orbit;forward=danger?.35:0;f.ai=.31
   }else if(!unblockable&&n<.32*level+.12){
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
  if(danger){x-=f.x*.17;z-=f.z*.17}
  const k=rate/max(1,hypot(x,z));return [x*k,z*k];
 }
 act(f,e,mx,mz,defend){
  const b=f.buffer;if(!b||f.hit||f.eat)return;
  if(b.parent&&(b.parent!==f.atk||b.parent.fired&&!b.parent.connected)){
   f.buffer=null;return
  }
  if(b.id==='dash'&&f.cd>0)return;
  if(f.dash){
   if(!f.perfect||b.id!=='jab'||f.dash>.153)return;
   f.dash=0;f.iframes=0
  }
  if(f.atk){
   const a=f.atk;
   if(b.id==='dash'&&!f.cd&&a.id==='heavy'&&a.age<.155){
    f.atk=null;this.event('feint',f);
    if(!f.i&&this.cpu&&!this.training)e.feints=min(2,e.feints+1)
   }else if(!a.connected||a.age<a.m[0]+.095||!['jab','hook'].includes(a.id))return;
  }
  const dir=bearing(f,e);
  let id=b.id;f.buffer=null;
  if(id==='dash'){
   if(f.cd>0)return;
   if(b.axis)[mx,mz]=b.axis;
   const l=hypot(mx,mz);
   // Without a direction, step straight away from the opponent.
   f.dx=l?mx/l:-sin(dir);f.dz=l?mz/l:-cos(dir);
   f.dashX=f.x;f.dashZ=f.z;f.dash=DASH;f.cd=f.dashCooldown=f.buff[1]?.68:.85;f.atk=null;f.iframes=f.dash;f.chain=0;
   // Choose once per accepted dash. Rendering never consumes the AI random stream.
   const pick=this.cosmetic();
   f.dodgeStyle=f.dodgeStyle<0?Math.floor(pick*3):(f.dodgeStyle+1+Math.floor(pick*2))%3;
   this.event('dash',f);return;
  }
  if(id==='super'){
   if(f.chi<100){if(!f.i||this.online)this.event('empty',f);return}
   id=f.skin===2?'gale':f.skin===1?'cyclone':'flare';f.chi=0;f.iframes=.25;
   this.event('super',f,{id,focus:this.focus(0)});this.freeze=.11;
  }else if(id==='jab'){
   if(f.perfect>0)id='counter';
   else if((defend||b.guarded)&&f.guard>=.14)id='crush';
   else id=['jab','hook','upper'][f.chain]
  }
  else if(f.chain===2)id='fin';
  if(this.practice===2&&!f.i&&id==='counter'&&this.lesson.phase==='reply'){
   // Record only the command that was executed. A negative offset is an
   // intentional buffered response, not an instantaneous reaction.
   this.lesson.press=b.issued-this.lesson.at
  }
  f.dir=dir;
  f.atk={id,age:0,m:moves[id],dir,fired:false,connected:false,boost:f.perfect>0};
  f.perfect=0;f.chain=0;
  if(b.next&&(id==='jab'||id==='hook')){
   f.buffer=b.next;f.buffer.parent=f.atk;f.buffer.ttl=.245
  }
  this.event('start',f,{id});
 }
 motion(f,e,mx,mz,dt,defend=false){
  for(const k of ['hit','flash','dash','cd','comboTime','chainTime','perfect','iframes','braced','braceHit'])f[k]=max(0,f[k]-dt);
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
  this.act(f,e,mx,mz,defend||f.braced);
  f.guardHeld=!f.eat&&(defend||f.braced)?f.guardHeld+dt:0;
  f.guard=!f.guardLock&&!f.atk&&!f.hit&&!f.dash?f.guardHeld:0;
  // Tapping or holding guard never restores durability between hits.
  f.rest=f.guardHeld||f.guardLock||f.hit?0:f.rest+dt;
  if(f.rest>.6&&f.shield<100)f.shield=min(100,f.shield+dt*36);
  let x=0,z=0;
  if(f.dash){
   const rush=1.24*(4.9+4.1*sin(f.dash/DASH*PI));
   x=f.dx*rush;z=f.dz*rush;
  }else if(f.atk){
   const a=f.atk; a.age+=dt;
   const t=(a.age/a.m[0]-.47)/.53;
   if(t>=0&&t<1){
    const l=sin(t*PI)*a.m[7]*PI/(1.06*a.m[0]);
    x=l*sin(a.dir);z=l*cos(a.dir);
   }
   if(a.age>=a.m[0]+a.m[1])f.atk=null;
  }else if(!f.hit){
   const k=(f.skin===1?3.99:3.72)*(f.eat?.23:f.guard?.34:1)*(1+(f.buff[1]?.25:0)+(f.buff[6]?.15:0));x=mx*k;z=mz*k;
  }
  if(x*x+z*z>.01){f.mx=x;f.mz=z}
  f.speed+=(min(1,hypot(x,z)/3.3)-f.speed)*min(1,dt*23);f.walk+=dt*f.speed*16;
  // Walking and lunging stop at the lip. Knockback may push through it.
  let px=f.x+x*dt,pz=f.z+z*dt,r=hypot(px,pz);
  const edge=f.dash?R-.055:R-.14;
  if(r>edge){let k=max(edge,hypot(f.x,f.z))/r;px*=k;pz*=k}
  // Stop sub-centimetre drift at the lip before it can cause a delayed loss.
  if(f.vx*f.vx+f.vz*f.vz<.0001)f.vx=f.vz=0;
  f.x=px+f.vx*dt;f.z=pz+f.vz*dt;
  f.vx*=exp(-5.7*dt);f.vz*=exp(-5.7*dt);
  f.vy-=24*dt;f.y=max(0,f.y+f.vy*dt);if(!f.y)f.vy=0;
  if(!f.flash)f.trail=max(f.hp,f.trail-dt*59);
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
 rewardDodge(f){
  f.chi=min(100,f.chi+24);f.perfect=.77;this.focus(.23);this.event('perfect',f,{dodge:true})
 }
 resolve(f,e,pending){
  const a=f.atk;
  if(!a||a.fired||a.age<a.m[0])return;
  a.fired=true;const m=a.m,rx=e.x-f.x,rz=e.z-f.z,d=max(.001,hypot(rx,rz));
  const cosDist=(rx*sin(a.dir)+rz*cos(a.dir))/d;
  if(d>m[2]||cosDist<cos(m[5])){
   // A lateral dodge can leave the cone during invulnerability. Check that
   // its starting point really was threatened by this particular strike.
   const sx=e.dashX-f.x,sz=e.dashZ-f.z,sd=hypot(sx,sz);
   if(e.dash&&!e.perfect&&sd>0&&sd<=m[2]&&
      sx*sin(a.dir)+sz*cos(a.dir)>=sd*cos(m[5])){
    this.rewardDodge(e);return
   }
   if(this.training&&!f.i){
    a.offAxis=cosDist<cos(m[5]);
    this.event('miss',f,{id:a.id,gap:max(0,d-m[2]),offAxis:a.offAxis})
   }
   return
  }
  // A live dash is untouchable on every physics tick, including both edges.
  if(e.dash||e.iframes){
   if(e.dash&&!e.perfect)this.rewardDodge(e)
   return;
  }
  if(e.guard&&(-rx*sin(e.dir)-rz*cos(e.dir))/d>.1&&m[3]<20){
   const parry=e.guard<.138;
   const prior=shieldStage(e.shield);
   const cost=a.id==='crush'?100:m[3]>12?36:a.id==='counter'?28:20;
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
   if(parry){e.perfect=.83;this.focus(.175);this.event('perfect',e,shield)}
   e.chi=min(100,e.chi+(parry?22:6));
   this.damage(f,e,parry?0:Math.round((m[3]>12?4:1)*(e.buff[5]?.75:1)));
   e.vx=rx/d*(parry?.4:1.85);e.vz=rz/d*(parry?.4:1.85);
   this.lastContact[e.i].speed=hypot(e.vx,e.vz);
   this.freeze=.045;
   this.event('block',e,{...shield,parry,durability:e.shield,id:a.id,dealt:this.lastContact[e.i].before-e.hp});return;
  }
  a.connected=true;
  pending.push({f,e,a,rx:rx/d,rz:rz/d});
 }
 hit({f,e,a,rx,rz,broken=false}){
  this.contact(f,e,a,false);
  const m=a.m,big=m[3]>10,superHit=m[3]>20;
  if(e.eat)this.spit(e,rx,rz);
  const power=1+(f.buff[0]&&!superHit?.25:0)+(f.buff[6]?.2:0);
  const damage=Math.round(m[3]*(a.boost?1.35:1)*power*(e.buff[5]?.75:1));
  e.atk=null;e.chain=0;e.dash=0;e.buffer=null;e.combo=0;e.perfect=0;e.plan=0;e.braced=0;e.launched=superHit;
  this.damage(f,e,damage);
  const force=m[4]*(f.buff[2]?1.35:1)*(a.boost?1.18:1)*(superHit?1.17:.34+1.04*(1-e.hp/MAX_HP)**1.55);
  e.vx=rx*force;e.vz=rz*force;e.vy=Math.sqrt(m[6]*48);
  this.lastContact[e.i].speed=hypot(e.vx,e.vz);
  e.hit=broken?.46:superHit?.52:big?.347:.236;e.flash=.118;
  e.guard=e.guardTap=e.braceHit=0;e.impact={rx,rz,span:e.hit,id:a.id};
  f.combo++;f.best=max(f.best,f.combo);f.comboTime=1.16;
  f.chain=a.id==='jab'?1:a.id==='hook'?2:0;f.chainTime=.595;
  if(!superHit)f.chi=min(100,f.chi+(big?24:16));
  e.chi=min(100,e.chi+damage*1.45);
  this.freeze=max(this.freeze,superHit?.128:big?.083:.043);
  a.point=[e.x-rx*.38,e.y+1.24,e.z-rz*.38];
  this.event('impact',f,{dealt:this.lastContact[e.i].before-e.hp,id:a.id,x:a.point[0],y:a.point[1],z:a.point[2],rx,rz,damage,boost:a.boost,combo:f.combo,big,superHit,broken});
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
  const [a,b]=this.p;
  const cpu=this.online?input[3]:this.intent(b,a,dt);
  this.motion(a,b,input[0],input[1],dt,input[2]);this.motion(b,a,cpu[0],cpu[1],dt,cpu[2]);
  // Separate in the ground plane. During a dodge characters can slip past each other.
  const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz),limit=a.dash||b.dash?1.08:1.68;
  if(d<limit){
   const k=(limit-d)/2,x=d?k*dx/d:k,z=d?k*dz/d:0;
   a.x-=x;b.x+=x;a.z-=z;b.z+=z;
   for(let f of this.p){
    const r=hypot(f.x,f.z);
    if(r>R-.03&&hypot(f.vx,f.vz)<.1){f.x*=(R-.03)/r;f.z*=(R-.03)/r}
   }
  }
  // Use final positions for shields, not last tick's direction.
  this.facePair();
  const pending=[];this.resolve(a,b,pending);this.resolve(b,a,pending);
  for(let p of pending){this.hit(p);p.e.dir=bearing(p.e,p.f)}
  // Each fighter gets one steam rescue while healthy. A special bypasses it.
  for(const f of this.p){
   const r=hypot(f.x,f.z);
   if(!this.training&&r>=R&&f.lifeline&&!f.launched&&f.hp>35){
    this.lastContact[f.i]=null;
    f.lifeline=false;
    this.event('rescue',f);
    const x=f.x/r,z=f.z/r;
    f.x=x*(R-.30);f.z=z*(R-.30);
    f.vx=-x*12;f.vz=-z*12;f.vy=5.7;f.hit=.27;
    f.atk=null;f.iframes=.52;f.chi=min(100,f.chi+15);
    f.impact=null;this.facePair();this.focus(.17);
   }
  }
  const out=this.p.map(f=>hypot(f.x,f.z)>=R);
  if(this.training){
   if(this.tasting)this.simmer(dt);else a.chi=100;
   if(this.practice===2){
    this.judge();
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
 if(age>=.22||f.hit||f.eat||id==='guard'||id==='super')return false;
 // A buffered roll may be waiting for its last few cooldown ticks.
 // Do not let the next punch overwrite it or expire during the roll.
 if(id!=='dash'&&(f.buffer?.id==='dash'||f.dash>.18))return true;
 if(age>=.15)return false;
 if(id==='dash'&&f.cd>.095)return f.cd<=.18;
 const a=f.atk;
 if(!a)return false;
 if(id==='dash'&&a.id==='heavy'&&a.age<.155)return false; // feint
 if((a.id==='jab'||a.id==='hook')&&(a.connected||id!=='dash'&&!a.fired))return false;
 const left=a.m[0]+a.m[1]-a.age;
 return left>.18&&left<=.29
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
 constructor(skins,seed){
  super(skins[0]);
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
    if(id==='guard')this.p[i].guardTap=.067;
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
module.exports={Arena,ArenaInput,holdInput,interruptsBite,Duel,moves,R,STEP,marks,MAX_HP,DASH,GUARD_LOCK,shieldStage,dishes,BITE,BUFF,flavour};

