// Offline cold-start microbenchmark. Includes base64 decode, excludes GPU uploads.
const {performance}=require('node:perf_hooks'),fs=require('node:fs'),assert=require('node:assert/strict');
const pack=JSON.parse(fs.readFileSync('Play.html','utf8').match(/window.pack=(.*?);<\/script>/)[1]);
const runtime=fs.readFileSync('mini/game.js','utf8');
const src=runtime.slice(runtime.indexOf('function assetBytes('),runtime.indexOf('function gallery('));
const read=Function('window','miniMode',src+';return assetBytes')({pack},false);
const files=Object.keys(pack).filter(n=>/\.(bin|glb)$/.test(n));
for(const name of files)assert.deepEqual(Buffer.from(read(name)),fs.readFileSync('mini/'+name));
const samples=[];
for(let k=0;k<5;k++){
 const start=performance.now();
 for(const name of files)read(name);
 samples.push(performance.now()-start)
}
console.log('Verified',files.length,'assets. Node median decode (ms)',samples.sort((a,b)=>a-b)[2].toFixed(2))
