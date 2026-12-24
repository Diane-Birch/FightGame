// Record actual geometry, shader sources and draw calls from the offline build.
// Default records the arena alone. --hud records the actual mobile GPU
// composition including the orthographic scenery and vector text.
const fs=require('fs'),vm=require('vm');
require('./pack.js');
fs.mkdirSync('work',{recursive:true});
const ops=[],record=(...x)=>ops.push(x);
let id=0;
const gl=new Proxy({
 ARRAY_BUFFER:34962,ELEMENT_ARRAY_BUFFER:34963,STATIC_DRAW:35044,DYNAMIC_DRAW:35048,
 VERTEX_SHADER:35633,FRAGMENT_SHADER:35632,DEPTH_TEST:2929,BLEND:3042,CULL_FACE:2884,
 TRIANGLES:4,TRIANGLE_STRIP:5,UNSIGNED_SHORT:5123,UNSIGNED_BYTE:5121,BYTE:5120,SHORT:5122,FLOAT:5126,
 COLOR_BUFFER_BIT:16384,DEPTH_BUFFER_BIT:256,SRC_ALPHA:770,ONE_MINUS_SRC_ALPHA:771,CW:2304,CCW:2305,
 getProgramParameter:()=>true,getShaderParameter:()=>true,getExtension:()=>process.argv.includes('--instanced')?{
  vertexAttribDivisorANGLE:(...args)=>record('vertexAttribDivisor',...args),
  drawElementsInstancedANGLE:(...args)=>record('drawElementsInstanced',...args)
 }:null,
 bufferData:(target,data,usage)=>record('bufferData',target,typeof data==='number'?data:bytes(data),usage),
 bufferSubData:(target,offset,data)=>record('bufferSubData',target,offset,bytes(data))
},{get(o,k){
 if(k in o)return o[k];
 if(k.startsWith('create')||k.startsWith('get'))return (...args)=>{const token='@'+(++id);record(k,token,...args);return token};
 return (...args)=>record(k,...args.map(x=>ArrayBuffer.isView(x)||Array.isArray(x)?Array.from(x):x))
}});
function bytes(data){return Buffer.from(data.buffer,data.byteOffset,data.byteLength).toString('base64')}
const events={},canvas=()=>({
 addEventListener:(id,fn)=>{events[id]=fn},
 getContext:t=>t==='webgl'?gl:new Proxy({},{get:(o,k)=>o[k]||(()=>{})}),style:{}
});
let allocated=0;
class Counted extends Float32Array{constructor(...a){super(...a);if(a[0]===16)allocated++}}
const ctx={Float32Array:Counted,atob,console,Image:class{},innerWidth:640,innerHeight:360,devicePixelRatio:1,
 navigator:{maxTouchPoints:0},document:{body:{appendChild(){}},addEventListener(){},querySelector:canvas,createElement:canvas},
 addEventListener(){},requestAnimationFrame(){},snapshot:n=>{record('snapshot',n);console.log(n,allocated,'matrix allocations');allocated=0},resetCount:()=>{allocated=0}};
const hud=process.argv.includes('--hud');
if(hud){ctx.navigator.maxTouchPoints=2;ctx.matchMedia=()=>({matches:true})}
ctx.captureUI=hud;
ctx.disconnect=()=>{
 let caught=false;events.webglcontextlost({preventDefault(){caught=true}});
 if(!caught)throw Error('Restore not requested');
 record('resetContext')
};
ctx.reconnect=()=>events.webglcontextrestored();
ctx.window=ctx;vm.createContext(ctx);
const test=`
 ${require("./aim.js")}
 pref.audio=false;pref.music=false;pref.skin=0;pref.reduce=false;reduced=false;
 const capture=name=>{
  resetCount();
  if(captureUI){render(0);snapshot('hud-'+name);return}
  setCamera(1/60);
  gl.clearColor(.09,.05,.09,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  world();showArts();contacts();snapshot(name);
 };
 const interrupt=name=>{
  const snap=()=>JSON.stringify([mode,duel.time,now,cut&&cut.t,scores,duel.finishShot]);
  const before=snap(),oldMesh=meshP,canvas=screen;
  window.disconnect();update(.12);render(.12);
  if(!graphicsLost||mode!=='pause')throw Error('Context interruption did not pause');
  window.reconnect();update(.12);
  if(graphicsLost||mode!=='pause'||oldMesh===meshP||screen!==canvas)throw Error('Bad recovery');
  action('pause');if(before!==snap())throw Error('Recovery changed simulation or score');
  capture('restored-'+name)
 };
 const step=n=>{for(let j=0;j<n;j++){update(1/120);setCamera(1/120)}};
 start(true);duel.setPractice(2);capture('ready');
 step(197);keys.KeyU=true;step(21);capture('parry');keys.KeyU=false;
 duel.input('jab');step(42);capture('reply');if(duel.lesson.phase!=='success')throw Error('no counter');
 start(true);duel.setPractice(2);step(198);duel.input('dash',0,[0,1]);step(4);duel.input('jab');step(63);
 if(duel.lesson.phase!=='success'||duel.lesson.press>=0)throw Error('Expected a queued counter');
 capture('buffered');
 start(true);duel.setPractice(1);step(32);action('jab');step(20);capture('denied');
 if(!drill.label.includes('被挡'))throw Error('Missing guard feedback');
 start(true);duel.setPractice(2);step(178);keys.KeyU=true;step(44);keys.KeyU=false;
 if(duel.lesson.phase!=='early')throw Error('Early guard feedback');
 capture('early');
 for(const skin of [0,1]){
  pref.skin=skin;start(true);
  duel.p[0].x=-.95;duel.p[1].x=.95;duel.p[0].z=duel.p[1].z=0;
  action('jab');action('jab');action(skin?'heavy':'jab');
  for(const id of ['jab','hook',skin?'fin':'upper']){
   let n=0;
   while(n++<100&&!(duel.p[0].atk?.id===id&&duel.p[0].atk.connected))step(1);
   if(n>=100)throw Error('No '+id);
   capture(id+skin);
   if(fx.filter(e=>e.type==='impact'&&!e.hideAmount).length!==1)throw Error('Stacked damage');
   if(wakes.length!==1||wakes[0].skin!==4+skin)throw Error('Combo sweep '+id);
  }
  start(true);duel.setPractice(1);keys.KeyU=true;step(28);action('jab');
  step(30);capture('break'+skin);keys.KeyU=false;
  if(!fx.some(e=>e.broken)||wakes.length!==1)throw Error('Missing break');
  start();change('play');duel.cpu=false;
  const [striker,dummy]=duel.p;
  striker.x=skin?1.1:-1.1;dummy.x=-striker.x;
  striker.z=dummy.z=0;
  duel.input('heavy');step(37);capture('reach'+skin);
  if(wakes.length!==1||wakes[0].skin!==4+skin)throw Error('Missing sweep');
  reduced=true;capture('plain'+skin);reduced=false;
  if(wakes.length)throw Error('Unexpected sweep');
  step(5);capture('strike'+skin);if(!skin)interrupt('strike0');
  if(!striker.atk.point||wakes.length!==1||sparks.length!==2)throw Error('Contact');
  reduced=true;capture('reduced'+skin);
  if(wakes.length)throw Error('Motion option');
  reduced=false;step(35);capture('recover'+skin);
  if(wakes.length)throw Error('Late sweep');
  start();change('play');duel.cpu=false;
  const [fighter,foe]=duel.p;
  fighter.x=skin?1:-1;foe.x=-fighter.x;
  fighter.z=foe.z=0;foe.hp=9;duel.input('heavy');
  for(let n=0;n<6&&!cut;n++)update(1/12);
  if(!lockedFinish())throw Error('Heavy finish');
  for(const [name,count] of [['wind',8],['cheek',7],['release',6],['launch',8],['victory',16]]){
   for(let n=0;n<count;n++)update(1/12);
   if(!lockedFinish()||wakes.length)throw Error('Shortened finish');
   capture(name+skin);if(skin&&name==='cheek')interrupt('cheek1')
  }
  update(1/12);update(1/12);
  if(mode!=='result')throw Error('Missing result at 12 Hz');
  capture('result'+skin);
  if(wakes.length||sparks.length||apparitions.length||resultPlayers.some(f=>f.atk||f.y||f.flash))throw Error('Stuck effect');
  start();change('play');duel.cpu=false;
  const [a,b]=duel.p;a.chi=100;a.x=-1;b.x=1;b.hp=7;
  duel.input('super');step(35);capture('super'+skin);
  step(40);if(!lockedFinish())throw Error('No finish');
  for(const [name,sec] of [['press',1.29],['flight',2.36],['end',3.7]]){
   step(Math.round(120*(sec-cut.t)));capture(name+skin)
  }
 }
`;
for(const m of fs.readFileSync('Play.html','utf8').matchAll(/<script>([\s\S]*?)<\/script>/g))
 vm.runInContext(m[1].replace('function frame(ms){',test+';function frame(ms){'),ctx);
fs.writeFileSync('work/draw.json',JSON.stringify(ops));
console.log(ops.length,'commands',Array.from(new Set(ops.map(x=>x[0]))));
