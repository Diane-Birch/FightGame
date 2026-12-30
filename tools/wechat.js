'use strict';
const fs=require('node:fs');
const path=require('node:path');
const src=path.resolve(__dirname,'../mini'),out=path.resolve(__dirname,'../wechat');
const groups={
 scenes:['Terraces.bin','Cabinet.bin','Jade.bin','Jubilee.bin'],
 fighters:['Bolete.glb','Morel.glb','Jade.glb','Drum.glb','Finery.bin'],
 ring:['Feast.bin','Hotpot.glb','Gallery.bin','Boiling.bin','Detail.bin','Strike.bin']
};
const origin=process.env.WX_API_ORIGIN||'';
if(origin&&origin!=='https://game.3feather.cn')throw Error('未授权的云存档域名');
const paths={},sizes={main:0};
function write(name,data){
 const group=name.includes('/')?name.split('/')[0]:'main';
 sizes[group]=(sizes[group]||0)+Buffer.byteLength(data);
 fs.writeFileSync(path.join(out,name),data)
}
fs.mkdirSync(out,{recursive:true});
for(const [group,assets] of Object.entries(groups)){
 fs.mkdirSync(path.join(out,group),{recursive:true});
 write(group+'/game.js',"'use strict';\n");
 for(const file of assets){
  if(paths[file]||!fs.existsSync(path.join(src,file)))throw Error(file);
  paths[file]=group+'/'+file
 }
}
for(const file of fs.readdirSync(src)){
 if(!/\.(js|bin|glb|mp3)$/.test(file)&&file!=='OFL.txt')continue;
 let data=fs.readFileSync(path.join(src,file));
 if(file==='cloud.js')data=data.toString().replace("const origin='';",'const origin='+JSON.stringify(origin)+';');
 write(file==='game.js'?'main.js':paths[file]||file,data)
}
const json=data=>JSON.stringify(data,null,2)+'\n';
const subpackages=Object.keys(groups).map(name=>({name,root:name+'/'}));
fs.mkdirSync(path.join(out,'openDataContext'),{recursive:true});
write('openDataContext/index.js',fs.readFileSync(path.join(src,'openDataContext/index.js')));
write('game.json',json({...require('../mini/game.json'),subpackages,openDataContext:'openDataContext'}));
write('project.config.json',json({
 ...require('../mini/project.config.json'),description:'一拳下锅 · 微信小游戏',
 projectname:'一拳下锅',appid:'wxd5fd21a617b44ee5',
 setting:{es6:true,minified:true,urlCheck:true,ignoreDevUnusedFiles:false,ignoreUploadUnusedFiles:false}
}));
write('game.js',"'use strict';\nGameGlobal.hotpotAssets="+json(paths)+
 "require('./loader.js')(wx,"+JSON.stringify(Object.keys(groups))+",()=>require('./main.js'));\n");
write('loader.js',fs.readFileSync(path.join(__dirname,'wechat-loader.js')));
for(const [group,bytes] of Object.entries(sizes)){
 console.log(group,Math.ceil(bytes/1024),'KiB');
 if(bytes>=4*1024*1024)throw Error(group+' 包过大')
}
console.log('微信小游戏导入目录',out,'云存档',origin||'关闭');
