// Original score "沸点". 24 kHz dry one-shots, shared by WeChat, WebKit and offline QA.
'use strict';
const MASTER=.72,MUSIC=.50;
const RATE=24000,TAU=Math.PI*2,TAP_DURATION=.14;
const {sin,exp,abs,tanh,pow,max,min}=Math;
const lengths={slip:.32,drive:.64,rim:.19,clap:.24,pluck:.82,hook:.33,upper:.64,cue:.22,reply:.48,jab:.31,heavy:.52,crack:.61,finish:.93,block:.39,perfect:.61,
 ignite:.19,flurry:.19,vortex:.23,detonate:.48,thunder:.35,leafburst:.46,
 air:.18,slide:.25,flame:.58,wind:.5,gale:.61,kick:.34,snare:.23,hat:.1,tom:.36,
 bass:.51,lute:.74,bell:1.05,reed:1.97};
const ratio=steps=>pow(2,steps/12);
// Render deterministic PCM in slices. The bank can warm on the title screen
// without creating an AudioContext before the first user gesture.
function* synth(name,duration=lengths[name]){
 const n=Math.round(duration*RATE),out=new Float32Array(n);
 let seed=61927+name.charCodeAt(0),lo=0,mid=0,band=0,peak=0;
 const hit=['jab','heavy','crack','finish'].indexOf(name),k=[1,.81,.92,.63][hit];
 const airflow=['air','slide','wind','flame'].includes(name);
 for(let i=0;i<n;i++){
  if(i&&i%1024===0)yield;
  const t=i/RATE,h=t*TAU;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const r=seed/2147483648-1;
  lo+=(r-lo)*.072;mid+=(r-mid)*.52;
  const snap=r-mid,leather=mid-lo;
  let v=0;
  if(hit>=0){
   // A short glove slap over a resonating drum and a late, much deeper body hit.
   const u=t*k,a=TAU*(54*u+2.46*(1-exp(-68*u))),q=max(0,t-.014);
   v=1.3*sin(a)*exp(-14*u)+.46*sin(2.04*a+.13)*exp(-25*u)
     +.27*sin(4.23*a)*exp(-40*u)+2.21*leather*exp(-48*u)+1.6*snap*exp(-235*t)
     +1.65*lo*exp(-16*u)+.95*leather*exp(-105*abs(t-.02));
   if(hit)v+=.79*sin(TAU*(42*q+.83*(1-exp(-43*q))))*exp(-8.1*q)+1.47*lo*exp(-10*t);
   if(hit>=2)v+=1.17*(snap+leather*.55)*(exp(-147*abs(t-.042))+exp(-168*abs(t-.064)))+
      .42*(sin(722*h)+sin(928*h))*exp(-24*t);
   if(hit===3)v+=2.3*lo*exp(-4.9*t)+.49*sin(33*h)*exp(-5*t);
   v=tanh(v*1.25);
   const tap=i-1261;
   if(tap>=0)v+=.147*out[tap]+(i>=2096?.096*out[i-2096]:0);
  }else if(name==='slip'){
   // A quick brush of air, answered by two rising glass partials.
   const q=max(0,t-.034),rise=TAU*(622*q+660*q*q);
   band+=(r-band)*(.06+.6*exp(-26*t));
   v=(band-lo)*sin(Math.PI*min(1,t/.136))*1.78+
     (.63*sin(rise)+.27*sin(rise*2.012))*exp(-13*q)*min(1,q*330)
  }else if(name==='drive'){
   // Two short leather transients over a descending shell resonance.
   // Retain a 3rd harmonic for small loudspeakers.
   const q=max(0,t-.036),shell=TAU*(56*q+1.43*(1-exp(-75*q)));
   v=tanh((2.56*leather+1.85*snap)*exp(-107*t)+
     1.45*sin(138*h)*exp(-38*t)+1.66*leather*exp(-128*abs(t-.036))+
     (1.09*sin(shell)+.53*sin(shell*2.008)+.34*sin(shell*3.01))*exp(-10*q))+
     .17*sin(h*421)*exp(-13*q)*min(1,q*250)
  }else if(name==='hook'){
   // A glancing slap and a second, lower palm contact.
   const q=max(0,t-.018);
   v=tanh(1.55*leather*exp(-42*t)+1.4*snap*exp(-145*t)+
    sin(TAU*(92*t+1.1*(1-exp(-99*t))))*exp(-21*t)+
    .83*sin(TAU*72*q)*exp(-17*q)+1.25*lo*exp(-85*abs(t-.022)))
  }else if(name==='upper'){
   const a=TAU*(46*t+2.15*(1-exp(-52*t)));
   v=tanh(1.28*sin(a)*exp(-8.5*t)+.67*sin(2.01*a)*exp(-13*t)+
     2.13*leather*exp(-66*t)+1.27*lo*exp(-22*t))+
     .32*snap*sin(Math.PI*min(1,t/.21))**2*exp(-6*t)
  }else if(name==='rim'){
   v=(.66*sin(881*h)+.47*sin(1334*h)+.39*sin(2446*h)+1.3*leather)*exp(-44*t)
  }else if(name==='clap'){
   v=(snap+.82*leather)*(exp(-29*t)+.71*exp(-184*abs(t-.012))+.58*exp(-168*abs(t-.024)))
  }else if(name==='pluck'){
   const a=293.665*h+.014*sin(4.7*h);
   v=(sin(a)+.52*sin(2.005*a)+.21*sin(3.02*a))*exp(-5.8*t)+
    (.35*sin(4.02*a)+.35*leather)*exp(-49*t)
  }else if(name==='cue'){
   // Two short wooden taps before the trainer commits to a heavy.
   const tap=u=>u<0?0:(sin(TAU*734*u)+.42*sin(TAU*1516*u))*exp(-39*u);
   v=tap(t)+.63*tap((t-.078)*1.25)+.24*leather*exp(-94*t)
  }else if(name==='ignite'||name==='flurry'||name==='vortex'){
   const u=i/n,env=sin(Math.PI*u);
   if(name==='ignite'){
    v=env*(.71*sin(h*(66+78*u))+.5*lo+.32*leather*u)+.4*snap*exp(-38*t)
   }else if(name==='flurry'){
    const pulse=sin(2.8*Math.PI*u);
    v=env*(.12+1.4*pulse**4)*(leather+.45*snap)+.14*sin(h*(390+395*u))*env
   }else{
    band+=(r-band)*(.09+.45*env);
    v=env*((band-lo)*(.82+.62*sin(TAU*1.6*u))+.31*sin(h*(233-131*u)))
   }
  }else if(name==='detonate'||name==='thunder'||name==='leafburst'){
   // One leather transient. Body resonance, electric crackle or a receding gust.
   const boom=name==='detonate',zap=name==='thunder';
   const base=boom?53:zap?92:69;
   const body=sin(TAU*(base*t+2.7*(1-exp(-72*t))));
   v=tanh((2*leather+1.5*snap)*exp(-78*t)+1.4*body*exp(-(boom?10:18)*t));
   if(boom)v+=2.7*lo*exp(-9*t)+.43*sin(h*101)*exp(-13*t);
   else if(zap)v+=.78*snap*exp(-21*t)*(.6+.4*sin(h*77))+.29*sin(h*(1200-1850*t))*exp(-22*t);
   else v+=(1.72*lo+leather*.48)*exp(-7*t)*(.71+.29*sin(h*8))
  }else if(name==='reply'){
   // A dry snap followed by a descending skin tone and two bright overtones.
   const u=max(0,t-.019),a=TAU*(69*u+1.38*(1-exp(-90*u)));
   v=tanh(2.2*leather*exp(-72*t)+1.75*lo*exp(-29*t)+1.14*sin(a)*exp(-12*u))
     +(.25*sin(882*h)+.17*sin(1323*h))*exp(-8*t)
  }else if(name==='block'||name==='perfect'){
   const p=name==='perfect';
   v=(.85*leather+2.4*lo)*exp(-36*t)+.74*sin(h*(p?417:215))*exp(-20*t)
     +(.35*sin(h*886)+.26*sin(h*1331)+.17*sin(h*2285))*exp(-(p?7:22)*t);
   if(p&&t>.038)v+=.39*sin(h*1772)*sin(min(1,(t-.038)*90)*1.571)*exp(-6*(t-.038));
  }else if(name==='gale'){
   // Accelerating blade passes and a pair of resonating bamboo chimes.
   const u=i/n,spin=sin(TAU*(1.6*u+2.1*u*u)),env=sin(Math.PI*u);
   band+=(r-band)*(.13+.56*u);
   v=(band-lo)*env*(.56+.42*spin)+.54*lo*env+
     (.19*sin(h*1175)+.12*sin(h*1760))*exp(-7*t)+.22*sin(h*(116+262*t))*env
  }else if(airflow){
   const u=i/n,s=sin(Math.PI*u),wind=name==='wind',fire=name==='flame';
   band+=(r-band)*(.07+.46*s*s);
   v=(band-lo*.68)*s*s*(wind?.63+.37*sin(u*TAU*4):1)+lo*s*(fire?2:.29);
   if(fire)v+=s*.32*sin(TAU*(48*t+190*t*t));
   if(name==='slide')v+=snap*.36*exp(-20*t)+lo*.36*s;
   if(wind)v+=s*.17*sin(TAU*(820*t-594*t*t))*(.5+.5*sin(21*u))
  }else if(name==='kick'){
   const a=TAU*(51*t+1.67*(1-exp(-63*t)));
   v=tanh(1.65*sin(a)*exp(-12*t)+.29*sin(a*2)*exp(-19*t)+1.2*leather*exp(-210*t))
  }else if(name==='snare'){
   v=(leather+snap*.54)*(exp(-23*t)+.54*exp(-181*abs(t-.016)))+(.43*sin(187*h)+.35*sin(334*h))*exp(-27*t)
  }else if(name==='hat'){
   v=(snap*.88+.075*sin(5112*h)+.08*sin(6714*h))*exp(-52*t)
  }else if(name==='tom'){
   v=(sin(110*h+1.06*(1-exp(-89*t)))+.36*sin(179*h)+.24*sin(267*h))*exp(-12*t)+lo*exp(-49*t);
  }else if(name==='bass'){
   const a=73.416*h;
   v=tanh(1.51*sin(a)+.72*sin(2*a)+.29*sin(3*a)+.35*sin(5*a)*exp(-21*t))*exp(-4.9*t)*min(1,210*t)
  }else if(name==='lute'){
   const a=587.33*h+.04*sin(5*h);
   v=(.52*sin(a)+.43*sin(1.0036*a))*exp(-6*t)+.47*sin(2.004*a)*exp(-10*t)
      +(.23*sin(3.013*a)+.21*sin(5.025*a))*exp(-18*t)+leather*.31*exp(-107*t)
  }else if(name==='bell'){
   const a=587.33*h;
   v=.9*sin(a)*exp(-4.9*t)+.28*sin(a*3.021)*exp(-10*t)+.19*sin(a*4.41)*exp(-19*t);
  }else if(name==='reed'){
   const a=293.66*h+.08*sin(5.3*h);
   v=(sin(a)+.57*sin(a*.996)+.32*sin(2.005*a)+.13*sin(3*a))*sin(Math.PI*i/n)**1.5;
  }
  out[i]=v*min(1,i/14,(n-1-i)/298);peak=max(peak,abs(out[i]));
 }
 const scale=.915/max(.01,peak);
 for(let i=0;i<n;i++){if(i%8192===0)yield;out[i]*=scale}
 return out
}
function sample(name,duration){
 const it=synth(name,duration);let block;
 do{block=it.next()}while(!block.done);
 return block.value
}
const opening=['kick','bass','hat','lute','bell','air','jab','block','slide','heavy','perfect','hook','upper','slip','drive','snare','cue','reply','crack','finish','flame','wind'];
class Bank{
 constructor(encoded=null){
  this.encoded=encoded;
  this.pending=new Map();this.pcm=Object.create(null);
  this.queue=[...new Set([...opening,...Object.keys(lengths)])];this.cursor=0;
  this.misses=0
 }
 slice(name){
  if(this.pcm[name])return true;
  if(this.encoded&&this.encoded[name]){
   try{
    const bin=atob(this.encoded[name]),n=Math.round(lengths[name]*RATE);
    if(bin.length===2*n){
     const out=new Float32Array(n);
     for(let i=0,j=0;i<n;i++,j+=2){
      const v=bin.charCodeAt(j)|(bin.charCodeAt(j+1)<<8);
      out[i]=(v>32767?v-65536:v)/32767
     }
     this.pcm[name]=out;return true
    }
   }catch(_){}
  }
  if(!this.pending.has(name))this.pending.set(name,synth(name));
  const part=this.pending.get(name).next();
  if(!part.done)return false;
  this.pcm[name]=part.value;this.pending.delete(name);return true
 }
 warm(budget=3){
  for(let i=0;i<budget&&this.cursor<this.queue.length;i++)
   if(this.slice(this.queue[this.cursor]))this.cursor++;
  return this.cursor===this.queue.length
 }
 get(name){
  if(!this.pcm[name]){this.misses++;while(!this.slice(name)){}}
  return this.pcm[name]
 }
}
// Each row is two measures of pitched attacks, measured in 16ths from D5.
const phrases=[
 [0,0,3,3,6,7,10,5,12,3,16,0,19,-2,22,0,26,3,28,5,30,3],
 [0,7,4,10,6,12,11,10,14,7,18,5,20,3,23,0,26,-2,28,0],
 [2,3,4,5,7,7,12,3,14,0,16,-2,19,-5,22,-2,26,0],
 [0,3,3,0,6,-2,8,-5,12,-7,16,-5,19,-2,22,0,27,3,30,5],
 [0,12,3,10,6,7,10,5,13,7,16,10,20,7,22,5,24,3,27,5,30,7],
 [2,7,4,5,6,3,8,0,12,-2,14,0,18,3,21,5,23,3,26,0,29,-2],
 [0,0,6,3,10,5,16,7,22,3,26,0],
 [0,7,3,10,6,7,8,5,12,3,14,0,16,-2,19,-5,22,-2,24,0]
];
const order=[0,1,2,3,4,5,0,7,6,2,6,3,4,1,5,7];
const roots=[0,-2,-4,-5,0,3,-2,-5,-4,-2,0,0,-4,3,-2,-5];
function score(step,hot,play,style=0,accent=false){
 const bar=(step>>4)%32,s=step%16,fill=bar%4===3,part=bar>>3,drop=part===2&&!hot;
 const b=roots[bar%16],m=phrases[order[bar>>1]],beat=step%32;
 // Practice leaves space for the coach. The tiebreak and final ten
 // seconds add a separate antiphonal phrase, synchronized to the same beat.
 if(style===1){
  if(s===0||s===10)play('kick',-2,.32);
  if(s===0)play('bass',b,.19);
  if(s===4||s===12)play('rim',-5,.115);
  if(s===2||s===8||s===14)play('hat',-2,.05);
  if(s===0||s===6||s===12)play('lute',b+[0,7,12][s/6],.128);
  return
 }
 if(style===2){
  const reply=[0,3,7,10,7,5,3,-2];
  if([2,5,9,14].includes(s))play('pluck',reply[(bar%2)*4+[2,5,9,14].indexOf(s)],.155,.012);
  if(s===4||s===12)play('clap',bar%2,.15,.013);
  if(fill&&s===15)play('rim',7,.14)
 }
 if(accent){play('rim',5,.16);play('pluck',b+12,.19,.035)}
 if(s===0||s===10||s===6&&!drop||s===14&&(hot||bar%2))play('kick',0,s===0?.56:.42);
 if(s===4||s===12)play('snare',part-1,drop?.19:.33);
 if(!drop&&s%2===0||s%4===2||hot&&s%4===3)play('hat',s%3,s%4===2?.148:.075,s%2?.014:0);
 if(fill&&s>=12||hot&&[3,9].includes(s))play('tom',s===15?-5:5-(s%4)*3,.2+s%4*.04);
 if([0,6,10,14].includes(s)&&!(fill&&s===14))play('bass',b+(s===14?7:s===6&&bar%2?12:0),s===0?.37:.31);
 if(s===0&&part!==0){play('reed',b-12,.115);play('reed',b-5,.086)}
 for(let j=0;j<m.length;j+=2)if(beat===m[j]){
  const pitch=m[j+1];
  play(drop?'bell':'lute',pitch,beat%4===0?.29:.235);
  if(hot||part===3||bar%4===1)play('lute',pitch-12,.148,.018);
  if(!drop&&beat%4===0)play('bell',pitch,.079,.246);
 }
}
class Mixer{
 constructor(ctx,bank=new Bank(),directGain=false){
  this.bank=bank;this.voices=new Set();this.accent=false;this.style=0;
  this.ctx=ctx;this.fx=ctx.createGain();this.music=ctx.createGain();this.master=ctx.createGain();
  this.wallClock=!Number.isFinite(ctx.currentTime);
  this.duck=ctx.createGain();this.duck.connect(this.music);
  // Douyin native gain nodes support .value, but may omit browser automation.
  this.directGain=directGain||!['cancelScheduledValues','setValueAtTime','linearRampToValueAtTime']
   .every(key=>typeof this.duck.gain[key]==='function');
  this.music.connect(this.master);this.fx.connect(this.master);
  this.master.gain.value=MASTER;this.music.gain.value=0;
  let connected=false;
  if(typeof ctx.createDynamicsCompressor==='function')try{
   const comp=ctx.createDynamicsCompressor();
   comp.threshold.value=-5;comp.knee.value=5;comp.ratio.value=9;comp.attack.value=.002;comp.release.value=.12;
   comp.connect(ctx.destination);this.master.connect(comp);connected=true
  }catch(_){}
  if(!connected)this.master.connect(ctx.destination);
  this.cache=Object.create(null);this.menuIndex=0;this.count=0;this.reset()
 }
 now(){return this.wallClock?Date.now()/1000:this.ctx.currentTime}
 reset(keepUI=false){
  this.stopVoices(false,keepUI);this.next=0;this.step=0;this.bpm=124;this.accent=false;this.style=0
 }
 stopVoices(musicOnly,keepUI=false){
  if(this.recovery){this.recovery=null;this.duck.gain.value=1}
  for(const v of this.voices)if((!musicOnly||v.music)&&!(keepUI&&v.ui))v.release(true)
 }
 prepare(name,rate=1,ui=false){
  const key=ui?'ui:'+name:rate===1?name:name+':'+rate;
  if(!this.cache[key]){
   // Short releases keep consecutive taps distinct and leave score samples intact.
   const pcm=ui?sample(name,TAP_DURATION):this.bank.get(name),n=Math.round(pcm.length/rate);
   const buf=this.ctx.createBuffer(1,n,RATE),data=buf.getChannelData(0);
   if(rate===1)data.set(pcm);
   else for(let i=0;i<n;i++){
    const x=i*rate,j=Math.floor(x);
    data[i]=pcm[j]+((pcm[j+1]||0)-pcm[j])*(x-j)
   }
   this.cache[key]=buf
  }
  return this.cache[key]
 }
 fade(node,value,duration=.024){
  const t=this.ctx.currentTime,g=node.gain;
  if(!this.directGain)try{
   g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(value,t+duration);
   return
  }catch(_){this.directGain=true}
  g.value=value
 }
 levels(enabled,playing){
  if(!playing&&this.playing){
   this.stopVoices(true);this.next=0;this.accent=false
  }
  if(this.enabled&&!enabled)this.stopVoices(false);
  if(this.enabled!==enabled){this.enabled=enabled;this.fade(this.master,enabled?MASTER:0)}
  if(this.playing!==playing){this.playing=playing;this.fade(this.music,playing?MUSIC:0,.082)}
 }
 voice(name,pitch,vol,when,bus,ui=false){
  const ctx=this.ctx;
  const music=bus===this.duck;
  if(!this.reserve(music))return;
  const src=ctx.createBufferSource(),g=ctx.createGain();let pan;
  // Keep the melody pitched even on older hosts without playbackRate.
  const rate=(src.playbackRate||music)?ratio(pitch):1;
  src.buffer=this.prepare(name,src.playbackRate?1:rate,ui);
  if(src.playbackRate)src.playbackRate.value=rate;
  g.gain.value=vol;
  src.connect(g);
  if(ctx.createStereoPanner&&bus===this.duck&&!['bass','kick','snare'].includes(name)){
   try{
   const p=pan=ctx.createStereoPanner();
   p.pan.value=name==='lute'?(pitch< -6?.36:-.16):name==='hat'?.23:name==='reed'?(pitch< -10?-.45:.45):.27;
   p.connect(bus);g.connect(p)
   }catch(_){g.connect(bus)}
  }else g.connect(bus);
  this.schedule(src,[g,pan],music,when,when+(ui?TAP_DURATION:lengths[name])/rate,false,ui)
 }
 reserve(music){
  // Some WebViews omit onended. The next sound reclaims any expired nodes.
  const now=this.now();
  for(const v of this.voices)if(v.end<now)v.release(false);
  if(music&&this.voices.size>=24)return false;
  if(this.voices.size>=32){
   let victim;
   for(const v of this.voices)if(v.music){victim=v;break}
   (victim||this.voices.values().next().value).release(true)
  }
  return true
 }
 schedule(src,nodes,music,when,end,stopAtEnd=false,ui=false){
  let timer;
  const v={music,ui,end:end+.05,release:(stop)=>{
   if(!this.voices.delete(v))return;
   if(timer!==undefined)clearTimeout(timer);
   try{src.onended=null}catch(_){}
   if(stop)try{src.stop()}catch(_){}
   for(const node of [src,...nodes])if(node&&node.disconnect)try{node.disconnect()}catch(_){}
  }};
  this.voices.add(v);
  try{src.onended=()=>v.release(false)}catch(_){}
  if(ui)when=0;
  else if(this.wallClock&&!stopAtEnd){
   const delay=when-this.now();
   if(delay>0){
    timer=setTimeout(()=>{
     if(this.now()>=end)return v.release(false);
     try{src.start(0)}catch(_){v.release(true)}
    },delay*1000);
    return
   }
   when=0
  }
  try{src.start(when);if(stopAtEnd)src.stop(end)}catch(e){v.release(true);throw e}
 }
 hit(name,vol=1,pitch=0){
  if(!this.enabled)return;
  const t=this.now();
  const windup=['ignite','flurry','vortex'].includes(name);
  const counter=['detonate','thunder','leafburst'].includes(name);
  if(this.playing&&(counter||['reply','crack','upper','drive'].includes(name)))this.accent=true;
  this.voice(name,pitch+((this.count++*7)%11-5)*.084,vol,t,this.fx)
  // Start the impact first. Optional music attenuation must never swallow it.
  if(this.playing&&(windup||counter||['jab','hook','upper','heavy','crack','finish','block','perfect','reply','drive','slip'].includes(name))){
   const light=windup||name==='slip'||name==='jab'||name==='hook'||name==='block';
   const low=light?.64:.28,end=t+(light?.19:.39);
   this.fade(this.duck,low,.013);
   if(this.directGain)this.recovery={low,start:t+.013,end};
   else this.duck.gain.linearRampToValueAtTime(1,end)
  }
 }
 tick(hot,style=0){
  if(!this.playing||['suspended','interrupted','closed'].includes(this.ctx.state))return;
  const t=this.now();
  if(!Number.isFinite(t))return;
  if(this.recovery){
   const {low,start,end}=this.recovery;
   this.duck.gain.value=low+(1-low)*max(0,min(1,(t-start)/(end-start)));
   if(t>=end)this.recovery=null
  }
  if(!this.next||this.next<t-.13)this.next=t+.008;
  if(this.next<t)this.next=t;
  while(this.next<t+.13){
   if(this.step%4===0)this.style=style;
   const pulse=this.accent&&this.step%4===0;
   if(pulse)this.accent=false;
   score(this.step,hot,(name,pitch,vol,delay=0)=>this.voice(name,pitch,vol,this.next+delay,this.duck),this.style,pulse);
   this.bpm+=.09*((this.style===1?108:hot?138:this.style===2?132:124)-this.bpm);
   this.next+=15/this.bpm;this.step=(this.step+1)%512
  }
 }
}
module.exports={MASTER,MUSIC,Bank,Mixer,score,sample,RATE,lengths,ratio};

