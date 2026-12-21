'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Arena,ArenaInput,STEP,DASH}=require('../mini/duel.js');
const {Netplay}=require('../mini/netplay.js');
const {releaseBites}=require('../server/index.js');

const still=[0,0,false],plain=game=>JSON.parse(JSON.stringify(game));
const close=(x,y,msg)=>assert.ok(Math.abs(x-y)<1e-7,msg+' '+x+' != '+y);
function rig(seat=0,seed=25,ordered=false){
 const server=new Arena([0,1],seed),client=new Arena([0,1],seed);
 const play=new Netplay(client,seat,ordered),sounds=[];
 const render=(axis=still,dt=STEP,ping=43)=>{
  play.advance(dt,axis,ping,e=>sounds.push(e));
  return play.view.p[seat]
 };
 const deliver=pair=>{
  const wire=JSON.stringify(pair);
  server.frame(pair);
  play.receive(pair);
  assert.equal(JSON.stringify(pair),wire);
  assert.deepEqual(plain(client),plain(server),'presentation altered the confirmed simulation');
  server.events.length=client.events.length=0
 };
 return {server,client,play,sounds,deliver,render}
}

for(const seat of [0,1])test('seat '+seat+': local roll, jab and heavy, echoed 0–30 ticks later',()=>{
 for(const id of ['dash','jab','heavy'])for(const delay of [0,2,6,8,12,24,30]){
  const {client,play,sounds,deliver,render}=rig(seat);
  const axis=id==='dash'?[0,1,false]:still;
  let poses=0,style;
  for(let t=1;t<=163;t++){
   if(t===61)play.press(id,axis);
   if(t%2){
    const keys=[still,still];
    if(t===61+delay)keys[seat]=[...axis,id];
    deliver(keys)
   }
   const state=JSON.stringify(client),f=render(t===61?axis:still);
   assert.equal(JSON.stringify(client),state);
   if(t>=61&&t<61+delay){
    assert.ok(!client.p[seat].atk&&!client.p[seat].dash);
    if(t<61+29)assert.ok(f.atk||f.dash,'local input waited on the echo')
   }
   if(f.dash){
    if(style===undefined)style=f.dodgeStyle;
    assert.equal(f.dodgeStyle,style);
    close(f.dash,DASH-poses*STEP,'roll skipped, paused or rewound');
    poses++
   }else if(f.atk){
    assert.equal(f.atk.id,id);
    close(f.atk.age,(poses+1)*STEP,'punch skipped, paused or rewound');
    poses++
   }
  }
  assert.equal(poses,{dash:29,jab:34,heavy:83}[id]);
  assert.deepEqual(sounds.map(e=>e.type),[id==='dash'?'dash':'start']);
  assert.equal(play.pending.length,0)
 }
});

test('ordered rapid presses survive packet coalescing on either seat and at different frame rates',()=>{
 const roll=[0,1,false];
 for(const seat of [0,1])for(const hz of [30,60,90,120])for(const lag of [0,6,14,24]){
  for(const ids of [['dash','jab'],['jab','dash']]){
   const {server,play,sounds,render,deliver}=rig(seat,25,true);
   const pad=new ArenaInput(),echoes=[];
   const axis=id=>id==='dash'?roll:still;
   let starts=0;
   for(let t=1;t<=174;t++){
    const now=t*STEP*1000;
    if(t===61)for(const id of ids)play.press(id,axis(id));
    if(t===61+lag){
     for(const id of ids)pad.push(...axis(id),id,now);
     pad.push(...still,null,now)
    }
    if(t%2){
     const pair=[still,still];
     pair[seat]=pad.sample(server.p[seat],now);
     echoes.push(...pair[seat].slice(3));
     deliver(pair);
     if(t===87)play.sync(plain(server))
    }
    if(Math.floor(t*hz/120)>Math.floor((t-1)*hz/120)){
     const f=render(still,1/hz,lag*STEP*1000);
     if(f.dash){starts++;close(f.dz,1,'captured roll direction')}
     if(t>=61&&t<65)assert.ok(f.dash||f.atk,'missed first paint')
    }
   }
   assert.ok(starts>0);
   assert.deepEqual(echoes,ids);
   assert.deepEqual(sounds.map(e=>e.id||e.type),ids);
   assert.equal(play.pending.length,0)
  }
 }
});

test('input grace survives near-ready cooldown, but cannot skip a real lock or replay stale taps',()=>{
 const pad=new ArenaInput(),g=new Arena([0,1],34),f=g.p[0],seen=[],wire=[];
 for(let n=0;n<241;n++){
  const now=n*1000/60;
  const push=(id,z=0)=>pad.push(0,z,id==='guard',id,now);
  if(n===8||n===26){push('dash',1);push(null)}
  if(n===70){push('jab');push('dash',-1);push(null)}
  if(n===132){push('dash',1);push('jab');push(null)}
  if(n===192){push('guard');push('guard');push('guard');push('jab');push(null)}
  const keys=pad.sample(f,now+6);
  wire.push(...keys.slice(3));g.frame([keys,still]);
  for(const e of g.events){
   if(e.type==='dash')seen.push([n,'dash',f.dz]);
   if(e.type==='start')seen.push([n,e.id])
  }
  g.events.length=0
 }
 assert.deepEqual(wire,['dash','dash','jab','dash','dash','jab','guard','guard','guard','jab']);
 assert.deepEqual(seen.map(e=>e[1]),['dash','jab','dash','dash','jab','jab']);
 const rolls=seen.filter(e=>e[1]==='dash');
 assert.deepEqual(rolls.map(e=>e[2]),[1,-1,1]);
 assert.ok((rolls[2][0]-rolls[1][0])/60>=.85,'must not bypass cooldown');
 for(let n=0;n<100;n++)pad.push(1,0,false,'jab',5000);
 assert.equal(pad.queue.length,8);
 assert.deepEqual(pad.sample(f,5260),[1,0,false]);
 assert.deepEqual(pad.sample(f,5600),still)
});

test('remote animation uses both physics substeps under packet jitter and snapshot correction',()=>{
 const {play,server,deliver,render}=rig();
 const queue=[],dash=[],jab=[];
 for(let t=1;t<210;t++){
  if(t%2){
   const input=t===39?[0,1,false,'dash']:t===115?[...still,'jab']:still;
   queue.push({at:t+[0,1,0,2,0,0][(t>>1)%6],input})
  }
  while(queue[0]?.at<=t){
   deliver([still,queue.shift().input]);
   if(play.received===120)play.sync(plain(server))
  }
  render();
  const other=play.view.p[1];
  if(other.dash)dash.push(other.dash);
  if(other.atk)jab.push(other.atk.age)
 }
 assert.equal(dash.length,29);
 assert.equal(jab.length,34);
 dash.forEach((d,k)=>close(d,DASH-k*STEP,'remote roll'));
 jab.forEach((a,k)=>close(a,(k+1)*STEP,'remote punch'))
});

test('both seats can cancel a bite on the first paint; the v1 correction must precede the action',()=>{
 for(const seat of [0,1])for(const id of ['jab','heavy','dash']){
  const {server,client,play,render,sounds,deliver}=rig(seat,35,true);
  const axis=id==='dash'?[0,1,false]:still;
  for(const g of [server,client]){
   const f=g.p[seat];f.hp=65;f.chi=15;
   f.eat={left:.35,x:f.x,z:f.z,k:6}
  }
  play.press(id,axis);
  const view=render(axis);
  assert.equal(view.eat,null);
  assert.equal(id==='dash'?!!view.dash:view.atk?.id===id,true);
  assert.ok(client.p[seat].eat,'preview mutated the reserved dish');
  for(let t=0;t<3;t++){deliver([still,still]);render();render()}
  const pair=[still,still];pair[seat]=[...axis,id];
  assert.equal(releaseBites(server,pair),true);
  assert.equal(server.p[seat].eat,null);
  play.sync(plain(server));deliver(pair);render();render();
  for(let t=0;t<27;t++){deliver([still,still]);render();render()}
  assert.deepEqual(sounds.map(e=>e.id||e.type),[id]);
  const f=server.p[seat];
  assert.ok(!f.eat&&!f.flavour&&!f.buff.some(Boolean));
  assert.equal(f.hp,65);assert.equal(f.chi,15);
  assert.equal(server.slots(),0)
 }
});

test('clients of a legacy server respect its full eating lock',()=>{
 const {server,client,play,render,deliver,sounds}=rig();
 for(const g of [server,client]){
  g.biteCancel=false;
  g.p[0].eat={left:.35,x:0,z:0,k:3}
 }
 play.press('jab',still);
 assert.ok(render().eat);
 deliver([[...still,'jab'],still]);render();
 assert.ok(client.p[0].eat&&!client.p[0].atk);
 assert.equal(sounds.length,0)
});

test('no unconfirmed HP, shield, food, score, charge, combo or hit events from preview',()=>{
 const {client,play,sounds,render}=rig();
 const [a,b]=client.p;
 a.x=-.9;b.x=.9;b.hp=1;
 client.nextBoil=.025;
 play.press('jab',still);
 const before=JSON.stringify(client);
 for(let k=0;k<16;k++)render();
 assert.ok(play.view.p[0].atk);
 assert.equal(play.view.p[1].hp,1);
 assert.equal(play.view.p[0].chi,0);
 assert.equal(play.view.p[0].combo,0);
 assert.equal(play.view.p[1].shield,100);
 assert.equal(play.view.winner,null);
 assert.equal(play.view.food.length,0);
 assert.deepEqual(sounds.map(e=>e.type),['start']);
 assert.equal(JSON.stringify(client),before)
});

test('guard tap, buffered jabs, hit-stop and cooldown rejection do not double-play',()=>{
 const {server,client,play,deliver,sounds,render}=rig(1);
 for(const g of [server,client]){g.p[0].x=-.9;g.p[1].x=.9}
 for(let t=1;t<=170;t++){
  const ids=t===11?['guard']:t===31?['jab','jab']:t===113?['dash']:t===129?['dash']:[];
  for(const id of ids)play.press(id,still);
  if(t%2){
   const echo=t===17?['guard']:t===37?['jab','jab']:t===119||t===135?['dash']:[];
   deliver([still,[...still,...echo]]);
   if(t===43)play.sync(plain(server))
  }
  const me=render();
  if(t===11)assert.ok(me.guard>0);
  if(t===43)assert.equal(client.p[1].buffer.parent,client.p[1].atk)
 }
 assert.ok(server.p[0].hp<125);
 assert.deepEqual(sounds.map(e=>e.id||e.type),['jab','hook','dash'])
});

test('bounded loss burst and background resume do not replay expired inputs',()=>{
 const {server,play,render,sounds,deliver}=rig();
 play.press('dash',[1,0,false]);
 for(let t=0;t<48;t++)render();
 const stuck=play.view.p[0].x;
 for(let t=0;t<48;t++)render();
 assert.equal(play.view.p[0].x,stuck);
 assert.equal(play.pending.length,0);
 for(let i=0;i<120;i++)deliver([still,still]);
 play.sync(plain(server));render();
 assert.equal(sounds.length,1);
 assert.equal(play.view.p[0].x,server.p[0].x);
 assert.ok(!play.view.p[0].dash&&Math.abs(play.clock-play.received)<=2)
});

test('an input on the first frame back is predicted while old presses expire',()=>{
 const {play,render,deliver,sounds}=rig();
 play.press('heavy',still);render();
 for(let t=0;t<90;t++)deliver([still,still]);
 play.press('dash',[0,-1,false]);
 const f=render(still,.12);
 assert.ok(f.dash>0&&!f.atk);
 assert.equal(play.pending.length,1);
 assert.equal(play.pending[0].id,'dash');
 assert.deepEqual(sounds.map(e=>e.type),['start','dash']);
 for(let t=0;t<28;t++){
  if(t%2===0)deliver([t===4?[0,-1,false,'dash']:still,still]);
  render()
 }
 assert.equal(sounds.length,2);
 assert.equal(play.pending.length,0)
});

test('a confirmed hit cancels a predicted dash, with no second activation on the echo',()=>{
 const {client,server,play,deliver,sounds,render}=rig();
 for(const g of [server,client]){g.p[0].x=-.88;g.p[1].x=.88}
 for(let t=0;t<5;t++){
  deliver([still,t===0?[...still,'jab']:still]);
  render();render()
 }
 play.press('dash',still);render();
 assert.ok(play.view.p[0].dash&&!client.p[0].dash);
 deliver([still,still]);render();
 assert.ok(client.p[0].hit&&!play.view.p[0].dash);
 for(let t=0;t<30;t++){
  deliver([t===1?[...still,'dash']:still,still]);render();render()
 }
 assert.equal(sounds.filter(e=>e.type==='dash').length,1);
 assert.equal(play.view.p[0].hp,server.p[0].hp)
});

test('reused projection matches a full replay across direction changes, feints, food and corrections',()=>{
 const fast=rig(1,163),full=rig(1,163),clients=[fast,full];
 const keys=[],stages=['dash','heavy','dash','jab','guard','jab','heavy','jab'];
 for(let t=1;t<=1320;t++){
  const axis=[Math.sin(Math.floor(t/76)*2),Math.cos(Math.floor(t/49)),t%350<40];
  const action=t%133===1?stages[Math.floor(t/133)%stages.length]:null;
  keys.push(action?[...axis,action]:axis);
  if(action)for(const r of clients)r.play.press(action,axis);
  if(t%2){
   const pair=[t%287===1?[...still,'jab']:still,keys[t-7]||still];
   for(const r of clients){
    r.deliver(pair);
    if(t%240===239)r.play.sync(plain(r.server))
   }
  }
  full.play.target=-1;
  const a=fast.render(axis),b=full.render(axis);
  for(const k of ['x','z','walk','speed','guard','dash','cd'])close(a[k],b[k],'tick '+t+' '+k);
  assert.deepEqual(a.atk,b.atk);
  if(fast.server.winner!==null)break
 }
 assert.deepEqual(fast.sounds,full.sounds)
});

test('random two-sided inputs, snapshots and collision corrections stay deterministic at 30/60/90/120 Hz',()=>{
 let seed=0x25f00d;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const input=()=>{
  const axis=[round(),round(),rand()<.18];
  function round(){return Math.round(2*rand()-1)}
  if(rand()<.18)axis.push(['jab','heavy','dash','guard','super'][Math.floor(5*rand())]);
  return axis
 };
 for(const hz of [30,60,90,120]){
  const {server,play,deliver,render}=rig(1,seed);
  const queue=[[still,still],[still,still],[still,still]];
  let frames=0,commands=still;
  for(let k=1;k<=hz*15&&server.winner===null;k++){
   while((frames+1)*hz<=k*60){
    frames++;commands=input();
    if(commands[3])play.press(commands[3],commands);
    queue.push([input(),commands]);deliver(queue.shift());
    if(frames%120===0)play.sync(plain(server));
    if(server.winner!==null)break
   }
   render(commands,1/hz,50);
   for(const f of play.view.p){
    assert.ok([f.x,f.y,f.z,f.dir,f.walk,f.speed,f.cd,f.dash].every(Number.isFinite));
    if(server.winner===null)assert.equal(f.hp,server.p[f.i].hp)
   }
  }
 }
});
