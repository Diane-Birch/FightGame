'use strict';
const origin='';
function connect(tt,pref,restore,base=origin,onLogin=()=>{},wechat=false){
 if(!base)return;
 let expires=0,token,owner,revision,busy=false,pending=false,blocked=false;
 function post(path,data,callback){
  try{
   tt.request({url:base+'/cloud/'+path,method:'POST',data,
    header:{'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    success:r=>callback(r.statusCode,r.data),fail:()=>callback(0)})
  }catch{busy=false}
 }
 function remember(snapshot){
  tt.setStorageSync('pot2-cloud',JSON.stringify({owner,revision,snapshot}))
 }
 function login(){
  busy=true;
  try{
   tt.login({...(wechat?{}:{force:false}),fail:()=>{busy=false},success:r=>{
    if(!r.code){busy=false;return}
    post(wechat?'wx-login':'login',{code:r.code},(status,data)=>{
     busy=false;
     if(status!==200||!data?.owner||!data.token)return;
     token=data.token;expires=Date.now()+3500000;
     onLogin();
     try{
      const last=JSON.parse(tt.getStorageSync('pot2-cloud')||'{}');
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
  }catch{busy=false}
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
 return Object.assign(()=>{pending=true;flush()},{session:()=>{
  if(token&&Date.now()<expires)return {token,base};
  if(!busy)login();
 }})
}
module.exports={connect};
