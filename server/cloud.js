'use strict';
const mysql=require('mysql2/promise');
const {createHash,randomBytes}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');

async function openStore(env=process.env){
 const pool=mysql.createPool({host:'127.0.0.1',port:Number(env.DB_PORT||3306),
  user:env.DB_USER,password:env.DB_PASSWORD,database:env.DB_NAME,
  connectionLimit:4,queueLimit:32,charset:'utf8mb4',supportBigNumbers:true,bigNumberStrings:true});
 try{
  const sql=fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8');
  for(const q of sql.split(';'))if(q.trim())await pool.query(q);
 }catch(e){await pool.end();throw e}
 async function wardrobe(id){
  const [[row]]=await pool.execute('SELECT revision,wallet FROM player_wardrobes WHERE player_id=?',[id]);
  return row||{revision:0,wallet:null}
 }
 return {
  close:()=>pool.end(),
  wardrobe,
  async dress(id,revision,wallet){
   const args=[JSON.stringify(wallet),id];
   try{
    const [r]=revision?await pool.execute('UPDATE player_wardrobes SET wallet=?,revision=revision+1 WHERE player_id=? AND revision=?',[...args,revision]):
     await pool.execute('INSERT INTO player_wardrobes(wallet,player_id,revision) VALUES(?,?,1)',args);
    return r.affectedRows===1
   }catch(e){if(e.code==='ER_DUP_ENTRY')return false;throw e}
  },
  async login(hash){
   await pool.execute('INSERT INTO players (identity_hash) VALUES (?) ON DUPLICATE KEY UPDATE last_login=CURRENT_TIMESTAMP',[hash]);
   const [[row]]=await pool.execute('SELECT p.id,s.revision,s.settings,s.played,s.wins,s.best FROM players p LEFT JOIN solo_saves s ON p.id=s.player_id WHERE p.identity_hash=?',[hash]);
   return {id:row.id,revision:row.revision||0,save:row.revision?{...row.settings,played:row.played,wins:row.wins,best:row.best}:null}
  },
  async put(id,revision,{played,wins,best,...settings}){
   const args=[played,wins,best,JSON.stringify(settings),id];
   try{
    const [r]=revision?await pool.execute('UPDATE solo_saves SET played=?,wins=?,best=?,settings=?,revision=revision+1 WHERE player_id=? AND revision=? AND played<=? AND wins<=? AND best<=?',[...args,revision,played,wins,best]):
     await pool.execute('INSERT INTO solo_saves(played,wins,best,settings,player_id,revision) VALUES(?,?,?,?,?,1)',args);
    return r.affectedRows===1
   }catch(e){if(e.code==='ER_DUP_ENTRY')return false;throw e}
  },
  async ratings(){
   const [rows]=await pool.query('SELECT id,skin,points,wins,losses FROM arena_ratings');
   return rows
  },
  saveRatings:rows=>pool.query(
   'INSERT INTO arena_ratings(id,skin,points,wins,losses) VALUES ? ON DUPLICATE KEY UPDATE skin=VALUES(skin),points=VALUES(points),wins=VALUES(wins),losses=VALUES(losses)',
   [rows.map(r=>[r.id,r.skin,r.points,r.wins,r.losses])]),
  match:m=>pool.execute('INSERT INTO arena_matches(skin_a,skin_b,score_a,score_b,rounds) VALUES(?,?,?,?,?)',[...m.players.map(p=>p.skin),...m.scores,m.round])
 }
}

async function exchange(code,wechat){
 const appid=wechat?process.env.WX_APP_ID:process.env.DY_APP_ID;
 const secret=wechat?process.env.WX_APP_SECRET:process.env.DY_SECRET;
 if(!appid||!secret)throw Error('missing credentials');
 const url=new URL(wechat?'https://api.weixin.qq.com/sns/jscode2session':'https://minigame.zijieapi.com/mgplatform/api/apps/jscode2session');
 url.search=new URLSearchParams(wechat?{appid,secret,js_code:code,grant_type:'authorization_code'}:{appid,secret,code});
 const response=await fetch(url,{signal:AbortSignal.timeout(5000),redirect:'error'});
 if(!response.ok)throw Error('login unavailable');
 const data=await response.json();
 if((wechat?data.errcode!==undefined&&data.errcode!==0:data.error!==0)||typeof data.openid!=='string'||!data.openid)return null;
 return createHash('sha256').update((wechat?'wx:':'')+appid+':'+data.openid).digest()
}
function valid(s){
 if(!s||![0,1,2].includes(s.skin)||![0,1,2].includes(s.level))return false;
 const flags=['audio','music','reduce','finishCam','slowMo','hd'];
 if(!['played','wins','best'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0&&s[k]<=2147483647)||s.wins>s.played)return false;
 if(!Object.keys(s).every(k=>['skin','level','played','wins','best','pad',...flags].includes(k)))return false;
 if(!flags.every(k=>s[k]===undefined||typeof s[k]==='boolean'))return false;
 if(s.pad===undefined)return true;
 const pad=s.pad;
 const controls=['stick','jab','heavy','dash','super','guard'];
 if(pad&&Object.hasOwn(pad,'parry'))controls.push('parry');
 return pad&&Number.isFinite(pad.width)&&pad.width>=1280&&pad.width<=1692&&Object.keys(pad).length===controls.length+1&&
  controls.every(k=>Array.isArray(pad[k])&&pad[k].length===3&&pad[k].every(v=>Number.isFinite(v)&&Math.abs(v)<2000))
}
// Test currency is derived from owned IDs. Never accept an arbitrary balance.
function validWallet(w){
 if(!w||Object.keys(w).length!==6||!['morel','legacy','jade'].every(k=>typeof w[k]==='boolean'))return false;
 const {items,looks,glove}=w;
 if(!Array.isArray(items)||items.length>14||new Set(items).size!==items.length||
    !items.every(k=>typeof k==='string'&&/^(g[1-5]|s[0-2][3-5])$/.test(k)))return false;
 return Array.isArray(looks)&&looks.length===3&&looks.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=5&&(n<3||items.includes('s'+i+n)))&&
  Number.isInteger(glove)&&(glove===0||items.includes('g'+glove))
}
function cloudApi(store,verify=exchange,sessions=new Map()){
 let reset=0,count=0;
 return async(req,res)=>{
  const reply=(status,body={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body))};
  try{
   if(req.method!=='POST')return reply(405);
   if(!/^application\/json\b/i.test(req.headers['content-type']||''))return reply(415);
   let raw='';
   req.setEncoding('utf8');
   for await(const chunk of req){raw+=chunk;if(raw.length>4096)return reply(413)}
   let data;try{data=JSON.parse(raw)}catch{return reply(400)}
   const now=Date.now();
   const wechat=req.url==='/cloud/wx-login';
   if(wechat||req.url==='/cloud/login'){
    if(typeof data?.code!=='string'||!data.code||data.code.length>512)return reply(400);
    if(now>reset){reset=now+60000;count=0;for(const [k,v] of sessions)if(v.until<=now)sessions.delete(k)}
    if(++count>120||sessions.size>=4096)return reply(429);
    const hash=await verify(data.code,wechat);
    if(!hash)return reply(401);
    const {id,revision,save}=await store.login(hash);
    const wardrobe=store.wardrobe?await store.wardrobe(id):undefined;
    const token=randomBytes(32).toString('hex');
    sessions.set(token,{id,until:now+3600000});
    return reply(200,{token,owner:hash.toString('hex'),revision,save,wardrobe})
   }
   if(req.url!=='/cloud/save'&&req.url!=='/cloud/wardrobe')return reply(404);
   const session=sessions.get(/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1]);
   if(!session||session.until<=now)return reply(401);
   if(!Number.isSafeInteger(data?.revision)||data.revision<0)return reply(400);
   if(req.url==='/cloud/wardrobe'){
    const {revision,wallet}=data;
    if(!validWallet(wallet))return reply(400);
    const current=await store.wardrobe(session.id),old=current.wallet;
    if(revision!==current.revision)return reply(409,current);
    if(old){
     for(const flag of ['morel','legacy','jade'])wallet[flag]||=old[flag];
     wallet.items=[...new Set([...old.items,...wallet.items])]
    }
    if(!await store.dress(session.id,revision,wallet))return reply(409,await store.wardrobe(session.id));
    return reply(200,{revision:revision+1,wallet})
   }
   if(!valid(data.save))return reply(400);
   if(!await store.put(session.id,data.revision,data.save))return reply(409);
   reply(200,{revision:data.revision+1})
  }catch{reply(503)}
 }
}
module.exports={openStore,cloudApi};
