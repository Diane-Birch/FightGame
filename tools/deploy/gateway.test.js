'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {once}=require('node:events');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {generateKeyPairSync,sign,createHash}=require('node:crypto');
const {createServer}=require('../../server/index');
const gateway=require('./gateway.cjs');
test('release gateway verifies before queuing and drains only during the switch',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'fg-release-'));
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:3072});
 fs.mkdirSync(path.join(root,'inbox'));
 fs.writeFileSync(path.join(root,'key.json'),JSON.stringify(publicKey.export({format:'jwk'})));
 const state=(at,phase)=>fs.writeFileSync(path.join(root,'state.json'),JSON.stringify({at,phase,changed:Date.now()}));
 state(0,'ready');
 const deploy=gateway(root);
 const server=createServer({deploy});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>{server.close();fs.rmSync(root,{recursive:true,force:true})});
 const url='http://127.0.0.1:'+server.address().port+'/ops/game-release';
 const start=Date.now(),body=Buffer.from('test data');
 function proof(at){
  const msg='FG1.'+at+'.'+'a'.repeat(40)+'.'+createHash('sha256').update(body).digest('hex');
  return msg+'.'+sign('sha256',Buffer.from(msg),privateKey).toString('base64')
 }
 const send=async (header,data=body)=>(await fetch(url,{method:'POST',body:data,headers:{'X-FightGame-Release':header}})).status;
 assert.equal(await send('bad'),403);
 assert.equal(await send(proof(start-400000)),409);
 assert.equal(await send(proof(start),Buffer.from('changed')),400);
 assert.equal(await send(proof(start)),202);
 assert.equal((await (await fetch(url)).json()).pending,true);
 assert.equal(await send(proof(start+1)),423);
 assert.deepEqual(fs.readFileSync(path.join(root,'inbox','request.bin')),Buffer.concat([Buffer.from(proof(start)+'\n'),body]));
 state(start,'draining');assert(deploy.draining());
 state(start,'ready');assert(!deploy.draining());
 assert.equal(await send(proof(start)),409);
 assert.equal(await send(proof(start+1)),202)
});
