// Offline bundler, no npm dependencies.
const fs=require('fs');
// Pre-render 16-bit PCM for WebView/HTML only. The mini game synthesizes the
// same voices in small slices, so the WeChat package does not grow by 600 KB.
const {sample,lengths}=require('../mini/sound.js');
const assets={sounds:{}};
for(const name of Object.keys(lengths)){
 const pcm=sample(name),buf=Buffer.alloc(pcm.length*2);
 for(let i=0;i<pcm.length;i++)buf.writeInt16LE(Math.round(pcm[i]*32767),i*2);
 assets.sounds[name]=buf.toString('base64')
}
for(let file of fs.readdirSync('mini')){
 const ext=file.split('.').pop(),mime={jpg:'image/jpeg',png:'image/png'}[ext];
 if(mime||ext==='glb'||ext==='bin')assets[file]=(mime?'data:'+mime+';base64,':'')+fs.readFileSync('mini/'+file).toString('base64');
}
const script=fs.readFileSync('mini/game.js','utf8'),duel=fs.readFileSync('mini/duel.js','utf8');
const header='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><title>一拳下锅 · 苍山擂台</title><style>body{margin:0;background:#251723;color:white;overflow:hidden}canvas{display:block;width:100vw;height:100vh;touch-action:none;-webkit-user-select:none;user-select:none}aside{display:none}@media(orientation:portrait){aside{display:grid;position:fixed;inset:0;background:#251723f5;place-content:center;font:600 5vw sans-serif}}</style><canvas id="game"></canvas><aside>请横屏体验《一拳下锅》</aside><script>window.onerror=function(msg,file,line){document.body.textContent=msg+" #"+line};window.pack='+JSON.stringify(assets)+';</script>';
const sound=fs.readFileSync('mini/sound.js','utf8');
const netplay=fs.readFileSync('mini/netplay.js','utf8');
const front=fs.readFileSync('mini/front.js','utf8');
const code='const module={exports:{}}; (function(){'+duel+'})();const audioModule={exports:{}},netModule={exports:{}},frontModule={exports:{}};'+
 '(function(module){'+front+'})(frontModule);'+
 '(function(module){'+sound+'})(audioModule);(function(module){'+netplay+'})(netModule);'+
 'function require(path){return path==="./front.js"?frontModule.exports:path==="./netplay.js"?netModule.exports:path==="./sound.js"?audioModule.exports:module.exports;}\n'+script;
fs.writeFileSync('Play.html',header+'<script>'+code+'</script></html>');
