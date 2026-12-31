'use strict';
const http = require('node:http');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {gzipSync} = require('node:zlib');
const {randomInt,randomBytes} = require('node:crypto');
const {WebSocketServer} = require('ws');
const {Arena,ArenaInput,PARRY_RULES} = require('../mini/duel');

function releaseBites(game,inputs) {
  const first=game.abandonBite(0,inputs[0][3]);
  const second=game.abandonBite(1,inputs[1][3]);
  return first||second;
}

// The bot submits the same input frames as a peer. Keep AI memory and its
// random stream off the replicated Arena so prediction remains deterministic.
function sparring(game,p){
  if(!p.brain){
    let seed=game.seed;
    p.brain=Object.assign(Object.create(game),{cpu:true,level:p.level,
      rand:()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)});
    p.memory={ai:.18+p.brain.rand()*.33}
  }
  const f=Object.assign(Object.create(game.p[1]),p.memory);
  f.braced=f.hit?0:Math.max(0,f.braced-1/60);
  let action;
  p.brain.input=id=>{action=id};
  const [x,z]=p.brain.intent(f,game.p[0],1/60);
  for(const k of ['ai','orbit','pace','braced','plan','habits','feints','read','observed'])p.memory[k]=f[k];
  // Sample stick direction in short holds. Button edges still use the current
  // direction, particularly when rolling away from the rim.
  if(action||!p.hold||!--p.hold){
    p.axis=[x,z];p.hold=3+Math.floor(p.brain.rand()*5)
  }
  return action?[x,z,!!f.braced,action]:[...p.axis,!!f.braced]
}

function createServer({fillMs,intro=2000, interval=2800, duration=60,store,verify,moderate,deploy,grace=10000}={}) {
  const sessions=new Map(),ranked=new Set();
  const {league,identity}=require('./league'),ladder=league(store);
  const api=store&&require('./cloud').cloudApi(store,verify,sessions,ladder.publishName,moderate);
  const page = readFileSync(join(__dirname, '../Play.html'));
  const gzip = gzipSync(page);
  const server = http.createServer((req,res)=>{
    if(!/^[a-z0-9.:[\]-]+$/i.test(req.headers.host||''))return res.writeHead(400).end();
    if(deploy&&req.url==='/ops/game-release')return deploy.handle(req,res,guests.size>0||matches.size>0);
    if(api&&req.url.startsWith('/cloud/'))return api(req,res);
    if(req.method!=='GET' && req.method!=='HEAD') return res.writeHead(405).end();
    if(req.url==='/health') return res.writeHead(200,{'Content-Type':'text/plain'}).end('hotpot-v1');
    if(!['/','/Play.html'].includes(req.url)) return res.writeHead(404).end();
    const compressed = /\bgzip\b/.test(req.headers['accept-encoding']||'');
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' ws://"+req.headers.host+"; frame-ancestors 'none'",
      'Vary':'Accept-Encoding',...(compressed?{'Content-Encoding':'gzip'}:{})});
    res.end(compressed?gzip:page);
  });
  const sockets = new WebSocketServer({noServer:true,maxPayload:256,perMessageDeflate:false});
  const guests=new Set(), rooms=new Map(), matches=new Set(), queue=new Set(), limits=new Map();
  const actions=new Set(['jab','heavy','dash','super','guard','charge','parry']);
  function send(p,msg) {
    if(p.bot||p.ws.readyState!==1) return;
    if(p.ws.bufferedAmount>65536) return p.ws.terminate();
    p.ws.send(JSON.stringify(msg));
  }
  function both(m,msg){ for(const p of m.players) send(p,msg) }
  function credit(m,winner,kind){
    for(const [i,p] of m.players.entries())if(p.owner&&p.progression&&store?.dress){
      require('./cloud').credit(store,p.owner,p.skin,i===winner,kind).then(result=>{
        if(p.match===m)send(p,{type:'growth',...result})
      }).catch(()=>send(p,{type:'growthError'}))
    }
  }
  function settle(m,winner,forfeit=false){
    ladder.settle(m.players,winner).then(profiles=>{
      credit(m,winner,forfeit?'forfeit':'rank');
      m.players.forEach((p,i)=>send(p,{type:'rating',me:profiles[i]}))
    }).catch(()=>both(m,{type:'unrated'}))
  }
  // Older clients only know fighter IDs 0 and 1.
  function compatible(a,b){
    return a.skin<b.roster&&b.skin<a.roster
  }
  async function enter(p,msg){
    p.requested=true;
    const id=identity(msg,sessions,p.mobile);
    if(!id)return p.ws.close(1008,'login-required');
    await ladder.ready();
    if(p.ws.readyState!==1)return;
    const me=ladder.personal(id);
    if(msg.type==='board'){
      const lists=ladder.board(id);
      // Older clients can't draw Jade's avatar. Only adapt the response.
      if(p.roster===2)for(const list of lists)for(const row of list.top)if(row.skin>=2)row.skin=0;
      return send(p,{type:'board',me,lists})
    }
    if([...matches].some(m=>m.wait&&m.wait.player.id===id)||
       [...guests].some(q=>q.id===id&&(ranked.has(q)||q.match&&q.match.phase!=='done')))return p.ws.close(1008,'already-playing');
    p.id=id;
    send(p,{type:'rating',me});
    for(const first of ranked){
      if(first.ws.readyState===1&&compatible(first,p)&&first.mobile===p.mobile&&ladder.profile(first.id).tier===me.tier)return pair(first,p)
    }
    ranked.add(p);
    if(p.auto){
      p.level=Math.min(2,Math.floor(me.points/100));
      const fill=fillMs??[randomInt(5000,8001),randomInt(8000,12001),randomInt(10000,15001)][p.level];
      p.due=performance.now()+fill;
      return send(p,{type:'waiting',fill})
    }
    send(p,{type:'waiting'})
  }
  // Only a negotiated ranked match can pause. The ticket is private to
  // this seat, valid once and useless without a session for the same player.
  function hold(p,now){
    const m=p.match;
    if(!m||!p.ticket||m.used||m.phase==='done'||m.phase==='intro'&&m.round===1)return false;
    m.used=true;m.wait={player:p,until:now+grace};
    for(const q of m.players){
      q.controls=new ArenaInput();
      if(q!==p)send(q,{type:'hold',ms:grace})
    }
    return true
  }
  function resume(p,msg,now){
    const id=identity(msg,sessions,true);
    if(!p.mobile||!id||p.requested||p.match||p.code||typeof msg.ticket!=='string')return p.ws.close(1008,'resume-denied');
    const m=[...matches].find(m=>m.players.some(q=>q.id===id&&q.ticket===msg.ticket));
    const prior=m?.players.find(q=>q.id===id);
    // A new connection can reach us before the old half-open TCP socket closes.
    if(!prior||(!m.wait&&!hold(prior,now))||m.wait.player!==prior||now>=m.wait.until)return p.ws.close(1008,'resume-denied');
    const seat=m.players.indexOf(prior);
    Object.assign(p,{...prior,ws:p.ws,created:p.created,last:now,since:now,count:1});
    m.players[seat]=p;prior.match=null;m.wait=null;
    if(prior.ws.readyState===1)prior.ws.terminate();
    for(const q of m.players)q.ticket=null;
    if(m.phase!=='play')return round(m);
    m.next=now+1000/60;
    both(m,{type:'resumed',state:m.game,scores:m.scores,round:m.round})
  }
  function release(p) {
    ranked.delete(p);
    queue.delete(p);
    if(p.code) rooms.delete(p.code);
    p.code=null;
    const m=p.match;
    if(!m)return;
    matches.delete(m);m.wait=null;
    if(p.id&&m.phase!=='done'&&(m.phase!=='intro'||m.round>1)){
      const winner=1-m.players.indexOf(p);
      m.scores[winner]=2;
      settle(m,winner,true);
      both(m,{type:'score',scores:m.scores,done:true,forfeit:true});
      m.phase='done'
    }
    for(const q of m.players) {
      q.match=null;
      if(q!==p)send(q,{type:'left',complete:m.phase==='done'});
    }
  }
  function round(m) {
    m.phase='intro';
    m.next=performance.now()+intro;
    m.frame=0;
    const seed=randomInt(2**32),skins=m.players.map(p=>p.skin);
    // Keep the order of the two server seats, including on rematches.
    const names=m.players[0].mobile?m.players.map(p=>p.bot?'陪练':ladder.profile(p.id||p.roomUser).name):undefined;
    const wideRing=m.players.every(p=>p.paced&&p.wideRing);
    m.game=new Arena(skins,seed,m.players.every(p=>p.paced),m.players.every(p=>p.doubleDash),m.players.every(p=>p.comboV2),m.players.every(p=>p.dodgeChoice),m.players.every(p=>p.shieldLift),m.players.every(p=>p.longThird),Math.min(...m.players.map(p=>p.parryRules)),wideRing,m.players.every(p=>p.footwork));
    m.game.comboRules=m.players.every(p=>p.comboRules);
    m.game.duration=duration;
    m.players.forEach((p,seat)=>{
      p.brain=null;p.hold=0;p.controls=new ArenaInput();p.ready=false;
      send(p,{type:'round',ticket:p.ticket,bot:!!m.players[1].bot,seat,skins,names,outfits:m.players.map(player=>player.outfit),seed,round:m.round,scores:m.scores,duration,ordered:true,biteCancel:true,comboRules:m.game.comboRules,paced:m.game.paced,doubleDash:m.game.doubleDash,comboV2:m.game.comboV2,dodgeChoice:m.game.dodgeChoice,shieldLift:m.game.shieldLift,windup:m.game.longThird?1:0,p:m.game.parryRules,wideRing:m.game.wideRing,footwork:m.game.footwork})
    });
  }
  function pair(a,b) {
    release(a);release(b);
    const m={players:[a,b],scores:[0,0],round:1};
    matches.add(m);a.match=b.match=m;
    if(a.id&&a.mobile&&a.recovery&&(b.bot||b.recovery)){
      for(const p of m.players)if(!p.bot)p.ticket=randomBytes(16).toString('hex')
    }
    round(m);
  }
  function tick(m,now) {
    if(m.wait){
      if(now>=m.wait.until)release(m.wait.player);
      return
    }
    if(m.phase==='done'||now<m.next)return;
    if(m.phase==='break')return round(m);
    if(m.phase==='intro') {
      m.phase='play';
      both(m,{type:'go'});
    }
    const game=m.game;
    // Send 60 input frames/s, two 120 Hz physics steps each. Cap catch-up.
    m.next=Math.max(m.next,now-100);
    while(m.next<=now) {
      m.next+=1000/60;
      const inputs=m.players.map((p,i)=>p.bot?sparring(game,p):p.controls.sample(game.p[i],now));
      // Precede the action with a standard v1 snapshot on a cancelled
      // bite. Older clients then simulate the punch/roll from the same
      // free stance, without awarding food or waiting for a periodic sync.
      if(releaseBites(game,inputs))both(m,{type:'sync',state:game,cause:'biteCancel'});
      game.frame(inputs);
      game.events.length=0;
      both(m,inputs);
      if(++m.frame%120===0||game.winner!==null)both(m,{type:'sync',state:game});
      if(game.winner===null)continue;
      if(game.winner>=0)m.scores[game.winner]++;
      const done=m.scores.includes(2);
      if(done&&m.players[0].id)settle(m,m.scores.indexOf(2));
      else if(done)credit(m,m.scores.indexOf(2),'room');
      if(done&&store?.match)store.match(m).catch(()=>console.error('对局写入失败'));
      both(m,{type:'score',scores:m.scores,done});
      m.phase=done?'done':'break';
      m.next=now+interval;m.round++;
      return;
    }
  }
  function handle(p,msg,now) {
    if(!msg || typeof msg!=='object')return;
    if(msg.type==='ping')return send(p,{type:'pong'});
    if(msg.type==='resume')return resume(p,msg,now);
    if(msg.type==='waitHuman'&&ranked.has(p)&&p.due){
      p.due=0;return send(p,{type:'waiting',human:true})
    }
    if(msg.type==='rules'){
      if(!p.match&&!p.requested&&!p.code&&!queue.has(p)){
        p.recovery=msg.resume===1;p.auto=msg.auto===true;p.progression=msg.growth===1;
        p.wideRing=msg.wideRing===true;p.footwork=msg.footwork===true
      }
      if(!p.match&&Number.isInteger(msg.p)&&msg.p>=5&&msg.p<=PARRY_RULES)p.offeredRules=msg.p;
      return;
    }
    const m=p.match;
    if(m) {
      if(p.id&&msg.type==='concede'){release(p);return p.ws.close()}
      if(m.wait)return;
      if(!p.id&&msg.type==='again'&&m.phase==='done'){
        p.ready=true;
        if(m.players.every(q=>q.ready)){
          m.scores=[0,0];m.round=1;round(m)
        }else both(m,{type:'vote',seat:m.players.indexOf(p)});
      }
      if(msg.type!=='input'||m.phase!=='play')return;
      const {x,z,g,a}=msg;
      if(![x,z].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)||typeof g!=='boolean')return;
      p.controls.push(x,z,g,actions.has(a)&&(a!=='charge'||m.game.comboRules)&&(a!=='parry'||m.game.shieldLift)?a:null,now);
      return;
    }
    if(p.requested||p.code||queue.has(p)||![0,1,2].includes(msg.skin))return;
    if(p.mobile)p.owner=sessions.get(msg.token)?.id;
    p.comboRules=msg.comboRules===true;
    p.paced=p.comboRules&&msg.paced===true;
    p.doubleDash=p.paced&&msg.doubleDash===true;
    p.comboV2=p.paced&&msg.comboV2===true;
    p.dodgeChoice=p.comboV2&&msg.dodgeChoice===true;
    p.shieldLift=p.dodgeChoice&&msg.shieldLift===true;
    p.longThird=p.shieldLift&&msg.windup===1;
    p.parryRules=Number.isInteger(msg.p)&&msg.p>=1&&msg.p<=PARRY_RULES?msg.p:1;
    if(p.parryRules===4&&p.offeredRules)p.parryRules=p.offeredRules;
    p.roster=msg.roster===3?3:2;
    if(msg.skin>=p.roster)return p.ws.close(1008);
    p.skin=msg.skin;
    // Visual IDs only. Older clients omit the field and use default gear.
    p.outfit=Number.isInteger(msg.outfit)&&msg.outfit>=0&&msg.outfit<60&&msg.outfit%10<6?msg.outfit:0;
    if(msg.type==='rank'||msg.type==='board')return enter(p,msg).catch(()=>p.ws.close(1011));
    if(p.mobile){
      // Room matches require a session but never get a ranked id or award points.
      p.roomUser=identity(msg,sessions,true);
      if(!p.roomUser||!['create','join'].includes(msg.type))return p.ws.close(1008);
    }
    switch(msg.type) {
      case 'queue': {
        const first=Array.from(queue).find(q=>compatible(q,p));
        if(first)return pair(first,p);
        queue.add(p);return send(p,{type:'waiting'});
      }
      case 'create':
        do {p.code=String(randomInt(100000,1000000))} while(rooms.has(p.code));
        rooms.set(p.code,p);
        return send(p,{type:'room',code:p.code});
      case 'join': {
        const host=rooms.get(msg.code);
        if(!host||host.mobile!==p.mobile||p.mobile&&p.roomUser===host.roomUser||!compatible(host,p))return send(p,{type:'missing'});
        return pair(host,p);
      }
    }
  }
  server.on('upgrade',(req,socket,head)=>{
    if(deploy?.draining())return socket.destroy();
    const ip=req.socket.remoteAddress;
    const origin=req.headers.origin;
    const mobile=req.url==='/arena/ranked';
    if(!mobile&&(req.url!=='/arena/v1'||!['http://','https://'].some(s=>origin===s+req.headers.host))
      ||guests.size>=100||(limits.get(ip)||0)>=30)return socket.destroy();
    limits.set(ip,(limits.get(ip)||0)+1);
    sockets.handleUpgrade(req,socket,head,ws=>{
      const p={ws,mobile,created:performance.now(),last:performance.now(),since:performance.now(),count:0};
      guests.add(p);
      ws.on('error',()=>ws.terminate());
      ws.on('close',()=>{guests.delete(p);if(!hold(p,performance.now()))release(p)});
      ws.on('message',(data,binary)=>{
        const now=performance.now();
        if(now-p.since>=1000){p.since=now;p.count=0}
        if(binary||++p.count>110)return ws.terminate();
        p.last=now;
        let msg;
        try{msg=JSON.parse(data)}catch{return ws.close(1007)}
        handle(p,msg,now);
      });
    });
  });
  const clock=setInterval(()=>{
    const now=performance.now();
    for(const p of ranked)if(p.due&&now>=p.due&&p.ws.readyState===1){
      const {level,roster,comboRules,paced,doubleDash,comboV2,dodgeChoice,shieldLift,longThird,parryRules,wideRing,footwork}=p;
      pair(p,{bot:true,level,roster,comboRules,paced,doubleDash,comboV2,dodgeChoice,shieldLift,longThird,parryRules,wideRing,footwork,
        skin:randomInt(roster),outfit:randomInt(6)*10+randomInt(6)})
    }
    for(const m of matches)tick(m,now);
  },8);
  const watchdog=setInterval(()=>{
    const now=performance.now();
    for(const p of guests)if(now-p.last>(p.ticket&&p.match?.phase==='play'&&!p.match.used?3500:12000)||(!p.match&&now-p.created>600000)||(p.match?.phase==='done'&&now-p.match.next>120000)) p.ws.terminate();
  },1000);
  const reset=setInterval(()=>limits.clear(),60000);
  server.on('close',()=>[clock,watchdog,reset].forEach(clearInterval));
  return server;
}
if(require.main===module){
  const port=Number(process.env.PORT||process.argv[2]||8787);
  async function start(){
    let store;
    if(process.env.DB_NAME){
      if(!process.env.DB_USER||!process.env.DB_PASSWORD)throw Error();
      store=await require('./cloud').openStore();
      if(!process.env.DY_SECRET||!process.env.DY_APP_ID)console.warn('抖音登录未配置');
    }
    const gateway='C:/Program Files/FightGameDeploy/gateway.cjs';
    const deploy=store&&process.platform==='win32'&&require('node:fs').existsSync(gateway)?require(gateway)():null;
    createServer({store,deploy}).listen(port,store?'127.0.0.1':process.env.HOST||'0.0.0.0',()=>console.log('Hotpot listening on '+port));
  }
  start().catch(()=>{console.error('数据库初始化失败，请检查本机连接和权限');process.exitCode=1});
}
module.exports={createServer,releaseBites};
