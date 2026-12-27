'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'douyin');
fs.mkdirSync(out,{recursive:true});
const config=path.join(out,'project.config.json');
if(!fs.existsSync(config)){
  fs.writeFileSync(config,JSON.stringify({
    projectname:'OnePunchHotpot',description:'一拳下锅 · 苍山擂台',
    appid:'',compileType:'game',setting:{es6:true,minified:false}
  },null,2)+'\n');
}
for(const name of fs.readdirSync(path.join(root,'mini'))){
  if(name==='game.json'||name==='OFL.txt'||/\.(js|bin|glb|mp3)$/.test(name))
    fs.copyFileSync(path.join(root,'mini',name),path.join(out,name));
}
// Clean only the exact legacy files copied here by the previous exporter.
// Don't touch a locally edited file or any project / device configuration.
for(const name of ['Gym.jpg','Stage.jpg','Inn.jpg','Dali.jpg','Medals.png','Fighters.png','Menu.png','Bolete.png','Morel.png']){
  const legacy=path.join(out,name),reference=path.join(root,'art','reference',name);
  if(fs.existsSync(legacy)&&fs.existsSync(reference)&&fs.lstatSync(legacy).isFile()&&
     fs.readFileSync(legacy).equals(fs.readFileSync(reference)))fs.unlinkSync(legacy);
}
const origin=process.env.DY_API_ORIGIN||'';
if(origin&&origin!=='https://game.3feather.cn')throw Error('未授权的云存档域名');
const cloud=path.join(out,'cloud.js');
fs.writeFileSync(cloud,fs.readFileSync(cloud,'utf8').replace("const origin='';","const origin="+JSON.stringify(origin)+";"));
console.log('抖音小游戏导入目录',out,'云存档',origin||'关闭');
