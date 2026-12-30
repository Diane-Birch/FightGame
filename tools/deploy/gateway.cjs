// Installed separately, read-only to the game account. No commands or paths in requests.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createPublicKey,verify,createHash}=require('node:crypto');
const limit=16*1024*1024;
module.exports=function gateway(root=__dirname){
 const key=createPublicKey({key:JSON.parse(fs.readFileSync(path.join(root,'key.json'),'utf8')),format:'jwk'});
 const state=()=>JSON.parse(fs.readFileSync(path.join(root,'state.json'),'utf8'));
 const inbox=path.join(root,'inbox','request.bin');
 function pending(){
  if(!fs.existsSync(inbox))return false;
  const fd=fs.openSync(inbox,'r'),prefix=Buffer.alloc(17);
  try{fs.readSync(fd,prefix,0,17,0)}finally{fs.closeSync(fd)}
  const at=Number(prefix.toString('ascii',4));
  return at>state().at&&Math.abs(at-Date.now())<300000
 }
 let uploading=false;
 const draining=()=>{
  try{const s=state();return s.phase==='draining'&&Date.now()-s.changed<90000}catch{return true}
 };
 async function handle(req,res,busy){
  const reply=(code,value={})=>res.writeHead(code,{'Cache-Control':'no-store','Content-Type':'application/json'}).end(JSON.stringify(value));
  let owner=false;
  try{
   const s=state();
   if(req.method==='GET')return reply(200,{...s,busy,pending:pending()});
   if(req.method!=='POST')return reply(405);
   const proof=req.headers['x-fightgame-release']||'';
   const parts=/^(FG1\.(\d{13})\.([a-f0-9]{40})\.([a-f0-9]{64}))\.([A-Za-z0-9+/]{512})$/.exec(proof);
   if(!parts||!verify('sha256',Buffer.from(parts[1]),key,Buffer.from(parts[5],'base64')))return reply(403);
   const at=Number(parts[2]);
   if(at<=s.at||Math.abs(Date.now()-at)>240000)return reply(409);
   if(busy||uploading||draining()||pending())return reply(423);
   const size=Number(req.headers['content-length']);
   if(!(size>0&&size<=limit))return reply(413);
   uploading=owner=true;
   req.setTimeout(45000,()=>req.destroy());
   const chunks=[Buffer.from(proof+'\n')],hash=createHash('sha256');
   for await(const chunk of req){chunks.push(chunk);hash.update(chunk)}
   if(hash.digest('hex')!==parts[4])return reply(400);
   if(state().at>=at||draining())return reply(409);
   fs.writeFileSync(inbox+'.tmp',Buffer.concat(chunks));
   fs.renameSync(inbox+'.tmp',inbox);
   return reply(202,{at})
  }catch{if(!res.headersSent)reply(503)}
  finally{if(owner)uploading=false}
 }
 return {handle,draining}
};
