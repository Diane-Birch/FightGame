// Reconstruct a mono reference using the actual PCM, pitch shifts, score and
// ducking envelopes. This measures pre-limiter headroom, not device loudness.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {MASTER,MUSIC,Bank,RATE,score,ratio}=require('../mini/sound');
const sounds=JSON.parse(fs.readFileSync('Play.html','utf8').match(/window\.pack=(.*?);<\/script>/)[1]).sounds;
const bank=new Bank(sounds);
const attacks=['air','jab','hook','upper','slide','block','heavy','perfect','reply','crack','flame','finish','slip','drive'];
const wave=[];
for(const [style,hot,bpm] of [[1,false,108],[0,false,124],[2,false,132],[2,true,138]]){
 const span=Math.ceil(RATE*(512*15/bpm+3));
 const fx=new Float32Array(span),music=new Float32Array(span),duck=new Float32Array(span).fill(1);
 function add(track,name,pitch,volume,time){
  const buf=bank.get(name),rate=ratio(pitch);
  for(let i=Math.round(time*RATE),p=0;i<span&&p<buf.length-1;i++,p+=rate){
   const k=Math.floor(p);track[i]+=volume*(buf[k]+(buf[k+1]-buf[k])*(p-k))
  }
 }
 let time=0;
 for(let i=0;i<512;i++){
  const a=attacks[Math.floor(i/4)%attacks.length];
  score(i,hot,(n,p,v,d=0)=>add(music,n,p,v,time+d),style,i%48===32);
  if(i%4===0){
   add(fx,a,a==='finish'?-2:0,['heavy','upper','finish','drive'].includes(a)?1:.71,time);
   if(!['air','slide','flame'].includes(a)){
    const light=['jab','hook','block','slip'].includes(a),d=light?.19:.39,floor=light?.64:.28;
    for(let j=0;j<d*RATE;j++){
     const u=j/RATE;duck[Math.round(time*RATE)+j]=floor+(1-floor)*(u<.013?1-u/.013:(u-.013)/(d-.013))
    }
   }
  }
  time+=15/bpm
 }
 let peak=0,square=0,clip=0;
 const data=Buffer.alloc(span*2);
 for(let i=0;i<span;i++){
  const v=MASTER*(music[i]*duck[i]*MUSIC+fx[i]);assert(Number.isFinite(v));
  peak=Math.max(peak,Math.abs(v));square+=v*v;if(Math.abs(v)>1)clip++;
  data.writeInt16LE(Math.round(32767*Math.min(1,Math.max(-1,v))),i*2)
 }
 const rms=Math.sqrt(square/span);
 console.log(bpm+' BPM',peak.toFixed(4),'peak',rms.toFixed(4),'rms',clip,'over-range samples');
 assert(rms>.015&&rms<.25&&clip===0);
 if(process.argv.includes('--wav'))wave.push(data)
}
if(wave.length){
 const data=Buffer.concat(wave),h=Buffer.alloc(44);
 h.write('RIFF');h.writeUInt32LE(36+data.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);
 h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(RATE,24);h.writeUInt32LE(RATE*2,28);
 h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(data.length,40);
 fs.mkdirSync('work',{recursive:true});fs.writeFileSync('work/reference.wav',Buffer.concat([h,data]))
}
