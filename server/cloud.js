'use strict';
const {career}=require('../mini/duel');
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
  async nicknames(){
   const [rows]=await pool.query("SELECT player_id,revision,JSON_UNQUOTE(JSON_EXTRACT(wallet,'$.nickname')) AS nickname FROM player_wardrobes WHERE JSON_CONTAINS_PATH(wallet,'one','$.nickname')");
   return rows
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
 const hash=createHash('sha256').update((wechat?'wx:':'')+appid+':'+data.openid).digest();
 return {hash,openid:wechat?data.openid:undefined}
}
// Keep OpenID in the login session only. Never log a URL, token or user text.
function wechatReviewer(request=fetch,env=process.env){
 let cached,until=0,pending;
 async function post(path,body){
  const r=await request('https://api.weixin.qq.com/'+path,{method:'POST',redirect:'error',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(3500)});
  if(!r.ok)throw Error('review service unavailable');
  return r.json()
 }
 async function token(){
  if(cached&&Date.now()<until)return cached;
  if(!pending)pending=post('cgi-bin/stable_token',{grant_type:'client_credential',appid:env.WX_APP_ID,
   secret:env.WX_APP_SECRET,force_refresh:false}).then(r=>{
    if(!r.access_token||!Number.isFinite(r.expires_in))throw Error('review token unavailable');
    until=Date.now()+Math.max(0,r.expires_in-300)*1000;
    return cached=r.access_token
   }).finally(()=>{pending=null});
  return pending
 }
 return async(openid,name)=>{
  if(!openid||!env.WX_APP_ID||!env.WX_APP_SECRET)throw Error('review unavailable');
  for(let attempt=0;attempt<2;attempt++){
   const key=await token();
   const r=await post('wxa/msg_sec_check?access_token='+encodeURIComponent(key),
    {version:2,scene:1,openid,content:name,nickname:name});
   if(!attempt&&[40001,40014,42001].includes(r.errcode)){
    if(cached===key)cached=null;
    continue
   }
   if(r.errcode===87014)return false;
   if(r.errcode!==0||!['pass','review','risky'].includes(r.result?.suggest))throw Error('review unavailable');
   return r.result.suggest==='pass'
  }
 }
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
// Only the server rolls settled days into the balance. Concurrent sessions
// submit receipts for the same seven tasks, never additive currency deltas.
function journalFor(j,old,today=Math.floor((Date.now()+28800000)/86400000)){
 if(!j)return old;
 const limits={hits:10,combo:3,casts:1,played:1,wins:3,mask:127,mail:31,news:1,bank:1000000000};
 if(Object.keys(j).length!==10||!Number.isSafeInteger(j.day)||j.day>today||j.day<today-1||
  Object.entries(limits).some(([k,v])=>!Number.isInteger(j[k])||j[k]<0||j[k]>v))return false;
 const complete=[j.hits>=1,j.hits>=10,j.combo>=3,j.casts,j.played,j.wins>=1,j.wins>=3];
 if(complete.some((ok,i)=>!ok&&(j.mask&1<<i))||j.mail&4&&!(j.mail&2))return false;
 const merged={...j,bank:old?.bank||0,mail:j.mail|(old?.mail||0),news:Math.max(j.news,old?.news||0)};
 if(old){
  if(old.day>j.day)return {...old,mail:merged.mail,news:merged.news};
  if(old.day===j.day){
   for(const k of ['hits','combo','casts','played','wins'])merged[k]=Math.max(old[k],j[k]);
   merged.mask|=old.mask
  }else merged.bank+=[10,20,30,40,50,60,100].reduce((n,v,i)=>n+(old.mask&1<<i?v:0),0)
 }
 return merged
}
function validWallet(w){
 if(w?.nickname!==undefined&&!career.validName(w.nickname))return false;
 if(!w||Object.keys(w).length!==(w.journal?7:6)+(w.career?1:0)+(w.nickname?1:0)||!['morel','legacy','jade'].every(k=>typeof w[k]==='boolean'))return false;
 const {items,looks,glove}=w;
 if(!Array.isArray(items)||items.length>14||new Set(items).size!==items.length||
    !items.every(k=>typeof k==='string'&&/^(g[1-5]|s[0-2][3-5])$/.test(k)))return false;
 return Array.isArray(looks)&&looks.length===3&&looks.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=5&&(n<3||items.includes('s'+i+n)))&&
  Number.isInteger(glove)&&(glove===0||items.includes('g'+glove))
}
// Only the server can mint online experience, first wins and ranked coins.
// Solo progress is an offline save, with a bounded daily coin allowance.
function reconcile(w,old,today){
 if(!w.career)return !old?.career;
 if(!w.journal||typeof w.career!=='object'||Array.isArray(w.career))return false;
 const prev=career.read(old,today),c=career.read(w,today);
 if(w.career.legacyBonus===undefined)w.career.legacyBonus=prev.legacyBonus;
 c.legacyBonus=prev.legacyBonus;
 if(Object.keys(c).length!==Object.keys(w.career).length||c.day!==today||
   Object.keys(c).some(k=>c[k]!==w.career[k])||c.soloGold>150)return false;
 c.free=prev.free;
 c.soloBank=prev.soloBank;
 for(const k of career.netKeys)c[k]=prev[k];
 const same=c.sign===prev.sign&&c.last===prev.last;
 const checkin=c.sign===prev.sign+1&&c.last===today&&prev.last<today;
 if(!same&&!checkin)return false;
 for(const k of ['xp0','xp1','xp2','falls','pots','parries','dryBest','clutch','soloGold'])c[k]=Math.max(prev[k],c[k]);
 for(const g of career.gifts.slice(0,c.sign))if(typeof g==='string'&&!w.items.includes(g))w.items.push(g);
 if(w.legacy&&!old?.legacy&&!old?.morel&&old?.career)return false;
 w.career=c;
 return career.balance(w)>=0
}
async function credit(store,id,skin,won,kind){
 for(let attempt=0;attempt<5;attempt++){
  const {revision,wallet}=await store.wardrobe(id);
  const today=Math.floor((Date.now()+28800000)/86400000);
  const w=wallet||{morel:false,jade:false,legacy:false,looks:[0,0,0],items:[],glove:0};
  w.career=career.read(w,today);
  let gain;
  if(kind==='forfeit'){
   w.career.streak=won?w.career.streak+1:0;
   w.career.best=Math.max(w.career.best,w.career.streak)
  }else gain=career.award(w.career,skin,won,kind);
  if(await store.dress(id,revision,w))return {revision:revision+1,wallet:w,gain}
 }
 throw Error('Wardrobe conflict')
}
function cloudApi(store,verify=exchange,sessions=new Map(),publishName,moderate=wechatReviewer()){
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
    const verified=await verify(data.code,wechat);
    if(!verified)return reply(401);
    const hash=verified.hash||verified;
    const {id,revision,save}=await store.login(hash);
    const wardrobe=store.wardrobe?await store.wardrobe(id):undefined;
    if(wardrobe?.wallet?.nickname)publishName?.(id,wardrobe.revision,wardrobe.wallet.nickname);
    const token=randomBytes(32).toString('hex');
    sessions.set(token,{id,until:now+3600000,wechat,openid:verified.openid});
    return reply(200,{progression:1,profile:1,token,owner:hash.toString('hex'),revision,save,wardrobe})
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
    const journal=journalFor(wallet.journal,old?.journal);
    if(journal===false)return reply(400);
    if(journal)wallet.journal=journal;
    if(old){
     if(old.nickname&&!wallet.nickname)wallet.nickname=old.nickname;
     for(const flag of ['morel','legacy','jade'])wallet[flag]||=old[flag];
     wallet.items=[...new Set([...old.items,...wallet.items])]
    }
    if(journal?.mail&2&&!wallet.items.includes('g1'))wallet.items.push('g1');
    if(!reconcile(wallet,old,Math.floor((now+28800000)/86400000)))return reply(422,current);
    if(session.wechat&&wallet.nickname&&wallet.nickname!==old?.nickname){
     if(!session.window||now-session.window>=60000){session.window=now;session.attempts=0}
     if(++session.attempts>8)return reply(429,{error:'nickname-limit'});
     try{
      if(!await moderate(session.openid,wallet.nickname))return reply(403,{error:'nickname-rejected'})
     }catch{return reply(503,{error:'nickname-unavailable'})}
    }
    if(!await store.dress(session.id,revision,wallet))return reply(409,await store.wardrobe(session.id));
    if(wallet.nickname)publishName?.(session.id,revision+1,wallet.nickname);
    return reply(200,{revision:revision+1,wallet})
   }
   if(!valid(data.save))return reply(400);
   if(!await store.put(session.id,data.revision,data.save))return reply(409);
   reply(200,{revision:data.revision+1})
  }catch{reply(503)}
 }
}
module.exports={openStore,cloudApi,credit,wechatReviewer};
