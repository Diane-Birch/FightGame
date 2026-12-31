'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Arena,ArenaInput,STEP,DASH,R,BASE_R}=require('../mini/duel.js');
const {Netplay}=require('../mini/netplay.js');
const {releaseBites}=require('../server/index.js');

const still=[0,0,false],plain=game=>JSON.parse(JSON.stringify(game));
const close=(x,y,msg)=>assert.ok(Math.abs(x-y)<1e-7,msg+' '+x+' != '+y);
test('both clients and the prediction tail keep the selected ring across sync and a rim escape',()=>{
 for(const [wide,plant] of [[false,false],[true,false],[true,true]])for(const seat of [0,1]){
  const make=()=>new Arena([0,2],831,true,true,true,true,true,true,5,wide,plant);
  const host=make(),client=make(),r=wide?R:BASE_R,dir=seat?1:-1;
  const f=host.p[seat],e=host.p[1-seat];
  f.x=dir*(r-.03);e.x=f.x-dir*1.68;f.z=e.z=0;
  client.restore(plain(host));
  const play=new Netplay(client,seat,true);
  play.press('dash',still);
  for(let n=0;n<64;n++){
   const pair=[still,still];
   if(!n)pair[seat]=[...still,'dash'];
   host.frame(pair);play.receive(pair);
   if(n===4||n===24){
    const state=plain(host);
    if(!wide)delete state.radius; // a pre-upgrade server
    if(!plant)delete state.footwork;
    play.sync(state)
   }
   play.advance(2*STEP,still,42);
   for(const g of [client,play.view,play.preview]){
    assert.equal(g.wideRing,wide);assert.equal(g.radius,r);assert.equal(g.footwork,plant)
   }
   assert.deepEqual(plain(client),plain(host))
  }
  assert.equal(Math.abs(f.z)>1.6,wide);
  close(play.view.p[seat].z,f.z,'settled pose')
 }
});
test('predicted pressure stops at the same contact as the server and reverses before echo',()=>{
 for(const seat of [0,1]){
  const host=new Arena([0,1],78),game=new Arena([0,1],78),sign=seat?-1:1;
  host.p[0].x=-.84;host.p[1].x=.84;host.p[0].z=host.p[1].z=0;
  game.restore(plain(host));
  const play=new Netplay(game,seat,true),pair=[still,still];
  pair[seat]=[sign,0,false];
  for(let i=0;i<36;i++){
   host.frame(pair);play.receive(pair);
   if(i===13)play.sync(plain(host));
   play.advance(STEP,pair[seat],85);play.advance(STEP,pair[seat],85);
   for(const g of [host,game,play.preview,play.view]){
    close(g.p[0].x,-.84,'planted left');close(g.p[1].x,.84,'planted right')
   }
  }
  play.advance(STEP,[-sign*.8,.6,false],85);
  assert(play.view.p[seat].x*sign<-.85&&play.view.p[seat].z>.01);
  assert.deepEqual(plain(game),plain(host))
 }
});
test('circling with one stick leaves idle feet and a landed pepper anchored on both clients',()=>{
 for(const seat of [0,1]){
  const host=new Arena([0,1],95),sign=seat?-1:1;
  host.nextBoil=20;
  const dish=host.popFood(0,-4,3,1);
  dish.age=dish.air+.35;host.events.length=0;
  const clients=[0,1].map(side=>{
   const game=new Arena([0,1],95);game.restore(plain(host));
   return new Netplay(game,side,true)
  });
  const {x,z}=host.p[1-seat];
  for(let i=0;i<280;i++){
   const pair=[still,still];
   pair[seat]=i<66?[sign,0,false]:i<111?[0,-1,false]:i<187?[sign,0,false]:i<242?[0,1,false]:still;
   host.frame(pair);host.events.length=0;
   for(const c of clients){
    c.receive(pair);c.game.events.length=0;
    if(i%120===119)c.sync(plain(host));
    for(let j=0;j<2;j++){
     c.advance(STEP,pair[c.seat],53);
     const e=c.view.p[1-seat];
     close(e.x,x,'stationary x');close(e.z,z,'stationary z');
     assert.equal(c.view.food[0].x,-4);assert.equal(c.view.food[0].z,3)
    }
   }
  }
  assert((host.p[seat].x-x)*sign>1.5,'actually crossed');
  for(const c of clients)assert.deepEqual(plain(c.game),plain(host))
 }
});
test('old rounds preserve HP, guard healing, jab timing and dodge timing in prediction',()=>{
 const game=new Arena([0,1],19,false),play=new Netplay(game,0,true);
 assert.equal(game.maxHp,125);assert.equal(game.p[0].hp,125);
 game.swallow(game.p[0],3);assert.equal(game.p[0].hp,125);
 play.press('dash',[0,1,false]);play.advance(STEP,still,43);
 assert.equal(play.view.p[0].dash,.234);
 game.frame([[...still,'jab'],still]);assert.equal(game.p[0].atk.m[0],.096)
});
test('both seats replay a confirmed lift, snapshot and optional kick, legacy rooms ignore it',()=>{
 for(const seat of [0,1])for(const [modern,delayed,rules] of [[true,true,5],[true,true,4],[true,true,3],[true,true,2],[true,true,1],[true,false,1],[false,false,1]]){
  const wide=rules>=2,long=rules>=3;
  const create=()=>new Arena([2,1],19,true,true,true,true,modern,delayed,rules);
  const server=create(),client=create(),play=new Netplay(client,seat,true);
  for(const g of [server,client]){
   g.p[0].x=-.94;g.p[1].x=.94;g.p[0].z=g.p[1].z=0
  }
  assert.equal(play.preview.shieldLift,modern);
  assert.equal(play.preview.longThird,delayed);
  assert.equal(play.preview.wideLift,wide);
  assert.equal(play.preview.parryRules,rules);
  assert.equal(play.preview.kneelDuration,long?1.2:.82);
  const kick=long?122:63;
  for(let t=0;t<kick+45;t++){
   const pair=[still,still];
   if([0,9,26].includes(t))pair[1-seat]=[...still,'jab'];
   if(t===(wide?44:delayed?48:43)||t===kick){play.press('parry',still);pair[seat]=[...still,'parry']}
   server.frame(pair);play.receive(pair);play.advance(2*STEP,still,33);
   assert.deepEqual(plain(client),plain(server));
   if(t===55){assert.equal(server.p[1-seat].knee,modern?1:0);play.sync(plain(server))}
   if(modern&&t===kick+7)assert.deepEqual(server.p[seat].atk.m.slice(0,2),rules>=5?[.39,.43]:wide?[.30,.37]:[.22,.45])
  }
  assert.equal(server.p[1-seat].hp,modern?122:140);
  assert.equal(server.p[seat].hp,modern?125:112)
 }
});
test('either seat can lift an immediate dodge counter after a sync only in v5 rooms',()=>{
 for(const seat of [0,1])for(const rules of [4,5]){
  const create=()=>new Arena([2,1],19,true,true,true,true,true,true,rules);
  const server=create(),client=create(),play=new Netplay(client,seat,true);
  for(const g of [server,client]){
   g.p[0].x=-.95;g.p[1].x=.95;g.p[0].z=g.p[1].z=0
  }
  for(let t=0;t<60;t++){
   const pair=[still,still];
   if(t===0){pair[seat]=[...still,'jab'];pair[1-seat]=[seat?1:-1,0,false,'dash']}
   if(t===9)pair[1-seat]=[...still,'heavy'];
   if(t===11)pair[seat]=[0,0,true,'guard'];
   if(t===12){play.press('parry',still);pair[seat]=[...still,'parry']}
   server.frame(pair);play.receive(pair);play.advance(2*STEP,still,33);
   if(t===10){assert(server.p[1-seat].atk.dodgeCounter);play.sync(plain(server))}
   assert.deepEqual(plain(client),plain(server))
  }
  assert.equal(server.p[1-seat].knee,rules===5?1:0);
  assert.equal(server.p[seat].hp,rules===5?140:124)
 }
});
test('both seats agree on perfect dodge inputs in new and mixed rooms',()=>{
 for(const seat of [0,1])for(const modern of [true,false])for(const id of ['jab','heavy']){
  const create=()=>new Arena([2,1],19,true,true,true,modern);
  const server=create(),client=create(),play=new Netplay(client,seat,true);
  for(const game of [server,client]){
   game.p[0].x=-.95;game.p[1].x=.95;game.p[0].z=game.p[1].z=0
  }
  assert.equal(play.preview.dodgeChoice,modern);
  for(let t=0;t<55;t++){
   const pair=[still,still];
   if(t===0){
    const axis=[seat?-1:1,0,false];
    play.press('dash',axis);pair[seat]=[...axis,'dash'];pair[1-seat]=[...still,'jab']
   }
   if(t===9){
    assert(server.p[seat].perfect>0);play.press(id,still);pair[seat]=[...still,id]
   }
   server.frame(pair);play.receive(pair);play.advance(2*STEP,still,33);
   assert.deepEqual(plain(client),plain(server))
  }
  assert.equal(server.p[1-seat].hp,140-(modern?(id==='jab'?7:16):(id==='jab'?14:23)))
 }
});
test('both seats predict the negotiated finish and keep the older link timing for mixed rooms',()=>{
 for(const seat of [0,1])for(const modern of [true,false])for(const skin of [0,1,2]){
  const skins=[0,0];skins[seat]=skin;
  const create=()=>new Arena(skins,19,true,true,modern);
  const server=create(),client=create(),play=new Netplay(client,seat,true);
  for(const game of [server,client]){
   game.p[0].x=-.95;game.p[1].x=.95;game.p[0].z=game.p[1].z=0
  }
  assert.equal(play.preview.comboV2,modern);
  for(let t=0;t<68;t++){
   const pair=[still,still],id=({1:'jab',9:'jab',17:'heavy'})[t];
   if(id){play.press(id,still);pair[seat]=[...still,id]}
   server.frame(pair);play.receive(pair);play.advance(2*STEP,still,33);
   if(t===9){
    assert.equal(server.p[seat].chainTime,modern?.85:.6);
    assert.equal(client.p[1-seat].impact.span,modern?.30:.236)
   }
   assert.deepEqual(plain(client),plain(server))
  }
  assert.equal(server.p[1-seat].hp,140-[32,30,29][skin])
 }
});
test('ordered clients agree on charge and mixed-version finishers in both seats',()=>{
 for(const seat of [0,1])for(const modern of [false,true])for(const charge of [false,true]){
  const {client,server,play,deliver,render}=rig(seat,23,true);
  for(const sim of [client,server]){
   sim.comboRules=modern;
   sim.p[0].x=-.95;sim.p[1].x=.95;sim.p[0].z=sim.p[1].z=0
  }
  const commands=charge?{0:'heavy',12:'charge'}:{0:'jab',3:'jab',6:'heavy'};
  for(let n=0;n<70;n++){
   const pair=[still,still],id=commands[n];
   if(id){
    play.press(id,still);pair[seat]=[...still,id]
   }
   render();render();deliver(pair)
  }
  const damage=charge?(modern?22:17):modern?(seat?30:32):35;
  assert.equal(server.p[1-seat].hp,server.maxHp-damage)
 }
});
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
  assert.equal(poses,{dash:35,jab:40,heavy:98}[id]);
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

test('second roll keeps its own direction, animation and sound under delayed echoes',()=>{
 for(const seat of [0,1])for(const delay of [0,6,16,30]){
  const {play,server,sounds,deliver,render}=rig(seat,34,true);
  const pad=new ArenaInput();
  let turns=0;
  for(let t=1;t<175;t++){
   const z=t===41?1:t===55?-1:t===91?1:0;
   if(z)play.press('dash',[0,z,false]);
   if(t%2){
    const pair=[still,still],n=t-delay,now=t*1000*STEP;
    if([41,55,91].includes(n)){
     pad.push(0,n===55?-1:1,false,'dash',now);pad.push(...still,null,now)
    }
    pair[seat]=pad.sample(server.p[seat],now);deliver(pair)
   }
   const f=render(still,STEP,delay*1000*STEP);
   if(f.secondDash&&f.dash){
    if(!turns)assert(f.dash>DASH-.035);
    assert.equal(f.dz,-1);turns++
   }
  }
  assert(turns>30);assert.equal(server.p[seat].dashCooldown,1.8);
  assert.deepEqual(sounds.map(e=>e.type),['dash','dash'])
 }
});
test('input grace survives near-ready cooldown, but cannot skip a real lock or replay stale taps',()=>{
 const pad=new ArenaInput(),g=new Arena([0,1],34,true,false),f=g.p[0],seen=[],wire=[];
 for(let n=0;n<241;n++){
  const now=n*1000/60;
  const push=(id,z=0)=>pad.push(0,z,id==='guard',id,now);
  if(n===8||n===26){push('dash',1);push(null)}
  if(n===70){push('jab');push('dash',-1);push(null)}
  if(n===151){push('dash',1);push('jab');push(null)}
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
 assert.ok((rolls[2][0]-rolls[1][0])/60>=1.04,'must not bypass cooldown');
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
 assert.equal(dash.length,35);
 assert.equal(jab.length,40);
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

test('guard tap, buffered jabs, hit-stop and two rolls play once each',()=>{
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
 assert.ok(server.p[0].hp<server.maxHp);
 assert.deepEqual(sounds.map(e=>e.id||e.type),['jab','hook','dash','dash'])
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
 for(let t=0;t<7;t++){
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

test('one RTT probe, bounded prediction, frame gaps and stable recovery',()=>{
 const link=new (require('../mini/netplay').Link)();
 assert.equal(link.level(0),-1);
 assert(link.probe(1));assert(!link.probe(21));link.pong(41);
 assert.equal(link.rtt,40);assert.equal(link.level(41),0);
 link.probe(100);link.pong(220);assert.equal(link.level(220),1);
 link.probe(300);assert.equal(link.level(850),3);link.pong(1080);
 assert.equal(link.level(1080),2);assert(link.estimate<100);
 link.probe(1100);link.pong(1140);
 assert(!link.frame(1200));assert.equal(link.level(1451),4);
 assert(link.frame(1460));assert.equal(link.level(1461),3);
 for(let t=1470;t<=2500;t+=20)assert(!link.frame(t));
 assert.equal(link.level(2500),0)
});
