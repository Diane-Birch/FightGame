'use strict';
const {Duel}=require('../mini/duel.js');
for(let level=0;level<=2;level++)for(let style of ['guard','heavy','feint','jab']){
 let n=0,wins=0,elapsed=0,breaks=0,counters=0,evades=0,reads=0;
 for(let i=1;i<=80;i++){
  let s=i*1719;
  const g=new Duel(i%2,level,()=>((s=s*16807%2147483647)/2147483647));
  while(g.winner===null){
   const [a,b]=g.p,d=Math.hypot(b.x-a.x,b.z-a.z)||1;
   if(style!=='guard'&&!a.atk&&!a.hit&&!a.dash&&d<2.55)g.input(style==='jab'?'jab':'heavy');
   if(style==='feint'&&a.atk&&a.atk.age>.11&&!a.cd)g.input('dash',0,[0,i%2?1:-1]);
   const k=style==='guard'?0:1/d;
   g.advance(1/60,[(b.x-a.x)*k,(b.z-a.z)*k,style==='guard']);
   for(const e of g.events)if(e.i===1){
    if(e.type==='impact'&&e.broken)breaks++;
    if(e.type==='impact'&&e.id==='counter')counters++;
    if(e.type==='perfect')evades++;
    if(e.type==='read')reads++
   }
   g.events.length=0
  }
  n++;elapsed+=g.time;wins+=g.winner===1
 }
 console.log(level,style,wins+'/'+n,'CPU wins', (elapsed/n).toFixed(2),'sec',breaks,'breaks',counters,'counters',evades,'perfect')
}
