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

const empty={morel:false,legacy:false,jade:false,items:[],looks:[0,0,0],glove:0};
test('wardrobe merges purchases, serializes quick changes and isolates accounts',()=>{
 const memory={},requests=[];
 const wx={getStorageSync:k=>memory[k],setStorageSync:(k,v)=>memory[k]=v,
  login:o=>o.success({code:'test'}),request:o=>requests.push(o)};
 let w={...empty,items:['g1'],glove:1};const published=[];
 const login=(owner,wardrobe)=>{
  const client=connect(wx,{skin:0},()=>true,'https://test.invalid',undefined,true,
   {read:()=>w,restore:value=>w=value,published:name=>published.push(name)});
  respond(200,{token:'token',owner,profile:1,wardrobe,save:{skin:0},revision:1});
  return client
 };
 const respond=(statusCode,data)=>requests.shift().success({statusCode,data});
 const sync=login('a',{revision:0,wallet:null});
 assert.equal(requests[0].url,'https://test.invalid/cloud/wardrobe');
 const first=requests[0].data.wallet;
 sync.dress(JSON.stringify(w={...w,nickname:'小蓝莓',items:['g1','g5'],glove:5}));
 assert.equal(requests.length,1);
 respond(200,{revision:1,wallet:first});
 assert.equal(requests[0].data.wallet.glove,5);assert.equal(requests[0].data.wallet.nickname,'小蓝莓');
 respond(409,{revision:2,wallet:{...empty,jade:true,items:['s25']}});
 assert.deepEqual(requests[0].data.wallet.items,['g1','g5','s25']);
 respond(200,{revision:3,wallet:requests[0].data.wallet});
 assert.equal(w.jade,true);assert.equal(w.nickname,'小蓝莓');assert.deepEqual(published,['小蓝莓']);
 const a={revision:4,wallet:{...w,looks:[0,0,5]}};
 login('b',{revision:1,wallet:empty});assert.deepEqual(w,empty);
 login('a',a);assert.deepEqual(w,a.wallet);
 assert.equal(requests.length,0)
});
test('arena rewards arriving before a wallet acknowledgement survive pending offline changes',()=>{
 const {career}=require('../mini/duel'),{normalize,day}=require('../mini/rewards');
 let w={...empty,career:career.read(null,day()),journal:normalize()};
 const requests=[],memory={};
 const wx={getStorageSync:k=>memory[k],setStorageSync:(k,v)=>memory[k]=v,
  login:o=>o.success({code:'test'}),request:o=>requests.push(o)};
 const sync=connect(wx,{skin:0},()=>true,'https://test.invalid',undefined,true,
  {read:()=>w,restore:value=>w=value});
 const respond=(statusCode,data)=>requests.shift().success({statusCode,data});
 respond(200,{token:'token',owner:'a',progression:1,wardrobe:{revision:1,wallet:w},save:{skin:0},revision:1});
 const online=structuredClone(w);career.award(online.career,0,true,'rank');
 sync.dress(JSON.stringify(w={...w,journal:{...w.journal,hits:1}}));
 sync.credit({revision:2,wallet:online});
 respond(409,{revision:2,wallet:online});
 assert.equal(w.career.net0,50);assert.equal(w.journal.hits,1);
 assert.equal(requests.length,1);assert.equal(requests[0].data.revision,2);
 respond(200,{revision:3,wallet:w});
 sync.credit({revision:2,wallet:online});assert.equal(requests.length,0);
 assert.equal(career.balance(w),650)
});
test('reward receipts are idempotent across devices, legacy saves, retries and midnight',async t=>{
 let record={revision:0,wallet:null};
 const store={login:async()=>({id:1,revision:0}),wardrobe:async()=>record,
  dress:async(id,revision,wallet)=>{record={revision:revision+1,wallet};return true}};
 const server=createServer({store,verify:()=>Buffer.alloc(32),moderate:async()=>true});
 t.after(()=>server.close());server.listen(0,'127.0.0.1');await once(server,'listening');
 let token;
 async function post(path,data){
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/cloud/'+path,{method:'POST',
   headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(data)});
  return {...await r.json(),status:r.status}
 }
 const login=await post('wx-login',{code:'test'});assert.equal(login.profile,1);token=login.token;
 const send=(revision,journal)=>post('wardrobe',{revision,wallet:{...empty,journal}});
 const {normalize,day,merge}=require('../mini/rewards');
 const j=normalize(null,day()-1);
 assert.equal((await send(0,{...j,mask:1})).status,400);
 const first=await send(0,{...j,mask:1,hits:1,mail:3,bank:99999});
 assert.equal(first.wallet.journal.bank,0);assert.deepEqual(first.wallet.items,['g1']);
 const conflict=await send(0,j);assert.equal(conflict.status,409);
 const next=merge({...normalize(),hits:10,mask:2},conflict.wallet.journal);
 assert.equal(next.bank,10);
 const second=await send(1,next);assert.deepEqual(second.wallet.journal,next);
 const third=await send(2,{...normalize(),hits:1,mask:1,mail:7});
 assert.equal(third.wallet.journal.mask,3);assert.equal(third.wallet.journal.bank,10);
 const legacy=await send(3);assert.deepEqual(legacy.wallet,third.wallet);
 const {career}=require('../mini/duel');
 const initial=career.read(legacy.wallet,day());
 const submit=(revision,c,items=[])=>post('wardrobe',{revision,wallet:{...legacy.wallet,items,career:c}});
 assert.equal((await submit(4,{...initial,sign:2,last:day()})).status,422);
 assert.equal((await submit(4,{...initial,net0:900,netBank:9000},['s15'])).status,422);
 const receipt=await submit(4,{...initial,sign:1,last:day(),net0:900,netBank:9000});
 assert.equal(receipt.wallet.career.net0,0);assert.equal(receipt.wallet.career.netBank,0);
 assert.equal((await submit(5,{...receipt.wallet.career,sign:2})).status,422);
 assert.equal((await submit(4,initial)).status,409);
 assert.equal((await send(5)).status,422);
 assert.equal(record.wallet.career.sign,1);
 const rename=nickname=>post('wardrobe',{revision:5,wallet:{...record.wallet,nickname}});
 for(const bad of ['','bad name','123456789',null])assert.equal((await rename(bad)).status,400);
 assert.equal((await rename('大厨A1')).wallet.nickname,'大厨A1');
 const old={...record.wallet.career};delete old.legacyBonus;
 assert.equal((await submit(6,old)).wallet.nickname,'大厨A1');
 assert.equal((await submit(7,{...old,legacyBonus:400})).status,422)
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
 assert.deepEqual(a.wardrobe,{revision:0,wallet:null});
 const wallet={...empty,nickname:'菌子QA',jade:true,items:['s25','g5'],glove:5,looks:[0,0,5]};
 const wear=(revision,wallet)=>post('wardrobe',{revision,wallet},a.token);
 assert.equal((await post('wardrobe',{revision:0,wallet})).status,401);
 for(const bad of [{coins:3000},{items:[]},{glove:4},{looks:[3,0,5]},{items:['g5','s25','g5']}])
  assert.equal((await wear(0,{...wallet,...bad})).status,400);
 assert.equal((await wear(0,wallet)).revision,1);
 assert.equal((await wear(0,empty)).status,409);
 assert.deepEqual((await login('a')).wardrobe.wallet,wallet);
 assert.equal((await login('b')).wardrobe.wallet,null);
 const updated=await wear(1,empty);
 assert.deepEqual(updated.wallet.items,wallet.items);
 assert.equal(updated.wallet.jade,true);
 assert.equal(updated.wallet.glove,0);
 const journal={...require('../mini/rewards').normalize(),hits:1,mask:1,mail:7};
 assert.equal((await wear(2,{...empty,journal})).status,200);
 assert.deepEqual((await login('a')).wardrobe.wallet.journal,journal);
 assert.equal((await login('b')).wardrobe.wallet,null);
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
 const {league,identity}=require('./league'),first=league(store);
 const realId=(await store.login(keys.get('a'))).id;
 const publicId=identity({token:'t'},new Map([['t',{id:realId,until:Infinity}]]),true);
 const players=[...keys.values()].map((k,skin)=>({id:'t'+k.toString('hex').slice(1),skin}));
 await first.ready();
 await first.settle(players,0);
 await first.settle(players,1);
 const after=league(store);await after.ready();
 assert.equal(after.profile(publicId).name,'菌子QA');
 assert.equal(after.profile(players[0].id).points,10);
 assert.equal(after.profile(players[1].id).points,20);
 assert.equal(after.profile(players[1].id).losses,1)
});

test('a rejected game session can log in again without keeping the stale token',()=>{
 const requests=[];
 const wx={getStorageSync:()=>'',setStorageSync:()=>{},login:o=>o.success({code:'sample'}),request:o=>requests.push(o)};
 const sync=connect(wx,{skin:0},()=>true,'https://test.invalid',undefined,true);
 const accept=token=>requests.shift().success({statusCode:200,data:{owner:'same',save:{skin:0},token,revision:1}});
 accept('before');
 assert.equal(sync.session().token,'before');
 sync.renew();assert.equal(sync.session(),undefined);
 requests.shift().fail();assert.equal(sync.loginError(),'登录请求未连通');
 assert.equal(sync.session(),undefined);accept('after');
 assert.equal(sync.session().token,'after');assert.equal(sync.loginError(),'')
});

test('profile review is server-side, uses the session OpenID and cannot block unrelated wallet changes',async t=>{
 let current={revision:0,wallet:null};
 const store={login:async()=>({id:9,revision:0}),wardrobe:async()=>current,
  dress:async(_,revision,wallet)=>{current={revision:revision+1,wallet};return true}};
 const checked=[];
 const server=createServer({store,verify:()=>({hash:Buffer.alloc(32),openid:'session-only'}),
  moderate:async(id,name)=>{checked.push([id,name]);if(name==='超时')throw Error();return name==='蓝莓'}});
 t.after(()=>server.close());server.listen(0,'127.0.0.1');await once(server,'listening');
 let token;
 async function post(path,data){
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/cloud/'+path,{method:'POST',
   headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(data)});
  return {status:r.status,...await r.json()}
 }
 const auth=await post('wx-login',{code:'ok'});token=auth.token;
 assert(!JSON.stringify(auth).includes('session-only'));
 const edit=nickname=>post('wardrobe',{revision:current.revision,wallet:{...empty,nickname}});
 assert.equal((await edit('蓝莓')).status,200);
 assert.equal((await edit('拒绝')).status,403);
 assert.equal((await edit('超时')).status,503);
 assert.equal(current.wallet.nickname,'蓝莓');assert.equal(current.revision,1);
 assert.equal((await edit('蓝莓')).status,200);
 assert.deepEqual(checked,['蓝莓','拒绝','超时'].map(name=>['session-only',name]))
});
test('WeChat reviewer caches tokens, refreshes on expiry and rejects inconclusive content',async()=>{
 let fetched=0,decision='pass';
 const reviewer=require('./cloud').wechatReviewer(async(url,options)=>{
  const body=JSON.parse(options.body);
  if(url.endsWith('/stable_token'))return {ok:true,json:()=>({access_token:'stub'+(++fetched),expires_in:7200})};
  assert.equal(body.scene,1);assert.equal(body.version,2);assert.equal(body.openid,'mock');assert.equal(body.content,'甲');
  return {ok:true,json:()=>url.endsWith('stub1')?{errcode:42001}:{errcode:0,result:{suggest:decision}}}
 },{WX_APP_ID:'test',WX_APP_SECRET:'stub'});
 assert(await reviewer('mock','甲'));
 for(decision of ['review','risky'])assert.equal(await reviewer('mock','甲'),false);
 decision=null;await assert.rejects(reviewer('mock','甲'));assert.equal(fetched,2)
});
test('mobile name change publishes only after approval and keeps concurrent purchases',()=>{
 let w={...empty,nickname:'原名'},notice;
 const pending=[],names=[];
 const wx={login:o=>o.success({code:'a'}),request:o=>pending.push(o),getStorageSync:()=>'',setStorageSync:()=>{}};
 const client=connect(wx,{skin:0},()=>true,'https://test.invalid',undefined,true,
  {read:()=>w,restore:v=>w=v,published:name=>names.push(name)});
 const reply=(statusCode,data)=>pending.shift().success({statusCode,data});
 reply(200,{owner:'id',token:'ok',profile:1,save:{skin:0},revision:1,wardrobe:{wallet:w,revision:1}});
 client.rename('待审核',s=>notice=s);assert.equal(w.nickname,'原名');
 reply(403,{error:'nickname-rejected'});assert.match(notice,/未通过/);assert.equal(names.length,0);
 client.rename('新昵称',s=>notice=s);
 client.dress(JSON.stringify(w={...w,items:['g1'],glove:1}));
 reply(200,{wallet:pending[0].data.wallet,revision:2});
 assert.equal(w.nickname,'新昵称');assert.equal(w.glove,1);assert.deepEqual(names,['新昵称']);
 assert.equal(pending[0].data.wallet.nickname,'新昵称')
});
