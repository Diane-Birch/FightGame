// Deliver taps on the first display frame at or after each press.
const {Duel}=require('../mini/duel');
const assert=require('node:assert/strict');
let cases=0,passed=0;
for(const fps of [12,15,24,30,60,90,120,144]){
 let ok=0;const first=cases;
 for(const gap of [.065,.09,.12,.15,.19,.22,.25,.28,.38,.50,.65,.78])for(const tail of ['jab','heavy'])for(const skin of [0,1,2]){
  const g=new Duel(skin,-1);g.p[0].x=-.95;g.p[1].x=.95;g.p[0].z=g.p[1].z=0;
  let i=0;
  for(let frame=0;frame<2*fps;frame++){
   while(i<3&&frame/fps>=i*gap-1e-9){
    g.input(i===2?tail:'jab');i++
   }
   g.advance(1/fps)
  }
  const hits=g.events.filter(e=>e.type==='impact').map(e=>e.id).join(',');
  if(hits==='jab,hook,'+(tail==='jab'?'upper':'fin')){ok++;passed++}
  cases++
 }
 console.log(fps+' Hz',ok+'/'+(cases-first))
}
console.log('Combos',passed+'/'+cases);
if(!process.argv.includes('--baseline'))assert.equal(passed,cases)
