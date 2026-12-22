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
  if(name==='game.json'||/\.(js|bin|glb|png|jpg)$/.test(name))
    fs.copyFileSync(path.join(root,'mini',name),path.join(out,name));
}
console.log('抖音小游戏导入目录',out);
