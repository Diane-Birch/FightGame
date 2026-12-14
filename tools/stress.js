// Mixed movement and dropped-display-frame stress. No rendering or device clock.
'use strict';
const assert=require('node:assert/strict'),{Duel}=require('../mini/duel.js');
const lengths=[];
const totals={rounds:0,ring:0,ko:0,timeout:0,draws:0,slow:0,super:0,shots:0,missing:0,boils:0,bites:0,eaten:[0,0],spits:0};
for(let i=1;i<=2400;i++){
 let seed=i*1719;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 let foodSeed=i*3433;
 const g=new Duel(i%2,i%3,random,Math.random,()=>((foodSeed=foodSeed*48271%2147483647)/2147483647));
 let stepped=0,next=0,angle=0,held=false,end=0,quiet=-10;
 const tick=g.tick.bind(g);
 g.tick=(dt,input)=>{
  const old=g.slow;
  tick(dt,input);
  if(!old&&g.slow){
   assert(g.fxTime-quiet>=3.2-1e-8,'stacked slow motion '+i);
   totals.slow++
  }
  if(old&&!g.slow)quiet=g.fxTime
 };
 while(g.winner===null){
  assert(++stepped<10500,'stalled round '+i);
  const [a,b]=g.p;
  if(g.fxTime>=next){
   const bearing=Math.atan2(b.z-a.z,b.x-a.x);
   angle=bearing+(random()-.5)*(i%4===0?6.28:1.72);
   held=random()<.2;next=g.fxTime+.07+random()*.29;
   const u=random(),id=a.chi===100?'super':u<.3?'heavy':u<.55?'dash':'jab';
   if(!held||u<.82)g.input(id,0,[Math.cos(angle),Math.sin(angle)],held);
   if(id==='jab'&&i%4===2){g.input('jab');g.input(random()<.5?'heavy':'jab')}
  }
  const dt=[1/12,1/24,1/60,1/90,1/144,[.12,.009,.063,.006,.032][stepped%5]][Math.floor(i/6)%6];
  g.advance(dt,[Math.cos(angle),Math.sin(angle),held]);
  for(const e of g.events){if(e.type==='boil')totals.boils++;if(e.type==='bite')totals.bites++;if(e.type==='spit')totals.spits++;if(e.type==='swallow')totals.eaten[e.i]++;if(e.type==='end')end++;if(e.type==='super')totals.super++}
  assert(g.slots()<=2);g.events.length=0
 }
 assert.equal(end,1);
 totals.rounds++;lengths.push(g.fxTime);
 if(g.reason==='落锅')totals.ring++;else if(g.reason==='击倒')totals.ko++;else totals.timeout++;
 if(g.winner===-1)totals.draws++;
 if(g.winner>=0&&g.reason!=='时间到'){
  const victim=g.p[1-g.winner];
  if(!g.finishShot){
   totals.missing++;
   if(totals.missing<4)console.log('Unattributed',i,g.reason,g.time,victim.vx,victim.vz,g.lastContact[victim.i])
  }else{
   totals.shots++;assert.equal(g.finishShot.attacker,g.winner);
   assert.equal(g.finishShot.after,victim.hp);assert.equal(g.finishShot.reason,g.reason)
  }
 }
}
lengths.sort((a,b)=>a-b);console.log(totals,'median seconds',lengths[Math.floor(lengths.length/2)],'mean seconds',lengths.reduce((a,b)=>a+b,0)/lengths.length);
assert.equal(totals.missing,0)
