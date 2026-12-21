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
  return async function connect(){
    const ws=new WebSocket('ws://'+host+'/arena/v1',{origin:'http://'+host});
    clients.push(ws);
    const pending=[];
    ws.on('message',bytes=>pending.push(JSON.parse(bytes)));
    await once(ws,'open');
    return {
      ws,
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
