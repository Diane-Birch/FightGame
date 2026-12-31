'use strict';
const origin='';
const {career}=require('./duel.js');
const rewards=require('./rewards.js');
// Keep test purchases independent of score/settings revisions and old clients.
// Persist the last acknowledged wallet with the local copy, including offline edits.
function closet(tt,ui,send){
 const key='pot2-role';
 let active;
 function local(k){
  try{return JSON.parse(tt.getStorageSync(k)||'{}')||{}}catch{return {}}
 }
 function combine(a,b,base){
  if(!a)return b;
  if(!b)return a;
  // Only override slots actually changed here. A second device may have
  // changed a different fighter while this device was offline.
  const looks=a.looks.map((v,i)=>base&&v!==base.looks[i]?v:b.looks[i]);
  const glove=base&&a.glove!==base.glove?a.glove:b.glove;
  const journal=rewards.merge(a.journal,b.journal);
  const growth=career.merge(a,b,base,rewards.day());
  const nickname=base&&a.nickname&&a.nickname!==base.nickname?a.nickname:b.nickname||a.nickname;
  return {...(nickname?{nickname}:{}),...(growth?{career:growth}:{}),morel:a.morel||b.morel,legacy:a.legacy||b.legacy,jade:a.jade||b.jade,...(journal?{journal}:{}),
   items:[...new Set([...a.items,...b.items])].sort(),looks,glove}
 }
 function equal(a,b){
  return a&&b&&a.nickname===b.nickname&&(a.career===b.career||a.career&&b.career&&Object.keys(a.career).every(k=>a.career[k]===b.career[k]))&&a.morel===b.morel&&a.legacy===b.legacy&&a.jade===b.jade&&a.glove===b.glove&&
   a.looks.join()===b.looks.join()&&a.items.length===b.items.length&&a.items.every(k=>b.items.includes(k))&&
   (a.journal===b.journal||a.journal&&b.journal&&Object.keys(a.journal).every(k=>a.journal[k]===b.journal[k]))
 }
 function persist(s,w){
  tt.setStorageSync(key,JSON.stringify({...w,owner:s.owner,synced:s.synced}))
 }
 function flush(s,retry=true){
  if(!s.progression&&s.wallet.career)return; // old server: retain pending local edits
  if(s.busy||s.revision===undefined)return;
  let wallet=s.wallet;
  if(!s.profile){
   // Older servers reject extra fields. Keep the nickname locally until upgrade.
   wallet={...wallet};delete wallet.nickname;
   if(wallet.career){wallet.career={...wallet.career};delete wallet.career.legacyBonus}
  }
  if(equal(wallet,s.synced))return;
  s.busy=true;
  send({revision:s.revision,wallet},(status,res)=>{
   if(s!==active)return;
   s.busy=false;
   if(res?.revision<s.revision){flush(s);return}
   if(res?.error?.startsWith('nickname-')&&wallet.nickname){
    // An older offline edit must not block future gifts or purchases.
    if(s.wallet.nickname===wallet.nickname){
     s.wallet={...s.wallet};
     if(s.synced?.nickname)s.wallet.nickname=s.synced.nickname;else delete s.wallet.nickname;
     persist(s,s.wallet);ui.restore(s.wallet)
    }
    flush(s);return
   }
   if(status===422){
    if(res.wallet){s.wallet=s.synced=res.wallet;s.revision=res.revision;persist(s,s.wallet);ui.restore(s.wallet)}
    return
   }
   if(status!==200&&status!==409)return;
   const base=status===200?wallet:s.synced||res.wallet;
   s.revision=res.revision;s.synced=res.wallet;
   s.wallet=combine(s.wallet,res.wallet,base);
   if(status===200&&res.wallet?.nickname&&res.wallet.nickname===s.wallet.nickname)
    ui.published?.(res.wallet.nickname);
   try{persist(s,s.wallet)}catch{return}
   if(!equal(s.wallet,ui.read()))ui.restore(s.wallet);
   if(status===200||retry)flush(s,status===200)
  })
 }
 function bind(data,previous){
  active=null;
  const entry=local(key),owner=data.owner,prior=entry.owner||previous;
  let w=ui.read(),last=entry.synced;
  if(prior&&prior!==owner){
   tt.setStorageSync(key+'-'+prior,JSON.stringify({...w,synced:last}));
   const saved=local(key+'-'+owner);
   last=saved.synced;
   delete saved.synced;
   w=saved.items?saved:null
  }
  const synced=data.wardrobe?.wallet;
  const wallet=combine(w,synced,last?.looks?last:null)||
   {morel:false,legacy:false,jade:false,items:[],looks:[0,0,0],glove:0};
  active={progression:data.progression,profile:data.profile,owner,wallet,synced,revision:data.wardrobe?.revision};
  persist(active,wallet);ui.restore(wallet);flush(active)
 }
 function dress(raw){
  const w=JSON.parse(raw);
  if(!active)return persist(local(key),w);
  persist(active,w);active.wallet=w;flush(active)
 }
 function credit(res){
  const s=active;
  if(!s||!res.wallet||res.revision<=s.revision)return;
  s.wallet=combine(s.wallet,res.wallet,s.synced);s.synced=res.wallet;s.revision=res.revision;
  ui.restore(s.wallet);
  try{persist(s,s.wallet)}catch{return}
  flush(s)
 }
 // Keep the proposed name out of local storage and friend data until approved.
 function rename(name,done){
  const s=active;
  if(!s?.profile||s.revision===undefined)return done('请先登录再改名');
  if(s.busy)return done('存档同步中，请稍后重试');
  const base=s.wallet;
  s.busy=true;
  send({revision:s.revision,wallet:{...base,nickname:name}},(status,res)=>{
   if(s!==active)return;
   s.busy=false;
   const ok=status===200&&res?.wallet?.nickname===name;
   if(ok||status===409&&res?.wallet){
    if(res.revision>=s.revision){
     s.wallet=combine(s.wallet,res.wallet,base);s.synced=res.wallet;s.revision=res.revision;
     ui.restore(s.wallet);
     try{persist(s,s.wallet)}catch{}
    }
    if(ok&&s.wallet.nickname===name)ui.published?.(name)
   }
   done(ok?'昵称已修改':status===403?'昵称未通过，请换一个':status===429?'改名过于频繁，请稍后重试':
    status===409?'存档已更新，请重试':'审核暂不可用，请稍后重试');
   if(status!==401)flush(s)
  })
 }
 return {bind,dress,credit,rename}
}
function connect(tt,pref,restore,base=origin,onLogin=()=>{},wechat=false,wardrobe){
 if(!base)return;
 let expires=0,token,owner,revision,busy=false,pending=false,blocked=false,loginError='';
 function post(path,data,callback){
  try{
   tt.request({url:base+'/cloud/'+path,method:'POST',data,
    header:{'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    success:r=>callback(r.statusCode,r.data),fail:()=>callback(0)})
  }catch{callback(0)}
 }
 const outfits=wardrobe&&closet(tt,wardrobe,(data,done)=>post('wardrobe',data,(status,result)=>{
  done(status,result);
  if(status===401&&!busy)login()
 }));
 function remember(snapshot){
  tt.setStorageSync('pot2-cloud',JSON.stringify({owner,revision,snapshot}))
 }
 function login(){
  busy=true;loginError='';
  const failed=msg=>{busy=false;loginError=msg};
  try{
   tt.login({...(wechat?{}:{force:false}),fail:()=>failed('微信登录失败'),success:r=>{
    if(!r.code)return failed('微信登录失败');
    post(wechat?'wx-login':'login',{code:r.code},(status,data)=>{
     busy=false;
     if(status!==200||!data?.owner||!data.token)return failed(!status?'登录请求未连通':status===401?'登录凭证无效':'登录服务暂不可用');
     token=data.token;expires=Date.now()+3500000;
     onLogin();
     try{
      const last=JSON.parse(tt.getStorageSync('pot2-cloud')||'{}');
      if(outfits)outfits.bind(data,last.owner);
      const switched=last.owner&&last.owner!==data.owner;
      const local=JSON.stringify(pref);
      const changed=pending||last.owner&&last.snapshot!==local;
      if(switched&&changed){blocked=true;return}
      owner=data.owner;revision=data.revision;
      if(switched||data.save&&!(changed&&last.revision===revision)){
       if(!switched&&changed){blocked=true;return}
       if(!restore(data.save||{})){blocked=true;return}
       const snapshot=JSON.stringify(pref);
       tt.setStorageSync('pot2',snapshot);
       remember(snapshot);
       pending=!data.save
      }else{
       remember(last.snapshot||'');
       pending=true
      }
      if(pending)flush()
     }catch{blocked=true}
    })
   }})
  }catch{failed('微信登录失败')}
 }
 function flush(){
  if(busy||blocked)return;
  if(!token)return login();
  busy=true;pending=false;
  const snapshot=JSON.stringify(pref);
  post('save',{revision,save:JSON.parse(snapshot)},(status,data)=>{
   busy=false;
   if(status===401){token=null;pending=true;return login()}
   if(status===409){blocked=true;return}
   if(status!==200){pending=true;return}
   revision=data.revision;
   try{remember(snapshot)}catch{blocked=true}
   if(pending)flush()
  })
 }
 login();
 return Object.assign(()=>{pending=true;flush()},{dress:outfits?.dress,credit:outfits?.credit,rename:outfits?.rename,
  loginError:()=>loginError,
  renew:()=>{token=null;expires=0;if(!busy)login()},
  session:()=>{
  if(token&&Date.now()<expires)return {token,base};
  if(!busy)login();
 }})
}
module.exports={connect};
