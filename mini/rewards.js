'use strict';
// A receipt identifies a task, never an amount supplied by a player.
const tasks=[
 ['初试身手','命中对手 1 次','hits',1,10],
 ['拳风渐起','累计命中 10 次','hits',10,20],
 ['连招入门','打出 3 连击','combo',3,30],
 ['火力全开','释放 1 次大招','casts',1,40],
 ['擂台亮相','完成 1 场对战','played',1,50],
 ['开门红','赢得 1 场对战','wins',1,60],
 ['今日拳王','累计赢得 3 场对战','wins',3,100]
];
const day=()=>Math.floor((Date.now()+28800000)/86400000);
const earnings=mask=>tasks.reduce((n,t,i)=>n+(mask&(1<<i)?t[4]:0),0);
const fields=['hits','combo','casts','played','wins'];
const limits=[10,3,1,1,3];
function normalize(raw,today=day()){
 const value=(k,max)=>Number.isInteger(raw?.[k])&&raw[k]>=0&&raw[k]<=max?raw[k]:0;
 const stamp=value('day',today),same=stamp===today;
 const j={day:today,bank:value('bank',1000000000),mail:value('mail',31),news:value('news',1),mask:0};
 fields.forEach((k,i)=>j[k]=same?value(k,limits[i]):0);
 if(same){
  tasks.forEach(([, ,k,n],i)=>{if(j[k]>=n)j.mask|=value('mask',127)&1<<i})
 }else if(stamp)j.bank+=earnings(value('mask',127));
 return j
}
function merge(local,remote){
 if(!local&&!remote)return;
 const a=normalize(local),b=normalize(remote);
 for(const k of fields)a[k]=Math.max(a[k],b[k]);
 a.mask|=b.mask;a.mail|=b.mail;
 a.news=Math.max(a.news,b.news);
 if(remote)a.bank=b.bank;
 return a
}
function advance(j,type,value){
 const next={...j};
 if(type==='impact'){
  next.hits=Math.min(10,j.hits+1);
  next.combo=Math.max(j.combo,Math.min(3,value||1))
 }else if(type==='super')next.casts=1;
 else if(type==='match'){
  next.played=1;
  if(value)next.wins=Math.min(3,j.wins+1)
 }
 return fields.some(k=>j[k]!==next[k])?next:null
}
module.exports={tasks,day,earnings,normalize,merge,advance};
