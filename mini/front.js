'use strict';

const {career}=require('./duel.js');
const rewards=require('./rewards.js');
module.exports=function createFront({c,hot,text,box,rounded,grad,line,star,pref,hero,levels,save,miniMode,queue,ranks,refreshBoard,skill,readWallet,writeWallet,readLooks,friendsBoard,drawPodium,caption}){
 const ink='#160d15',navy='#0b2832',gold='#ffcb6b',ivory='#ffe7bb',mint='#9fe3d5';
 const {press,nick}=require('./ink.js'),relief=press({box,line,text,grad});
 const icons=[[20,28,395,380],[420,50,412,317],[861,60,340,335],
  [40,456,357,340],[436,496,370,275],[845,474,377,296],
  [32,854,384,329],[449,844,348,354],[846,850,379,350]];
 const poses=[[16,11,606,580],[677,2,556,586],[15,599,594,618],[677,600,558,615]];
 const panels={select:'选择出战角色',board:'排行榜',daily:'每日挑战',shop:'商店',dress:'装扮',profile:'拳手档案',training:'训练场',friends:'好友房',join:'加入房间'};
 Object.assign(panels,{welcome:'初入苍山',sign:'七日修行',titles:'拳手称号'});
 panels.mail='我的邮件';panels.news='游戏公告';
 let from='home',viaSelect=false,viaDress=false,notice='',scope=0,journal=rewards.normalize();
 const gear=require('./gear.js'),{styles,gloves}=gear;
 const prices=career.roles;
 let growth=career.read(null,rewards.day()),receipt;
 // Preserve both old wallet formats and the free unlock for returning players.
 let morel=false,legacy=pref.skin===1,jade=pref.skin===2;
 function owned(i){
  if(i===1)return morel||legacy||pref.skin===1;
  if(i===2)return jade||pref.skin===2;
  return i===0
 }
 const purchases=new Set(),equipped=[0,0,0];
 let hand=0;
 const cost=key=>key[0]==='g'?gloves[+key[1]][3]:gear.prices[+key[2]];
 const coins=()=>career.balance(wallet());
 function wallet(paid=morel,green=jade,items=purchases,looks=equipped,glove=hand){
  return {morel:paid,legacy,jade:green,items:[...items],looks:looks.slice(),glove,journal,career:growth}
 }
 function record(...args){writeWallet(JSON.stringify(wallet(...args)))}
 function restoreWallet(raw,local=false){
  journal=rewards.normalize(raw?.journal);
  purchases.clear();equipped.fill(0);hand=0;
  morel=raw?.morel===true;
  legacy=raw?.legacy===true||local&&!morel&&pref.skin===1;
  jade=raw?.jade===true||local&&pref.skin===2;
  if(Array.isArray(raw?.items))for(const k of raw.items)
   if(typeof k==='string'&&/^(g[1-5]|s[0-2][3-5])$/.test(k))purchases.add(k);
  growth=career.read({...wallet(),career:raw?.career},journal.day);
  const old=raw?.looks||(local?JSON.parse(readLooks()||'[]'):[]);
  for(let i=0;i<3;i++){
   const v=old?.[i];
   if(Number.isInteger(v)&&v>=0&&v<6&&(v<3||purchases.has('s'+i+v)))equipped[i]=v
  }
  if(Number.isInteger(raw?.glove)&&purchases.has('g'+raw.glove))hand=raw.glove;
 }
 try{
  const saved=readWallet();
  restoreWallet(saved==='morel'||saved==='legacy'?{[saved]:true}:JSON.parse(saved||'{}'),true)
 }catch(_){}
 function commit(next,items=purchases,advance=growth){
  try{writeWallet(JSON.stringify({...wallet(morel,jade,items),journal:next,career:advance}))}
  catch{notice='保存失败，请重试';return false}
  journal=next;growth=advance;
  if(items!==purchases)for(const key of items)purchases.add(key);
  return true
 }
 function rollover(){
  if(rewards.day()<=journal.day)return false;
  journal=rewards.normalize(journal);notice='';
  commit(journal,purchases,career.read(wallet(),journal.day));return true
 }
 function progress(type,value){
  rollover();
  const next=rewards.advance(journal,type,value);
  if(next)commit(next)
 }
 function checkin(){
  rollover();
  if(page!=='sign'||growth.last>=journal.day||growth.sign>=7)return;
  const g=career.gifts[growth.sign],items=new Set(purchases);
  if(typeof g==='string')items.add(g);
  if(commit(journal,items,{...growth,sign:growth.sign+1,last:journal.day}))
   notice='领取成功  ·  '+giftName(g)
 }
 const giftName=g=>typeof g==='number'?g+' 金币':g==='g3'?gloves[3][0]:styles[0][5][0];
 function finish(i,win,stats,solo){
  rollover();
  const v={...growth};
  v.falls+=stats.falls;v.pots+=stats.pots;v.parries+=stats.parries;
  v.dry=stats.falls?0:v.dry+1;v.dryBest=Math.max(v.dryBest,v.dry);
  if(win&&stats.low)v.clutch=1;
  const gain=solo?career.award(v,i,win,'solo'):null;
  const next=rewards.advance(journal,'match',win)||journal;
  if(commit(next,purchases,v)&&gain)receipt=gain
 }
 const complete=([,,key,goal])=>journal[key]>=goal;
 const readyTask=(t,i)=>complete(t)&&!(journal.mask&1<<i);
 function claim(i){
  if(page!=='daily'||rollover()||!rewards.tasks[i]||!readyTask(rewards.tasks[i],i))return;
  if(commit({...journal,mask:journal.mask|1<<i}))notice='领取成功  +'+rewards.tasks[i][4]+' 金币'
 }
 // Bits retain read / claimed / cleared even after a message leaves the list.
 const letters=()=>[0,1].filter(i=>!(journal.mail&(i?16:4)));
 function readMail(i){
  if(!letters().includes(i))return;
  item=i;notice='';
  const bit=i?8:1;
  if(!(journal.mail&bit))commit({...journal,mail:journal.mail|bit})
 }
 function collect(){
  if(page!=='mail'||item!==0||journal.mail&6)return;
  const owned=purchases.has('g1');
  if(commit({...journal,mail:journal.mail|3},new Set([...purchases,'g1'])))
   notice=owned?'已领取 1000 金币，重复拳套自动抵扣':'已领取 1000 金币和海盐缠带拳套'
 }
 function clean(all){
  if(page!=='mail')return;
  const mask=(all||item===1?24:0)|(journal.mail&2&&(all||item===0)?4:0);
  if(!commit({...journal,mail:journal.mail|mask}))return;
  readMail(letters()[0]);
  notice=all&&!(journal.mail&2)?'已保留未领取的福利':'清理完成'
 }
 function unlock(){
  if(page!=='shop'||tab!==0||!prices[item]||owned(item))return;
  if(coins()<prices[item]){notice='金币不足';return}
  try{
   record(morel||item===1,jade||item===2);
   morel=morel||item===1;jade=jade||item===2;notice='购买成功'
  }catch{notice='本机存储不可用，未扣款'}
 }
 function select(i){
  if(!owned(i))return;
  if(pref.skin===1&&!morel)legacy=true;
  if(pref.skin===2)jade=true;
  if(legacy||jade)try{record(morel,jade)}catch(_){}
  pref.skin=i;save();
  if(focus||viaSelect&&page==='shop'&&from==='home'){
   if(!focus){go('select');unfold(i,true)}
   fold()
  }else go(viaSelect||page==='select'?from:'home')
 }
 const phrases=['请多指教！','准备好了！','再来一局！'];
 let W,C,clock,enter=0,page='home',tab=0,item=0,code='',guest=false,ready=false,phrase=-1;
 let browse=pref.skin;
 const palette=(id,look=equipped[id])=>styles[id][look];
 const loadout=id=>equipped[id]*10+hand;
 function costumes(){return page==='shop'?tab===1:page==='dress'&&tab===0}
 function mitts(){return page==='shop'?tab===2:page==='dress'&&tab===1}
 function preview(id){
  if(!Number.isInteger(id)||!hero[id])return;
  browse=id;item=mitts()?hand:equipped[id];notice=''
 }
 function paint(id,look,glove=hand){
  if(look>=3||glove)return gear.appearance(id,look*10+glove);
  return look?[...palette(id,look).slice(1),id===1?1.24:1]:null
 }
 function portrait(id,code=loadout(id)){return paint(id,Math.floor(code/10),code%10)}
 function purchaseKey(){return mitts()?'g'+item:'s'+browse+item}
 function wear(buy){
  if(!(costumes()||mitts())||!Number.isInteger(item)||item<0||item>5)return;
  const key=purchaseKey(),price=cost(key),locked=price&&!purchases.has(key);
  if(buy){
   if(!locked||page!=='shop')return;
   if(coins()<price){notice='金币不足';return}
  }else if(locked)return;
  const items=new Set(purchases),looks=equipped.slice(),glove=mitts()?item:hand;
  if(buy)items.add(key);
  if(costumes())looks[browse]=item;
  // One write commits ownership, balance and equipment together.
  try{record(morel,jade,items,looks,glove)}
  catch{notice=buy?'本机存储不可用，未扣款':'保存失败，请重试';return}
  if(buy)purchases.add(key);
  hand=glove;equipped[browse]=looks[browse];notice=buy?'购买成功，已穿戴':'穿戴成功'
 }
 function go(next){
  if(page==='search'||next==='search')queue(next==='search');
  outside=focus=null;
  viaDress=false;page=next;tab=item=0;phrase=-1;enter=0;
  notice='';
  if(next==='select'){
   item=pref.skin;
   if(from==='home')unfold(item)
  }
  if(next==='shop'){viaSelect=false;item=owned(1)?2:1}
  if(next==='board'){scope=0;refreshBoard()}
  if(next==='daily'||next==='sign')rollover();
  if(next==='mail')readMail(letters()[0]);
  if(next==='news'&&!journal.news)commit({...journal,news:1});
  if(costumes())preview(pref.skin);
  if(next==='join')code='';
  if(next==='friends')guest=ready=false;
 }
 function back(){
  if(focus){fold();return true}
  if(page==='shop'&&viaDress&&tab>0&&tab<3){
   page='dress';tab--;viaDress=false;notice='';return true
  }
  if(page==='shop'&&viaSelect){
   const chosen=tab?pref.skin:item;go('select');item=chosen;
   if(focus)unfold(chosen,true);
   return true
  }
  const previous={titles:'profile',select:from,join:'friends',room:'friends',search:'rank',roomResult:'room'};
  if(page==='home')return false;
  go(previous[page]||'home');return true
 }
 function handle(id){
  const [cmd,value]=id.split('/');
  switch(cmd){
   case 'checkin':checkin();break;
   case 'title':{
    const id=+value,t=career.titles[id-1];
    if(page==='titles'&&(id===0||t&&growth[t[2]]>=t[3])&&commit(journal,purchases,{...growth,title:id}))notice='已佩戴  ·  '+career.title(growth,pref.skin);
    break
   }
   case 'back':back();break;
   case 'swap':from=page;go('select');break;
   case 'store':{const chosen=item;go('shop');viaSelect=true;item=chosen}break;
   case 'buy':unlock();break;
   case 'pick':select(item);break;
   case 'scope':scope=+value;if(scope)friendsBoard?.show(tab);break;
   case 'refresh':if(scope)friendsBoard?.show(tab);else refreshBoard();break;
   case 'claim':claim(+value);break;
   case 'letter':readMail(+value);break;
   case 'gift':collect();break;
   case 'clean':clean(value==='all');break;
   case 'browse':if(costumes())preview(+value);break;
   case 'equip':wear(false);break;
   case 'purchase':wear(true);break;
   case 'find':page='shop';tab++;notice='';viaSelect=false;viaDress=true;break;
   case 'role':from=page;go('select');item=+value;break;
   case 'level':pref.level=+value;save();break;
   case 'tab':viaDress=false;tab=+value;notice='';item=page==='shop'&&!tab?(owned(1)?2:1):0;if(costumes()||mitts())preview(pref.skin);if(page==='board'&&scope)friendsBoard?.show(tab);break;
   case 'item':notice='';if(focus)aim(+value);else item=+value;break;
   case 'key':code=value==='del'?code.slice(0,-1):(code+value).slice(0,6);break;
   case 'create':guest=ready=false;code='628316';go('room');break;
   case 'joinRoom':if(code.length===6){guest=true;ready=false;go('room')}break;
   case 'ready':ready=!ready;break;
   case 'chat':phrase=(phrase+1)%phrases.length;break;
   default:go(cmd)
  }
 }
 function key(k){
  if(k==='Escape')return back();
  if(page==='join'&&(/^[0-9]$/.test(k)||k==='Backspace')){
   handle('key/'+(k==='Backspace'?'del':k));return true
  }
  if(page==='home'||page==='training')return false;
  if(page==='select'){
   if(focus&&(focus.closing||focus.drag||focus.time<flight))return true;
   if(k==='Tab'||k==='ArrowLeft'||k==='ArrowRight')handle('item/'+wrap(item+(k==='ArrowLeft'?-1:1)));
   if(focus&&focus.slide)return true;
   if(k==='Enter'||k==='Space')handle(owned(item)?'pick':'store');
   return true
  }
  if(k==='Tab'&&(page==='rank'||page==='room'))handle('swap');
  if(k==='Enter'||k==='Space'){
   const next={rank:'search',friends:'create',join:'joinRoom',room:ready?'roomResult':'ready',roomResult:'room'};
   if(next[page])handle(next[page])
  }
  return ['Tab','Space','Enter','KeyT','KeyH','KeyR','KeyP'].includes(k)
 }
 const touch=(id,x,y,w,h)=>{if(id)hot(id.startsWith('@')?id.slice(1):'ui:'+id,x,y+lift,w,h)};
 // All effects use logical HUD coordinates and share the UI clock.
 const sparks=[];
 function flash(x,y,empty){
  if(pref.reduce)return;
  if(sparks.length>=6)sparks.shift();
  sparks.push({x,y,empty,age:0})
 }
 function ring(x,y,r,col,width){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle=col;c.lineWidth=width;c.stroke()
 }
 function shine(x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,'#ffda5600');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
 }
 function effects(dt){
  if(pref.reduce)sparks.length=0;
  for(let i=sparks.length-1;i>=0;i--){
   const f=sparks[i],t=f.age/(f.empty?.72:.38);
   if(t>=1){sparks.splice(i,1);continue}
   f.age+=dt;
   const scale=(f.empty?.75:.42)*.85,fade=1-t*t,spread=1-(1-t)**3,r=20+68*spread;
   c.save();c.translate(f.x,f.y);c.scale(scale,scale);
   c.globalAlpha=fade;
   const aura=c.createRadialGradient(0,0,0,0,0,r*1.25);
   aura.addColorStop(0,'#faffedba');aura.addColorStop(.36,'#43ffda85');
   aura.addColorStop(.72,'#16c7c452');aura.addColorStop(1,'#33dbc700');
   c.fillStyle=aura;c.fillRect(-r*1.3,-r*1.3,r*2.6,r*2.6);
   for(const [radius,col] of [[r,'#8effe1'],[r*(.48+.36*spread),'#fff3a6']]){
    c.globalAlpha=.15*fade;ring(0,0,radius,col,16);
    c.globalAlpha=.38*fade;ring(0,0,radius,col,6);
    c.globalAlpha=.93*fade;ring(0,0,radius,col,2)
   }
   c.globalAlpha=fade;
   c.save();c.rotate(-.45+.32*spread);
   const pop=.4+.65*Math.sin(Math.min(t*3.8,1)*1.85);
   c.scale(pop,pop);
   // A luminous cap with a star-shaped glint and two short gills.
   shine(0,-5,44,'#b2fff4cc');
   c.beginPath();c.moveTo(-31,0);c.bezierCurveTo(-28,-41,28,-41,31,0);
   c.bezierCurveTo(31,11,-31,11,-31,0);c.fillStyle='#fffee3';c.fill();
   box(-12,11,24,18,9,'#e3fff6');
   star(11,-13,9,'#25c0ae',4,.18);star(-8,-19,4,'#ffbd53');
   c.restore();
   for(let j=0;j<6;j++){
    const u=(t-(j%3)*.055)/.88;
    if(u<0||u>1)continue;
    const a=[-1.32,-.42,.78,1.13,2.56,3.76][j]+u*.3,d=r*(j%2?1.23:1.08);
    const x=Math.cos(a)*d,y=Math.sin(a)*d-u*14,s=(j%2?11:17)*Math.sin(Math.PI*Math.sqrt(u));
    c.globalAlpha=fade;shine(x,y,2.2*s,'#fff5ab');
    star(x,y,s,j%2?'#fff6ba':'#f4fff9',4,u*.7,.24)
   }
   c.restore()
  }
 }
 // The static interface retains its vertex buffers; only the glints,
 // transition and tap outlines need a separate small streaming batch.
 const moving=[];
 let group=null;
 function follow(g=null){group=g;c.track(g)}
 function animate(fn){
  if(pref.reduce){fn();return}
  const g=group;
  moving.push(g?()=>{
   if(g.a<=0)return;
   c.track(g);fn();c.track(null)
  }:fn)
 }
 function motion(ctx,time,dt){
  const previous=c;c=ctx;clock=pref.reduce?0:time;
  try{
   for(const fn of moving)fn();
   enter+=dt;
   effects(dt)
  }finally{c=previous}
 }
 function glints(){
  if(pref.reduce)return;
  c.save();
  for(let i=0;i<10;i++){
   const t=(clock*.36+i*.618)%1,x=(i*439+37)%W+17*Math.sin(clock+i),y=700-(i*181%523)-110*t;
   const size=(i%3+2)*Math.sin(t*Math.PI);
   c.globalAlpha=.56*Math.sin(t*Math.PI);
   shine(x,y,4*size,'#ffdc77af');star(x,y,size*1.8,ivory,4,t*.45)
  }
  c.restore()
 }
 function sheen(x,y,w,h,r){
  if(pref.reduce)return;
  const p=(clock*.32+x*.001+1)%1;
  if(p>.41)return;
  c.save();rounded(x,y,w,h,r);
  const a=x-w*.4+(w*1.8)*p/.41,g=c.createLinearGradient(a-65,y,a+65,y+h*.4);
  g.addColorStop(0,'#fffcd700');g.addColorStop(.45,'#fffcd71c');g.addColorStop(.6,'#fffcd709');g.addColorStop(1,'#fffcd700');
  c.fillStyle=g;c.fill();c.restore()
 }
 let outside=null,lift=0;
 function modal(x,y,w,h,...args){
  const t=pref.reduce?1:Math.min(1,enter/.28);
  lift=19*(1-t)**2*Math.cos(5*t);
  c.save();c.translate(0,lift);
  outside={x,y:y+lift,w,h};plate(x,y,w,h,...args);
  animate(()=>sheen(x-w/2+15,y-h/2,w-30,5,2))
 }
 function dismiss(x,y){
  return outside&&(Math.abs(x-outside.x)>outside.w/2||Math.abs(y-outside.y)>outside.h/2)
 }
 function icon(i,x,y,width){
  const [,,w,h]=icons[i];
  c.model('Medal'+i,x-width/2,y-width*h/w/2,width,width*h/w)
 }
 const victory=id=>id===2?5:id+2;
 // Cabinet stores two poses per pair. Jade is in its own library.
 const roleOf=index=>index>=4?2:index%2;
 function figure(index,x,feet,h,flip=false,look=equipped[roleOf(index)],style=0,breathe=false,right=false,glove=right?0:hand){
  const [,,sw,sh]=poses[index>=4?index===4?0:2:index];
  // Use the same square GLB camera for originals, recolours and accessories.
  const fitting=page==='shop'||page==='dress'||page==='select'&&!focus;
  const w=fitting?h:h*sw/sh,role=roleOf(index);
  const dye=fitting?gear.appearance(role,look*10+glove):paint(role,look,glove);
  c.save();c.translate(x,feet);if(flip)c.scale(-1,1);
  c.model(index>=4?'Jade'+(index-4):'Hero'+index,-w/2,-h,w,h,dye,style,breathe,right);
  c.restore()
 }
 function fighter(i,x,y,h,right=false,look=right?0:equipped[i],glove=right?0:hand,won=false,podium=null){
  const kit=gear.appearance(i,look*10+glove);
  if(kit.aura||glove>=3){
   const tint=kit.aura||kit.light;
   shine(x,y-h*.49,h*.62,tint+'83');
   if(!pref.reduce)animate(()=>{
    if(kit.aura&&look===5){
     c.save();c.translate(x,y-12);c.scale(1,.15);
     c.globalAlpha=.76;
     for(let n=0;n<3;n++){
      c.beginPath();c.arc(0,0,h*.43,clock*1.37+n*2.094,clock*1.37+n*2.094+1.21);
      c.strokeStyle=n===1?ivory:tint;c.lineWidth=h*.025;c.stroke()
     }
     c.restore()
    }
    for(let j=0;j<(look===5?14:8);j++){
     const a=j*2.4+clock*.86,t=(j*.618+clock*.43)%1;
     const u=x+h*(.44+.05*Math.cos(a))*(j%2?-1:1),v=y-h*(.07+t*.85);
     const r=h*.019*Math.sin(t*Math.PI);
     shine(u,v,r*3,tint+'a8');
     if(look===5&&i===2){
      c.save();c.translate(u,v);c.rotate(a);c.scale(1,.48);
      ring(0,0,r*1.15,gold,1.5);ring(0,0,r*.57,tint,2);c.restore()
     }else star(u,v,r,tint,look===5&&i===0?6:4,a)

    }
   })
  }
  // A low key from camera right. Plant the soles; don't float over a halo.
  function pool(dx,dy,r,skew,core,fade){
   c.save();c.translate(x+h*dx,y+h*dy);c.scale(1,skew);
   const shade=c.createRadialGradient(0,0,0,0,0,h*r);
   shade.addColorStop(0,core);shade.addColorStop(.71,fade);shade.addColorStop(1,'#0b071400');
   c.fillStyle=shade;c.fillRect(-h,-h,h*2,h*2);c.restore()
  }
  pool(-.189,-.01,.62,.135,'#0e0919db','#0b091aa8');
  pool(0,-.022,.395,.136,'#0d0912ff','#100b1597');
  for(const dx of [-.175,.229])pool(dx,-.03,.162,.24,'#05040aff','#0d0814d7');
  // The vertex rig pins the boots, so the breathing chest, eyelids and
  // weighted scarf are drawn in a single camera without a cut at the shins.
  if(podium)c.insert({draw:()=>drawPodium(x,y,h,kit,podium.player,won,podium.draw,enter)});
  else figure(won?victory(i):i===2?4:i,x,y,h,!!(i%2)!==right,look,0,true,right,glove)
 }
 function face(i,x,y,size,round=false,selected=false){
  const r=round?size/2:size*.21;
  box(x-size/2,y-size/2+2,size,size,r,ink,ink,8);
  box(x-size/2,y-size/2,size,size,r,i===2?'#267748':i?'#179f9f':'#eb7c38',selected?'#ffdf3f':'#ffbf63',selected?7:3);
  c.save();rounded(x-size/2+2,y-size/2+2,size-4,size-4,r);c.clip();
  figure(i===2?4:i,x+(i===1?1:-1)*size*.13,y+size*.84,size*1.38);c.restore()
 }
 function stamp(x,y,s,size,color=ivory,border=ink,slant=-.11){
  c.save();c.translate(x,y);c.transform(1,0,slant,1,0,0);
  relief.type(0,0,s,size,color,border);
  c.restore()
 }
 function plate(x,y,w,h,bg=navy,edge=gold,r=h/2){
  relief.frame(x-w/2,y-h/2,w,h,r,bg===navy?grad(y-h/2,h,'#15404b','#0b2832','#071d27'):bg,edge)
 }
 function chip(id,x,y,w,h,label,style='dark',sz=26,art=-1){
  const colors={dark:['#204958','#061c29'],red:['#cf351d','#710f17'],teal:['#087f81','#02323e'],light:['#fff0c7','#edaa53']};
  const light=style==='light',off=art<0?0:h*.42;
  plate(x,y,w,h,grad(y-h/2,h,...colors[style]),style==='teal'?'#91dbce':gold,h*.43);
  if(art>=0)icon(art,x-w/2+off+10,y-4,h*.95);
  if(light)text(x+off,y,label,sz,ink);else relief.type(x+off,y,label,sz);
  touch(id,x,y,w,h)
 }
 function arrows(x,y,size,col=gold,dir=1){
  for(const [color,weight,d] of [[ink,.47,3],['#120d12',.43,0],['#d08948',.288,1],[col,.255,0]]){
   line([[x-dir*size*.25,y-size*.43+d],[x+dir*size*.18,y+d],[x-dir*size*.25,y+size*.43+d]],color,weight*size)
  }
 }
 function button(id,x,y,w,h,label,size,teal=false,art=-1,subtitle=''){
  const edge=teal?'#94e0d5':'#ffbf61',base=teal?'#07323d':'#632016';
  const top=teal?'#159291':'#df3822',mid=teal?'#03616b':'#b11c17',bottom=teal?'#032631':'#700e13';
  c.save();c.translate(x,y);c.transform(1,-.032,-.21,1,0,0);
  const l=-w/2,t=-h/2,r=Math.min(37,h*.32);
  box(l-3,t+16,w+4,h,r,'#0d0714ac','#0e081262',6);
  box(l,t+12,w,h,r,'#110c11','#0c080e',6);
  box(l,t+7,w,h,r,base,ink,3.6);
  box(l,t,w,h,r,grad(t,h,top,mid,bottom),ink,6);
  box(l+.7,t+.7,w-1.4,h-1.4,r,'#00000000',grad(t,h,'#ffefc1',edge,teal?'#447c74':'#af4e1c'),3.8);
  box(l+5.7,t+5.7,w-11.4,h-11.4,r-5,'#00000000',ink,2.7);
  box(l+8.3,t+8.3,w-16.6,h-16.6,r-8,'#00000000',edge,1.43);
  line([[l+r,t+3],[w*.19,t+3]],'#fffedd99',2.2);
  // Small gouges are drawn once with the card, not a tiled pattern.
  for(const d of [1,-1]){
   const a=d*l,b=d*t;
   for(const [u,v,len] of [[.081,.37,27],[.093,.34,15],[.071,.35,10],[.147,.24,14],
     [.135,.27,8],[.074,.58,23],[.056,.56,12],[.194,.21,22],[.195,.235,12],
     [.093,.18,8],[.11,.166,17],[.112,.176,11],[.132,.163,6],[.315,.15,14],[.325,.14,21]]){
    const px=a+d*u*w,py=b+d*v*h,dx=d*len,dy=-d*len*Math.min(.91,h*.004);
    nick(c,px,py+1.4,dx,dy,1.14,'#ffcd872e');
    nick(c,px,py,dx,dy,1.05,'#140c14bd')
   }
   for(let i=0;i<2;i++){
    const inset=d*(15+i*9),p=-(a+d*24),q=-(a+d*w*(.23-.06*i));
    line([[p,b+inset],[q,b+inset+d*8]],ink,4.6);
    line([[p,b+inset-1],[q,b+inset+d*8-1]],edge,2.55)
   }
  }
  if(!pref.reduce){
   const offset=lift;
   animate(()=>{
    c.save();c.translate(x,y+offset);c.transform(1,-.032,-.21,1,0,0);
    sheen(l+6,t+6,w-12,h-12,r-4);c.restore()
   })
  }else sheen(l+6,t+6,w-12,h-12,r-4);
  c.transform(1,0,.12,1,0,0);
  const offset=art<0?0:Math.min(h*.95,w*.32);
  if(art>=0)icon(art,l+offset*.57+8,-4,offset);
  const tx=(offset-size*.64)/2,ty=subtitle?h*.375-size*.78:-1;
  stamp(tx,ty,label,size,ivory,ink,-.04);
  arrows(w*.365,ty,size*.52,ivory);arrows(w*.365+size*.32,ty,size*.52,ivory);
  if(subtitle)stamp(-3,h*.375,subtitle,26,ivory,ink,0);
  c.restore();touch(id,x,y,w,h+9)
 }
 function header(title,id='back'){
  plate(69,56,78,78,grad(14,82,'#305065','#062335'));
  line([[86,56],[49,56],[64,41]],ivory,10);line([[49,56],[64,71]],ivory,10);
  touch(id,70,56,100,96);stamp(224,54,title,Math.min(58,196/title.length))
 }
 function background(name,shade=0){
  c.model(name,0,0,W,720);
  if(shade){c.fillStyle='rgba(4,15,33,'+shade+')';c.fillRect(0,0,W,720)}
 }
 function logo(){
  c.save();c.translate(C-12,84);c.rotate(-.047);
  line([[-47,55],[24,49],[73,33]],ink,21);
  line([[-47,54],[24,48],[73,32]],'#ee2c18',14);
  for(let i=0;i<4;i++){
   c.save();c.translate((i-1.5)*92,[0,-6,-1,-3][i]);c.rotate([-.1,-.04,.07,.08][i]);c.transform(1,0,-.12,1,0,0);
   const s='一拳下锅'[i],size=[99,116,96,100][i];
   text(-1,9,s,size,ink,ink,23);
   text(0,2,s,size,ivory,'#180c10',23);
   text(0,0,s,size,ivory,'#ffb457',19);
   text(0,1,s,size,ivory,'#810d09',16.5);
   text(0,3,s,size,ink,ink,5);
   const g=grad(-54,111,'#fff5d9','#ffdfac','#f28f34');
   text(0,0,s,size,g,grad(-45,89,'#fff5cf','#a4420e'),1.6);c.restore()
  }
  for(let i=0;i<3;i++){
   const x=i*19+6,trail=[[x,-51],[x+4,-63],[x-2,-75]];
   line(trail,ink,8.4);line(trail,ivory,5.6)
  }
  star(-190,-18,15,ink);star(-190,-18,12,'#ffc725');star(-190,-18,6,ivory);c.restore()
 }
 function badge(kind,x,y,size){
  if(kind==='daily'){icon(2,x,y,size);return}
  c.model(kind==='mail'?'Seal0':'Seal1',x-size/2,y-size/2,size,size)
 }
 function dot(x,y){
  box(x-12,y-11,24,24,12,grad(y-11,24,'#fff9c5','#c77824'),ink,2.4);
  box(x-9,y-9,18,18,9,grad(y-9,18,'#ff5333','#950817'),'#70111a',1.6);
  box(x-4,y-6,5,4,2,ivory)
 }
 // A single clock drives the cabinet, its floor shadows and the retained
 // menu. Clocking backwards also lets Back interrupt a flight without a cut.
 const flight=.62,pitch=224;
 const wrap=i=>(i%hero.length+hero.length)%hero.length;
 const near=(i,p)=>i-p-hero.length*Math.round((i-p)/hero.length);
 const ramp=(x,a,b)=>Math.min(1,Math.max(0,(x-a)/(b-a)));
 const smooth=t=>t*t*(3-2*t);
 const track=()=>({x:0,y:0,s:1,a:1});
 // Retain both ends of the shot, including the three alternatives for
 // the player's portrait and name. The first tap only changes uniforms.
 const hall={time:0,pos:pref.skin,closing:false,slide:null,drag:null,
  gym:track(),shade:track(),title:track(),profile:track(),post:track(),cash:track(),
  daily:track(),sign:track(),rank:track(),friends:track(),training:track(),nav:track(),name:track(),
  header:track(),rail:track(),actors:hero.map(track),cards:hero.map(track),
  borders:hero.map(track),stats:hero.map(track),avatars:hero.map(track),
  labels:hero.map(track),badges:hero.map(track),prices:hero.map(track)};
 let focus=null;
 function unfold(i,open=false){
  enter=1;focus=hall;
  focus.time=open||pref.reduce?flight:0;focus.pos=i;
  focus.closing=false;focus.slide=focus.drag=null;
  if(focus.left!==undefined)pose()
 }
 function settle(){
  hall.time=0;hall.pos=pref.skin;pose();
  go('home');enter=1
 }
 function aim(i){
  const f=focus;
  const d=near(i,f.pos);
  item=i;
  if(pref.reduce||Math.abs(d)<.002){
   f.pos=i;f.slide=null;
   if(f.left!==undefined)pose();
   return
  }
  f.slide={start:f.pos,d,age:0,duration:.11+.15*Math.min(1,Math.abs(d))}
 }
 function release(){
  if(!focus?.drag)return;
  focus.drag=null;aim(item)
 }
 function fold(){
  const f=focus;
  if(f.closing)return;
  f.drag=null;f.closing=true;
  // Back cancels preview, never changing the stored loadout.
  aim(pref.skin);
  if(pref.reduce)settle()
 }
 function place(g,x,y,a=1,s=1){g.x=x;g.y=y;g.a=a;g.s=s}
 function fly(g,t,delay,x,y){
  const u=ramp(t,delay,.23+delay),v=u*u*(1.7-.7*u);
  place(g,x*v,y*v,1-smooth(ramp(u,.63,1)))
 }
 function pose(left){
  const f=hall,t=f.time;
  if(left!==undefined){f.left=left;f.right=C+Math.min(519,W*.338)}
  fly(f.title,t,.02,0,-192);
  fly(f.profile,t,.01,-97,-216);
  fly(f.cash,t,.039,52,-124);
  fly(f.post,t,.056,122,-165);
  fly(f.daily,t,.047,-324,8);
  fly(f.sign,t,.025,-332,49);
  fly(f.rank,t,0,W*.437,-67);
  fly(f.friends,t,.026,W*.465,49);
  fly(f.training,t,.048,210,172);
  fly(f.nav,t,.018,-107,183);
  fly(f.name,t,0,-76,222);
  const z=smooth(ramp(t,.125,.566)),zoom=1+.056*z;
  const reveal=smooth(ramp(t,.307,flight));
  place(f.gym,C*(1-zoom),340*(1-zoom),1,zoom);
  place(f.shade,0,0,z);
  place(f.header,f.left-91*(1-reveal),0,reveal);
  place(f.rail,0,165*(1-reveal),reveal);
  for(let i=0;i<hero.length;i++){
   const d=near(i,f.pos),r=Math.abs(d),accent=1-smooth(ramp(r,0,.94));
   const chosen=i===pref.skin;
   place(f.avatars[i],f.profile.x,f.profile.y,chosen?f.profile.a:0);
   place(f.labels[i],f.name.x,f.name.y,chosen?f.name.a:0);
   const s=(406+124*z)/530*(1-.14*(1-accent));
   // Move complete, opaque sculptures clear of the camera. Fading the
   // triangles individually would reveal the eyes through the cap.
   const pan=d*(482+r*r*(C+65));
   const x=W*.337+(C-W*.337)*z+pan;
   place(f.actors[i],x-s*C,541+9*z-550*s,Math.abs(pan)<C+428?1:0,s);
   const a=reveal*(1-smooth(ramp(r,1,1.5))),k=.925+.105*accent;
   const y=645-13*accent+f.rail.y;
   place(f.cards[i],C*(1-k)+pitch*d,y-645*k,a,k);
   place(f.prices[i],f.cards[i].x,f.cards[i].y,chosen?0:a,k);
   place(f.badges[i],f.cards[i].x,f.cards[i].y,chosen?a:0,k);
   place(f.borders[i],f.cards[i].x,f.cards[i].y,a*accent,k);
   place(f.stats[i],(1-reveal)*123,32*d,reveal*(1-smooth(ramp(r,.03,.34))))
  }
 }
 function step(dt){
  const f=focus;
  if(!f)return false;
  if(f.slide){
   const move=f.slide;
   move.age+=dt;
   const u=Math.min(1,move.age/move.duration);
   f.pos=move.start+move.d*(1-(1-u)**3);
   if(u>=1){f.pos=item;f.slide=null}
  }
  if(!f.closing)f.time=Math.min(flight,f.time+dt);
  else if(!f.slide){
   f.time-=dt;
   if(f.time<=0){settle();return true}
  }
  pose();return false
 }
 function target(x,y){
  const f=focus;
  if(Math.abs(x-f.left-69)<55&&Math.abs(y-56)<54)return 'back';
  if(Math.abs(x-f.right)<164&&Math.abs(y-443)<53)return 'confirm';
  if(y<562||y>712)return null;
  const d=Math.round((x-C)/pitch);
  if(Math.abs(Math.abs(x-C)-376)<45)return x<C?-1:1;
  return Math.abs(d)<=1?d:null
 }
 // One owner, no tap until release, and include the last touch sample.
 // A horizontal flick on the hero or the rail moves one stop, a longer
 // drag tracks the finger. Cancels and stray fingers cannot confirm.
 function gesture(id,x,y,kind){
  const f=focus;
  if(!f||f.closing||f.time<flight)return;
  const ms=Date.now();
  if(kind===1){
   if(!f.drag&&x>=0&&x<=W&&y>=0&&y<=720)
    f.drag={id,x,y,last:x,lastY:y,ms,v:0,hit:f.slide?null:target(x,y),moved:false};
   return
  }
  const g=f.drag;
  if(!g||id!==g.id)return;
  if(kind===-2){release();return}
  if(!Number.isFinite(x+y)){x=g.last;y=g.lastY}
  g.lastY=y;
  const dx=x-g.x,dy=y-g.y;
  if(!g.moved&&Math.max(Math.abs(dx),Math.abs(dy))>12){
   g.moved=true;g.start=f.pos;
   g.swipe=g.hit!=='back'&&g.hit!=='confirm'&&Math.abs(dx)>Math.abs(dy)*.82;
   if(g.swipe)f.slide=null
  }
  if(g.swipe){
   if(x!==g.last){
    g.v=(x-g.last)/Math.max(8,ms-g.ms);g.ms=ms;g.last=x
   }
   // On a fast touch the OS may deliver only down and up. Animate from
   // the last visible position instead of jumping to the last sample.
   if(kind===0){f.pos=g.start-dx/pitch;pose()}
  }
  if(kind!==-1)return;
  f.drag=null;
  if(g.swipe){
   const flick=ms-g.ms<90&&Math.abs(g.v)>.55&&Math.abs(dx)>27;
   const n=flick&&Math.abs(dx)<pitch*.5?Math.round(g.start)-Math.sign(dx):Math.round(g.start-dx/pitch);
   aim(wrap(n));return
  }
  if(g.moved||g.hit===null||g.hit!==target(x,y))return;
  if(g.hit==='back')return 'back';
  if(g.hit==='confirm')return owned(item)?'pick':'store';
  if(g.hit)aim(wrap(item+g.hit))
 }
 function footlights(){
  follow(hall.shade);
  c.fillStyle=grad(0,720,'#0c112a97','#0d0e205c','#130b22c7');c.fillRect(0,0,W,720);
  shine(C,294,435,'#fff1ad68');
  // Foreshortened brass inlay, behind the contact shadows.
  c.save();c.translate(C,530);c.scale(1,.187);
  ring(0,0,257,'#2b1020b0',14);ring(0,-4,257,'#ffb24ac7',7);
  ring(0,0,239,'#ffce797c',3);
  c.restore();follow()
 }
 function lineup(){
  const f=hall,x=f.right;
  follow(f.header);header(panels.select,null);
  follow(f.rail);
  for(const dir of [-1,1]){
   const u=C+dir*376;
   plate(u,640,63,65);arrows(u,640,29,ivory,dir)
  }
  for(let i=0;i<hero.length;i++){
   const on=owned(i);
   const hue=['#a42016','#066269','#176946'][i];
   follow(f.stats[i]);
   c.save();c.translate(x,284);c.rotate(-.075);
   // Hand-cut name strip and the fighter's signature move.
   c.transform(1,0,-.18,1,0,0);
   box(-153,-62,306,104,12,ink,ink,8);
   box(-151,-69,302,100,11,grad(-69,100,hue,'#1d1420'),gold,3);
   line([[-174,-48],[-116,-56],[65,-58]],gold,4);
   line([[-87,23],[118,21],[174,10]],ivory,4);
   stamp(0,-17,hero[i],64,ivory,ink,0);
   plate(0,61,263,52,navy,gold,13);stamp(0,59,skill[i],33,gold);
   c.restore();
   button(null,x,443,309,83,on?'确认出战':'前往商店',46,!on);
   follow(f.cards[i]);
   plate(C,645,214,109,grad(590,112,'#1d4955','#081621'),'#b59679',24);
   face(i,C-56,644,81);
   stamp(C+42,626,hero[i],27);
   follow(f.prices[i]);
   box(C-5,650,94,29,11,ink);
   text(C+42,664,on?'已解锁':prices[i]+' 金币',on?20:18,on?mint:gold);
   follow(f.badges[i]);
   box(C-5,650,94,29,11,hue);text(C+42,664,'出战中',20,ivory);
   follow(f.borders[i]);
   box(C-108,589,216,112,25,'#00000000','#ffbd47',6);
   box(C-106,591,212,108,23,'#00000000','#fff8bc',2);
   star(C+93,593,13,ivory,4)
  }
  follow()
 }
 function home(inset,left){
  const f=hall;
  if(!focus){f.time=0;f.pos=pref.skin}
  pose(left);
  follow(f.gym);
  background('Gym');
  const x=W*.337,y=541,bx=W*.813,bw=Math.min(460,W*.302);
  follow();animate(glints);
  footlights();
  follow(f.title);logo();
  follow(f.profile);
  plate(186,66,322,92,grad(16,100,'#183746','#041925'));
  for(let i=0;i<hero.length;i++){follow(f.avatars[i]);face(i,78,65,83,true)}
  follow(f.profile);text(194,47,ranks.me?.name||'山野拳手',24,ivory,ink);
  box(136,68,128,33,16,ink,gold);icon(0,155,84,34);text(214,85,ranks.me?.tier||'未定级',21,gold);
  touch('profile',148,67,245,100);
  c.model('Seal2',283,39,52,52);
  touch('@settings',311,66,75,88);
  const edge=W-inset-52,wide=edge-231>C+288;
  const coin=wide?edge-231:140,cy=wide?57:157;
  follow(wide?f.cash:f.profile);
  plate(coin,cy,172,48);icon(7,coin-71,cy,59);relief.type(coin+18,cy,String(coins()),30);touch('shop',coin,cy,185,66);
  follow(f.post);
  for(const [id,dx,label,alert] of [['mail',edge-86,'邮件',!(journal.mail&2)||!(journal.mail&8)],['news',edge,'公告',!journal.news]]){
   plate(dx,47,69,64,grad(14,66,'#1d4250',navy),gold,22);
   badge(id,dx,45,54);stamp(dx,88,label,21,ivory,ink,0);
   if(alert)dot(dx+25,22);
   touch(id,dx,55,80,99)
  }
  const offset=Math.max(0,left-16);
  follow(f.daily);
  c.save();c.translate(offset,0);
  plate(94,289,124,125,grad(226,125,'#bb2b16','#510e19'),gold,24);
  badge('daily',94,262,91);stamp(94,323,'每日挑战',26,ivory,ink,0);plate(94,364,82,33);text(94,364,rewards.tasks.filter(complete).length+'/7',23,ivory);
  if(rewards.tasks.some(readyTask))dot(140,230);
  c.restore();touch('daily',94+offset,289,140,185);
  follow(f.sign);
  const sx=94+offset;
  plate(sx,461,124,124,grad(399,124,'#167e79','#04273b'),gold,24);
  icon(7,sx,438,82);stamp(sx,493,'七日修行',25,ivory,ink,0);
  if(growth.sign<7&&growth.last<rewards.day())dot(sx+46,410);
  touch('sign',sx,461,136,133);
  for(let i=0;i<hero.length;i++){
   follow(f.actors[i]);fighter(i,C,550,530)
  }
  // Keep the career ribbon and the name on one plate, below both shoes.
  const tag=x+25,base=y+6;
  for(let i=0;i<hero.length;i++){
   follow(f.labels[i]);
   const lv=career.level(career.xp(growth,i)),title=career.title(growth,i);
   plate(tag,base,346,50,grad(base-25,50,'#087f81','#02323e'),'#91dbce',22);
   relief.type(tag-109,base,hero[i],28);
   box(tag-57,base-16,175,32,16,'#072130');
   text(tag+30,base,'Lv.'+lv+' · '+title,title.length>4?18:20,lv>=10?mint:gold);
   relief.type(tag+141,base,'⇄',28)
  }
  touch('swap',tag,base,346,54);
  touch('swap',x,350,365,350);
  // The Douyin capsule can sit below the status bar in landscape.
  const compact=miniMode&&inset>0;
  follow(f.rank);
  button('rank',bx,compact?307:278,bw,compact?196:254,'排位赛',Math.min(78,bw*.17),false,-1,ranks.me?ranks.me.tier+'  ·  '+ranks.me.points+' 分':'同段位实时对战');
  icon(0,bx+3,compact?194:187,compact?180:194);animate(()=>star(bx-59,176,13+4*Math.sin(clock*3),ivory));
  if(compact)touch('rank',bx,168,165,93);
  follow(f.friends);
  button('friends',bx-20,496,bw+30,121,'好友房',Math.min(63,bw*.14),true,1);
  follow(f.training);
  icon(6,bx-126,633,130);stamp(bx+37,626,'训练场',49);
  const brush=[[bx-44,674],[bx+3,666],[bx+46,662],[bx+86,662],[bx+124,665]];
  line(brush,ink,10);line(brush,'#ef9920',6.5);line(brush.slice(0,4),'#ffdb68',3.3);
  touch('training',bx-21,632,368,112);
  follow(f.nav);
  plate(265,660,492,83,grad(616,82,'#0e3c44','#041b24'),'#c9d0ab',32);
  for(let i=0;i<3;i++){
   const dx=104+160*i;
   if(i){
    line([[dx-80,638],[dx-80,686]],ink,5);
    line([[dx-80,636],[dx-80,684]],'#bed7b4',3)
   }
   icon(3+i,dx,620,95);stamp(dx,675,['排行榜','装扮','商店'][i],31,ivory,ink,0);
   touch(['board','dress','shop'][i],dx,643,148,121)
  }
  lineup()
 }
 function vs(y,size){
  c.save();c.translate(C,y);c.rotate(-.11);
  line([[-size*.95,size*.52],[size*.96,-size*.55]],gold,12);
  stamp(0,0,'VS',size,grad(-size*.5,size,'#fffdeb','#ffad20'),'#861607',-.23);c.restore()
 }
 function arena(room,match){
  const a=W*.286,b=W-a,j=pref.skin===0?1:0,search=page==='search';
  if(!room){
   background('Stage');
   // Two solid passes of the same model give the opponent a cyan rim.
   figure(1,b,470,401,false,0,2);
   figure(1,b,466,393,false,0,1);
   stamp(b,333,'?',152,ivory,navy,0)
  }else background('Inn');
  animate(glints);
  header(room?'好友房':'排位赛');
  fighter(pref.skin,a,467,376);
  if(room){
   plate(C,57,451,69);text(C-97,56,'房间号',31,ivory);text(C+78,56,code.slice(0,3)+' '+code.slice(3),40,gold);
   if(ready||guest)fighter(j,b,467,390,true);
   else{
    plate(b,298,142,142,'#06304abd',mint);text(b,294,'+',104,ivory);touch('ready',b,296,215,195)
   }
   vs(225,88);
   chip(null,a,501,365,60,guest?'山野拳手   ·   访客':'山野拳手   ·   房主','red',30);
   chip(null,b,501,393,60,guest?'洱海小霸王   ·   房主':ready?'洱海小霸王   ✓ 已准备':'等待好友加入','teal',29);
   if(phrase>=0)chip(null,a-109,129,224,59,phrases[phrase],'light',24);
   chip('swap',151,645,239,80,'⇄  切换角色','dark',26);
   chip('chat',396,645,208,80,'快捷语','teal',28);
   text(C,649,'三局两胜  ·  不计段位',23,ivory,ink,6);
   button(ready?'roomResult':'ready',W-276,634,452,117,ready?'开始对战':guest?'准备':'邀请好友',51,false,1);
   text(C,580,ready?'房间演示  ·  开始后预览结算':'房间演示  ·  仅预览，不发送邀请',21,ivory,ink,6)
  }else{
   plate(C,62,414,73);icon(0,C-170,54,99);text(C-45,60,ranks.me?.tier||'未定级',36,ivory);text(C+102,60,ranks.me?ranks.me.points+' 分':'—',29,gold);
   chip(null,C,115,254,43,'同段排位  ·  三局两胜','light',24);
   vs(320,Math.min(136,W*.093));
   chip(search?null:'swap',a,500,315,59,hero[pref.skin],'red',34);
   if(!search){arrows(a-123,501,27,gold,-1);arrows(a+123,501,27)}
   chip(null,b,500,310,59,search?'匹配中'+'.'.repeat(1+Math.floor(clock*3)%3):'同段位对手','teal',32);
   for(let i=0;i<hero.length;i++){
    const x=69+105*i;
    face(i,x,637,91,false,pref.skin===i);
    if(pref.skin===i){plate(x+35,675,39,39,ink);text(x+35,675,'✓',25,gold)}
    if(!owned(i))chip(null,x,675,96,36,'未解锁','dark',20);
    if(!search)touch('role/'+i,x,637,100,115)
   }
   if(!search)chip('@help',424,646,211,75,'招式表','dark',27,8);
   else if(match.fill)chip(match.human?null:'@waitHuman',424,646,192,67,match.human?'仅匹配真人':'只等真人','dark',24);
   stamp(C+17,646,'1V1  ·  三局两胜',27,ivory,ink,0);
   button(search?'rank':'search',W-272,633,446,118,search?'取消匹配':'开始匹配',51,search,0);
   if(search){
    const elapsed=Math.floor(match.ms/1000);
    text(C,563,(match.online?'正在寻找玩家':'本地匹配')+'  ·  '+elapsed+' 秒  ·  '+(match.human?'仅限同段位真人':match.fill?'优先真人，超时陪练补位':'优先匹配同段位'),22,ivory,ink,6);
    if(!pref.reduce)animate(()=>{
     c.save();const t=clock%1;c.globalAlpha=1-t;ring(b,321,76+88*t,mint,5);c.restore()
    })
   }
  }
 }
 function result(real){
  const win=!real||real.winner===0,draw=real&&real.winner<0;
  const x=W*.295,y=632,p=W*.725,w=Math.min(609,W*.43),online=real?.online;
  const player=real?.player,i=player?.skin??pref.skin,codeNow=player?.outfit??loadout(i);
  background('Stage',.19);
  if(win&&!pref.reduce)c.model('Foil',0,0,W,720);
  fighter(i,x,y,453,false,Math.floor(codeNow/10),codeNow%10,win,{player,draw});
  plate(p,312,w,370,grad(127,370,'#0d4653','#022634','#041b2d'),gold,49);
  if(win&&!pref.reduce)c.model('Curl',0,0,W,720);
  caption(draw?'平局':win?'胜利':'惜败','headline',draw?4:win?0:3,205,107,325,pref.reduce?1:real?real.age:()=>enter);
  c.save();c.translate(242,115);c.rotate(-.09);
  plate(291,0,238,98);text(291,0,real?real.scores.join(' : '):'2 : 1',74,ivory);c.restore();
  icon(win?0:4,p,99,178);
  stamp(p,213,online?online.ranked?'排位赛':'好友对决':real?.bot?'排位陪练':real?'人机挑战':'好友对决',61);
  text(p,300,real?'第 '+real.round+' 局   ·   '+real.reason:'山野拳手   VS   洱海小霸王',33,gold);
  if(online?.rewardError)text(p,363,'成长奖励未保存',24,gold);
  else if(real?.done&&receipt)text(p,363,'Lv.'+receipt.up+'   经验 +'+receipt.exp+'   金币 +'+receipt.coins+(receipt.first?'  首胜':''),26,mint);
  else text(p,363,real?'最高连击  '+real.stats:'三局两胜   ·   不计段位',30,ivory);
  line([[p-w*.43,407],[p+w*.43,407]],gold,3);
  if(online){
   const r=online.rating,waiting=online.vote===online.seat;
   const ranked=r?r.tier+'  '+r.points+' 分  ·  '+r.wins+' 胜 '+r.losses+' 负':online.unrated?'积分保存失败':'正在结算积分…';
   const status=online.gone?'对手已离开':waiting?'等待对方同意':online.vote!==null?'对手想再来一场':'本场结束';
   text(p,451,online.ranked?ranked:status,24,ivory);
   chip('@leave',145,664,224,62,'回到大厅','dark',26);
   if(online.ranked||!waiting&&!online.gone)button('@again',p,611,w*.91,133,online.ranked?'重新匹配':'再战一场',68,false,4);
   return
  }
  text(p,451,real?.bot?'进阶人机  ·  不计段位':real?levels[real.difficulty??pref.level]+'  ·  '+(real.done?'挑战结束':'三局两胜'):'好友房   '+code,28,ivory);
  chip('@home',145,664,224,62,'返回大厅','dark',26);
  if(real&&real.replay)chip('@replay',414,664,220,62,'回看终结','teal',26);
  if(!real)text(p,529,'结算预览  ·  不计入战绩',21,ivory,ink,6);
  button(real?'@start':'room',p,611,w*.91,133,real&&!real.done?(draw?'加赛':'下一局'):'再来一局',68,false,4)
 }
 function training(){
  background('Gym',.22);header('训练场');
  const x=W*.28,p=W*.714;
  fighter(pref.skin,x,568,435);
  chip('swap',x,606,277,64,hero[pref.skin]+'   ⇄','teal',31);
  modal(p,374,646,560,grad(95,552,'#145267','#041c30'),gold,42);
  icon(6,p-164,146,135);stamp(p+24,150,'人机挑战',50);
  levels.forEach((s,i)=>chip('level/'+i,p+(i-1)*183,254,164,67,s,pref.level===i?'light':'dark',29));
  button('@start',p,364,481,93,'开始挑战',43,false,4);
  chip('@train',p-140,483,250,70,'自由训练','teal',29);
  chip('@guide',p+140,483,250,70,'新手引导','light',29);
  [['help','招式表'],['menuBook','食材图鉴'],['arts','奥义演示'],['demo','特写预览']].forEach(([id,s],i)=>{
   chip('@'+id,p+(i-1.5)*149,586,135,61,s,'dark',22)
  })
 }
 function friends(){
  background('Inn',.28);header('好友房');
  const x=W*.3;
  fighter(pref.skin,x,554,418);
  const p=W*.716;
  modal(p,356,556,528,grad(95,528,'#12475d','#041c30'),gold,45);
  icon(1,p,154+5*Math.sin(clock*3),198);stamp(p,263,'好友切磋',46);
  text(p,314,'房间界面预览  ·  三局两胜',23,ivory);
  button('create',p,395,424,88,'创建房间',45);
  button('join',p,512,424,88,'输入房号',45,true);
  if(!miniMode)chip('@online',x,611,332,72,'联机对战','dark',32,1)
 }
 function join(){
  background('Inn',.59);header('加入房间');
  modal(C,359,626,647,grad(47,635,'#11465a','#02192e'),gold,44);
  text(C,97,'输入 6 位房号  ·  预览',32,ivory);
  for(let i=0;i<6;i++){
   const x=C+(i-2.5)*80;
   box(x-33,138,66,77,15,'#021321',i===code.length?gold:'#488392',3);text(x,179,code[i]||'',45,gold)
  }
  for(let i=0;i<12;i++){
   const s=i<9?String(i+1):['删除','0','加入'][i-9];
   chip(i===11?(code.length===6?'joinRoom':null):'key/'+(i===9?'del':s),C+(i%3-1)*165,285+Math.floor(i/3)*101,146,79,s,i===11&&code.length===6?'red':'dark',34)
  }
 }
 function tabs(labels,x,y,w){
  const step=w/labels.length;
  labels.forEach((s,i)=>chip('tab/'+i,x+(i-(labels.length-1)/2)*step,y,step-13,60,s,i===tab?'light':'dark',26))
 }
 function board(){
  tabs(['积分榜','胜场榜'],C-293,184,394);
  for(let i=0;i<2;i++)chip('scope/'+i,C+15+i*155,184,144,53,i?'好友':'全服',scope===i?'teal':'dark',25);
  chip('refresh',C+403,184,154,53,'刷新','dark',24);
  if(scope){
   if(friendsBoard?.available())c.insert({draw:()=>friendsBoard.draw(W,lift)});
   else text(C,410,'请在微信小游戏中查看好友榜',30,ivory);
   return
  }
  if(!ranks.lists){text(C,400,ranks.status,32,ivory);return}
  const {top,position}=ranks.lists[tab];
  if(!top.length)text(C,393,'暂无战绩，完成首场排位即可上榜',29,ivory);
  function row(r,i,place){
   const y=265+i*67,me=i===5;
   box(C-494,y-28,988,57,17,me?'#157878':'#011e30aa',me?mint:null);
   text(C-431,y,place?String(place):'—',27,place<=3?gold:ivory);
   face(me?pref.skin:r.skin,C-333,y,50,true);
   text(C-173,y,me?'我 · '+r.name:r.name,25,ivory);
   text(C+34,y,r.tier,26,gold);
   text(C+198,y,r.wins+' 胜 '+r.losses+' 负',24,tab?gold:ivory);
   text(C+390,y,r.points+' 分',26,tab?ivory:gold)
  }
  top.forEach((r,i)=>row(r,i,i+1));row(ranks.me,5,position)
 }
 function daily(){
  const count=rewards.tasks.filter(complete).length;
  text(C-381,167,'今日进度  '+count+' / 7',25,gold);
  box(C-244,158,368,18,9,'#041827');
  if(count)box(C-244,158,368*count/7,18,9,grad(158,18,mint,'#0cb3a6'));
  icon(7,C+300,166,45);text(C+398,167,String(coins()),27,gold);
  rewards.tasks.forEach((task,i)=>{
   const [name,hint,key,goal,reward]=task,y=228+i*62,done=!!(journal.mask&1<<i),ready=readyTask(task,i);
   box(C-495,y-27,990,54,15,ready?'#175550':'#051f32cc',ready?gold:'#346071',2);
   badge('daily',C-453,y,47);
   text(C-406,y,name,24,ivory,null,0,'left');text(C-248,y,hint,22,'#b2e0ef',null,0,'left');
   text(C+49,y,Math.min(journal[key],goal)+' / '+goal,23,complete(task)?mint:ivory);
   icon(7,C+157,y,39);text(C+219,y,'+'+reward,23,gold);
   if(done)text(C+391,y,'✓ 已领取',23,mint);
   else chip(ready?'claim/'+i:'training',C+391,y-2,164,44,ready?'领取':i<4?'去训练':'去挑战',ready?'light':'teal',23)
  })
 }
 function mailbox(){
  const list=letters(),claimed=!!(journal.mail&2);
  if(!list.length){
   badge('mail',C,327,113);text(C,432,'邮件已全部清理',31,ivory);return
  }
  if(!list.includes(item))item=list[0];
  const titles=['新手福利','擂台来信'];
  list.forEach((id,i)=>{
   const y=222+i*104;
   plate(C-329,y,315,87,id===item?'#137b82':'#07283a',id===item?gold:'#346071',20);
   badge('mail',C-434,y,57);
   text(C-306,y-14,titles[id],26,ivory);
   text(C-306,y+18,id?(journal.mail&8?'已读':'未读'):claimed?'附件已领取':'有附件待领取',19,id?mint:gold);
   if(id?!(journal.mail&8):!claimed)dot(C-408,y-20);
   touch('letter/'+id,C-329,y,315,87)
  });
  chip('clean/all',C-329,582,269,58,'一键清理','dark',25);
  box(C-141,165,630,443,27,'#062336','#407284',2);
  stamp(C+174,222,titles[item],38);
  line([[C-94,268],[C+444,268]],'#376073',2);
  const lines=item?['欢迎来到苍山擂台！','在训练场熟悉轻轻重连招。','看准第三拳，上划防御键弹反。','再按一次防御键，试试旋转飞踢！']:
   ['欢迎加入一拳下锅！','送你一副全角色通用的海盐缠带。','领取后可在装扮中穿戴。'];
  lines.forEach((s,i)=>text(C+174,311+i*43,s,24,ivory));
  if(!item){
   box(C-86,434,519,67,19,'#133e4f');icon(7,C-39,467,54);text(C+48,467,'1000',29,gold);
   c.model('Mitt',C+120,431,74,74,gear.appearance(pref.skin,1));text(C+301,467,'海盐缠带拳套',24,mint)
  }
  if(!item&&!claimed)chip('gift',C+174,551,295,62,'领取附件','light',28);
  else chip('clean/one',C+174,551,255,56,'清理邮件','teal',24)
 }
 function news(){
  badge('news',C-195,205,78);stamp(C+53,204,'苍山擂台快报',44);
  const entries=[
   ['新手福利','到邮件领取 1000 金币和海盐缠带拳套。'],
   ['每日挑战','每天七项挑战，全部完成可领 310 金币。'],
   ['好友排行','积分榜和胜场榜均可切换全服与微信好友。']
  ];
  entries.forEach(([title,detail],i)=>{
   const y=322+107*i;
   box(C-475,y-43,950,87,23,'#062336','#346071',2);
   if(i===2)icon(3,C-411,y,69);else badge(i?'daily':'mail',C-411,y,62);
   text(C-265,y,title,28,gold);text(C-145,y,detail,24,ivory,null,0,'left')
  })
 }
 function wardrobe(shop,p){
  const mitt=mitts(),list=mitt?gloves:styles[browse],kit=gear.appearance(browse,mitt?equipped[browse]*10+item:item*10+hand);
  const tone=mitt?kit.light:kit.aura||gold,rank=Math.max(0,item-2);
  const key=purchaseKey(),price=cost(key),locked=price&&!purchases.has(key),on=(mitt?hand:equipped[browse])===item;
  const x=C-279;
  shine(x,362,226,tone+'55');
  plate(x,178,222,43,ink,tone);
  text(x,177,mitt?list[item][4]:['经典配色','精致','稀有','传说'][rank],23,tone);
  fighter(browse,x,536,320,false,kit.look,kit.hand);
  stamp(x,576,mitt?list[item][0]:hero[browse]+' · '+list[item][0],31);
  text(x,613,notice||'余额  '+coins()+' 金币',21,notice?mint:gold);
  if(mitt){
   for(const side of [-1,1]){
    line([[p+side*100,254],[p+side*240,254]],'#66bdbb88',2);
    star(p+side*86,254,7,gold)
   }
   text(p,254,'全角色通用',24,gold)
  }else hero.forEach((s,i)=>chip('browse/'+i,p+(i-1)*180,254,168,46,s,browse===i?'teal':'dark',23));
  list.forEach(([name],i)=>{
   const cx=p+(i%3-1)*180,cy=341+126*Math.floor(i/3),selected=i===item;
   const k=mitt?'g'+i:'s'+browse+i,paid=!cost(k)||purchases.has(k);
   const active=(mitt?hand:equipped[browse])===i;
   const edge=mitt?gloves[i][2]:[mint,mint,mint,'#83dfff','#d7a4ff',gold][i];
   plate(cx,cy,167,116,grad(cy-58,116,selected?'#207c86':'#173b54','#041e32'),selected?gold:'#457081',17);
   if(selected)box(cx-80,cy-55,160,110,14,'#ffe78b0d',gold,1);
   if(mitt){
    const shape=gear.appearance(browse,10*equipped[browse]+i);
    c.model('Mitt',cx-70,cy-51,79,79,shape)
   }else figure(browse===2?4:browse,cx-31,cy+24,75,false,i,0,false,false,0);
   text(cx+39,cy-11,active?'穿戴中':paid?'已拥有':cost(k)+' 金',18,active?mint:gold);
   text(cx,cy+36,name,21,edge);touch('item/'+i,cx,cy,167,116)
  });
  chip(on?null:locked?shop?'purchase':'find':'equip',p,584,362,66,
   on?'已穿戴':locked?shop?price+' 金币购买并穿戴':'前往商店':mitt?'穿戴拳套':'穿戴皮肤',on?'dark':'red',27)
 }
 function catalog(shop){
  const p=C+212;
  if(page!=='select')tabs(shop?['角色','皮肤','拳套','道具']:['皮肤','拳套','特写'],p,193,540);
  if(page==='select'||shop&&tab===0){
   if(!shop)text(p,191,'选择拳手  ·  确认出战',29,gold);
   fighter(item,C-292,539,350);stamp(C-292,589,hero[item],38);
   hero.forEach((name,i)=>{
    const x=p+(i-1)*180;
    plate(x,361,170,231,i===item?'#157878':'#041f32',i===item?gold:'#598797',25);
    figure(i===2?4:i,x,395,140);text(x,415,name,26,ivory);
    text(x,451,pref.skin===i?'当前出战':owned(i)?'已拥有':'未解锁',21,owned(i)?mint:gold);
    touch('item/'+i,x,361,170,231)
   });
   text(p,512,notice||(shop?'余额  '+coins()+' 金币':hero[item]+'  ·  '+skill[item]),24,gold);
   const on=item===pref.skin;
   chip(on?null:owned(item)?'pick':shop?'buy':'store',p,579,345,72,
    on?'当前出战':owned(item)?'确认出战':shop?prices[item]+' 金币解锁':'前往商店',on?'dark':'red',31);
   return
  }
  if(costumes()||mitts()){wardrobe(shop,p);return}
  const list=shop?['挑战券','训练卷']:hero;
  if(shop)icon([2,8][item],C-287,365,286);else fighter(item,C-292,557,344,false,equipped[item],hand,true);
  stamp(C-290,599,list[item],36);
  list.forEach((s,i)=>{
   const x=p+(i-(list.length-1)/2)*(shop?264:180);
   plate(x,377,shop?232:170,241,i===item?'#147079':'#041f32',i===item?gold:'#598797',28);
   if(shop)icon([2,8][i],x,358,151);else figure(victory(i),x,431,155);
   text(x,461,s,26,ivory);touch('item/'+i,x,377,shop?232:170,241)
  });
  text(p,569,shop?'道具暂未开售':'外观预览',30,gold)
 }
 function profile(){
  const i=pref.skin,x=C+165,xp=career.xp(growth,i),lv=career.level(xp),n=lv===30?100:xp%100;
  fighter(i,C-294,552,337);
  chip('swap',C-294,574,255,55,hero[i]+'   ⇄','teal',26);
  stamp(x,201,ranks.me?.name||'山野拳手',40);
  text(x,259,(ranks.me?ranks.me.tier+'  '+ranks.me.points+' 分':'未定级')+'   ·   '+career.title(growth,i),26,gold);
  text(x,319,hero[i]+'   Lv.'+lv+'   '+career.rank(growth,i),28,ivory);
  box(x-233,350,466,16,8,ink);if(n)box(x-233,350,4+4.62*n,16,8,mint);
  text(x,398,lv===30?'熟练度已满':n+' / 100 经验   ·   5 / 10 / 20 / 30 级晋升',21,mint);
  text(x,445,'人机  '+pref.wins+' 胜 / '+pref.played+' 场    最高连击  '+pref.best,23,ivory);
  text(x,493,'每位拳手达到 5 级，自动奖励 200 金币',21,gold);
  chip('titles',x-126,565,234,62,'我的称号','light',26);
  chip('@settings',x+126,565,234,62,'游戏设置','teal',26)
 }
 function badges(){
  chip('title/0',C,185,524,63,(growth.title?'切换熟练度称号':'佩戴中')+'  ·  '+career.rank(growth,pref.skin),'light',26);
  career.titles.forEach(([name,hint,k,goal],i)=>{
   const x=C+(i%2?245:-245),y=291+Math.floor(i/2)*128,ok=growth[k]>=goal;
   plate(x,y,464,111,ok?'#125257':navy,ok?gold:'#48717a',18);
   text(x-92,y-20,name,28,ok?gold:ivory);
   text(x+116,y-19,ok?growth.title===i+1?'已佩戴':'点击佩戴':growth[k]+' / '+goal,22,ok?mint:ivory);
   text(x,y+23,hint,21,ivory);
   touch('title/'+(i+1),x,y,460,108)
  });
  text(C,670,notice||'完整对局累计  ·  训练场不计入称号',22,gold,ink,5)
 }
 function sign(){
  stamp(C,182,'苍山七日修行',42);
  text(C,238,'累计登录  ·  中断不重置  ·  第七日领取牛肝菌皮肤',23,ivory);
  const ready=growth.last<rewards.day()&&growth.sign<7;
  career.gifts.forEach((g,i)=>{
   const x=C+(i-3)*139,got=i<growth.sign,now=ready&&i===growth.sign;
   plate(x,383,127,226,grad(270,226,...(now?['#ad481c','#63162a']:got?['#1d625e','#06303b']:['#164358','#071c30'])),now?ivory:gold,20);
   text(x,304,'第 '+(i+1)+' 天',22,ivory);
   if(g==='s05')figure(0,x,425,100,false,5,0,false,false,0);
   else if(g==='g3')c.model('Mitt',x-48,330,96,96,gear.appearance(0,3));
   else icon(7,x,378,78);
   text(x,443,giftName(g),21,gold);
   text(x,475,got?'已领取':now?'可领取':'待开启',18,got?mint:ivory)
  });
  chip('checkin',C,560,380,68,ready?'领取今日奖励':growth.sign===7?'七日修行已完成':'明日再来',ready?'light':'dark',28);
  text(C,614,notice||'北京时间零点刷新  ·  已购买的同款自动抵扣',20,mint)
 }
 function welcome(){
  icon(6,C,227,150);stamp(C,341,'一拳把对手打下锅！',49);
  text(C,412,'移动、出拳、闪避、绝招  ·  四步入门',28,ivory);
  chip('back',C-170,517,258,76,'跳过','dark',30);
  chip('@guide',C+145,517,312,76,'开始学拳','light',32);
  text(C,601,'随时可以从训练场重新学习',22,mint)
 }
 function collection(){
  background('Gym',.45);header(panels[page]);
  modal(C,385,1052,524,grad(122,524,'#144557','#041b30'),gold,36);
  if(page==='board')board();
  else if(page==='daily')daily();
  else if(page==='mail')mailbox();
  else if(page==='news')news();
  else if(page==='sign')sign();
  else if(page==='titles')badges();
  else if(page==='welcome')welcome();
  else if(page==='profile')profile();
  else catalog(page==='shop');
  const hints={shop:tab===3?'':'排位首胜额外奖励 100 金币',daily:notice||'北京时间 0 点刷新  ·  前四项可在训练场完成  ·  胜场按整场结算',
   mail:notice||'一键清理会保留未领取的附件',board:scope?'好友榜仅展示已同步的微信好友战绩':'排位胜 +20  ·  负 −10  ·  补位同分'};
  if(mitts())text(C,687,'拳套属性仅训练与人机生效',23,ivory,ink,6);
  else if(costumes()&&!owned(browse))text(C,687,'可提前穿戴，角色需单独解锁',23,ivory,ink,6);
  else if(hints[page])text(C,669,hints[page],23,ivory,ink,6)
 }
 function draw(width,time,dt,real,inset,match,left=0){
  outside=null;lift=0;moving.length=0;
  W=width;C=W/2;clock=pref.reduce?0:time;
  c.save();
  if(real)result(real);
  else if(page==='home'||focus)home(inset,left);
  else if(page==='rank'||page==='search'||page==='room')arena(page==='room',match);
  else if(page==='roomResult')result(null);
  else if(page==='friends')friends();
  else if(page==='join')join();
  else if(page==='training')training();
  else collection();
  if(outside)c.restore();
  if(real||!focus&&!['home','rank','search','room'].includes(page))animate(glints);
  if(!real&&!focus&&!pref.reduce&&enter<.16)animate(()=>{
   if(enter>=.16)return;
   c.save();c.globalAlpha=.32*(1-enter/.16);c.fillStyle=navy;c.fillRect(0,0,W,720);c.restore()
  });
  c.restore()
 }
 return {palette,portrait,loadout,coins,wallet,restoreWallet,finish,receipt:r=>{receipt=r},progress,rollover,draw,motion,flash,effects,dismiss,clearEffects:()=>{sparks.length=0},animating:()=>sparks.length>0,
  entering:()=>!!lift,handle,back,key,current:()=>page,reset:()=>go('home'),atHome:()=>page==='home',
  step,gesture,release,picking:()=>!!focus,inHall:()=>page==='home'||!!focus,
  travelling:()=>!!focus&&(focus.time<flight||!!focus.slide||!!focus.drag?.swipe||focus.closing)}
};
