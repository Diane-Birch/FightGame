'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const WebSocket=require('ws');
const {Arena}=require('../mini/duel');
const {createServer,releaseBites}=require('./index');

async function fixture(t,opts={}){
  const server=createServer({intro:60,interval:100,...opts});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const host='127.0.0.1:'+server.address().port;
  const clients=[];
  t.after(()=>{
    for(const c of clients)c.terminate();
    server.close();
  });
  return async function connect(mobile=false){
    const ws=new WebSocket('ws://'+host+(mobile?'/arena/ranked':'/arena/v1'),{origin:mobile?'https://mini.invalid':'http://'+host});
    clients.push(ws);
    const pending=[];
    ws.on('message',bytes=>pending.push(JSON.parse(bytes)));
    await once(ws,'open');
    return {
      ws,host,
      send(type,data={}){ws.send(JSON.stringify({type,skin:0,...data}))},
      async read(type){
        const end=Date.now()+4000;
        while(Date.now()<end){
          const i=pending.findIndex(m=>type==='frame'?Array.isArray(m):m.type===type);
          if(i!==-1)return pending.splice(i,1)[0];
          await new Promise(r=>setTimeout(r,8));
        }
        assert.fail('timeout: '+type);
      }
    };
  }
}

test('jade joins a compatible room and old clients keep their two-fighter roster',async t=>{
  const connect=await fixture(t);
  const host=await connect(),old=await connect(),guest=await connect();
  host.send('create',{skin:2,roster:3});
  const {code}=await host.read('room');
  old.send('join',{code});await old.read('missing');
  guest.send('join',{code,roster:3});
  assert.deepEqual((await host.read('round')).skins,[2,0]);
  assert.deepEqual((await guest.read('round')).skins,[2,0])
});

test('both seats see cosmetic IDs, including fallback for old and invalid clients',async t=>{
  const connect=await fixture(t);
  for(const outfit of [undefined,55,26,'40',30.1,-1]){
    const a=await connect(),b=await connect();
    a.send('create',{outfit:34});
    const {code}=await a.read('room');
    b.send('join',{code,outfit});
    for(const peer of [a,b])assert.deepEqual((await peer.read('round')).outfits,[34,outfit===55?55:0])
  }
});

test('combo rules require support from both players',async t=>{
  const connect=await fixture(t);
  for(const supported of [true,false]){
    const a=await connect(),b=await connect();
    a.send('create',{comboRules:true});
    const {code}=await a.read('room');
    b.send('join',{code,comboRules:supported});
    for(const peer of [a,b])assert.equal((await peer.read('round')).comboRules,supported)
  }
});

test('round uses the slower tempo only when both clients support it',async t=>{
  const connect=await fixture(t);
  for(const [paced,doubleDash,comboV2,dodgeChoice,shieldLift=false,windup=0] of [[false,false,false,false],[true,false,false,false],[true,true,false,false],[true,true,true,false],[true,true,true,true],[true,true,true,true,true],[true,true,true,true,true,1]]){
    const a=await connect(),b=await connect();
    a.send('create',{comboRules:true,paced:true,doubleDash:true,comboV2:true,dodgeChoice:true,shieldLift:true,windup:1,p:4});
    const {code}=await a.read('room');
    b.send('join',{code,comboRules:true,paced,doubleDash,comboV2,dodgeChoice,shieldLift,windup});
    for(const peer of [a,b]){
      const round=await peer.read('round');
      assert.equal(round.paced,paced);
      assert.equal(round.doubleDash,doubleDash);
      assert.equal(round.comboV2,comboV2);
      assert.equal(round.dodgeChoice,dodgeChoice);
      assert.equal(round.shieldLift,shieldLift);
      assert.equal(round.windup,windup);
      assert.equal(round.p,1);
      assert.equal(round.comboRules,true)
    }
  }
});

test('ring and planted movement require both seats to opt in before joining',async t=>{
  const connect=await fixture(t);
  const rules={comboRules:true,paced:true,doubleDash:true,comboV2:true,dodgeChoice:true};
  const offers=[
    [true,true,true,true,true,true],[true,true,true,undefined,true,false],
    [true,true,undefined,true,true,false],[true,true,true,1,true,false],
    [true,null,true,true,false,false],[null,true,true,true,false,false],
    [1,true,true,true,false,false],[true,'true',true,true,false,false]
  ];
  for(const [host,guest,left,right,wide,plant] of offers){
    const a=await connect(),b=await connect();
    if(host!==null)a.send('rules',{wideRing:host,footwork:left});
    a.send('create',rules);
    const {code}=await a.read('room');
    a.send('rules',{wideRing:!host,footwork:!left}); // late offer must not change the room
    a.send('ping');await a.read('pong');
    if(guest!==null)b.send('rules',{wideRing:guest,footwork:right});
    b.send('join',{code,...rules});
    for(const c of [a,b]){
      const round=await c.read('round');
      assert.equal(round.wideRing,wide);assert.equal(round.footwork,plant);assert.equal(round.doubleDash,true)
    }
    a.ws.close();b.ws.close()
  }
});
test('one silent socket: only the active seat walks, even through prolonged contact',async t=>{
  const connect=await fixture(t);
  await Promise.all([0,1].map(async seat=>{
    const peers=[await connect(),await connect()],options={comboRules:true,paced:true};
    for(const c of peers)c.send('rules',{wideRing:true,footwork:true});
    peers[0].send('create',options);
    peers[1].send('join',{...options,code:(await peers[0].read('room')).code});
    const active=peers[seat],silent=peers[1-seat],sign=seat?-1:1;
    const round=await active.read('round');
    assert.equal(round.seat,seat);assert(round.footwork);
    await active.read('go');
    for(let n=0;n<120;n++){
      if(n%12===0)active.send('input',{x:sign,z:0,g:false});
      const pair=await silent.read('frame');
      assert.deepEqual(pair[1-seat],[0,0,false]);
      if(n>15)assert.equal(pair[seat][0],sign)
    }
    const {state}=await silent.read('sync'),f=state.p[1-seat];
    assert(Math.abs(f.x-sign*1.88)<1e-7&&Math.abs(f.z+sign*.25)<1e-7);
    assert.equal(f.speed,0);assert.equal(f.hp,state.maxHp);
    assert(Math.abs(state.p[seat].x-sign*.276)<.02,'walker stopped at body contact');
    for(const c of peers)c.ws.close()
  }))
});
test('mixed rooms use the lower parry rules version for both seats',async t=>{
  const connect=await fixture(t);
  const rules={comboRules:true,paced:true,doubleDash:true,comboV2:true,dodgeChoice:true,shieldLift:true,windup:1};
  for(const p of [2,3,4,5]){
    const a=await connect(),b=await connect();
    if(p===5)a.send('rules',{p});
    a.send('create',{...rules,p:Math.min(4,p)});
    const {code}=await a.read('room');
    b.send('rules',{p:5});
    b.send('join',{code,...rules,p:4});
    for(const peer of [a,b])assert.equal((await peer.read('round')).p,p)
  }
});

test('private room: missing code, full room, disconnect and new guest',async t=>{
  const connect=await fixture(t);
  const a=await connect(),b=await connect(),c=await connect();
  a.send('create');
  const {code}=await a.read('room');
  assert.match(code,/^[1-9][0-9]{5}$/);
  b.send('join',{code:'000000'});await b.read('missing');
  b.send('join',{code,skin:1});
  const x=await a.read('round'),y=await b.read('round');
  assert.deepEqual(x.skins,[0,1]);assert.equal(x.seat,0);assert.equal(y.seat,1);
  assert.equal(x.seed,y.seed);
  c.send('join',{code});await c.read('missing');
  b.ws.close();assert.equal((await a.read('left')).complete,false);
  c.send('queue');await c.read('waiting');
  a.send('queue');await c.read('round');
});

test('queue, identical mirror picks, real 2P hit, best-of-three and mutual rematch',async t=>{
  const connect=await fixture(t,{duration:1.35});
  const a=await connect(),b=await connect();
  a.send('queue');await a.read('waiting');b.send('queue');
  for(let i=1;i<=2;i++){
    const start=await a.read('round');
    assert.equal(start.round,i);
    assert.deepEqual(start.skins,[0,0]);
    await b.read('round');await b.read('go');
    a.send('score',{winner:0,hp:0});
    a.send('input',{x:100,z:0,g:false,a:'heavy'});
    b.send('input',{x:-1,z:0,g:false});
    await new Promise(r=>setTimeout(r,420));
    b.send('input',{x:-1,z:0,g:false,a:'heavy'});
    const state=(await a.read('sync')).state;
    assert.equal(state.winner,1);
    assert.equal(state.p[1].hp,125);
    assert.ok(state.p[0].hp<125);
    const score=await a.read('score');
    assert.deepEqual(score,await b.read('score'));
    assert.deepEqual(score.scores,[0,i]);assert.equal(score.done,i===2);
  }
  a.send('again');assert.equal((await b.read('vote')).seat,0);
  b.send('again');assert.deepEqual((await b.read('round')).scores,[0,0]);
});

test('a burst preserves the original stick, guard and all four button edges on the v1 wire',async t=>{
  const connect=await fixture(t);
  const a=await connect(),b=await connect();
  a.send('create');const {code}=await a.read('room');
  b.send('join',{code});
  const init=await a.read('round');
  assert.equal(init.ordered,true);assert.equal(init.biteCancel,true);
  await b.read('go');
  const edges=[[0,1,false,'dash'],[0,0,false,'jab'],[0,0,true,'guard'],[-1,0,false,'heavy']];
  for(const [x,z,g,action] of edges)b.send('input',{x,z,g,a:action});
  b.send('input',{x:0,z:0,g:false});
  const got=[];
  for(let frame=0;frame<36&&got.length<edges.length;frame++){
    const pair=await a.read('frame');
    assert.deepEqual(await b.read('frame'),pair);
    if(pair[1].length>3)got.push(pair[1])
  }
  assert.deepEqual(got,edges);
  assert.deepEqual((await a.read('frame'))[1],[0,0,false])
});

test('one v1 sync clears both interrupted bites without touching pending HP, RNG or cooldown',()=>{
  const game=new Arena([0,1],27);
  for(const f of game.p)f.eat={left:.35,k:6,x:f.x,z:f.z};
  game.p[0].cd=.3;
  assert.equal(releaseBites(game,[[0,0,false,'dash'],[0,0,true,'guard']]),false);
  assert.equal(game.slots(),2);
  const pair=[[0,0,false,'heavy'],[0,-1,false,'dash']];
  assert.equal(releaseBites(game,pair),true);
  assert.equal(game.slots(),0);assert.equal(game.seed,27);assert.equal(game.p[0].cd,.3);
  const old=new Arena([0,1],27);old.biteCancel=false;
  old.restore(JSON.parse(JSON.stringify(game)));old.frame(pair);
  game.frame(pair);
  assert.equal(old.p[0].atk.id,'heavy');assert.ok(old.p[1].dash);
  assert.deepEqual(JSON.parse(JSON.stringify(old.p)),JSON.parse(JSON.stringify(game.p)))
});

test('snapshot restores combo pointers, deterministic drops and guard for seat 2',()=>{
  const host=new Arena([0,1],17),guest=new Arena([0,1],17);
  const idle=[0,0,false];
  host.frame([idle,[0,0,true,'guard']]);
  assert.ok(host.p[1].guard>0);
  host.frame([idle,[0,0,false,'jab','jab']]);
  assert.ok(host.p[1].buffer.parent);
  guest.restore(JSON.parse(JSON.stringify(host)));
  assert.equal(guest.p[1].buffer.parent,guest.p[1].atk);
  for(let i=0;i<900;i++){
    const pair=[idle,i%90===0?[0,0,false,'dash']:idle];
    host.frame(pair);guest.frame(pair);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(guest)),JSON.parse(JSON.stringify(host)));
});

test('ranked: two wins, no client score, no rematch farming or double settlement',async t=>{
  const connect=await fixture(t,{duration:1.35});
  const a=await connect(),b=await connect(),c=await connect();
  const ga={guest:'a'.repeat(64)},gb={guest:'b'.repeat(64)};
  a.send('rank',ga);await a.read('waiting');await a.read('rating');
  c.send('queue');await c.read('waiting');
  b.send('rank',gb);await b.read('rating');
  for(let i=1;i<=2;i++){
    await b.read('round');await b.read('go');
    a.send('score',{winner:0,points:9000});
    b.send('input',{x:-1,z:0,g:false});
    await new Promise(r=>setTimeout(r,420));
    b.send('input',{x:-1,z:0,g:false,a:'heavy'});
    assert.deepEqual((await b.read('score')).scores,[0,i])
  }
  assert.equal((await b.read('rating')).me.points,20);
  assert.equal((await a.read('rating')).me.losses,1);
  a.ws.close();await b.read('left');
  const reader=await connect();reader.send('board',ga);
  const {lists,me}=await reader.read('board');
  for(const list of lists){
    assert.equal(list.position,2);assert.equal(list.top[0].wins,1);
    assert.equal(list.top.length,2);assert.equal(list.top[1].name,me.name)
  }
  assert.equal(me.points,0);assert.equal(me.id,undefined)
});

test('WeChat: authenticated private rooms, invitation, separate accounts and no rating',async t=>{
  const store={login:async id=>({id,revision:0}),ratings:async()=>[],put:async()=>true};
  const verify=(code,wechat)=>wechat?Buffer.from(code):null;
  const connect=await fixture(t,{store,verify});
  const a=await connect(true),b=await connect(true),c=await connect(true);
  c.send('create');assert.equal((await once(c.ws,'close'))[0],1008);
  async function login(code){
    const response=await fetch('http://'+a.host+'/cloud/wx-login',{method:'POST',
     headers:{'content-type':'application/json'},body:JSON.stringify({code})});
    assert.equal(response.status,200);
    return (await response.json()).token
  }
  const token=await login('player1');
  const pad={width:1280,stick:[135,567,1],jab:[1195,556,1],heavy:[1147,429,1],dash:[1064,581,1],super:[1031,457,1],guard:[953,549,1]};
  for(const [extra,status] of [[{},200],[{parry:[887,628,1]},200],[{parry:[0,0]},400],[{unknown:[0,0,1]},400]]){
    const save={skin:0,level:1,played:0,wins:0,best:0,pad:{...pad,...extra}};
    const res=await fetch('http://'+a.host+'/cloud/save',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({revision:0,save})});
    assert.equal(res.status,status);await res.json()
  }
  const rules={skin:2,roster:3,outfit:55,comboRules:true,paced:true,doubleDash:true,comboV2:true,dodgeChoice:true,shieldLift:true,windup:1,p:4};
  a.send('rules',{p:5});
  a.send('create',{token,...rules});const {code}=await a.read('room');
  b.send('join',{token,code});await b.read('missing');
  b.send('rules',{p:5});
  b.send('join',{token:await login('player2'),code,...rules});
  for(const peer of [a,b]){
    const round=await peer.read('round');
    assert.equal(round.shieldLift,true);assert.equal(round.windup,1);assert.equal(round.p,5)
  }
  await a.read('go');a.send('input',{x:0,z:0,g:false,a:'parry'});
  let received=false;
  for(let i=0;i<30&&!received;i++)received=(await b.read('frame'))[0][3]==='parry';
  assert(received);b.ws.close();await a.read('left');
  const reader=await connect(true);reader.send('board',{token});
  assert.equal((await reader.read('board')).me.points,0)
});

test('mobile names follow authenticated accounts across boards, ranked matches, rooms and renames',async t=>{
  const {identity}=require('./league');
  const key=id=>identity({token:'k'},new Map([['k',{id,until:Infinity}]]),true);
  const wallets=new Map();
  const store={
    login:async hash=>({id:hash[0],revision:0}),
    wardrobe:async id=>wallets.get(id)||{revision:0,wallet:null},
    dress:async(id,rev,wallet)=>{wallets.set(id,{revision:rev+1,wallet});return true},
    ratings:async()=>[1,2,3].map(id=>({id:key(id),points:30-id,wins:id,losses:0,skin:0})),
    nicknames:async()=>[{player_id:3,revision:1,nickname:'离线玩家'},{player_id:1,revision:1,nickname:'旧快照'}]
  };
  const connect=await fixture(t,{store,verify:async s=>Buffer.from([Number(s)]),moderate:async()=>true,intro:5000});
  const a=await connect(true),b=await connect(true);
  async function post(path,body,token){
    const res=await fetch('http://'+a.host+'/cloud/'+path,{method:'POST',
      headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)});
    return {status:res.status,...await res.json()}
  }
  const login=async code=>(await post('wx-login',{code})).token;
  const x=await login('1'),y=await login('2');
  const rename=(token,nickname,revision=0)=>post('wardrobe',{revision,wallet:{
    morel:false,legacy:false,jade:false,items:[],looks:[0,0,0],glove:0,nickname}},token);
  assert.equal((await rename(x,'赤松')).status,200);
  assert.equal((await rename(x,'火锅大王',1)).status,200);
  assert.equal((await rename(y,'小蓝莓')).status,200);
  assert.equal((await rename(x,'旧版重试',1)).status,409);
  async function board(token){
    const c=await connect(true);c.send('board',{token});return c.read('board')
  }
  const {me,lists}=await board(x);
  assert.equal(me.name,'火锅大王');
  assert.deepEqual(lists[0].top.map(r=>r.name),['火锅大王','小蓝莓','离线玩家']);
  assert.deepEqual(lists[1].top.map(r=>r.name),['离线玩家','小蓝莓','火锅大王']);
  assert(!lists[0].top.some(r=>r.id||r.tag||r.wallet));
  for(const peer of [a,b])peer.send('rules',{wideRing:true,footwork:true});
  a.send('rank',{token:x,name:'忽略',comboRules:true,paced:true});await a.read('waiting');
  b.send('rank',{token:y,comboRules:true,paced:true});
  for(const peer of [a,b]){
    const start=await peer.read('round');
    assert.deepEqual(start.names,['火锅大王','小蓝莓']);assert.equal(start.footwork,true)
  }
  a.ws.close();await b.read('left');
  assert.equal((await rename(x,'小蓝莓',2)).status,200);
  const mine=await board(x),other=await board(y);
  assert.equal(mine.me.tag,me.tag);assert.notEqual(mine.me.tag,other.me.tag);
  assert.equal(mine.me.name,other.me.name);
  const host=await connect(true),guest=await connect(true);
  host.send('create',{token:y});
  const {code}=await host.read('room');
  assert.equal((await rename(x,'新名A',3)).status,200);
  guest.send('join',{token:await login('1'),code});
  for(const peer of [host,guest])assert.deepEqual((await peer.read('round')).names,['小蓝莓','新名A'])
});

test('mobile: login required, identical accounts blocked, disconnect scored only after go',async t=>{
  const store={login:async id=>({id,revision:0}),ratings:async()=>[],saveRatings:async()=>{}};
  const connect=await fixture(t,{store,verify:async code=>Buffer.from(code)});
  const invalid=await connect(true);
  invalid.send('rank',{guest:'a'.repeat(64)});
  const invalidClose=await once(invalid.ws,'close');
  assert.equal(invalidClose[0],1008);assert.equal(String(invalidClose[1]),'login-required');
  async function login(code){
    const response=await fetch('http://'+invalid.host+'/cloud/login',{method:'POST',
     headers:{'content-type':'application/json'},body:JSON.stringify({code})});
    return {token:(await response.json()).token}
  }
  const a=await connect(true),b=await connect(true),duplicate=await connect(true);
  const credentials=await login('one');
  a.send('rank',credentials);await a.read('waiting');await a.read('rating');
  duplicate.send('rank',credentials);const duplicateClose=await once(duplicate.ws,'close');
  assert.equal(duplicateClose[0],1008);assert.equal(String(duplicateClose[1]),'already-playing');
  b.send('rank',await login('two'));await a.read('go');b.ws.close();
  assert.equal((await a.read('score')).forfeit,true);
  assert.equal((await a.read('rating')).me.points,20);
  const reader=await connect(true);reader.send('board',credentials);
  assert.equal((await reader.read('board')).lists[0].position,1)
});

test('ranked queue separates tiers and orders the two boards independently',async t=>{
  const {identity}=require('./league');
  const ga={guest:'a'.repeat(64)},gb={guest:'b'.repeat(64)};
  const id=msg=>identity(msg,new Map(),false);
  const store={ratings:async()=>[{id:id(ga),points:100,wins:5,losses:0,skin:1},
   {id:id(gb),points:90,wins:6,losses:3,skin:0}]};
  const connect=await fixture(t,{store});
  const a=await connect(),b=await connect(),c=await connect();
  a.send('rank',ga);await a.read('waiting');
  b.send('rank',gb);await b.read('waiting');
  c.send('board',ga);
  const {lists,me}=await c.read('board');
  assert.equal(me.tier,'白银');
  assert.deepEqual(lists.map(l=>l.position),[1,2])
});

test('automatic ranked opponent plays replicated inputs, awards a real account only',async t=>{
  // Give the player a lead before the short test round expires. Run real
  // frames, without depending on wall-clock delivery of a winning combo.
  const frameStep=Arena.prototype.frame;
  t.mock.method(Arena.prototype,'frame',function(inputs){
    if(!this.time)this.p[1].hp-=40;
    frameStep.call(this,inputs)
  });
  let saved={revision:0,wallet:null},rows=[];
  const store={login:async()=>({id:'42',revision:0}),ratings:async()=>[],saveRatings:async r=>{rows=r},
    wardrobe:async()=>structuredClone(saved),dress:async(id,revision,wallet)=>{
      assert.equal(id,'42');saved={revision:revision+1,wallet};return true
    }};
  const connect=await fixture(t,{fillMs:30,intro:25,interval:25,store,verify:async()=>Buffer.alloc(32),duration:1.35});
  const a=await connect(true);
  const response=await fetch('http://'+a.host+'/cloud/wx-login',{method:'POST',
    headers:{'content-type':'application/json'},body:JSON.stringify({code:'one'})});
  const {token,progression}=await response.json();assert.equal(progression,1);
  a.send('rules',{p:5,auto:true,growth:1,wideRing:true,footwork:true});
  a.send('rank',{token,skin:2,roster:3,comboRules:true,paced:true,doubleDash:true,comboV2:true,dodgeChoice:true,shieldLift:true,windup:1,p:4});
  await a.read('rating');assert.equal((await a.read('waiting')).fill,30);
  const r=await a.read('round');assert(r.bot&&r.wideRing&&r.footwork);assert.equal(r.seat,0);
  a.send('rules',{p:5,wideRing:false,footwork:false});
  await a.read('go');
  a.send('input',{x:1,z:0,g:false,a:'jab'});
  const frame=await a.read('frame');assert(Math.hypot(...frame[1].slice(0,2))>0);
  const first=await a.read('score');assert(!first.done);
  const next=await a.read('round');assert(next.bot&&next.wideRing&&next.footwork);
  const result=await a.read('score');assert(result.done);assert.equal(result.scores[0],2);
  const {me}=await a.read('rating');assert.equal(me.points,20);assert.equal(me.wins,1);
  const {gain}=await a.read('growth');assert.equal(gain.coins,150);assert.equal(gain.exp,50);
  assert.equal(saved.wallet.career.net2,50);assert.equal(rows.length,1);
  const b=await connect(true);b.send('board',{token});assert.equal((await b.read('board')).lists[0].top.length,1)
});
test('same tier human has priority over scheduled bot and cancelled queues never play',async t=>{
  const connect=await fixture(t,{fillMs:500});
  const a=await connect(),b=await connect();
  a.send('rules',{p:5,auto:true});a.send('rank',{guest:'a'.repeat(64)});
  await a.read('waiting');a.send('waitHuman');assert((await a.read('waiting')).human);
  b.send('rank',{guest:'b'.repeat(64)});
  assert.equal((await a.read('round')).bot,false);assert.equal((await b.read('round')).bot,false);
  const c=await connect();c.send('rules',{p:5,auto:true});c.send('rank',{guest:'c'.repeat(64)});
  await c.read('waiting');c.ws.close();await once(c.ws,'close')
});

test('two fresh WeChat accounts using the live rank packet share a human-only round',async t=>{
  const store={login:async id=>({id:id.toString(),revision:0}),ratings:async()=>[]};
  const connect=await fixture(t,{store,verify:(code,wx)=>wx?Buffer.from(code):null,fillMs:30,intro:1500});
  const a=await connect(true),b=await connect(true);
  async function join(client,code){
    const r=await fetch('http://'+client.host+'/cloud/wx-login',{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({code})});
    const {token}=await r.json();
    client.ws.send(JSON.stringify({type:'rules',p:5,auto:false,growth:1,wideRing:true}));
    client.ws.send(JSON.stringify({type:'rank',skin:0,outfit:55,roster:3,comboRules:true,paced:true,
      doubleDash:true,comboV2:true,dodgeChoice:true,shieldLift:true,windup:1,p:4,token}));
    assert.equal((await client.read('rating')).me.points,0)
  }
  await join(a,'first');
  assert.equal((await a.read('waiting')).fill,undefined);
  await new Promise(resolve=>setTimeout(resolve,100));
  await join(b,'second');
  const x=await a.read('round'),y=await b.read('round');
  assert.equal(x.bot,false);assert.equal(y.bot,false);
  assert.equal(x.seed,y.seed);assert.notEqual(x.seat,y.seat);
  assert(x.wideRing&&y.wideRing)
});

async function protectedRank(t,grace){
  const saved=[];
  const store={login:async hash=>({id:hash[0],revision:0}),ratings:async()=>[],saveRatings:async rows=>saved.push(rows)};
  const connect=await fixture(t,{store,verify:async code=>Buffer.from(code),grace});
  const a=await connect(true),b=await connect(true);
  async function login(code){
    const r=await fetch('http://'+a.host+'/cloud/wx-login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code})});
    return (await r.json()).token
  }
  const token=await login('one'),other=await login('two');
  for(const peer of [a,b])peer.send('rules',{resume:1});
  a.send('rank',{token});await a.read('waiting');b.send('rank',{token:other});
  const {ticket}=await a.read('round');
  assert(ticket&&ticket!==(await b.read('round')).ticket);
  await a.read('rating');await b.read('rating');await a.read('go');await b.read('go');
  return {connect,a,b,token,other,ticket,saved}
}

test('ranked resume freezes the clock, authenticates the seat and grants only one recovery per match',async t=>{
  const {connect,a,b,token,other,ticket,saved}=await protectedRank(t);
  a.send('input',{x:1,z:0,g:true});await a.read('frame');
  a.ws.terminate();
  assert.equal((await b.read('hold')).ms,10000);
  b.send('input',{x:1,z:0,g:true,a:'heavy'});
  for(const data of [{token:other,ticket},{token,ticket:'invalid'}]){
    const wrong=await connect(true);wrong.send('resume',data);
    assert.equal((await once(wrong.ws,'close'))[0],1008)
  }
  const blocked=await connect(true);blocked.send('rank',{token});
  assert.equal(String((await once(blocked.ws,'close'))[1]),'already-playing');
  await new Promise(resolve=>setTimeout(resolve,230));
  const re=await connect(true);
  re.send('resume',{token,ticket});
  const restored=await re.read('resumed');
  assert.deepEqual(restored,await b.read('resumed'));
  assert(restored.state.time<.2);
  assert.deepEqual(await re.read('frame'),[[0,0,false],[0,0,false]]);
  re.send('input',{x:0,z:1,g:false,a:'jab'});
  let pressed=false;
  for(let i=0;i<10&&!pressed;i++)pressed=(await re.read('frame'))[0][3]==='jab';
  assert(pressed);
  b.ws.terminate();
  assert.equal((await re.read('score')).forfeit,true);
  assert.equal((await re.read('rating')).me.points,20);
  assert.equal(saved.length,1)
});
test('ranked grace timeout settles exactly once and rejects a late reconnect',async t=>{
  const {connect,a,b,token,ticket,saved}=await protectedRank(t,120);
  a.ws.terminate();await b.read('hold');
  assert.equal((await b.read('score')).forfeit,true);
  assert.equal((await b.read('rating')).me.points,20);
  const late=await connect(true);late.send('resume',{token,ticket});
  assert.equal((await once(late.ws,'close'))[0],1008);assert.equal(saved.length,1)
});
test('a live but stuck connection can be replaced; an explicit concession never pauses',async t=>{
  const {connect,a,b,token,ticket}=await protectedRank(t);
  const closed=once(a.ws,'close');
  const re=await connect(true);re.send('resume',{token,ticket});
  await closed;await b.read('hold');await re.read('resumed');await b.read('resumed');
  assert.equal(a.ws.readyState,WebSocket.CLOSED);
  const next=await protectedRank(t);
  next.a.send('concede');
  assert.equal((await next.b.read('score')).forfeit,true)
});

test('bot rank can resume but a mixed client pair stays on the old protocol',async t=>{
 const store={login:async hash=>({id:hash[0],revision:0}),ratings:async()=>[],saveRatings:async()=>{}};
 const connect=await fixture(t,{store,verify:async code=>Buffer.from(code),fillMs:30});
 async function login(peer,code){
  const r=await fetch('http://'+peer.host+'/cloud/wx-login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code})});
  return (await r.json()).token
 }
 const a=await connect(true),token=await login(a,'a');
 a.send('rules',{resume:1,auto:true});a.send('rank',{token});
 const {ticket,bot}=await a.read('round');assert(ticket&&bot);await a.read('go');
 a.ws.terminate();
 const re=await connect(true);re.send('resume',{token,ticket});
 assert.equal((await re.read('resumed')).round,1);
 re.send('concede');await re.read('score');
 const b=await connect(true),c=await connect(true);
 b.send('rules',{resume:1});b.send('rank',{token:await login(b,'b')});await b.read('waiting');
 c.send('rank',{token:await login(c,'c')});
 assert.equal((await b.read('round')).ticket,undefined);await b.read('go');
 b.ws.terminate();assert.equal((await c.read('score')).forfeit,true)
});
