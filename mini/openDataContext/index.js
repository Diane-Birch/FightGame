'use strict';
// No friend identifiers, names or raw data cross back to the main context.
const canvas=wx.getSharedCanvas(),ctx=canvas.getContext('2d');
let request=0,tab=0,me,records,loading=false;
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
function render(){
 const rows=[];
 for(const r of records){
  // Old arenaV1 records only had the generated name, never a custom alias.
  if(me&&(me.tag&&r.tag?me.tag===r.tag:r.name===(me.tag?'拳手'+me.tag.slice(0,6).toUpperCase():me.name)))continue;
  rows.push(r)
 }
 if(me)rows.push(me);
 const key=tab?'wins':'points';
 rows.sort((a,b)=>b[key]-a[key]||b.points-a.points||b.wins-a.wins||a.losses-b.losses||a.name.localeCompare(b.name));
 clear();
 const gold='#ffcc78',ivory='#ffe8be';
 const nameX=tab?369:301,valueX=tab?801:850;
 text(64,16,'排名',20,gold);text(nameX,16,'拳手昵称',20,gold);
 if(!tab)text(594,16,'当前段位',20,gold);
 text(valueX,16,tab?'累计胜场':'排位积分',20,gold);
 function row(r,i,place){
  const self=i===5,y=self?365:62+i*58,top=(y-25)*2;
  ctx.fillStyle='#170d17';ctx.fillRect(0,top+3,1976,104);
  ctx.fillStyle=self?'#0c5b60':'#0b2534';ctx.fillRect(0,top,1976,100);
  ctx.fillStyle=self?'#f6bd71':'#875839';ctx.fillRect(0,top,1976,3);
  ctx.fillStyle=place<=3?gold:'#306474';ctx.fillRect(0,top,10,100);
  text(64,y,place,26,place<=3?gold:ivory);
  text(nameX,y,self?'我 · '+r.name:r.name,23);
  if(!tab)text(594,y,r.tier,23);
  text(valueX,y,tab?r.wins+' 胜':r.points+' 分',26,gold)
 }
 rows.slice(0,5).forEach((r,i)=>row(r,i,i+1));
 if(rows.length===(me?1:0))text(494,182,'暂无其他好友战绩，邀请好友参加排位',25);
 if(me)row(me,5,rows.indexOf(me)+1);
 else text(494,365,'完成排位后即可上榜',23,gold)
}
wx.onMessage(m=>{
 if(m.type!=='board')return;
 tab=m.tab===1?1:0;me=parse(m.me);
 // Both tabs use the same snapshot, even when switching mid-request.
 if(m.refresh===false&&(records||loading)){
  if(records)render();
  return
 }
 const id=++request;
 records=null;loading=true;
 message('正在获取好友战绩…');
 const fail=()=>{
  if(id!==request)return;
  loading=false;message('好友榜暂不可用，请稍后刷新')
 };
 const timer=setTimeout(fail,8500);
 try{
  wx.getFriendCloudStorage({keyList:['arenaV1'],success:r=>{
   clearTimeout(timer);
   if(id!==request)return;
   loading=false;
   records=(r.data||[]).map(f=>parse(f.KVDataList?.find(v=>v.key==='arenaV1')?.value)).filter(Boolean);
   render()
  },fail:()=>{clearTimeout(timer);fail()}})
 }catch{clearTimeout(timer);fail()}
});
