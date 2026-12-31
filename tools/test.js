'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Perspective=require('../mini/perspective');
const {Duel,STEP,R,BASE_R,MAX_HP,DASH,GUARD_LOCK,shieldStage,moves}=require('../mini/duel');
let tests=0;
function test(name,run){run();tests++;console.log('PASS '+name)}
function field(d=1.92){
 const g=new Duel();g.cpu=false;
 g.p[0].x=-d/2;g.p[1].x=d/2;g.p[0].z=g.p[1].z=0;return g
}
function press(g,id,duration,i=0,dir){g.input(id,i);g.advance(duration,dir)}
test('perfect side step can cancel straight into a pursuit punch',()=>{
 const g=field();g.input('jab',1);press(g,'dash',.126,0,[0,1]);g.input('heavy',0,[1,-1]);g.advance(.45);
 assert.equal(g.p[1].hp,MAX_HP-16);assert.equal(g.p[0].perfect,0);
 assert.equal(g.p[1].impact.id,'counter');assert(g.p[0].cd>0)
});
test('after a perfect dodge all three fighters can land an ordinary unboosted light chain',()=>{
 for(const skin of [0,1,2])for(const early of [false,true]){
  const g=field(),[a,b]=g.p;a.skin=skin;
  g.input('jab',1);g.input('dash',0,[1,0]);
  if(!early){g.advance(.126);assert(a.perfect>0&&a.dash>0)}
  g.input('jab');g.input('jab');g.input('heavy');
  g.advance(early?.15:STEP);
  assert.equal(a.atk.id,'jab');assert(!a.atk.boost&&!a.perfect&&!a.iframes);
  g.advance(1.5);
  const hits=g.events.filter(e=>e.type==='impact'&&!e.i);
  assert.deepEqual(hits.map(e=>e.id),['jab','hook','fin']);
  assert.equal(b.hp,MAX_HP-[32,30,29][skin])
 }
});
test('perfect dodge heavy is instant to select, cannot charge, and expires normally',()=>{
 for(const expired of [false,true]){
  const g=field(),[a,b]=g.p;
  g.input('jab',1);g.input('dash',0,[1,0]);g.advance(.126);assert(a.perfect);
  if(expired)g.advance(1.2);
  g.input('heavy');g.advance(STEP);assert.equal(a.atk.id,expired?'heavy':'counter');
  if(!expired){g.advance(.11);g.input('charge');assert(!a.atk.charged);g.advance(.4);assert.equal(b.hp,MAX_HP-16)}
 }
});
test('a perfect dodge counter can be lifted during the evaded strike recovery, with an optional kick',()=>{
 for(const skin of [0,1,2])for(const focus of [false,true])for(const axis of [[1,0],[0,1]]){
  const g=field(),[a,b]=g.p;a.skin=skin;g.focusEnabled=focus;
  g.input('jab',1);g.input('jab',1);press(g,'dash',.126,0,axis);
  assert(a.perfect&&b.atk.evaded);
  press(g,'heavy',.04);assert(a.atk.dodgeCounter&&b.atk);
  g.tapGuard(1);press(g,'parry',.55,1);
  assert.equal(a.knee,1);assert.equal(b.hp,MAX_HP);assert.equal(b.shield,100);
  assert.equal(b.chi,12);assert(!b.atk&&!b.buffer);
  assert.equal(g.events.filter(e=>e.type==='deflect'&&e.id==='counter').length,1);
  g.input('parry',1);g.advance(46*STEP);assert.equal(a.hp,MAX_HP);
  g.advance(STEP);assert.equal(a.hp,MAX_HP-18);assert.equal(a.impact.id,'execute')
 }
});
test('expert CPU gets one chance to lift a visible dodge counter, no guaranteed answer',()=>{
 for(const n of [.01,.18])for(const level of [1,2]){
  const g=field(),[a,b]=g.p;g.focusEnabled=false;g.level=level;g.rand=()=>n;
  g.input('jab',1);press(g,'dash',.126,0,[1,0]);
  g.cpu=true;press(g,'heavy',.21);
  const lifted=level===2&&n===.01;
  assert.equal(a.knee,lifted?1:0);assert.equal(b.hp,lifted?MAX_HP:MAX_HP-16)
 }
});
test('lift does not cancel a normal miss, a hit, cooldown or a shield break',()=>{
 for(const d of [1.92,5]){
  const g=field();press(g,'jab',.16);g.input('parry');
  assert(g.p[0].atk&&!g.p[0].liftCD)
 }
 for(const lock of ['liftCD','guardLock']){
  const g=field(),[a,b]=g.p;
  g.input('jab',1);press(g,'dash',.126,0,[1,0]);b[lock]=.8;
  press(g,'heavy',.04);g.input('parry',1);
  assert(b.atk&&!b.liftLock);g.advance(.4);assert.equal(b.hp,MAX_HP-16);assert(!a.knee)
 }
});
test('lifting a dodge bait risks the normal jab, and perfect guard replies are not dodge counters',()=>{
 const bait=field();bait.input('jab',1);press(bait,'dash',.126,0,[1,0]);
 bait.input('parry',1);assert(bait.p[1].liftLock);press(bait,'jab',.45);
 assert.equal(bait.p[1].hp,MAX_HP-7);assert(!bait.p[0].knee);
 for(const id of ['jab','heavy']){
  const g=field(),[a,b]=g.p;a.perfect=.5;a.parried=true;
  press(g,id,.05);assert(a.atk.reply&&!a.atk.dodgeCounter);
  press(g,'parry',.25,1);assert(!a.knee&&b.hp<MAX_HP)
 }
});
test('normal dodge retains rapid follow-ups, but a miss cancels the chain',()=>{
 for(const twice of [false,true])for(const miss of [false,true]){
  const g=field(miss?6:1.92);
  g.input('dash',0,twice?[0,1]:[1,0]);
  if(twice)g.input('dash',0,[0,-1]);
  g.input('jab');g.input('jab');g.input('heavy');g.advance(2);
  assert.equal(g.events.filter(e=>e.type==='dash').length,twice?2:1);
  assert.deepEqual(g.events.filter(e=>e.type==='start').map(e=>e.id),miss?['jab']:['jab','hook','fin'])
 }
});
test('heavy feint costs dodge cooldown and late cancels are denied',()=>{
 const g=field();press(g,'heavy',.11);press(g,'dash',.6,0,[0,1]);
 assert(g.events.some(e=>e.type==='feint'));assert.equal(g.p[1].hp,MAX_HP);assert(g.p[0].cd>0);
 const late=field();press(late,'heavy',.2);press(late,'dash',.26);
 assert.equal(late.p[1].hp,MAX_HP-17);assert.equal(late.p[0].cd,0)
});
test('guard punch breaks a held guard but is risky against a late parry',()=>{
 const g=field();g.advance(.3,[0,0,true]);g.p[1].braced=.8;press(g,'jab',.35,0,[0,0,true]);
 assert.equal(g.p[1].hp,MAX_HP-11);assert(g.events.some(e=>e.broken));assert(g.p[1].hit>.36);
 const h=field();h.advance(.3,[0,0,true]);press(h,'jab',.16,0,[0,0,true]);h.p[1].braced=.25;h.advance(.18);
 assert(h.p[1].perfect>0);assert.equal(h.p[1].hp,MAX_HP)
});
test('walk both axes, circle constraint, normalized diagonal and turn',()=>{
 const a=field(4),b=field(4);
 a.advance(.25,[0,-1]);b.advance(.25,[1,-1]);
 assert(Math.abs(Math.hypot(b.p[0].x+2,b.p[0].z)+a.p[0].z)<1e-5);
 a.advance(5,[0,-1]);assert(Math.hypot(a.p[0].x,a.p[0].z)<R);assert.equal(a.winner,null);
 a.advance(1.5,[1,0]);assert(a.p[0].x>a.p[1].x);
});
test('light chain, right then left then uppercut',()=>{
 const g=field();press(g,'jab',.26);press(g,'jab',.30);press(g,'jab',.34);
 assert.equal(g.p[1].hp,MAX_HP-28);assert.equal(g.p[0].best,3);assert.equal(g.p[0].atk.id,'upper')
});
test('light light heavy confirmed finisher',()=>{
 const g=field();press(g,'jab',.26);press(g,'jab',.30);press(g,'heavy',.49);
 assert.equal(g.p[1].hp,MAX_HP-32);assert.equal(g.p[0].atk.id,'fin');assert.equal(g.p[0].chi,56)
});
test('three finishers have distinct startup, damage and knockback and respect guard',()=>{
 for(const skin of [0,1,2]){
  const g=field(),[a,b]=g.p;a.skin=skin;
  for(const k of ['jab','jab','heavy'])g.input(k);
  g.advance(1.12);
  assert.equal(MAX_HP-b.hp,[32,30,29][skin]);
  assert.equal(g.events.filter(e=>e.type==='impact'&&e.id==='fin').length,1);
  const h=field(),[u,v]=h.p;u.skin=skin;u.chain=2;u.chainTime=.6;v.braced=1;
  press(h,'heavy',.38);
  assert.equal(v.hp,MAX_HP);assert.equal(v.shield,64);
  const legacy=field();legacy.shieldLift=false;legacy.p[0].skin=skin;
  legacy.p[0].chain=2;legacy.p[0].chainTime=.6;legacy.p[1].braced=1;
  press(legacy,'heavy',.38);assert.equal(legacy.p[1].hp,MAX_HP-3);
  const s=field(),[p,q]=s.p;p.skin=skin;p.chain=2;p.chainTime=.6;
  press(s,'heavy',.08);q.x=p.x-1.85;s.advance(.30);
  assert.equal(q.hp<MAX_HP,skin===2)
 }
});
test('legacy rooms link real hits, then release the defender before a fresh jab',()=>{
 for(const skin of [0,1,2]){
  const g=field(),[a,b]=g.p;a.skin=skin;g.shieldLift=false;
  g.input('jab');g.input('jab');g.input('heavy');
  g.advance(STEP);assert.equal(a.buffer.ttl,.45);
  const strikes=[];
  for(let i=0;i<155;i++){
   if(strikes.length)b.braced=.15;
   g.advance(STEP);
   for(const e of g.events)if(e.type==='impact'){
    strikes.push(e.id);
    assert.equal(b.hit,[.30,.38,.347][strikes.length-1]);
    if(strikes.length<3)assert.equal(a.chainTime,.85)
   }
   g.events.length=0;
   if(strikes.length===3)break;
   if(strikes.length)assert(b.hit>0,'guard could interrupt a buffered combo '+skin)
  }
  assert.deepEqual(strikes,['jab','hook','fin']);
  assert.equal(MAX_HP-b.hp,[32,30,29][skin]);
  assert(Math.abs(a.atk.m[0]-[.275,.208,.25][skin]*1.23*.85)<1e-9);
  b.braced=1.25;g.advance(.42);g.input('jab');g.advance(.45);
  assert(b.guard>0);assert.equal(MAX_HP-b.hp,[32,30,29][skin])
 }
});
test('both third strikes add ten startup ticks only, with unchanged damage and recovery',()=>{
 for(const skin of [0,1,2])for(const end of ['jab','heavy']){
  function trace(longThird){
   const g=field(),[a]=g.p,hits=[];a.skin=skin;g.longThird=longThird;
   for(const id of ['jab','jab',end])g.input(id);
   for(let tick=1;tick<=140;tick++){
    g.advance(STEP);
    for(const e of g.events)if(e.type==='impact')hits.push({tick,id:e.id,damage:e.dealt,move:a.atk.m});
    g.events.length=0
   }
   assert.equal(hits.length,3);return hits
  }
  const old=trace(false),now=trace(true);
  assert.deepEqual(now.slice(0,2),old.slice(0,2));
  assert.equal(now[2].tick-old[2].tick,10);
  assert(Math.abs(now[2].move[0]-old[2].move[0]-10*STEP)<1e-9);
  assert.deepEqual(now[2].move.slice(1),old[2].move.slice(1));
  assert.equal(now[2].damage,old[2].damage)
 }
});
function incoming(skin,end,lead=.06){
 const g=field(),[a,b]=g.p;b.skin=skin;g.focusEnabled=false;
 // Use the same ordered edges as the training bot and a real opponent.
 press(g,'jab',.16,1);press(g,'jab',.27,1);g.input(end,1);
 for(let i=0;i<120;i++){
  if(['upper','fin'].includes(b.atk?.id)&&b.atk.m[0]-b.atk.age<=lead)break;
  g.advance(STEP)
 }
 assert.equal(a.hp,MAX_HP-15);assert(!b.atk.fired);
 return g
}
test('the third hit offers dodge, ordinary guard or a lift, but no attack interrupt',()=>{
 for(const skin of [0,1,2])for(const end of ['jab','heavy'])for(const id of ['parry','dash','guard','jab','heavy','super',null]){
  const g=incoming(skin,end),[a,b]=g.p,charge=a.chi;
  if(id==='super')a.chi=100;
  if(id==='guard')g.tapGuard(0);else if(id)g.input(id);
  g.advance(.1);
  const defended=['parry','dash','guard'].includes(id);
  assert.equal(a.hp,MAX_HP-15-(defended?0:end==='jab'?13:[17,15,14][skin]));
  if(id==='super')assert.equal(a.chi,100);
  assert.equal(b.hp,MAX_HP);
  if(id==='guard')assert(!a.perfect&&g.events.some(e=>e.type==='block'));
  if(id==='dash')assert(a.dash&&a.perfect);
  if(id==='parry'){
   assert.equal(a.chi,charge+12);assert.equal(a.shield,100);assert.equal(b.knee,1);
   assert.equal(g.events.filter(e=>e.type==='deflect').length,1);
   g.advance(1);assert.equal(b.knee,1);
   g.advance(.35);assert(!b.knee&&!b.hit&&!a.atk&&a.liftCD);
   g.input('parry');assert(!a.liftLock)
  }
 }
});
test('mashing cannot interrupt even a late confirmed third attack, for either seat',()=>{
 for(const seat of [0,1])for(const skin of [0,1,2])for(const end of ['jab','heavy'])for(const wait of [.1,.34,.78]){
  const g=field(),a=g.p[seat],b=g.p[1-seat];
  const idle=[0,0,false,[0,0,false]];
  g.online=true;a.skin=skin;b.chi=100;
  g.input('jab',seat);g.input('jab',seat);
  for(let t=0;t<90&&a.chain!==2;t++)g.advance(STEP,idle);
  assert.equal(b.hit,.5);
  const at=g.time;
  let sent=false;
  for(let t=0;t<170&&b.hp===MAX_HP-15;t++){
   if(!sent&&g.time-at>=wait){g.input(end,seat);sent=true}
   g.input(['jab','heavy','super'][t%3],1-seat);
   g.advance(STEP,idle);
   assert(!b.atk&&!b.buffer);assert.equal(a.hp,MAX_HP)
  }
  assert.equal(b.hp,MAX_HP-15-(end==='jab'?13:[17,15,14][skin]));
  assert.equal(b.chi,100)
 }
});
test('hook keeps the original defensive opening and releases on timeout or block',()=>{
 for(const id of ['guard','dash','timeout']){
  const g=field(),[a,b]=g.p;g.input('jab');g.input('jab');
  for(let i=0;i<90&&a.chain!==2;i++)g.advance(STEP);
  while(g.freeze)g.advance(STEP);
  if(id==='timeout'){
   g.advance(.87);press(g,'jab',.16,1);assert.equal(a.hp,MAX_HP-7);continue
  }
  g.input('heavy');
  if(id==='dash')g.input('dash',1);
  const input=[0,0,false,[0,0,id==='guard']];g.online=true;
  g.advance(21*STEP,input);assert(!b.guard&&!b.dash);
  g.advance(STEP,input);assert(id==='dash'?b.dash:b.guard);
  g.advance(.31,input);assert.equal(b.hp,MAX_HP-15);
  if(id==='guard'){assert(!b.hit);assert(g.events.some(e=>e.type==='block'))}
 }
});
test('automatic food pickup cannot steal a defensive input during a delayed third hit',()=>{
 const g=field(),[a,b]=g.p;
 press(g,'jab',.16);press(g,'jab',.94);
 assert.equal(a.chain,2);assert.equal(b.hit,0);
 const dish=g.popFood(0,b.x,b.z,.1);dish.age=dish.air+.32;
 g.advance(STEP);assert(!b.eat);
 press(g,'heavy',.27);press(g,'parry',.15,1);
 assert.equal(a.knee,1);assert.equal(b.hp,MAX_HP-15)
});
test('either seat can execute on the last kneeling tick, but not after recovery',()=>{
 for(const seat of [0,1])for(const ticks of [0,120,143,144]){
  const g=field(),a=g.p[seat],b=g.p[1-seat];
  g.deflect(b,a,{id:'upper'});
  while(g.freeze)g.advance(STEP);
  assert.equal(b.hit,1.2);
  g.advance(ticks*STEP);
  assert.equal(b.knee,ticks<144?1:0);
  g.input('parry',seat);g.input('parry',seat);
  g.advance(.7);
  assert.equal(b.hp,MAX_HP-(ticks<144?18:0));
  assert.equal(g.events.filter(e=>e.type==='impact'&&e.id==='execute').length,ticks<144?1:0)
 }
});
test('an early lift commits to the full hit, and does not deflect other moves',()=>{
 for(const end of ['jab','heavy']){
  const g=incoming(0,end,.22),[a,b]=g.p;
  g.input('parry');g.input('parry');g.input('dash');g.tapGuard(0);g.input('heavy');
  g.advance(.25,[0,0,true]);assert(!a.dash&&!a.atk&&!b.knee);
  assert.equal(a.hp,MAX_HP-15-(end==='jab'?13:17))
 }
 for(const id of ['jab','heavy','super','charge']){
  const g=field(),[a,b]=g.p;b.chi=100;
  press(g,id==='charge'?'heavy':id,.10,1);
  if(id==='charge')g.input('charge',1);
  while(b.atk.m[0]-b.atk.age>.07)g.advance(STEP);
  press(g,'parry',.12);
  assert(a.hp<MAX_HP&&!b.knee&&!a.liftWin)
 }
});
test('one kneel pays out one spinning kick, two lights, a heavy, or a full-meter special',()=>{
 for(const delay of [.1,1.25])for(const skin of [0,1,2])for(const id of ['parry','jab','heavy','super']){
  const g=incoming(0,'heavy'),[a,b]=g.p;a.skin=skin;a.chi=100;
  press(g,'parry',delay);assert(b.knee);
  g.input(id);if(id==='jab')g.input('jab');
  for(let i=0;i<150&&b.knee;i++){
   g.advance(STEP);
   if(b.knee===2){assert.equal(b.hp,MAX_HP-7);g.input('parry')}
  }
  assert(!b.knee);assert.equal(MAX_HP-b.hp,{parry:18,jab:15,heavy:17,super:[24,21,22][skin]}[id]);
  if(id==='parry'){
   assert.equal(b.impact.id,'execute');assert(b.iframes&&b.hit&&b.vx<4);
   g.advance(.8);assert(!b.hit&&!b.iframes)
  }
  if(id==='super')assert(b.launched&&b.vx>5&&!a.chi);
  if(id==='jab')assert.equal(b.hit,.14);
  assert(!g.events.some(e=>e.type==='impact'&&e.id==='execute'&&id!=='parry'))
 }
});
test('a light cannot be cashed in twice or converted to a guaranteed third hit',()=>{
 for(const id of ['heavy','super','parry','jab']){
  const g=incoming(1,'heavy'),[a,b]=g.p;a.chi=100;
  press(g,'parry',.1);press(g,'jab',.38);
  assert.equal(b.knee,2);g.input(id);g.advance(.74);
  assert(!b.knee);assert.equal(a.chain,id==='jab'?0:1);
  assert.equal(b.hp,MAX_HP-(id==='jab'?15:7));assert.equal(a.chi,100)
 }
});
test('a lift lasts 22 ticks (legacy 13) and repeated presses cannot extend it',()=>{
 for(const wide of [true,false])for(const end of ['jab','heavy'])for(const ticks of [1,13,14,21,22,23,25]){
  const g=field(),[a,b]=g.p;g.wideLift=wide;b.skin=0;b.chain=2;b.chainTime=.6;
  g.input(end,1);g.advance(STEP);
  g.advance((Math.ceil(b.atk.m[0]/STEP)-ticks-1)*STEP);
  const win=ticks<=(wide?22:13);
  for(let i=0;i<ticks;i++)press(g,'parry',STEP);
  assert.equal(b.knee,win?1:0);assert.equal(a.hp,MAX_HP-(win?0:end==='jab'?13:17))
 }
});
test('near the pot a super beats the rescue, a kick still allows it',()=>{
 for(const id of ['parry','super']){
  const g=incoming(0,'jab'),[a,b]=g.p;a.chi=100;
  press(g,'parry',.1);b.x=R-.31;a.x=b.x-1.76;
  press(g,id,1.2);
  assert.equal(g.winner,id==='super'?0:null);
  if(id==='parry')assert(!b.lifeline)
 }
});
test('late finish is still selectable but can be blocked, expires and never follows a whiff',()=>{
 for(const delay of [.76,.91]){
  const g=field(),[a,b]=g.p;g.input('jab');g.input('jab');g.advance(.48);
  assert.equal(a.chain,2);
  b.braced=2;g.advance(delay);g.input('heavy');g.advance(STEP);
  assert.equal(a.atk.id,delay<.85?'fin':'heavy');
  g.advance(.5);assert(g.events.some(e=>e.type==='block'&&e.id===(delay<.85?'fin':'heavy')))
 }
 for(const guard of [false,true]){
  const g=field(guard?1.92:4);
  if(guard)g.p[1].braced=1;
  g.input('jab');g.input('jab');g.input('heavy');g.advance(1.3);
  assert.deepEqual(g.events.filter(e=>e.type==='start').map(e=>e.id),['jab']);
  assert.equal(g.p[0].chain,0)
 }
});
test('charged heavy requires a live heavy and breaks shields without spending meter',()=>{
 const g=field(),[a,b]=g.p;b.braced=1.5;
 g.input('charge');assert(!a.buffer);
 press(g,'heavy',.18);g.input('charge');assert(a.atk.charged);
 assert(!a.atk.fired);g.advance(.63);
 assert.equal(b.hp,MAX_HP-22);assert(b.guardLock>0);assert(!b.launched);
 assert.equal(a.chi,24);
 const h=field();press(h,'heavy',.45);h.input('charge');h.advance(.44);
 assert.equal(h.p[1].hp,MAX_HP-17)
});
test('parry locks the attacker and branches into a light chain or a knockback reply',()=>{
 for(const id of ['jab','heavy']){
  const g=field(),[a,b]=g.p;g.focusEnabled=false;
  press(g,'jab',.15,1,[0,0,true]);
  assert(a.parried&&a.perfect&&b.atk.recoil);assert.equal(a.chi,15);
  g.input(id);g.advance(.12);assert(a.atk.reply);assert(b.atk.recoil);
  g.advance(.21);assert(b.hit);
  if(id==='jab'){
   assert.equal(a.chain,1);g.input('jab');g.advance(.3);
   assert(g.events.some(e=>e.type==='impact'&&e.id==='hook'))
  }else assert(b.vx>3)
 }
});
test('attack with same x but insufficient depth misses',()=>{
 const g=field(0);g.p[0].z=-2;g.p[1].z=1.5;press(g,'heavy',.5);assert.equal(g.p[1].hp,MAX_HP)
});
test('evade on a perpendicular axis, not just distance',()=>{
 const g=field();g.input('heavy',1);g.advance(.39,[0,-1]);assert.equal(g.p[0].hp,MAX_HP)
});
test('perfect dodge, buff and cooldown',()=>{
 const g=field();g.input('jab',1);press(g,'dash',.126,0,[0,1]);
 assert(g.p[0].perfect>0);assert(g.p[0].cd>0);assert.equal(g.p[0].hp,MAX_HP);
 assert.equal(g.p[0].chi,24);assert(g.slow>0)
});
test('tap block, held block and super through block',()=>{
 let g=field();press(g,'jab',.13,1,[0,0,true]);assert.equal(g.p[0].hp,MAX_HP);assert(g.p[0].perfect>0);
 g=field();g.advance(.3,[0,0,true]);press(g,'heavy',.46,1,[0,0,true]);assert.equal(g.p[0].hp,MAX_HP-3);
 g=field();g.p[1].chi=100;press(g,'super',.44,1,[0,0,true]);assert.equal(g.p[0].hp,MAX_HP-21)
});
test('a dodge ending beside a steam rescue cannot immediately eject the rescued fighter',()=>{
 const g=field(),[a,b]=g.p;
 a.x=R-1.04;a.dash=a.iframes=STEP*1.5;a.dx=a.dz=0;
 b.x=R-.002;b.vx=1;
 g.advance(STEP);
 assert(!b.lifeline&&b.iframes>0&&b.vx<0);
 g.advance(.5);
 assert.equal(g.winner,null);assert(b.x<R-.14)
});
test('post-rescue roll separation cannot score a ring out, the next strike can',()=>{
 const g=field(),[a,b]=g.p;
 a.x=R-1.55;b.x=R-.06;b.lifeline=false;
 b.dash=b.iframes=STEP/2;b.vx=-.26;
 g.advance(STEP);
 assert.equal(g.winner,null);assert(b.x<R);
 b.vx=0;g.input('jab');g.advance(.38);
 assert.equal(g.winner,0);assert.equal(g.finishShot.move,'jab')
});
test('fresh fighters survive a midfield ultimate but the rim stays dangerous',()=>{
 for(const skin of [0,1,2])for(const sign of [-1,1]){
  function launch(x,hp){
   const g=field(),[a,b]=g.p;
   a.skin=skin;a.x=sign*(x-2.4);b.x=sign*x;a.chi=100;b.hp=hp;
   g.input('super');g.advance(1.6);
   assert.equal(g.events.filter(e=>e.type==='impact'&&e.superHit).length,1);
   return [g.winner,b.x*sign-x]
  }
  const [result,fresh]=launch(R-1.85,MAX_HP);
  assert.equal(result,null);
  assert(fresh>1&&fresh<1.55);
  assert(launch(0,45)[1]>fresh);
  assert.equal(launch(R-.65,MAX_HP)[0],0)
 }
});
test('one steam rescue, second fall loses, super bypasses rescue',()=>{
 let g=field();g.p[0].x=.01-R;g.p[0].vx=-4;g.advance(.8);assert.equal(g.winner,null);
 assert(!g.p[0].lifeline&&g.p[0].x>-(R-1.92));
 g.p[0].x=.01-R;g.p[0].vx=-4;g.advance(.1);assert.equal(g.winner,1);
 g=field();g.p[0].chi=100;g.p[0].x=R-2.54;g.p[1].x=R-.38;press(g,'super',1);assert.equal(g.winner,0);
});
test('trade resolves symmetrically and permits a draw',()=>{
 const g=field();for(let f of g.p)f.hp=7;
 g.input('jab');g.input('jab',1);g.advance(.2);assert.equal(g.winner,-1);assert.equal(g.finishShot,null)
});
test('both specials cost full charge',()=>{
 for(const i of [0,1]){
  const g=field();press(g,'super',.11,i);assert.equal(g.p[i].atk,null);
  g.p[i].chi=100;press(g,'super',.47,i);assert.equal(g.p[i].chi,0);
  assert.equal(g.p[1-i].hp,MAX_HP-(i?21:24))
 }
});
test('radial ring-outs at 32 bearings',()=>{
 for(let i=0;i<32;i++){
  const g=field(),a=i*Math.PI/16;
  for(const f of g.p){f.x=Math.cos(a)*(R-2.44+1.93*f.i);f.z=Math.sin(a)*(R-2.44+1.93*f.i)}
  g.p[1].hp=50;g.input('heavy',0,[Math.cos(a),Math.sin(a)]);g.advance(1);assert.equal(g.winner,0);assert.equal(g.reason,'落锅')
  assert.equal(g.finishShot.move,'heavy');assert.equal(g.finishShot.reason,'落锅')
 }
});
test('edge hit at the exact crossing tick: 0 HP flies out, 1 HP splashes',()=>{
 for(const i of [0,1])for(const s of [-1,1])for(const hp of [7,8]){
  const g=field(),a=g.p[i],b=g.p[1-i];
  a.x=s*(R-1.93);b.x=s*(R-.002);b.hp=hp;
  g.input('jab',i,[s,0]);g.advance((Math.ceil(moves.jab[0]/STEP)-1)*STEP);
  assert.equal(g.winner,null);
  b.vx=s*1.6;g.advance(STEP);
  assert(Math.abs(b.x)>=R);
  assert.equal(g.winner,i);assert.equal(b.hp,hp-7);
  assert.equal(g.reason,hp===7?'击倒':'落锅');
  assert.equal(g.finishShot.after,hp-7);
  assert.equal(g.finishShot.reason,g.reason);
  g.advance(1.6);
  assert.equal(g.events.filter(e=>e.type==='splash').length,hp===7?0:1);
  assert.equal(g.events.filter(e=>e.type==='end').length,1)
 }
});
test('edge combo: jab and hook send a surviving opponent into the soup',()=>{
 for(const i of [0,1])for(const hp of [15,16]){
  const g=field(),a=g.p[i],b=g.p[1-i];
  const s=i?-1:1;
  a.x=(R-2.13)*s;b.x=(R-.40)*s;b.hp=hp;
  press(g,'jab',.27,i);assert.equal(g.winner,null);assert.equal(b.hp,hp-7);
  press(g,'jab',1.5,i);
  assert.equal(g.winner,i);assert.equal(g.finishShot.move,'hook');
  assert.equal(g.finishShot.after,hp-15);
  assert.equal(g.reason,hp===15?'击倒':'落锅');
  assert.equal(g.splash,hp===16)
 }
});
test('time limit and dummy respawn',()=>{
 const g=field();g.p[0].hp=20;g.advance(60.1);assert.equal(g.winner,1);assert.equal(g.finishShot,null);
 const tr=new Duel(0,-1);tr.p[1].x=R+.1;tr.advance(.2);assert.equal(tr.winner,null);assert.equal(tr.p[0].chi,100);assert(tr.p[1].x<R)
});
test('last hit takes priority and records an independent pose for either winner',()=>{
 for(let i=0;i<2;i++){
  const g=field();g.p[1-i].hp=6;press(g,'jab',.25,i);
  const shot=g.finishShot;
  assert.equal(shot.move,'jab');assert.equal(shot.attacker,i);assert.equal(shot.after,0);
  assert.equal(shot.before,6);assert.equal(shot.reason,'击倒');assert.equal(shot.skin,i);
  g.p[i].x+=1;g.advance(4);assert.notEqual(g.p[i].x,shot.ax);
  assert.equal(g.events.filter(e=>e.type==='end').length,1);
  assert(!g.events.some(e=>e.type==='detail'))
 }
});
test('tooth and nose events fire on crossing, for both fighters, once only',()=>{
 for(let i=0;i<2;i++){
  const g=field(),victim=g.p[1-i];
  for(const hp of [77,52,45,27,20]){
   victim.hp=hp;g.p[0].x=-.96;g.p[1].x=.96;
   press(g,'jab',g.chainWindow+.25,i); // Separate jabs, not a hook at the new link window.
   assert.equal(victim.sore,i?-1:1);assert.equal(g.p[i].sore,0);
  }
  const events=g.events.filter(e=>e.type==='detail');
  assert.deepEqual(events.map(e=>e.moment),['tooth','nose']);
  assert.deepEqual(events.map(e=>e.shot.after),[45,20])
 }
});
test('guard damage, rescue, time out and training do not falsely trigger a finish',()=>{
 let g=field();g.p[0].hp=46;g.advance(.3,[0,0,true]);press(g,'heavy',.45,1,[0,0,true]);
 assert(!g.events.some(e=>e.type==='detail'));assert.equal(g.p[0].hp,43);
 g=field();g.p[0].x=R-2.54;g.p[1].x=R-.38;press(g,'heavy',1);assert(!g.p[1].lifeline);
 assert.equal(g.finishShot,null);assert.equal(g.lastContact[1],null);
 g=field();g.duration=.15;press(g,'jab',.3);assert.equal(g.reason,'时间到');assert.equal(g.finishShot,null);
 g=field();g.training=true;g.p[1].hp=6;press(g,'jab',.5);assert.equal(g.p[1].hp,MAX_HP);assert.equal(g.finishShot,null)
});
test('block finish is recorded, a stale strike is not replayed',()=>{
 let g=field();g.p[0].hp=1;g.advance(.3,[0,0,true]);press(g,'heavy',.5,1,[0,0,true]);
 assert.equal(g.finishShot.blocked,true);assert.equal(g.finishShot.attacker,1);
 g=field();press(g,'jab',1.1);g.p[1].lifeline=false;g.p[1].x=R-.02;g.p[1].vx=4;
 g.advance(.2);assert.equal(g.winner,0);assert.equal(g.finishShot,null)
});
test('late ring-outs keep the causal strike across 1200 seeded idle-opponent rounds',()=>{
 let late=0;
 for(let i=1;i<=1200;i++){
  let seed=i;const g=new Duel(0,1,()=>((seed=seed*16807%2147483647)/2147483647));
  while(g.winner===null)g.advance(STEP);
  if(g.reason!=='落锅')continue;
  assert(g.finishShot,'missing ring-out shot at seed '+i);
  if(g.time-g.finishShot.time>.6+1e-9)late++
 }
 console.log('Late ring-outs',late);assert(late>0)
});
test('fixed step independent of display fps',()=>{
 const sim=fps=>{let g=field();g.input('jab');for(let n=0;n<fps;n++)g.advance(1/fps,[0,-1]);return g.p};
 assert.deepEqual(sim(30),sim(60));assert.deepEqual(sim(60),sim(120))
});
let seed=241,rnd=()=>((seed=seed*16807%2147483647)/2147483647);
test('300 reproducible full rounds across all AI levels',()=>{
 let summary=[0,0,0],reason={};
 for(let n=0;n<300;n++){
  let g=new Duel(n%2,n%3,rnd);
  for(let frame=0;frame<1810&&g.winner===null;frame++){
   const [p,q]=g.p, angle=Math.atan2(q.z-p.z,q.x-p.x)+Math.sin(frame*.091)*.55;
   if(frame%6===0&&n%5)g.input(p.chi===100?'super':rnd()<.21?'dash':rnd()<.6?'jab':'heavy');
   g.advance(1/30,n%5?[Math.cos(angle),Math.sin(angle)]:[0,0]);
   for(let f of g.p)assert(Number.isFinite(f.x+f.z+f.vx+f.vz+f.y+f.hp+f.chi)&&f.hp>=0&&f.chi<=100);
  }
  assert.notEqual(g.winner,null);summary[g.winner+1]++;
  reason[g.reason]=(reason[g.reason]||0)+1
 }
 console.log('draw / player / CPU',summary,reason)
});
test('3D ringside meshes, animated joints and seating',()=>{
 const b=fs.readFileSync('mini/Gallery.bin');
 assert.equal(b.toString('ascii',0,4),'CRW1');
 let pos=4;
 for(let k=0;k<3;k++){
  const n=b.readUInt32LE(pos),m=b.readUInt32LE(pos+4);pos+=8;
  assert(n>0&&n<65536&&m>0&&m%3===0);
  const joints=new Set();
  for(let i=0;i<n;i++,pos+=20)joints.add(b[pos+18]);
  for(const j of k===2?[7]:[0,1,2,3,4,5,8,9,10,11])assert(joints.has(j));
  assert.equal(joints.has(6),k===1);
  for(let i=0;i<m;i++,pos+=2)assert(b.readUInt16LE(pos)<n);
 }
 assert.equal(b.length-pos,45*36);
 const rows=[0,0],phases=new Set();
 for(;pos<b.length;pos+=36){
  const values=Array.from({length:9},(_,i)=>b.readFloatLE(pos+i*4));
  assert(values.every(Number.isFinite));
  const [x,,z,scale,,phase,color,rig,row]=values;
  assert(Math.abs(Math.hypot(x,z)-(row?7.31:6.18))<.026);
  assert(scale>.7&&scale<1.1&&Number.isInteger(color)&&color>=0&&color<8&&[0,1].includes(rig));
  rows[row]++;phases.add(phase)
 }
 assert.deepEqual(rows,[21,24]);assert.equal(phases.size,45);
});
test('Blender fist and greave have valid geometry and distinct silhouettes',()=>{
 const bytes=fs.readFileSync('mini/Phantom.bin');
 assert.equal(bytes.toString('ascii',0,4),'PHM1');
 let cursor=4;
 for(const boot of [false,true]){
  const n=bytes.readUInt32LE(cursor),m=bytes.readUInt32LE(cursor+4);
  cursor+=8;assert(n>1000&&n<65536&&m>0&&m%3===0);
  let top=0,forward=0;
  for(let j=0;j<n;j++,cursor+=20){
   const y=bytes.readFloatLE(cursor+4),z=bytes.readFloatLE(cursor+8);
   assert(Number.isFinite(y+z+bytes.readFloatLE(cursor)));
   top=Math.max(top,y);forward=Math.max(forward,z)
  }
  assert(forward>.45&&forward<.55);
  assert(boot?top>1:top<.65);
  for(let j=0;j<m;j++,cursor+=2)assert(bytes.readUInt16LE(cursor)<n)
 }
 assert.equal(cursor,bytes.length)
});
test('Blender contact, guard and baked motion clips are intact',()=>{
 const b=fs.readFileSync('mini/Impact.bin');
 assert.equal(b.toString('ascii',0,4),'IMP1');
 let p=4;
 for(let i=0;i<2;i++){
  const n=b.readUInt32LE(p),m=b.readUInt32LE(p+4);
  assert(n>1000&&n<65536&&m>0&&m%3===0);p+=8;
  for(let j=0;j<n;j++,p+=20)assert(Number.isFinite(b.readFloatLE(p)+b.readFloatLE(p+4)+b.readFloatLE(p+8)));
  for(let j=0;j<m;j++,p+=2)assert(b.readUInt16LE(p)<n)
 }
 assert.equal(b.length-p,354*4);
 const curves=Array.from({length:354},(_,i)=>b.readFloatLE(p+4*i));
 assert(curves.every(Number.isFinite));
 assert(curves[9*7]<-.09&&curves[16*7+5]>.99&&curves[32*7+5]<.001);
 assert(curves[231+9]>.99&&curves[231+19]>.95&&curves[330+6]>.97)
});
test('no back-to-back focus time from simultaneous supers or repeated perfect guards',()=>{
 const g=field();g.p.forEach(f=>{f.chi=100;g.input('super',f.i)});g.advance(.02);
 assert.equal(g.events.filter(e=>e.type==='super'&&e.focus).length,1);
 const h=field();assert(h.focus(.175));h.advance(.39);assert(!h.focus(.23));assert(h.slow<=0);
 h.advance(.81);assert(!h.focus(.23));h.advance(2.2);assert(h.focus(.23))
});
test('shared focus drops overlapping inserts, rescues and counters at all frame rates',()=>{
 for(const fps of [15,30,60,90,120,144]){
  const g=field();assert(g.focus(.87,'detail'));assert.equal(g.slow,0);
  for(let n=0;n<4*fps;n++){g.advance(1/fps);assert(!g.focus(.17))}
  assert.equal(g.slow,0);g.advance(.1);assert(g.focus(.23));g.advance(.3);assert.equal(g.slow,0)
 }
});
test('focus disabled preserves perfect guard rewards and never queues a slowdown',()=>{
 const g=field();g.focusEnabled=false;press(g,'jab',.17,1,[0,0,true]);
 assert(g.p[0].perfect>0);assert.equal(g.slow,0);assert.equal(g.p[0].chi,15);
 g.focusEnabled=true;g.advance(.1);assert.equal(g.slow,0)
});
test('end is final and cancels remaining slow time',()=>{
 const g=field();g.focus(.17);g.finish(0,'落锅');g.finish(1,'击倒');
 assert.equal(g.winner,0);assert.equal(g.slow,0);assert(!g.focus(.23));
 assert.equal(g.events.filter(e=>e.type==='end').length,1)
});
test('releasing guard makes the next jab a normal strike',()=>{
 const g=field();g.advance(.35,[0,0,true]);press(g,'jab',.19);assert.equal(g.p[1].hp,MAX_HP-7)
});
test('Douyin direct gain keeps the score audible and plays impacts independently of ducking',()=>{
 const {Mixer,MUSIC,MASTER}=require('../mini/sound');
 const started=[];
 const ctx={currentTime:1,createGain:()=>({gain:{value:1},connect(){}}),
  createBuffer:(_,length)=>({length,getChannelData:()=>new Float32Array(length)}),
  createBufferSource:()=>({connect(){},start(t){assert(Number.isFinite(t));started.push(this.buffer)}})};
 const m=new Mixer(ctx);
 m.levels(true,false);m.levels(true,true);m.tick(false);
 assert.equal(m.music.gain.value,MUSIC);assert.equal(m.master.gain.value,MASTER);
 assert(started.includes(m.prepare('kick'))&&started.includes(m.prepare('lute')));
 assert.equal(m.prepare('lute',2).length,m.prepare('lute').length/2);
 for(const name of ['air','jab','hook','upper','heavy','block','crack','finish']){
  m.hit(name);assert.equal(started.at(-1),m.prepare(name))
 }
 assert.equal(m.duck.gain.value,.28);
 ctx.currentTime+=.2;m.tick(false);assert(m.duck.gain.value>.28&&m.duck.gain.value<1);
 ctx.currentTime+=.2;m.tick(false);assert.equal(m.duck.gain.value,1);
 m.hit('jab');m.levels(true,false);assert.equal(m.music.gain.value,0);
 assert.equal(m.duck.gain.value,1);assert([...m.voices].every(v=>!v.music));
 m.hit('heavy');assert.equal(started.at(-1),m.prepare('heavy'));
 m.levels(false,false);assert.equal(m.voices.size,0);assert.equal(m.master.gain.value,0);
 const n=started.length;m.hit('jab');m.tick(false);assert.equal(started.length,n);
 m.levels(true,true);m.tick(false);assert(started.length>n);
 const limited=new Mixer({...ctx,currentTime:undefined},m.bank,true);
 limited.levels(true,true);limited.tick(false);limited.hit('jab');
 assert.equal(started.at(-1),limited.prepare('jab'));
 limited.levels(false,false);assert.equal(limited.voices.size,0)
});
test('original music, percussion and strikes have complete finite envelopes',()=>{
 const {score,sample,lengths}=require('../mini/sound');
 for(const name of Object.keys(lengths)){
  const v=sample(name);assert.equal(Math.abs(v[0]),0);assert.equal(Math.abs(v[v.length-1]),0);
  let energy=0;
  for(const x of v){assert(Number.isFinite(x)&&Math.abs(x)<.92);energy+=x*x}
  assert(energy/v.length>.0005,name)
 }
 const bars=new Set(),counts=[];
 for(const hot of [false,true]){
  let n=0;
  for(let bar=0;bar<32;bar++){
   const row=[];
   for(let j=0;j<16;j++)score(bar*16+j,hot,(name,pitch,vol)=>{
    assert(lengths[name]&&Number.isFinite(pitch)&&vol>0&&vol<1);
    row.push([j,name,pitch]);n++
   });
   bars.add(JSON.stringify(row))
  }
  counts.push(n)
 }
 assert(bars.size>32&&counts[1]>counts[0])
});
test('side step leaving the cone earns exactly one counter, distant dashes do not',()=>{
 for(const side of [-1,1]){
  const g=field();g.input('heavy',1);g.advance(moves.heavy[0]-.116);g.input('dash',0,[0,side]);g.advance(.19);
  assert(g.p[0].perfect>0);assert.equal(g.events.filter(e=>e.type==='perfect').length,1);
  g.input('heavy',0,[1,-side]);g.advance(.45);assert.equal(g.p[1].hp,MAX_HP-16);
  const far=field(5);far.input('heavy',1);far.advance(moves.heavy[0]-.116);far.input('dash',0,[0,side]);far.advance(.19);
  assert.equal(far.p[0].perfect,0);assert.equal(far.p[0].chi,0)
 }
});
test('a hit cancels stored retaliation and AI plans',()=>{
 const g=field();g.p[0].perfect=.65;g.p[0].plan=.3;press(g,'jab',.2,1);
 assert.equal(g.p[0].perfect,0);assert.equal(g.p[0].plan,0)
});
test('AI guard break winds up visibly, only after sustained guard',()=>{
 for(const level of [1,2]){
  const g=field();g.level=level;g.cpu=true;g.rand=()=>.15;g.p[1].ai=.37;
  g.advance(.36,[0,0,true]);assert.equal(g.p[1].plan,0);
  g.advance(.12,[0,0,true]);assert(g.p[1].guard>0&&g.p[1].plan>0&&!g.p[1].atk);
  g.advance(.46,[0,0,true]);assert(g.events.some(e=>e.broken&&e.i===1))
 }
});
test('training mode switches clear pending inputs, guard dummy can be cracked',()=>{
 const g=new Duel(1,-1);g.input('super');g.setPractice(1);g.advance(.23,[0,0,true]);
 assert(!g.p[0].atk&&g.p[1].guard>.14);press(g,'jab',.32,0,[0,0,true]);
 assert(g.events.some(e=>e.broken));g.setPractice(0);assert.equal(g.p[1].hp,MAX_HP);
 assert(!g.events.length&&!g.freeze&&!g.slow&&g.p[0].chi===100);
 const live=field();live.setPractice(2);assert.equal(live.practice,0)
});
test('coach scores parry and lateral dodge on all skins across simulated frame rates',()=>{
 for(let skin=0;skin<3;skin++)for(const fps of [30,60,90,120,144])for(const dash of [true,false]){
  const g=new Duel(skin,-1);g.setPractice(2);
  for(let n=0;n<2;n++){
   let guard=false,issued=false;
   for(let j=0;j<fps*5;j++){
    const b=g.p[1],t=g.lesson;
    if(!issued&&b.atk&&b.atk.age>moves.heavy[0]-.12){
     if(dash)g.input('dash',0,[0,1]);else guard=true;
     issued=true
    }
    if(t.phase==='reply'&&g.fxTime-t.at>=.15&&!g.p[0].atk)g.input(dash?'heavy':'jab',0,dash?[1,-1]:[1,0]);
    g.advance(1/fps,[0,0,guard]);
    if(g.lesson.phase==='success')break
   }
   assert.equal(g.lesson.phase,'success');assert(g.lesson.press>=.149&&g.lesson.press<.19);
   assert.equal(g.report.converts,n+1);assert.equal(g.report.best,n+1);
   assert.equal(g.winner,null);g.advance(1.25);
  }
 }
});
test('coach distinguishes early guard, hit, interruption and expired response',()=>{
 for(const mode of ['early','hit','interrupt','late']){
  const g=new Duel(0,-1);g.setPractice(2);g.advance(1.64+(mode==='late'?.08:0),[0,0,mode==='early']);
  if(mode==='interrupt')g.input('jab');
  g.advance(mode==='late'?1.32:.38,[0,0,mode==='early'||mode==='late']);
  assert.equal(g.lesson.phase,mode);assert.equal(g.report.converts,0)
 }
});
test('a brief guard tap and heavy reply count in counter practice',()=>{
 const g=new Duel(2,-1);g.setPractice(2);
 for(let i=0;i<260&&!(g.p[1].atk?.age>moves.heavy[0]-.12);i++)g.advance(STEP);
 g.tapGuard(0);g.advance(.15);
 assert.equal(g.lesson.phase,'reply');g.input('heavy');g.advance(.58);
 assert.equal(g.lesson.phase,'success');assert(g.lesson.heavy);
 assert(Number.isFinite(g.lesson.press));assert.equal(g.report.converts,1)
});
test('three rapid taps preserve order, extra taps cannot append a fourth move',()=>{
 for(const last of ['jab','heavy']){
  const g=field();
  for(const id of ['jab','jab',last,'jab','heavy'])g.input(id);
  g.advance(1.3);
  assert.deepEqual(g.events.filter(e=>e.type==='start').map(e=>e.id),['jab','hook',last==='jab'?'upper':'fin'])
 }
});
test('miss, guard and interruption discard follow-ups',()=>{
 for(const mode of ['miss','guard','hit','clear']){
  const g=field(mode==='miss'?5:1.92);
  if(mode==='guard')g.p[1].braced=1;
  if(mode==='hit'){g.input('jab',1);g.advance(.05)}
  for(const id of ['jab','jab','heavy'])g.input(id);
  g.advance(.03);if(mode==='clear')g.clearPlayerInput();
  g.advance(1.25);
  assert.equal(g.events.filter(e=>!e.i&&e.type==='start').length,1,mode);
  assert.equal(g.p[0].buffer,null)
 }
});
test('fresh dummy never receives a queued hit',()=>{
 const g=field();g.training=true;g.p[1].hp=3;
 for(const id of ['jab','jab','heavy'])g.input(id);
 g.advance(1.4);assert.equal(g.p[1].hp,MAX_HP);assert.equal(g.p[0].buffer,null);
 assert.equal(g.events.filter(e=>e.type==='impact').length,1)
});
test('dash near cooldown expiry waits briefly and retains its captured axis',()=>{
 const g=field();g.p[0].cd=.08;const axis=[0,1];g.input('dash',0,axis);axis[1]=-1;
 g.advance(.06);assert(!g.p[0].dash);g.advance(.04);assert(g.p[0].dash&&g.p[0].dz===1);
 const h=field();h.p[0].cd=.2;h.input('jab');h.input('dash');h.input('super');
 h.advance(.27);assert.equal(h.p[1].hp,MAX_HP-7);assert(!h.p[0].dash)
});
require('./studio.test.js')(test);
test('wardrobe persists independent styles, shared gloves and legacy dyes in one wallet',()=>{
 const create=require('../mini/front'),ornament=require('../mini/studio').finery(name=>Uint8Array.from(fs.readFileSync('mini/'+name)).buffer);
 let wallet='legacy',blocked=false;
 const load=()=>create({pref:{skin:0},hero:['a','b','c'],readLooks:()=>'[1,2,1]',readWallet:()=>wallet,
  writeWallet:s=>{if(blocked)throw Error('quota');wallet=s}});
 let ui=load();
 const act=(...ids)=>ids.forEach(id=>ui.handle(id));
 assert.deepEqual([0,1,2].map(ui.loadout),[10,20,10]);
 act('dress','item/4','equip');assert.equal(ui.loadout(0),10);
 blocked=true;act('find','purchase');assert.equal(wallet,'legacy');assert.equal(ui.coins(),500);
 blocked=false;
 const initial=ui.wallet();
 ui.restoreWallet({...initial,journal:{...initial.journal,bank:50000}});
 for(let i=0;i<3;i++)for(let j=3;j<=5;j++){
  act('shop','tab/1','browse/'+i,'item/'+j,'purchase','purchase');
  ui=load();assert.equal(ui.loadout(i),10*j);
  const mesh=ornament(i,j);
  assert(mesh.xyz.every(Number.isFinite)&&mesh.idx.every(k=>k<mesh.vertices))
 }
 for(let j=1;j<=5;j++){
  act('shop','tab/2','item/'+j,'purchase','purchase');
  ui=load();assert.deepEqual([0,1,2].map(ui.loadout),[50+j,50+j,50+j]);
  assert(ornament(0,0,j).nor.every(Number.isFinite))
 }
 assert.equal(ui.coins(),13600);assert(JSON.parse(wallet).legacy);
 for(let j=0;j<6;j++)for(let i=0;i<3;i++){
  act('dress','browse/'+i,'item/'+j,'equip','tab/1','item/'+j,'equip');
  ui=load();assert.equal(ui.loadout(i),11*j);assert.equal(ui.coins(),13600)
 }
 blocked=true;act('dress','item/0','equip');assert.equal(ui.loadout(0),55);
 wallet='{"items":["s09","g6","g3","g3",42],"glove":5,"looks":[5,5,5]}';
 ui=load();assert.equal(ui.loadout(0),0);assert.equal(ui.coins(),500)
});
test('glove modifiers are small, local only and never enter authoritative arenas',()=>{
 const {Arena}=require('../mini/duel');
 const run=(glove,online=false)=>{
  const d=online?new Arena([0,1],7):field();
  d.trainingGlove=glove;
  const [a,b]=d.p;
  a.shield=30;a.rest=1;
  const x=a.x;d.motion(a,b,.5,0,.01);
  const dx=a.x-x;
  d.hit({f:a,e:b,a:{id:'jab',m:moves.jab},rx:1,rz:0});
  return [a.shield,dx,a.chi,b.hp]
 };
 const base=run(0);
 for(let i=0;i<=5;i++){
  const current=run(i);
  assert.deepEqual(run(i,true),run(0,true));
  for(let j=0;j<4;j++){
   const bonus=[2,3,i===5?5:4,-1][j]===i;
   if(bonus)assert(current[j]>base[j]&&current[j]<=base[j]*1.051);
   else assert.equal(current[j],base[j])
  }
 }
});
test('runtime mesh integrity and resource inventory',()=>{
 const size=fs.readdirSync('mini').reduce((n,f)=>n+fs.statSync('mini/'+f).size,0);
 console.log(size,'bytes of mini assets');
 for(const name of ['Bolete','Jade','Morel','Hotpot']){
  let b=fs.readFileSync('mini/'+name+'.glb'),g=JSON.parse(b.slice(20,20+b.readUInt32LE(12)));
  if(name!=='Hotpot')for(const joint of ['Eyes','Scarf','GloveL','ArmR','FootL','Cap','CheekL','CheekR','Mouth','BruiseR','BruiseL','Loose','Grimace','Incisor','Drip','LidL','LidR'])assert(g.nodes.find(x=>x.name===name+'_'+joint));
  let triangles=0;
  for(let mesh of g.meshes){
   assert.equal(mesh.primitives.length,1);let p=mesh.primitives[0];
   assert.equal(g.accessors[p.indices].componentType,5123);
   assert.equal(g.accessors[p.attributes.COLOR_0].type,'VEC4');
   triangles+=g.accessors[p.indices].count/3
  }
  console.log(name,triangles,'triangles')
 }
});
test('block pins the actual shield coordinate, without a combo confirm',()=>{
 for(const parry of [false,true]){
  const g=field(1.85);
  g.p[0].z=.24;g.p[1].z=-.24;
  if(!parry)g.advance(.25,[0,0,true]);
  press(g,'jab',.14,1,[0,0,true]);
  const a=g.p[1].atk,shield=g.events.find(e=>e.type==='block');
  assert(shield&&shield.parry===parry);
  assert.deepEqual(a.point,[shield.x,shield.y,shield.z]);
  if(parry){
   const spark=g.events.find(e=>e.type==='perfect');
   assert.deepEqual(a.point,[spark.x,spark.y,spark.z])
  }
  assert(!a.connected&&g.p[1].combo===0)
 }
});
test('Blender glove sweeps have indexed geometry and matching fade keys',()=>{
 const b=fs.readFileSync('mini/Wake.bin');
 assert.equal(b.toString('ascii',0,4),'WAK1');
 let offset=4;
 for(let s=0;s<2;s++){
  const n=b.readUInt32LE(offset),m=b.readUInt32LE(offset+4);
  assert(n>150&&n<2048&&m>0&&m%3===0);offset+=8;
  for(let j=0;j<n;j++,offset+=20){
   assert(Number.isFinite(b.readFloatLE(offset)+b.readFloatLE(offset+4)+b.readFloatLE(offset+8)));
   assert(Math.hypot(...[12,13,14].map(k=>b.readInt8(offset+k)))>120)
  }
  for(let j=0;j<m;j++,offset+=2)assert(b.readUInt16LE(offset)<n)
 }
 assert.equal(b.length-offset,17*16);
 const values=Array.from({length:68},(_,i)=>b.readFloatLE(offset+4*i));
 assert(values.every(Number.isFinite));
 assert(values[3]===0&&values[67]===0&&values[35]>.95);
});
test('practice respawn and hit stop cannot restart a focus too early',()=>{
 const g=new Duel(0,-1);g.setPractice(2);
 const slow=[];
 for(let j=0;j<3;j++){
  for(let n=0;n<500&&g.lesson.phase!=='windup';n++)g.advance(STEP);
  while(g.p[1].atk.age<moves.heavy[0]-.095)g.advance(STEP);
  while(g.lesson.phase==='windup')g.advance(STEP,[0,0,true]);
  slow.push(g.slow>0);g.input('jab');g.advance(1);
  assert.equal(g.lesson.phase,'success')
 }
 assert.deepEqual(slow,[true,false,true]);
 const h=field();h.focus(.175);h.freeze=.12;h.advance(.31);
 assert(!h.slow&&!h.focus(.175));h.advance(3.14);assert(!h.focus(.175));h.advance(.1);assert(h.focus(.175))
});
test('pre-buffered dodge counter records a signed offset and no false reaction time',()=>{
 for(const skin of [0,1]){
  const g=new Duel(skin,-1);g.setPractice(2);
  g.advance(1.4+moves.heavy[0]-.09);g.input('dash',0,[0,1]);g.advance(.033);g.input('heavy',0,[1,-1]);g.advance(.63);
  assert.equal(g.lesson.phase,'success');assert.equal(g.lesson.defense,'闪避');
  assert(g.lesson.press<-.06&&g.lesson.press>-.07);assert.equal(g.report.converts,1)
 }
});
test('half-size fighters, 140 HP, bounded roll and full dash protection',()=>{
 assert.equal(BASE_R,4.42);assert.equal(R,BASE_R*2);assert.equal(MAX_HP,140);
 for(const skin of [0,1,2])for(const axis of [[1,0],[0,1],[-.6,-.8]]){
  const g=new Duel(skin,1);g.cpu=false;
  const [a,b]=g.p; a.x=a.z=0;b.x=-3;b.z=2;
  for(const f of g.p){assert.equal(f.hp,MAX_HP);assert.equal(f.trail,MAX_HP)}
  g.input('dash',0,axis);g.advance(STEP);assert.equal(a.iframes,DASH);assert.equal(a.cd,.85);
  g.advance(DASH+.01);assert.equal(a.dash,0);
  const length=Math.hypot(a.x,a.z);assert(Math.abs(length-1.86)<1e-8,length);
  assert(Math.abs(a.x*axis[1]-a.z*axis[0])<1e-6)
 }
});
test('a roll replaces hit velocity, never travels further on a slow display or drifts at rest',()=>{
 for(const fps of [24,30,60,90,120])for(const x of [-1,1])for(const vx of [-8,0,12]){
  const g=field(),[a,b]=g.p;
  a.x=0;b.z=4;a.vx=vx;a.vz=-vx*.55;
  g.input('dash',0,[x,x]);
  for(let i=0;i<fps/2;i++)g.advance(1/fps);
  const pos=[a.x,a.z];
  assert(Math.abs(Math.hypot(...pos)-1.86)<1e-8);
  assert.equal(a.x,a.z);assert.equal(Math.sign(a.x),x);
  assert(!a.dash&&!a.vx&&!a.vz);
  g.advance(.48);assert.deepEqual([a.x,a.z],pos)
 }
 const {Arena}=require('../mini/duel');
 const old=new Arena([0,1],44,true,true,true,true,true,true,5,false);
 assert.equal(old.radius,BASE_R);
 const f=old.p[0],z=f.z;
 old.input('dash',0,[0,-1]);old.advance(.35,[0,0,false,[0,0,false]]);
 assert(z-f.z>2.15&&z-f.z<2.27)
});
test('rolling out of a launch settles through the tuck, without a snap or a floating spin',()=>{
 const g=field(5),f=g.p[0];
 f.y=.64;f.vy=-.78;f.vx=2;
 g.input('dash',0,[0,1]);g.advance(STEP);
 assert(f.dash&&f.y>.55&&f.y<.64);
 g.advance(.1);
 assert(f.dash&&!f.y&&!f.vy&&!f.vx&&f.z>0)
});
test('two presses can turn on the second roll, never chain a third or inherit its penalty',()=>{
 for(const delay of [0,STEP,.12,.31,.5])for(const carrot of [false,true]){
  const g=field(3),a=g.p[0];
  if(carrot)g.swallow(a,1);
  g.input('dash',0,[0,1]);g.advance(delay);
  const axis=[0,-1];g.input('dash',0,axis);axis[1]=1;
  g.input('dash',0,[1,0]);
  g.advance(Math.max(.34-delay,.03));
  assert.equal(a.dz,-1);assert(a.secondDash&&a.dash&&!a.dashWindow);
  assert.equal(a.dashCooldown,carrot?1.44:1.8);
  assert.equal(a.iframes,a.dash);
  g.input('dash');g.advance(.7);g.input('dash');g.advance(.4);
  assert.equal(g.events.filter(e=>e.type==='dash').length,2);
  assert(!a.dash&&!a.iframes&&a.cd>0);
  g.advance(a.cd+.03);g.input('dash');g.advance(STEP);
  assert.equal(a.cd,carrot?.68:.85);assert(a.dashWindow&&!a.secondDash)
 }
});
test('single roll expires normally, attacks close the window, carrots reduce active double recovery once',()=>{
 for(const attack of [false,true]){
  const g=field(3),a=g.p[0];g.input('dash',0,[0,1]);g.advance(.32);
  assert(a.dashWindow>0&&!a.dash&&!a.iframes);
  if(attack){g.input('jab');g.advance(STEP);assert.equal(a.dashWindow,0)}
  g.advance(.24);g.input('dash');g.advance(.27);
  assert(a.cd>0&&!a.dashWindow&&!a.dash);
  g.advance(.05);assert.equal(a.cd,0);
  assert.equal(g.events.filter(e=>e.type==='dash').length,1)
 }
 const g=field(3),a=g.p[0];g.input('dash',0,[0,1]);g.advance(.38);
 g.input('dash',0,[0,-1]);g.advance(.4);
 const before=a.cd;g.swallow(a,1);g.swallow(a,1);
 assert.equal(a.dashCooldown,1.44);assert(Math.abs(a.cd-.8*before)<1e-8)
});
test('one cosmetic choice per accepted dash, three distinct clips and no repeats',()=>{
 let draws=0;const g=new Duel(1,1,()=>{throw Error('AI RNG')},()=>[0,.12,.3,.9][draws++]);
 g.cpu=false;
 for(const [i,style] of [0,1,2,1].entries()){
  g.input('dash',0,[0,i%2?-1:1]);g.advance(STEP);
  assert.equal(g.p[0].dodgeStyle,style);g.advance(.56);g.input('dash');g.advance(.5);assert.equal(draws,i+1)
 }
});
test('Blender clips have neutral endpoints, distinct airborne poses and finite joints',()=>{
 const raw=fs.readFileSync('mini/Dodge.bin');assert.equal(raw.subarray(0,4).toString(),'DGE2');
 const data=Float32Array.from(new Int16Array(raw.buffer,raw.byteOffset+4,(raw.length-4)/2),n=>n/8192);
 assert.equal(data.length,3*3*29*8*12);assert(data.every(Number.isFinite));
 for(let i=0;i<9;i++){
  const offset=i*29*96;
  for(let k=0;k<96;k++)assert(Math.abs(data[offset+k]-data[offset+28*96+k])<.0001);
  const up=data[offset+14*96+4];
  if(i%3===1)assert(up<-.65);else assert(up>0);
 }
});
test('walking into a planted rival cannot tow them; strafing and striking still work',()=>{
 const {Arena}=require('../mini/duel');
 for(const seat of [0,1])for(let n=0;n<16;n++){
  const g=new Arena([0,1],34),a=g.p[seat],b=g.p[1-seat];
  const x=Math.cos(n*Math.PI/8),z=Math.sin(n*Math.PI/8);
  a.x=-x*2.22;a.z=-z*2.22;b.x=b.z=0;
  const controls=[[0,0,false],[0,0,false]];
  controls[seat]=[x,z,false];
  for(let i=0;i<60;i++)g.frame(controls);
  assert(Math.hypot(b.x,b.z)<1e-8&&Math.abs(Math.hypot(a.x,a.z)-1.68)<1e-8);
  assert(a.speed<.001&&!b.vx&&!b.vz);
  controls[seat]=[-x*.8-z*.6,-z*.8+x*.6,false];
  g.frame(controls);
  assert(Math.hypot(a.x,a.z)>1.72,'first tick of diagonal retreat')
 }
 const side=field(1.68);
 side.advance(.25,[.35,.94]);
 assert(side.p[0].z>.8&&Math.abs(side.p[1].x-.84)<1e-8);
 const held=field(1.68);
 held.input('heavy',1);held.advance(.10,[1,0]);
 assert.equal(held.p[1].x,.84,'no pushing during a stationary wind-up');
 const hit=field(1.68);
 press(hit,'jab',.25);
 assert(hit.p[1].hp<MAX_HP&&hit.p[1].x>.9)
});
test('a short retreat opens space against the CPU, even before the first valid stride',()=>{
 const g=field(1.95),[a,b]=g.p;
 g.cpu=true;g.rand=()=>.8;b.ai=4;b.pace=.72;
 a.speed=Number.EPSILON;
 g.advance(.8,[-.94,.34]);
 assert(a.x< -3.7&&a.z>1&&Math.hypot(b.x-a.x,b.z-a.z)>3.2);
 const x=a.x,z=a.z;
 g.advance(.18);
 assert.equal(a.x,x);assert.equal(a.z,z)
});
test('walking inward at the rim does not push an idle blocker; a diagonal can go around',()=>{
 for(let i=0;i<16;i++){
  const g=field(),[a,b]=g.p,x=Math.cos(i*Math.PI/8),z=Math.sin(i*Math.PI/8);
  a.x=x*(R-.14);a.z=z*(R-.14);b.x=x*(R-1.82);b.z=z*(R-1.82);
  const bx=b.x,bz=b.z;
  g.advance(.5,[-x,-z]);g.advance(.48,[-.52*x-.85*z,-.52*z+.85*x]);
  assert(Math.hypot(b.x-bx,b.z-bz)<1e-7);
  assert(Math.abs(a.z*x-a.x*z)>1.3&&Math.hypot(a.x,a.z)<R-.38)
 }
});
test('walk out of a pin or roll along the lip, at either seat and any angle',()=>{
 const {Arena}=require('../mini/duel');
 for(const seat of [0,1])for(let n=0;n<16;n++)for(const roll of [false,true]){
  const g=new Arena([0,1],34),f=g.p[seat],other=g.p[1-seat];
  const x=Math.cos(n*Math.PI/8),z=Math.sin(n*Math.PI/8);
  f.x=x*(R-.03);f.z=z*(R-.03);other.x=x*(R-1.71);other.z=z*(R-1.71);
  const controls=[[x,z,false],[x,z,false]];
  controls[seat]=roll?[x*.035,z*.035,false,'dash']:[-x,-z,false];
  for(let frame=0;frame<24;frame++){
   g.frame(controls);controls[seat].length=3;
   assert.equal(g.winner,null);assert(f.lifeline&&other.lifeline);
   assert(Math.hypot(f.x-other.x,f.z-other.z)>=(roll?1.08:1.68)-1e-8)
  }
  if(roll){
   assert(Math.abs(x*f.z-z*f.x)>1.6);
   assert(!f.dash&&!f.vx&&!f.vz)
  }else{
   assert(Math.hypot(f.x,f.z)<R-.6);
   assert(f.speed>.1&&f.walk>0)
  }
 }
});
test('walk back from the outer lip without a dash, but never walk out',()=>{
 for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.25])for(const guard of [false,true]){
  const g=field(),a=g.p[0],x=Math.cos(angle),z=Math.sin(angle);
  a.x=x*(R-.04);a.z=z*(R-.04);
  g.p[1].x=g.p[1].z=0;
  g.advance(.1,[x,z,guard]);
  assert(Math.abs(Math.hypot(a.x,a.z)-(R-.04))<1e-8);
   assert(a.speed<.001&&a.walk<1e-8);
  g.advance(.15,[-x,-z,guard]);
  assert(Math.hypot(a.x,a.z)<R-.14);
  assert.equal(g.winner,null)
 }
});
test('tiny residual knockback at the rim cannot drift into a ghost loss',()=>{
 const g=field();const a=g.p[0];a.lifeline=false;a.x=-R+.0002;a.vx=-.009;g.advance(.7);
 assert.equal(a.vx,0);assert.equal(g.winner,null)
});
test('five jabs or three heavy blows break a held shield on either fighter',()=>{
 for(const defender of [0,1])for(const [move,states] of [['jab',[80,60,40,20,0]],['heavy',[64,28,0]]]){
  const g=field();const f=g.p[defender],a=g.p[1-defender];
  const axes=[0,0,defender===0];if(defender)f.braced=12;
  g.advance(.3,axes);
  for(const expected of states){
   // Re-enter striking distance after each blocked blow.
   f.x=defender?.94:-.94;a.x=-f.x;f.vx=a.vx=0;
   g.input(move,a.i);
   const start=g.events.length;
   for(let n=0;n<100;n++){g.advance(STEP,axes);if(g.events.slice(start).some(e=>e.type==='block'||e.type==='impact'))break}
   assert.equal(f.shield,expected);
   assert(g.events.slice(start).some(e=>e.type==='fracture'&&e.stage===shieldStage(expected)&&Number.isFinite(e.y)));
   if(expected)g.advance(.67,axes)
  }
  assert.equal(f.guardLock,GUARD_LOCK);assert(f.hit>=.45&&!f.guard);
  assert.equal(g.events.filter(e=>e.broken).length,1);
  assert.equal(g.events.filter(e=>e.type==='block').length,states.length-1);
  f.braced=defender?5:0;g.advance(.94,axes);assert(!f.guard&&f.guardLock>0);
  g.advance(.93,axes);assert(f.guard>.14&&!f.guardLock&&f.shield===60);
  f.braced=0;g.advance(.5);assert.equal(f.shield,60);g.advance(1.4);assert.equal(f.shield,100)
 }
});
test('perfect block has no durability cost, guard punch empties the shield',()=>{
 const g=field(),f=g.p[0];f.shield=20;
 press(g,'jab',.2,1,[0,0,true]);assert(f.perfect>0&&f.shield===20);
 assert(!g.events.some(e=>e.type==='fracture'));
 const h=field();h.p[1].braced=2;h.advance(.3,[0,0,true]);press(h,'jab',.3,0,[0,0,true]);
 assert(h.p[1].guardLock&&h.p[1].shield===0);
 const dummy=new Duel(0,-1);dummy.setPractice(1);dummy.p[1].shield=0;dummy.p[1].guardLock=.32;
 dummy.setPractice(2);assert.equal(dummy.p[1].shield,100);assert.equal(dummy.p[1].guardLock,0)
});
test('Blender shield pose, detachable corners and launch clips are complete',()=>{
 const guard=fs.readFileSync('mini/Guard.bin'),ko=fs.readFileSync('mini/Knockout.bin');
 assert.equal(guard.subarray(0,4).toString(),'GRD1');assert.equal(ko.subarray(0,4).toString(),'KOT1');
 assert.equal(ko.length,4+4*29*96*4);
 for(const data of [ko,guard.subarray(0,3076)])for(let i=4;i<data.length;i+=4)assert(Number.isFinite(data.readFloatLE(i)));
 let at=3080;const parts=guard.readUInt32LE(3076),detach=[];
 for(let i=0;i<parts;i++){
  const stage=guard[at],end=guard[at+1],n=guard.readUInt16LE(at+2);
  assert(stage<end&&end<=5&&n>0&&n%3===0);
  if(!stage)detach.push(end);
  at+=156+n*12
 }
 assert.equal(at,guard.length);assert.equal(detach.filter(d=>d===2).length,2);assert.equal(detach.filter(d=>d===4).length,2)
});
test('all ten moves miss on every dash tick, including start and final tick',()=>{
 // Pin the defender against the edge so distance and angle cannot explain a miss.
 let scenarios=0;
 const ticks=Math.ceil(DASH/STEP);
 for(const i of [0,1])for(const style of [0,1,2])for(const [id,m] of Object.entries(moves)){
  for(let tick=0;tick<=ticks;tick++){
   const g=field(),f=g.p[i],enemy=g.p[1-i],dir=i?-1:1;
   g.cosmetic=()=>(style+.5)/3;g.focusEnabled=false;
   f.x=dir*(R-.055);enemy.x=f.x-dir*1.87;
   g.input('dash',i,[dir,0]);g.advance(tick*STEP);
   enemy.atk={id,m,age:m[0]-.002,dir:dir*Math.PI/2,fired:false,connected:false};
   g.advance(STEP);
   assert.equal(f.dodgeStyle,style);
   if(tick<ticks){
    assert(f.dash>0&&f.iframes===f.dash);
    assert.equal(f.hp,MAX_HP);assert.equal(f.shield,100);
    assert(!f.hit&&!f.vx&&!f.vz&&!enemy.atk.connected&&!enemy.combo&&!g.lastContact[i]);
    assert(!g.events.some(e=>['block','impact','fracture','end'].includes(e.type)));
    assert.equal(g.events.filter(e=>e.type==='perfect'&&e.dodge).length,1)
   }else{
    assert(!f.dash&&!f.iframes&&f.hp<MAX_HP&&f.hit);
    assert.equal(g.lastContact[i].move,id)
   }
   scenarios++
  }
 }
 console.log(scenarios,'attack timings checked')
});
test('pause for hit stop, slow time and counter cancel share the dash clock',()=>{
 const g=field();g.input('dash',0,[0,1]);g.advance(STEP);g.freeze=.1;
 g.advance(.075);assert.equal(g.p[0].dash,DASH);g.slow=.4;
 g.advance(.3);const f=g.p[0];assert(f.dash>0&&f.iframes===f.dash);
 f.perfect=.3;g.input('heavy');g.advance(STEP);
 assert.equal(f.dash,0);assert.equal(f.iframes,0);assert.equal(f.atk.id,'counter')
});
const {dishes,flavour,BITE,BUFF}=require('../mini/duel');
function kitchen(dist=1.9){
 const g=field(dist);g.nextBoil=Infinity;g.focusEnabled=false;return g
}
function readyDish(g,k,f){
 const d=g.popFood(k,f.x,f.z,.1);d.age=d.air+.32;g.advance(STEP);
 assert.equal(f.eat.k,k);assert.equal(g.food.length,0)
}
test('Blender models for seven ingredients, buffs and bite share the actual display cameras',()=>{
 let b=fs.readFileSync('mini/Feast.bin'),off=4;
 assert.equal(b.subarray(0,4).toString(),'POT2');
 for(let j=0;j<32;j++){
  let n=b.readUInt16LE(off),m=b.readUInt16LE(off+2);assert(n>0&&m>0&&m%3===0);
  if(j<7)assert(n>320);
  off+=4+n*16;
  for(let i=0;i<m;i++,off+=2)assert(b.readUInt16LE(off)<n)
 }
 assert.equal(off,b.length);
 b=fs.readFileSync('mini/Views.bin');assert.equal(b.toString('ascii',0,4),'CAM1');
 const cameras=new Set();
 for(let p=4;p<b.length;){
  const n=b[p++],id=b.toString('ascii',p,p+n);p+=n;
  assert(!cameras.has(id));cameras.add(id);
  const m=Array.from({length:12},(_,j)=>b.readFloatLE(p+4*j));p+=48;
  assert(m.every(Number.isFinite));
  for(const i of [0,4,8])assert(Math.hypot(...m.slice(i,i+3))>1);
 }
 for(let i=0;i<7;i++)assert(cameras.has('Food'+i));
 for(const name of ['Morel','Bolete'])for(const joint of ['Cap','Torso','GloveL','GloveR','LidL','LidR'])
  assert(cameras.has(name+'_'+joint));
 for(const name of ['Hotpot','Morel','Bolete']){
  const raw=fs.readFileSync('mini/'+name+'.glb'),j=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)));
  for(const m of j.meshes){
   const a=j.accessors[m.primitives[0].attributes.NORMAL];
   assert(a.type==="VEC3"&&a.componentType===5126&&j.bufferViews[a.bufferView].byteLength===12*a.count)
  }
 }
});
test('3 second first roll, 70 percent gate, 4-7 second reroll and 5 percent rare dish',()=>{
 const counts=Array(7).fill(0);
 for(let i=0;i<6000;i++)counts[flavour((i+.5)/6000)]++;
 assert.deepEqual(counts,[950,950,950,950,950,950,300]);
 const g=field(),rolls=[.33,.7,.7,.699,.5,.3,.049,.5];g.foodRandom=()=>rolls.shift();
 g.advance(3-STEP);assert.equal(rolls.length,8);g.advance(STEP);
 assert.equal(g.food.length,0);assert(Math.abs(g.nextBoil-7.99)<.0001);
 g.advance(5);assert.equal(g.food[0].k,6);assert(Math.abs(g.nextBoil-14.0917)<.001)
});
test('two dish cap counts swallowed-in-progress items, two hops, nearest fighter and despawn',()=>{
 const g=kitchen(1.71),[a,b]=g.p;
 const first=g.popFood(3,.02,0,1),spare=g.popFood(4,0,3,2);
 assert(!g.popFood(0,2,0,3));g.advance(1.03);
 assert(!a.eat&&!b.eat);g.advance(.02);assert(!a.eat&&b.eat.k===3);
 assert.equal(g.food[0],spare);assert.equal(g.slots(),2);assert(!g.popFood(0,1,1,2));
 g.advance(5.66);assert.equal(g.slots(),1);g.advance(.03);assert.equal(g.slots(),0)
});
test('all dishes, both fighters, last bite tick, buffs expire, no extra stacks, heal and chi caps',()=>{
 for(const who of [0,1])for(let k=0;k<dishes.length;k++){
  const g=kitchen(),a=g.p[who];a.hp=a.trail=88;a.chi=65;
  readyDish(g,k,a);g.advance(BITE-STEP);assert(a.eat&&!a.flavour);
  g.advance(STEP);assert(!a.eat&&a.flavour.k===k);
  assert.equal(a.hp,k===3?108:k===6?103:88);assert.equal(a.chi,k===4?95:65);
  assert.equal(a.buff[k],k===3||k===4?0:BUFF);g.advance(.7);
  g.swallow(a,k);assert.equal(a.hp,k===3?128:k===6?118:88);
  assert.equal(a.chi,k===4?100:65);assert.equal(a.buff[k],k===3||k===4?0:BUFF);
  g.advance(BUFF);assert(!a.buff.some(Boolean))
 }
});
test('punch or roll forfeits any of the seven dishes on any bite tick without a buff or drop',()=>{
 for(let k=0;k<7;k++)for(let tick=0;tick<42;tick++)for(const id of ['jab','heavy','dash']){
  const g=kitchen(4),f=g.p[0];f.hp=75;f.chi=18;
  readyDish(g,k,f);g.advance(tick*STEP);
  assert.ok(f.eat);
  g.input(id,0,[0,1]);g.advance(STEP);
  assert.equal(f.eat,null);assert.equal(g.slots(),0);
  if(id==='dash')assert.ok(f.dash&&f.dz===1);
  else assert.equal(f.atk.id,id);
  g.advance(.4);
  assert.equal(f.hp,75);assert.equal(f.chi,18);
  assert.ok(!f.flavour&&!f.buff.some(Boolean));
  assert.ok(!g.events.some(e=>e.type==='swallow'||e.type==='spit'))
 }
});
test('no food is lost on guard, insufficient energy or a roll rejected by cooldown',()=>{
 for(const id of ['guard','super','dash']){
  const g=kitchen(4),f=g.p[0];f.hp=75;f.chi=0;
  readyDish(g,3,f);f.cd=.6;
  if(id!=='guard')g.input(id);
  g.advance(BITE,[0,0,id==='guard']);
  assert.equal(f.hp,95);
  assert.equal(g.events.filter(e=>e.type==='swallow').length,1)
 }
});
test('hits interrupt through tick 42, no premature buff, dropped food can change owner',()=>{
 for(const who of [0,1])for(const k of [0,1,2,3,4,5,6])for(const n of [0,19,41,42]){
  const g=kitchen(),a=g.p[who],b=g.p[1-who];readyDish(g,k,a);g.advance(n*STEP);
  b.atk={id:'jab',m:moves.jab,age:moves.jab[0]-.001,dir:(who?1:-1)*Math.PI/2,fired:false};
  g.advance(STEP);
  if(n===42){assert(a.flavour&&a.flavour.k===k);assert.equal(g.slots(),0);continue}
  assert(!a.eat&&!a.flavour&&!a.buff.some(Boolean));assert(a.hit);
  assert(g.food.length===1&&g.food[0].toss&&g.food[0].k===k);
  b.x=g.food[0].x;b.z=g.food[0].z;a.z=-Math.sign(b.z||1)*2;
  g.advance(1.33);assert.equal(b.flavour.k,k);assert.equal(g.slots(),0)
 }
});
test('buff multipliers affect normal, special, knockback, walking, guard and dash cooldown',()=>{
 function hit(own,other=[],id='heavy',guard=false){
  const g=kitchen(),[a,b]=g.p;
  for(const k of own)g.swallow(a,k);for(const k of other)g.swallow(b,k);
  if(guard)b.braced=.7;
  a.chi=100;g.input(id);g.advance(id==='super'?.48:.44);
  return [MAX_HP-b.hp,b.vx,b.shield]
 }
 assert.equal(hit([0])[0],21);assert.equal(hit([0],[],'super')[0],24);
 assert.equal(hit([6])[0],20);assert.equal(hit([0,6])[0],25);assert.equal(hit([],[5])[0],13);
 assert(Math.abs(hit([2])[1]/hit([])[1]-1.35)<.0001);
 assert.deepEqual(hit([],[5],'heavy',true).filter((_,i)=>i!==1),[3,82]);
 for(const k of [1,6]){
  const g=kitchen(),a=g.p[0];g.swallow(a,k);g.advance(.1,[0,1]);
  assert(Math.abs(a.z-3.72*(k===1?1.25:1.15)*.1)<.00001);
  g.input('dash');g.advance(STEP);assert.equal(a.cd,k===1?.68:.85);assert.equal(a.dash,DASH)
 }
});
test('POT2 contains authored masks and a centered particle plane',()=>{
 const b=fs.readFileSync('mini/Feast.bin');
 for(let i=0,off=4;i<32;i++){
  const n=b.readUInt16LE(off),m=b.readUInt16LE(off+2);
  const channel=k=>Array.from({length:n},(_,j)=>b[off+4+16*j+k]);
  if([7,8,9,20,21,23].includes(i)){
   assert(new Set(channel(13)).size>=16);
   assert(new Set(channel(14)).size>=5);
   assert(Math.max(...channel(15))>0)
  }
  if(i===30){
   assert.equal(n,4);assert.equal(m,6);
   const corners=new Set();
   for(let j=0;j<n;j++){
    const start=off+4+j*16;
    const x=b.readInt16LE(start),y=b.readInt16LE(start+2);
    assert.equal(Math.abs(x),16384);assert.equal(Math.abs(y),16384);
    corners.add(x+','+y)
   }
   assert.equal(corners.size,4)
  }
  off+=4+n*16+m*2
 }
});
test('independent effect clocks survive refresh, freeze and reset without reapplying instant effects',()=>{
 const g=kitchen(),[a,b]=g.p;a.hp=49;a.chi=0;
 g.swallow(a,3);const first=a.buffAt[3];
 g.advance(.27);g.swallow(a,4);
 assert(a.buffAt[4]>first&&a.buffAt[3]===first);
 assert(!a.buff[3]&&!a.buff[4]);assert.equal(a.hp,69);assert.equal(a.chi,30);
 const t=g.time;g.freeze=.15;g.advance(.10);assert.equal(g.time,t);
 g.advance(.21);g.swallow(a,3);assert(a.buffAt[3]>a.buffAt[4]);
 assert.equal(a.hp,89);assert.equal(a.chi,30);
 assert(b.buffAt.every(x=>x<0));g.finish(0,'时间到');
 assert(a.buffAt.every(x=>x<0))
});
test('CPU can chase, eat and use food, frozen and slow clocks agree and KO clears food',()=>{
 const g=kitchen(5),[a,b]=g.p;g.cpu=true;
 g.popFood(0,2.5,1.66,1.1);g.advance(1.55);assert(b.buff[0]>0);
 const left=b.buff[0];g.freeze=.15;g.advance(.15);assert.equal(b.buff[0],left);
 g.slow=.11;g.advance(.1);assert(Math.abs(left-b.buff[0]-.04)<.005);
 g.popFood(2,1,1,1);g.finish(0,'时间到');assert.equal(g.slots(),0);assert(!b.buff.some(Boolean))
});
function facingPair(g){
 for(const f of g.p){
  const e=g.p[1-f.i],theta=Math.atan2(e.x-f.x,e.z-f.z);
  assert(Math.cos(f.dir-theta)>1-1e-9,'stance '+f.i+' '+f.dir+' vs '+theta)
 }
}
test('camera-relative movement, circling and side changes keep both fighters facing each other',()=>{
 for(const skin of [0,1])for(let i=0;i<64;i++){
  const g=new Duel(skin,1);g.cpu=false;facingPair(g);
  const [a,b]=g.p;a.x=a.z=0;b.x=-3;b.z=0;
  const d=i*Math.PI/32,u=Math.sin(d),v=Math.cos(d);
  g.advance(.073,[u,v]);assert(Math.abs(a.x*v-a.z*u)<1e-7);facingPair(g);
  b.x=3;g.advance(STEP);facingPair(g);
  g.advance(.6);facingPair(g);
  g.input('heavy',0,[-1,0]);g.advance(.12,[-u,-v]);
  assert.equal(a.atk.dir,a.dir);assert(Math.sin(a.atk.dir)>.98)
 }
});
test('all 10 actions target the opponent at 16 bearings with 4 different movement inputs',()=>{
 let n=0;
 for(const id of Object.keys(moves))for(let i=0;i<16;i++)for(const offset of [0,Math.PI/2,-Math.PI/2,Math.PI]){
  const g=new Duel(id==='gale'?2:id==='cyclone'?1:0,1);g.cpu=false;
  const [a,b]=g.p,dir=i*Math.PI/8;
  a.x=a.z=0;b.x=1.86*Math.sin(dir);b.z=1.86*Math.cos(dir);
  a.chi=100;
  if(id==='counter')a.perfect=.71;
  if(id==='hook')a.chain=1;
  if(id==='upper'||id==='fin')a.chain=2;
  if(a.chain)a.chainTime=.55;
  if(id==='crush')g.advance(.21,[0,0,true]);
  const cmd=['flare','cyclone','gale'].includes(id)?'super':['fin','heavy','counter'].includes(id)?'heavy':'jab';
  g.input(cmd,0,[Math.sin(dir+offset),Math.cos(dir+offset)],id==='crush');
  g.advance(STEP);assert.equal(a.atk.id,id);assert(Math.cos(a.atk.dir-dir)>.99999);
  g.advance(a.atk.m[0]+(cmd==='super'?.13:.02));
  assert.equal(b.hp<MAX_HP,true,id+' bearing '+i+' offset '+offset);n++
 }
 assert.equal(n,640);
});
test('counter auto-faces after perfect dodge, without steering',()=>{
 const g=field();g.input('jab',1);g.input('dash',0,[0,1]);g.advance(.126);
 assert(g.p[0].perfect>0);g.input('heavy',0,[0,0]);g.advance(.42);
 assert.equal(g.p[1].hp,MAX_HP-16);assert.equal(g.p[1].impact.id,'counter')
});
test('queued follow-up targets opponent anew, an active heavy can still be sidestepped',()=>{
 const g=field(),[a,b]=g.p;
 g.input('jab',0,[1,0]);g.input('jab',0,[-1,0]);
 g.advance(.16);assert(a.atk.connected);assert.equal(b.hp,MAX_HP-7);
 b.x=a.x;b.z=a.z+1.84;b.vx=b.vz=0;
 g.advance(.32,[-1,0]);
 assert.equal(a.atk.id,'hook');assert(a.atk.connected);
 assert.equal(b.hp,MAX_HP-15);assert(Math.cos(a.atk.dir)>.9999);
 const h=field();h.input('heavy',0,[-1,0]);h.advance(.09);
 h.p[1].x=-2.95;h.advance(.3,[-1,0]);
 assert.equal(h.p[1].hp,MAX_HP);assert(Math.sin(h.p[0].atk.dir)>.9999);
 h.advance(.48);facingPair(h)
});
test('guard follows the opponent while backing up and when sides switch',()=>{
 const g=field(1.75);g.advance(.18,[-1,0,true]);facingPair(g);
 g.input('jab',1,[1,0]);g.advance(.15,[0,0,true]);
 assert(g.lastContact[0].blocked);assert.equal(g.p[0].hp,MAX_HP);assert.equal(g.p[0].shield,80);
 const h=field();h.advance(.18,[0,0,true]);
 h.p[1].x=h.p[0].x-1.9;h.input('jab',1,[-1,0]);h.advance(.15,[0,0,true]);
 facingPair(h);assert(h.lastContact[0].blocked);assert.equal(h.p[0].hp,MAX_HP);assert.equal(h.p[0].shield,80)
});
test('neutral dodge backs away from the target while directional dodge preserves movement',()=>{
 for(const axis of [[0,0],[0,1],[0,-1],[-1,0]]){
  const g=field(),a=g.p[0],x=a.x;
  g.input('dash',0,axis);g.advance(.11,[1,0]);facingPair(g);
  assert(Math.abs(a.dx-(axis[0]||axis[1]?axis[0]:-1))<1e-6);
  assert(Math.abs(a.dz-axis[1])<1e-6);
  g.advance(.22);facingPair(g);
  assert(Math.abs(Math.hypot(a.x-x,a.z)-1.86)<1e-8)
 }
});
test('training reset and steam rescue refresh stance before the next frame',()=>{
 const g=new Duel(1,-1);g.setPractice(1);facingPair(g);
 g.setPractice(0);g.p[1].hp=0;g.advance(STEP);facingPair(g);
 const h=field();h.p[0].z=R+.2;h.advance(STEP);
 assert(!h.p[0].lifeline);facingPair(h)
});
test('Blender ring exports twenty bevelled tiles, a ground mesh and sparks',()=>{
 const d=fs.readFileSync('mini/ChargeRing.bin');
 assert.equal(d.toString('ascii',0,4),'CHI3');
 let p=4+7*16;
 const sectors=new Map();
 for(let i=0;i<3;i++){
  const n=d.readUInt16LE(p),m=d.readUInt16LE(p+2);p+=4;
  assert(n>0&&m>0&&m%3===0);
  for(let k=0;k<n;k++,p+=16){
   if(i)continue;
   const x=d.readInt16LE(p)/16384,y=d.readInt16LE(p+2)/16384,z=d.readInt16LE(p+4)/16384;
   const sweep=d.readInt16LE(p+10)/512,sector=d.readInt16LE(p+12);
   assert(y>0&&y<.08&&Math.hypot(x,z)>.789&&Math.hypot(x,z)<1.04);
   assert(Math.abs(sweep-sector)<.47);
   const angle=sweep*Math.PI/10;
   assert(Math.abs(x*Math.cos(angle)-z*Math.sin(angle))<.0005);
   assert(x*Math.sin(angle)+z*Math.cos(angle)>0);
   if(!sectors.has(sector))sectors.set(sector,[]);
   sectors.get(sector).push(sweep)
  }
  for(let k=0;k<m;k++,p+=2)assert(d.readUInt16LE(p)<n)
 }
 assert.equal(p,d.length);assert.equal(sectors.size,20);
 for(let x=-9;x<=10;x++){
  const tile=sectors.get(x);assert(tile.includes(x)&&tile.length>24);
  assert(Math.min(...tile)<x-.4&&Math.max(...tile)>x+.4)
 }
 const fold=u=>10-Math.abs(10-Math.abs(u));
 for(let i=0;i<=10;i++){
  const opposite=i===10?i:-i;
  assert.deepEqual(sectors.get(i).map(fold).sort(),sectors.get(opposite).map(fold).sort())
 }
});
test('Blender gradient runs from warm white down to amber with no luminance reversal',()=>{
 const d=fs.readFileSync('mini/ChargeRing.bin');
 const stops=Array.from({length:7},(_,i)=>Array.from({length:4},(_,j)=>d.readFloatLE(4+i*16+j*4)));
 assert.equal(stops[0][0],0);assert.equal(stops[6][0],1);
 for(let i=1;i<7;i++)assert(stops[i][0]>stops[i-1][0]);
 const srgb=x=>255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055);
 const luminance=i=>{
  let j=1,t=i/255;
  while(stops[j][0]<t)j++;
  const a=stops[j-1],b=stops[j],u=(t-a[0])/(b[0]-a[0]),s=u*u*(3-2*u);
  const ch=k=>srgb(a[k]*(1-s)+b[k]*s);
  return .2126*ch(1)+.7152*ch(2)+.0722*ch(3)
 };
 assert(luminance(0)>246&&luminance(255)<120);
 for(let i=1;i<256;i++){
  assert(luminance(i)<=luminance(i-1)+.08,'ramp '+i)
 }
});
test('fractional charge is earned, a side switch preserves it, only full chi can cast',()=>{
 const g=field(),[a,b]=g.p;
 g.input('jab',0,[1,0]);g.advance(.54);
 assert.equal(a.chi,16);assert(Math.abs(b.chi-10.15)<.0001);
 b.x=a.x-2;b.z=a.z;g.advance(STEP);assert.equal(a.chi,16);assert(a.dir<0);
 a.chi=99.95;g.input('super',0,[-1,0]);g.advance(.1);
 assert.equal(a.chi,99.95);assert(!a.atk);
 g.swallow(a,4);assert.equal(a.chi,100);
 g.input('super',0,[-1,0]);g.advance(.04);
 assert.equal(a.chi,0);assert(g.events.some(e=>e.type==='super'));assert(a.atk.dir<0)
});
test('Blender soup mesh slots and rolling-boil placement remain inside the copper pot',()=>{
 const data=fs.readFileSync('mini/Boiling.bin'),n=data.readUInt16LE(6),jets=data.readUInt16LE(8);
 assert.equal(data.toString('ascii',0,4),'BOI1');assert.equal(data.readUInt16LE(4),11);
 assert(data.readInt16LE(10)<0&&n>200&&jets>7);
 let p=12;const sizes=[],freq=Array(11).fill(0),phases=new Set();
 for(let i=0;i<11;i++){
  const v=data.readUInt16LE(p),m=data.readUInt16LE(p+2);p+=4;
  assert(v>2&&m%3===0&&m>=3);sizes.push(v);
  if(i===0)for(let j=0;j<v;j++){
   const radius=Math.hypot(data.readInt16LE(p+j*10),data.readInt16LE(p+j*10+4))/4096;
   assert(radius>4.20&&radius<5.22)
  }
  p+=v*10;
  for(let j=0;j<m;j++,p+=2)assert(data.readUInt16LE(p)<v)
 }
 for(let i=0;i<n;i++,p+=28){
  const k=data[p];freq[k]++;
  if(!k)continue;
  const [x,z,size,phase,cycles,height]=Array.from({length:6},(_,j)=>data.readFloatLE(p+4+j*4));
  assert(Math.hypot(x,z)>4.18&&Math.hypot(x,z)<5.22);
  assert(size>0&&phase>=0&&phase<1&&Number.isInteger(cycles)&&height>0);
  if(k===1)phases.add(Math.floor(phase*8))
 }
 assert.equal(freq[0],1);assert(freq[1]>36&&freq[2]>90&&freq[3]>300&&freq[5]>=6);
 assert.equal(phases.size,8);
 assert(sizes.reduce((sum,s,i)=>sum+s*freq[i],0)<65535);
 assert.equal(p+16*jets,data.length)
});
test('Jade has original geometry, rig and wind blades',()=>{
 const glb=name=>{
  const b=fs.readFileSync('mini/'+name+'.glb');
  return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
 };
 const g=glb('Jade');
 assert(g.nodes.every(n=>n.name.startsWith('Jade')));
 for(const name of ['Bolete','Morel']){
  const triangles=d=>d.meshes.map(m=>d.accessors[m.primitives[0].indices].count);
  assert.notDeepEqual(triangles(g),triangles(glb(name)))
 }
 const b=fs.readFileSync('mini/Gale.bin'),n=b.readUInt32LE(4),idx=b.readUInt32LE(8);
 assert.equal(b.toString('ascii',0,4),'GLF1');
 assert(n>100&&idx%3===0&&b.length===12+20*n+2*idx);
 for(let j=12+n*20;j<b.length;j+=2)assert(b.readUInt16LE(j)<n)
});
test('gale consumes one full charge and lands only once between the other two specials',()=>{
 const g=new Duel(2,1);g.cpu=false;
 const [a,b]=g.p;
 a.x=-1;b.x=1;a.z=b.z=0;a.chi=100;
 g.input('super',0,[1,0]);
 let hits=0;
 for(let i=0;i<150;i++){
  g.advance(STEP);
  if(i===0)assert.equal(a.atk.id,'gale');
  hits+=g.events.filter(e=>e.type==='impact'&&e.id==='gale'&&e.superHit).length;
  g.events.length=0
 }
 assert.equal(hits,1);assert.equal(a.chi,0);assert.equal(b.hp,MAX_HP-22);
 for(const k of [0,2,3,4])assert(moves.cyclone[k]<moves.gale[k]&&moves.gale[k]<moves.flare[k])
});
test('seven daily receipts, midnight rollover, mailbox and shared gift survive a reload',()=>{
 let raw='',blocked=false;
 const load=()=>require('../mini/front')({pref:{skin:0},hero:['a','b','c'],readLooks:()=>'',readWallet:()=>raw,
  writeWallet:s=>{if(blocked)throw Error('quota');raw=s}});
 let ui=load();
 const act=(...ids)=>ids.forEach(id=>ui.handle(id));
 act('daily','claim/0','claim/6');assert.equal(ui.coins(),500);
 for(let i=0;i<10;i++)ui.progress('impact',i%3+1);
 ui.progress('super');ui.progress('match',false);
 act('claim/6');assert.equal(ui.wallet().journal.mask,0);
 for(let i=0;i<3;i++)ui.progress('match',true);
 for(let i=0;i<7;i++)act('claim/'+i,'claim/'+i);
 assert.equal(ui.wallet().journal.mask,127);
 assert.equal(ui.coins(),810);
 const yesterday=ui.wallet();yesterday.journal.day--;raw=JSON.stringify(yesterday);ui=load();
 assert.equal(ui.coins(),810);assert.equal(ui.wallet().journal.mask,0);
 act('mail','clean/all');assert.equal(ui.wallet().journal.mail&4,0);
 blocked=true;act('gift');assert.equal(ui.coins(),810);
 blocked=false;act('gift','gift','clean/one','news');
 ui=load();act('mail','gift','clean/all');
 assert.equal(ui.coins(),1810);assert.equal(ui.wallet().journal.mail,31);assert.equal(ui.wallet().journal.news,1);
 act('dress','tab/1','item/1','equip');
 for(const id of [0,1,2])assert.equal(ui.loadout(id),1);
 assert.equal(ui.coins(),1810)
});
test('friend board ignores stale responses and switches score and win order',()=>{
 const pending=[],labels=[];
 const ctx={clearRect:()=>{labels.length=0},fillText:s=>labels.push(s),fillRect:()=>{}};
 let show;
 const wx={getSharedCanvas:()=>({getContext:()=>ctx}),onMessage:f=>show=f,getFriendCloudStorage:r=>pending.push(r)};
 require('node:vm').runInNewContext(fs.readFileSync('mini/openDataContext/index.js','utf8'),{wx,setTimeout,clearTimeout});
 const row=(name,points,wins)=>({nickname:name,KVDataList:[{key:'arenaV1',value:JSON.stringify({name,points,wins,tier:'青铜',losses:1})}]});
 const data=[row('A',20,4),row('B',30,3),{KVDataList:[]}];
 show({type:'board',tab:1});show({type:'board',tab:0});pending[1].success({data});pending[0].fail();
 assert(labels.indexOf('B')>=0&&labels.indexOf('B')<labels.indexOf('A'));
 assert(labels.includes('30 分')&&labels.includes('青铜')&&!labels.some(s=>/ 胜/.test(s)));
 show({type:'board',tab:1,refresh:false});
 assert.equal(pending.length,2);
 assert(labels.indexOf('A')>=0&&labels.indexOf('A')<labels.indexOf('B'));
 assert(labels.includes('4 胜')&&!labels.includes('青铜')&&!labels.some(s=>/ 分$/.test(s)));
 show({type:'board',tab:1});show({type:'board',tab:0,refresh:false});
 pending[2].success({data});
 assert(labels.includes('30 分')&&labels.indexOf('B')<labels.indexOf('A'));
 const named=(tag,name)=>({nickname:'微信名',KVDataList:[{key:'arenaV1',value:JSON.stringify({tag,name,points:30,wins:3,tier:'青铜',losses:1})}]});
 show({type:'board',tab:0,me:named('aaa','小蓝莓').KVDataList[0].value});
 pending[3].success({data:[named('aaa','改名前'),named('bbb','小蓝莓'),named('ccc','星星')]});
 assert.equal(labels.filter(v=>v==='小蓝莓').length,2);
 assert(labels.includes('星星')&&labels.includes('我 · 小蓝莓')&&!labels.includes('微信名')&&!labels.includes('改名前'))
});
test('seven check-ins, repeated purchases, old inventory and player titles',()=>{
 const {career}=require('../mini/duel'),rewards=require('../mini/rewards');
 const clock=Date.now;
 let day=rewards.day(),raw='',block=true;
 const load=()=>require('../mini/front')({pref:{skin:0},hero:['a','b','c'],readWallet:()=>raw,readLooks:()=>'',
  writeWallet:s=>{if(block)throw Error('quota');raw=s}});
 try{
  Date.now=()=>day*86400000;
  let ui=load();
  const act=(...ids)=>ids.forEach(id=>ui.handle(id));
  act('sign','checkin');assert.equal(ui.coins(),500);block=false;
  for(let i=0;i<7;i++){
   ui=load();act('sign','checkin','checkin');assert.equal(ui.wallet().career.sign,i+1);
   day+=i===3?3:1
  }
  act('checkin');assert.equal(ui.coins(),2500);assert.deepEqual(ui.wallet().items,['g3','s05']);
  act('shop','item/2','buy');assert(!ui.wallet().jade);
  act('item/1','buy','buy');assert.equal(ui.coins(),500);
  const stats={falls:0,pots:2,low:true,parries:10};
  for(let i=0;i<14;i++)ui.finish(1,true,stats,true);
  assert.equal(ui.coins(),850);ui=load();
  const c=ui.wallet().career;
  assert.equal(c.xp0,0);assert.equal(c.xp1,420);assert.equal(c.xp2,0);
  assert.equal(career.rank(c),'菌林新秀');assert.equal(career.level(4000),30);
  act('titles','title/1');assert.equal(ui.wallet().career.title,0);
  act('title/3');assert.equal(career.title(load().wallet().career),'弹反大师');
  day++;ui.rollover();assert.equal(ui.coins(),850);
  ui.restoreWallet({morel:true,jade:true,items:['g5','s05']});assert.equal(ui.coins(),500)
 }finally{Date.now=clock}
});
test('shared player level combines all six counters and preserves extra legacy bonuses only once',()=>{
 const {career}=require('../mini/duel'),journal=require('../mini/rewards').normalize();
 const c=career.read({career:{xp0:60,xp1:90,xp2:90,net0:30,net1:50,net2:50}},1);
 assert.equal(career.xp(c),370);
 const win=career.award(c,1,true,'solo');
 assert.equal(win.up,5);assert.equal(win.coins,215);assert.equal(career.title(c),'菌林新秀');
 assert.equal(career.balance({career:c,journal}),715);
 c.xp2=410;assert.equal(career.award(c,0,true,'room').coins,20);
 assert.equal(career.read({career:c},1).legacyBonus,0);
 const old=career.read({career:{xp0:400,net1:400,xp2:330,net2:70}},1);
 assert.equal(career.level(career.xp(old)),13);
 assert.equal(career.balance({career:career.read({career:old},2),journal}),1100)
});
test('profile validates nickname, persists on success only and resets on account switch',()=>{
 let raw='',fail=false;
 const load=()=>require('../mini/front')({pref:{skin:0},hero:['a','b','c'],readWallet:()=>raw,readLooks:()=>'',ranks:{me:{name:'拳手123ABC'}},
  writeWallet:s=>{if(fail)throw Error('quota');raw=s}});
 const ui=load();
 for(const name of ['','    ','昵称!','123456789','😀',null])assert(ui.rename(name));
 assert.equal(ui.nickname(),'拳手123ABC');assert.equal(ui.rename('  青头菌A12  '),'');
 assert.equal(load().nickname(),'青头菌A12');fail=true;
 assert(ui.rename('蓝莓'));assert.equal(ui.nickname(),'青头菌A12');
 ui.restoreWallet(null);assert.equal(ui.nickname(),'拳手123ABC')
});
test('first win and online earnings cap roll over, rank and room XP remain independent',()=>{
 const {career}=require('../mini/duel');
 let c=career.read(null,12);
 assert.equal(career.award(c,2,true,'room').coins,20);
 assert.equal(career.award(c,1,false,'rank').coins,20);
 for(let i=0;i<8;i++)assert.equal(career.award(c,1,true,'rank').first,i===0);
 assert.equal(c.best,8);assert.equal(c.net1,430);assert.equal(c.net2,30);
 assert.equal(c.rankGold,400);assert.equal(career.award(c,1,false,'rank').coins,0);
 assert.equal(c.streak,0);assert.equal(c.best,8);
 c=career.read({career:c},13);
 assert.equal(c.netBank,400);assert.equal(career.award(c,1,true,'rank').coins,150)
});
test('the view opens on the left but walking around an idle rival never moves them or a drop',()=>{
 for(const seat of [0,1])for(const hz of [30,60,120]){
  const g=field(),v=new Perspective(),side=seat?-1:1;
  const me=g.p[seat],other=g.p[1-seat];
  other.x=side*1.4;other.z=-3.7;
  g.food=[{x:2.8,z:3.6,sx:1.5,sz:6}];
  for(let i=0;i<=6*hz;i++){
   const t=i*Math.PI*2/(3*hz);
   me.x=other.x-side*2.4*Math.cos(t);me.z=other.z+2.4*Math.sin(t);
   g.facePair();
   const {p,food}=v.scene(g,seat,g,[]);
   if(!i)assert(p[seat].x<0&&p[1-seat].x>0);
   if(i===1.5*hz)assert(p[seat].x>p[1-seat].x,'can change sides');
   assert.equal(p[1-seat].x,1.4);assert.equal(p[1-seat].z,-3.7);
   assert.equal(food[0].x,side*2.8);assert.equal(food[0].z,3.6);
   assert.equal(food[0].sx,side*1.5);assert.equal(food[0].sz,6);
   assert.equal(p[seat].x,side*me.x);assert.equal(p[seat].z,me.z);
   assert(Math.sin(p[seat].dir)*(p[1-seat].x-p[seat].x)>=-1e-9);
   assert.deepEqual(v.input(seat,.6,-.3),[side*.6,-.3]);
   assert(Math.abs(Math.hypot(...v.input(seat,-1,1))-1)<1e-8)
  }
 }
});
test('two opposing sticks meet and plant without sliding together or orbiting',()=>{
 const {Arena}=require('../mini/duel');
 const g=new Arena([0,1],11),v=new Perspective();
 const pair=[0,1].map(seat=>[...v.input(seat,1,0),false]);
 for(let i=0;i<60;i++)g.frame(pair);
 const locked=g.p.map(f=>[f.x,f.z]);
 for(let i=0;i<120;i++)g.frame(pair);
 const [a,b]=g.p;
 assert(Math.abs(Math.hypot(b.x-a.x,b.z-a.z)-1.68)<1e-7);
 for(const f of g.p)assert(Math.hypot(f.x-locked[f.i][0],f.z-locked[f.i][1])<1e-7)
});
test('a double-roll overlap corrects only the local predicted pose',()=>{
 const g=field(1.08),shown=Object.create(g);
 shown.p=g.p.map(f=>({...f,dash:.09}));
 for(const seat of [0,1]){
  const v=new Perspective();
  for(const gap of [1.08,.2,0,-.16,.03,.8,1.08]){
   shown.p[0].x=-gap/2;shown.p[1].x=gap/2;
   const p=v.scene(g,seat,shown,[]).p;
   assert.ok(p[1-seat].x-p[seat].x>.9&&Math.sin(p[seat].dir)>0);
   assert.equal(p[1-seat].x,(seat?-1:1)*shown.p[1-seat].x);
   assert.equal(shown.p[0].x,-gap/2);assert.equal(g.p[0].x,-.54)
  }
 }
});
test('mirrored hits, food and finish stay on their marks without mutating prediction',()=>{
 const g=field(),v=new Perspective(),shown=Object.create(g);
 shown.p=g.p.map(f=>({...f}));const [a,b]=shown.p;
 a.x=1;b.x=-2;b.z=2;
 a.atk={dir:Math.atan2(-3,2),point:[-2,1,2]};
 b.impact={rx:-1,rz:0};b.eat={x:b.x,z:b.z};
 shown.food=[{sx:a.x,sz:a.z,x:b.x,z:b.z}];
 shown.finishShot={ax:a.x,az:a.z,bx:b.x,bz:b.z,ex:0,ez:1};
 const events=[{i:0,x:b.x,z:b.z,rx:-1,rz:0}];
 const before=JSON.stringify([g,shown,events]);
 for(const seat of [1,0]){
  const stage=v.scene(g,seat,shown,events),[from,to]=stage.p;
  assert.deepEqual(from.atk.point,[to.x,1,to.z]);
  assert.equal(stage.food[0].sx,from.x);assert.equal(stage.food[0].z,to.z);
  assert.equal(to.eat.x,to.x);assert.equal(v.effects[0].x,to.x);
  assert.equal(v.effects[0].rz,to.impact.rz);
  assert.equal(stage.finishShot.ax,from.x);assert.equal(stage.finishShot.bz,to.z);
  assert.equal(JSON.stringify([g,shown,events]),before)
 }
});
test('axis mapping depends only on the local seat, even before the first draw',()=>{
 const v=new Perspective();
 for(const seat of [0,1,0]){
  assert.deepEqual(v.input(seat,1,0),[seat?-1:1,0]);
  assert.deepEqual(v.input(seat,0,0),[0,0])
 }
});
console.log(tests,'checks passed')
