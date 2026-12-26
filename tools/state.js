// Run the bundled QA fixtures with no display device. Only game state, math,
// draw-call inputs and audio scheduling are exercised, not pixels or playback.
const vm=require('node:vm'),fs=require('node:fs');
require('./pack.js');require('./smoke.js');
const noop=()=>{};
function stub(extra={}){return new Proxy(extra,{get(o,k){return k in o?o[k]:noop}})}
function finite(...args){for(const a of args)if(typeof a==='number'&&!Number.isFinite(a))throw Error('Nonfinite draw argument')}
// WebGL uniform locations are only valid for their owning program.
let activeProgram;
const gl=stub({createProgram:()=>({}),useProgram:p=>{activeProgram=p},
 getUniformLocation:(program,name)=>({program,name}),getProgramParameter:()=>true,getShaderParameter:()=>true,getExtension:()=>stub(),
 NO_ERROR:0,getError:()=>0,uniformMatrix4fv:(loc,transpose,m)=>{
  if(loc.program!==activeProgram)throw Error('Wrong program for matrix '+loc.name);
  finite(...m)
 },uniform4f:finite});
const canvas=()=>({style:{},getContext:t=>t==='webgl'?gl:stub({createLinearGradient:()=>stub(),createRadialGradient:()=>stub(),measureText:s=>({width:s.length*16}),fillText:(s,x,y)=>finite(x,y)})});
class Image{set src(v){if(!v)throw Error('missing image');this.onload?.()}}
class KeyboardEvent{constructor(type,e){this.type=type;this.code=e.code}preventDefault(){}}
const voice=()=>stub({gain:stub(),playbackRate:stub(),frequency:stub(),start:finite});
class AudioContext{constructor(){this.currentTime=0;this.sampleRate=48000;this.createGain=this.createOscillator=this.createBufferSource=this.createBiquadFilter=voice}
 createBuffer(c,n){let a=new Float32Array(n);return {getChannelData:()=>a}}}
for(const name of process.argv.slice(2).length?process.argv.slice(2):['keys','arts','touch','layout','audio','timing','gestures','arena','victory','feast','online']){
 const listeners={},store={},ctx={console,clearInterval:noop,innerWidth:1030,innerHeight:663,devicePixelRatio:1,atob,Image,HTMLImageElement:Image,
 navigator:{maxTouchPoints:0},document:{createElement:canvas,querySelector:canvas,body:{appendChild:noop},addEventListener:noop},
 localStorage:{getItem:k=>store[k],setItem:(k,v)=>store[k]=v},KeyboardEvent,AudioContext,
 addEventListener:(k,f)=>listeners[k]=f,dispatchEvent:e=>listeners[e.type]?.(e),requestAnimationFrame:noop};
 ctx.window=ctx;vm.createContext(ctx);
 try{for(const m of fs.readFileSync('work/'+name+'QA.html','utf8').matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],ctx,{filename:name,timeout:30000})}
 catch(e){console.error(e.stack.slice(0,480));process.exitCode=1}
}
