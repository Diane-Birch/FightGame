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
 if(/\.(bin|glb|mp3)$/.test(file))assets[file]=fs.readFileSync('mini/'+file).toString('base64');
}
const script=fs.readFileSync('mini/game.js','utf8'),duel=fs.readFileSync('mini/duel.js','utf8');
const header='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><title>一拳下锅 · 苍山擂台</title><style>body{margin:0;background:#251723;color:white;overflow:hidden}canvas{display:block;width:100vw;height:100vh;touch-action:none;-webkit-user-select:none;user-select:none}aside{display:none}@media(orientation:portrait){aside{display:grid;position:fixed;inset:0;background:#251723f5;place-content:center;font:600 5vw sans-serif}}</style><canvas id="game"></canvas><aside>请横屏体验《一拳下锅》</aside><script>window.onerror=function(msg,file,line){document.body.textContent=msg+" #"+line};window.pack='+JSON.stringify(assets)+';</script>';
const sound=fs.readFileSync('mini/sound.js','utf8');
const netplay=fs.readFileSync('mini/netplay.js','utf8');
const perspective=fs.readFileSync('mini/perspective.js','utf8');
const ink=fs.readFileSync('mini/ink.js','utf8');
const comic=fs.readFileSync('mini/comic.js','utf8');
const gear=fs.readFileSync('mini/gear.js','utf8');
const front=fs.readFileSync('mini/front.js','utf8');
const rewards=fs.readFileSync('mini/rewards.js','utf8');
const studio=fs.readFileSync('mini/studio.js','utf8'),vector=fs.readFileSync('mini/vector.js','utf8');
const ofl=fs.readFileSync('mini/OFL.txt','utf8').replace(/\r\n/g,'\n');
const code='const module={exports:{}}; (function(){'+duel+'})();const audioModule={exports:{}},netModule={exports:{}},frontModule={exports:{}},studioModule={exports:{}},vectorModule={exports:{}};'+
 'const inkModule={exports:{}};(function(module){'+ink+'})(inkModule);'+
 'const viewModule={exports:{}};(function(module){'+perspective+'})(viewModule);'+
 'const comicModule={exports:{}};(function(module){'+comic+'})(comicModule);'+
 '(function(module){'+studio+'})(studioModule);(function(module){'+vector+'})(vectorModule);'+
 'const gearModule={exports:{}};(function(module){'+gear+'})(gearModule);'+
 'const rewardsModule={exports:{}};(function(module){'+rewards+'})(rewardsModule);'+
 '(function(module){'+front+'})(frontModule);'+
 '(function(module){'+sound+'})(audioModule);(function(module){'+netplay+'})(netModule);'+
 'function require(path){return path==="./perspective.js"?viewModule.exports:path==="./comic.js"?comicModule.exports:path==="./ink.js"?inkModule.exports:path==="./rewards.js"?rewardsModule.exports:path==="./gear.js"?gearModule.exports:path==="./studio.js"?studioModule.exports:path==="./vector.js"?vectorModule.exports:path==="./front.js"?frontModule.exports:path==="./netplay.js"?netModule.exports:path==="./sound.js"?audioModule.exports:module.exports;}\n'+script;
fs.writeFileSync('Play.html',header+'<script>/* Noto Sans SC — interface outlines\n'+ofl+'*/\n'+code+'</script></html>');
