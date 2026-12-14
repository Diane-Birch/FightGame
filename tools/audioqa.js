// Controlled clock and real score/sample data. No speaker or browser is needed.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {Mixer,Bank,score,sample,lengths,RATE}=require('../mini/sound.js');
const html=fs.readFileSync('Play.html','utf8');
const packed=JSON.parse(html.match(/window\.pack=(.*?);<\/script>/)[1]).sounds;
const mobile=new Bank(),web=new Bank(packed);
let slices=0,total=0,peakError=0;
while(!mobile.warm(1))assert(++slices<600);
assert.equal(mobile.pending.size,0);
const begin=performance.now();
while(!web.warm(1)){}
const elapsed=performance.now()-begin;
for(const name in lengths){
 const original=sample(name),fromWeb=web.get(name),fromWx=mobile.get(name);
 assert.deepEqual(original,fromWx);assert.equal(original.length,fromWeb.length);
 assert.equal(Buffer.from(packed[name],'base64').length,original.length*2);
 for(let i=0;i<original.length;i++)peakError=Math.max(peakError,Math.abs(original[i]-fromWeb[i]));
 total+=original.length;
}
assert(peakError<.000016);assert(!web.misses&&!mobile.misses);
console.log('PCM',Object.keys(lengths).length,total,'max error',peakError,'decode ms',elapsed.toFixed(2),'slices',slices+1);
const partial=new Bank();partial.warm(2);assert.deepEqual(partial.get('kick'),sample('kick'));assert(!partial.pending.size);
const broken=new Bank({kick:'bad'});assert.deepEqual(broken.get('kick'),sample('kick'));
const parts=[0,1,2].map(style=>{
 const table=[];
 for(let i=0;i<512;i++)score(i,false,(name,pitch,level,delay=0)=>{
  assert(lengths[name]&&Number.isFinite(pitch)&&level>0&&level<1&&delay>=0);table.push(name)
 },style);
 return table
});
assert(parts[1].length<parts[0].length&&parts[2].length>parts[0].length);
assert(parts[2].includes('pluck')&&parts[2].includes('clap')&&!parts[1].includes('clap'));
let nodes=0,high=0,started=0;
const param=()=>({value:1,cancelScheduledValues(){},setValueAtTime(v){this.value=v},linearRampToValueAtTime(v){this.value=v}});
const node=()=>{
 let open=true;nodes++;high=Math.max(high,nodes);
 return {connect(){},disconnect(){if(open)nodes--;open=false},gain:param(),pan:param(),playbackRate:param(),
 start(t){assert(Number.isFinite(t)&&t>=ctx.currentTime-1e-6&&t<ctx.currentTime+.40);started++},stop(){}}
};
const ctx={currentTime:0,state:'running',createGain:node,createBufferSource:node,createStereoPanner:node,
 createBuffer(c,n,rate){assert.equal(rate,RATE);const pcm=new Float32Array(n);return {getChannelData:()=>pcm}}};
const m=new Mixer(ctx,web),fixed=nodes;
m.levels(true,true);m.tick(false);m.hit('reply');assert(m.accent);
m.levels(true,false);assert(!m.accent&&[...m.voices].every(v=>!v.music));
m.levels(false,false);assert.equal(nodes,fixed);
m.hit('jab');assert.equal(nodes,fixed);
m.levels(true,true);
for(let i=0;i<90;i++)m.hit('jab');
assert.equal(m.voices.size,32);m.reset();assert.equal(nodes,fixed);
m.levels(true,true);
for(const state of ['closed','suspended','interrupted']){
 ctx.state=state;const n=started;m.tick(false);assert.equal(n,started)
}
ctx.state='running';
let maxVoices=0;
for(let i=0;i<60*1800;i++){
 ctx.currentTime=i/60;
 if(i%3600===101){m.levels(false,false);assert.equal(nodes,fixed)}
 if(i%3600===160)m.levels(true,true);
 if(!m.playing)continue;
 if(i%19===0)m.hit(i%38?'jab':'upper');
 m.tick(i%2400>1800,Math.floor(i/1200)%3);
 maxVoices=Math.max(maxVoices,m.voices.size);
 assert(m.voices.size<=32&&nodes<=fixed+96&&m.step>=0&&m.step<512&&m.bpm>=108&&m.bpm<=138)
}
const before=started;ctx.currentTime+=900;m.tick(false);assert(started-before<28);
m.levels(false,false);assert.equal(nodes,fixed);assert.equal(web.misses,0);
console.log('PASS 30 min simulated music',started,'starts',maxVoices,'peak voices','all transient nodes released',parts.map(x=>x.length))
