'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {randomBytes}=require('node:crypto');
const {createServer}=require('./index');
const {openStore}=require('./cloud');
const {connect}=require('../mini/cloud');

test('cloud client keeps local data offline and serializes saves',()=>{
 const memory={},requests=[];
 const tt={getStorageSync:k=>memory[k],setStorageSync:(k,v)=>memory[k]=v,
  login:o=>o.success({code:'test'}),request:o=>requests.push(o)};
 const pref={played:1};
 assert.equal(connect(tt,pref,()=>{}),undefined);
 const sync=connect(tt,pref,()=>true,'https://test.invalid');
 const respond=(statusCode,data)=>requests.shift().success({statusCode,data});
 respond(200,{owner:'a',token:'test',revision:0,save:null});
 pref.played++;sync();
 assert.equal(requests.length,1);
 assert.equal(requests[0].data.save.played,1);
 respond(200,{revision:1});
 assert.equal(requests[0].data.revision,1);
 respond(409);sync();
 assert.equal(requests.length,0);
 assert.equal(pref.played,2)
});

test('WeChat login uses its own endpoint and existing save revision protocol',()=>{
 const requests=[];
 const wx={getStorageSync:()=>'',setStorageSync:()=>{},
  login:o=>{assert.equal('force' in o,false);o.success({code:'sample-code'})},request:o=>requests.push(o)};
 const sync=connect(wx,{skin:0},()=>true,'https://test.invalid',undefined,true);
 assert.equal(requests[0].url,'https://test.invalid/cloud/wx-login');
 assert.deepEqual(requests[0].data,{code:'sample-code'});
 requests[0].success({statusCode:200,data:{owner:'someone',token:'session',revision:0}});
 assert.equal(sync.session().token,'session');
 assert.equal(requests[1].url,'https://test.invalid/cloud/save');
 assert.equal(requests[1].header.Authorization,'Bearer session')
});

test('MySQL login, isolation, revisions, validation and arena storage',{skip:!process.env.TEST_MYSQL_PORT},async t=>{
 const store=await openStore({DB_NAME:'fightgame_test',DB_USER:'root',DB_PORT:process.env.TEST_MYSQL_PORT});
 const keys=new Map([['a',randomBytes(32)],['b',randomBytes(32)]]);
 const server=createServer({store,verify:code=>keys.get(code)});
 t.after(async()=>{server.close();await store.close()});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 async function post(path,body,token=''){
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/cloud/'+path,{
   method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json',authorization:'Bearer '+token}});
  return {status:r.status,...await r.json()}
 }
 const login=code=>post('login',{code});
 assert.equal((await login('invalid')).status,401);
 const a=await login('a');
 assert.equal(a.revision,0);
 const save={skin:0,level:2,played:3,wins:2,best:12,music:false};
 assert.equal((await post('save',{revision:0,save})).status,401);
 assert.equal((await post('save',{revision:0,save:{...save,wins:4}},a.token)).status,400);
 const put=revision=>post('save',{revision,save},a.token);
 assert.equal((await put(0)).revision,1);
 assert.equal((await put(0)).status,409);
 assert.equal((await put(1)).revision,2);
 assert.deepEqual((await login('a')).save,save);
 assert.equal((await login('b')).save,null);
 const [result]=await store.match({players:[{skin:0},{skin:1}],scores:[2,1],round:3});
 assert.equal(result.affectedRows,1);
 const {league}=require('./league'),first=league(store);
 const players=[...keys.values()].map((k,skin)=>({id:'t'+k.toString('hex').slice(1),skin}));
 await first.ready();
 await first.settle(players,0);
 await first.settle(players,1);
 const after=league(store);await after.ready();
 assert.equal(after.profile(players[0].id).points,10);
 assert.equal(after.profile(players[1].id).points,20);
 assert.equal(after.profile(players[1].id).losses,1)
});
