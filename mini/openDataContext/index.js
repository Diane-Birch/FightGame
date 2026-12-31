'use strict';
// No friend identifiers, names or raw data cross back to the main context.
const canvas=wx.getSharedCanvas(),ctx=canvas.getContext('2d');
let request=0;
function text(x,y,value,size,color='#ffe8be'){
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
 ctx.font='bold '+size*2+'px sans-serif';ctx.fillText(String(value),x*2,y*2)
}
function clear(){
 ctx.clearRect(0,0,canvas.width,canvas.height)
}
function message(s){clear();text(494,184,s,27)}
function parse(raw){
 try{
  const r=JSON.parse(raw);
  if(typeof r.name!=='string'||!r.name||r.name.length>8||typeof r.tier!=='string'||!r.wins&&!r.losses||
     ![r.points,r.wins,r.losses].every(n=>Number.isSafeInteger(n)&&n>=0))return;
  return r
 }catch{}
}
function render(data,tab,me){
 const rows=[];
 for(const f of data){
  const entry=f.KVDataList?.find(v=>v.key==='arenaV1'),r=parse(entry?.value);
  if(!r)continue;
  // Old arenaV1 records only had the generated name, never a custom alias.
  if(me&&(me.tag&&r.tag?me.tag===r.tag:r.name===(me.tag?'拳手'+me.tag.slice(0,6).toUpperCase():me.name)))continue;
  rows.push(r)
 }
 if(me)rows.push(me);
 const key=tab?'wins':'points';
 rows.sort((a,b)=>b[key]-a[key]||b.points-a.points||b.wins-a.wins||a.losses-b.losses||a.name.localeCompare(b.name));
 clear();
 const gold='#ffcc78',ivory='#ffe8be';
 function row(r,i,place){
  const y=32+i*67;
  // Match the enamel and the recessed gold lip of the main board.
  const top=(y-28)*2;
  ctx.fillStyle='#170d17';ctx.fillRect(0,top+3,1976,116);
  ctx.fillStyle=i===5?'#0c5b60':'#0b2534';ctx.fillRect(0,top,1976,108);
  ctx.fillStyle=i===5?'#f6bd71':'#875839';ctx.fillRect(0,top,1976,3);
  ctx.fillStyle=place<=3?gold:'#306474';ctx.fillRect(0,top,10,108);
  text(63,y,place,27,place<=3?gold:ivory);
  text(264,y,i===5?'我 · '+r.name:r.name,23);
  text(528,y,r.tier,25,gold);
  text(692,y,r.wins+' 胜 '+r.losses+' 负',23,tab?gold:ivory);
  text(884,y,r.points+' 分',25,tab?ivory:gold)
 }
 rows.slice(0,5).forEach((r,i)=>row(r,i,i+1));
 if(rows.length===(me?1:0))text(494,182,'暂无其他好友战绩，邀请好友参加真人排位',25);
 if(me)row(me,5,rows.indexOf(me)+1);
 else text(494,365,'完成真人排位后即可上榜',23,gold)
}
wx.onMessage(m=>{
 if(m.type!=='board')return;
 const id=++request;
 message('正在获取好友战绩…');
 const fail=()=>{if(id===request)message('好友榜暂不可用，请稍后刷新')};
 const timer=setTimeout(fail,8500);
 try{
  wx.getFriendCloudStorage({keyList:['arenaV1'],success:r=>{
   clearTimeout(timer);
   if(id===request)render(r.data||[],m.tab,parse(m.me))
  },fail:()=>{clearTimeout(timer);fail()}})
 }catch{clearTimeout(timer);fail()}
});
