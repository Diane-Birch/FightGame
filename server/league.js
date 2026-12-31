'use strict';
const {createHash}=require('node:crypto');

const {career}=require('../mini/duel');
function playerKey(key,mobile){
 return (mobile?'t':'w')+createHash('sha256').update(key).digest('hex').slice(0,63)
}
function identity(msg,sessions,mobile){
 const session=sessions.get(msg.token);
 const key=mobile?(session?.until>Date.now()?'tt:'+session.id:null):
  typeof msg.guest==='string'&&/^[a-f0-9]{64}$/.test(msg.guest)?'web:'+msg.guest:null;
 return key&&playerKey(key,mobile)
}
function tier(points){
 return ['青铜','白银','黄金','铂金','钻石','宗师','拳王'][Math.min(6,Math.floor(points/100))]
}
function league(store){
 const rows=new Map(),names=new Map();
 // The wallet owns the name. A delayed startup read must never undo a rename.
 function publishName(owner,revision,nickname){
  if(!career.validName(nickname))return;
  const id=playerKey('tt:'+owner,true);
  if((names.get(id)?.revision??-1)<revision)names.set(id,{revision,nickname})
 }
 let loaded,writing=Promise.resolve();
 async function ready(){
  if(!loaded)loaded=(async()=>{
   if(store)for(const row of await store.ratings())rows.set(row.id,row);
   if(store?.nicknames)for(const r of await store.nicknames())publishName(r.player_id,r.revision,r.nickname)
  })().catch(e=>{loaded=null;throw e});
  await loaded;
  await writing
 }
 function get(id){return rows.get(id)||{id,points:0,wins:0,losses:0,skin:0}}
 function profile(id){
  const {points,wins,losses,skin}=get(id);
  const name=names.get(id)?.nickname||'拳手'+id.slice(1,7).toUpperCase();
  return {name,tier:tier(points),points,wins,losses,skin}
 }
 function personal(id){
  // A stable pseudonym lets the open data context recognise self after a
  // rename without treating two friends with identical names as one player.
  return {...profile(id),tag:id.slice(1,17)}
 }
 function board(id){
  const all=Array.from(rows.values()).filter(r=>r.id[0]===id[0]);
  return ['points','wins'].map(key=>{
   all.sort((a,b)=>b[key]-a[key]||b.points-a.points||b.wins-a.wins||a.losses-b.losses||a.id.localeCompare(b.id));
   return {position:all.findIndex(r=>r.id===id)+1,top:all.slice(0,5).map(r=>profile(r.id))}
  })
 }
 function settle(players,winner){
  const task=writing.then(async()=>{
   const updates=players.filter(p=>!p.bot).map(({id,skin},i)=>{
    const r=get(id),win=i===winner;
    return {id,skin,points:Math.max(0,r.points+(win?20:-10)),wins:r.wins+Number(win),losses:r.losses+Number(!win)}
   });
   if(store)await store.saveRatings(updates);
   for(const r of updates)rows.set(r.id,r);
   return updates.map(r=>personal(r.id))
  });
  writing=task.catch(()=>{});
  return task
 }
 return {ready,profile,personal,publishName,board,settle}
}
module.exports={league,identity};
