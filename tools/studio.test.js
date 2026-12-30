'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');

function readModel(name){
 const raw=fs.readFileSync('mini/'+name+'.bin');
 assert.equal(raw.toString('ascii',0,4),'OBJ2');
 let p=4;
 const byte=()=>raw.readUInt8(p++),word=()=>raw.readUInt16LE((p+=2)-2);
 const num=()=>{const n=raw.readFloatLE(p);p+=4;assert(Number.isFinite(n));return n};
 const n=word(),count=word(),shapes=[],assets=new Map();
 for(let j=0;j<n;j++){
  const vertices=word(),indices=raw.readUInt32LE(p);p+=4;
  const flags=byte();
  assert(vertices>=3&&indices>=3&&indices%3===0&&flags<2);
  num();num();num();assert(num()>0&&num()>0&&num()>0);
  p+=(flags?9:13)*vertices;
  for(let i=0;i<indices;i++)assert((vertices>256?word():byte())<vertices);
  shapes.push(indices/3)
 }
 for(let i=0;i<count;i++){
  const length=byte(),key=raw.toString('ascii',p,p+length);p+=length;
  const frame=[num(),num(),num(),num()],parts=word(),motion=new Set();
  let triangles=0;
  const hulls=new Set(),mirrors=new Set();
  for(let k=0;k<parts;k++){
   const mesh=word(),finish=byte()&127,rig=byte();
   assert(mesh<n&&finish<=13&&rig<=18,key);
   motion.add(rig);triangles+=shapes[mesh];p+=4;
   const a=Array.from({length:12},num);
   const [x,y,z,,u,v,w,,r,s,t]=a;
   assert(Math.abs(x*(v*t-w*s)+y*(w*r-u*t)+z*(u*s-v*r))>1e-9,key);
   const pivot=[num(),num()].join(',');
   if(rig===17)hulls.add(pivot);
   if(rig===18)mirrors.add(pivot)
  }
  assert(!assets.has(key)&&triangles>100&&parts>5,key);
  assets.set(key,{frame,motion,hulls,mirrors})
 }
 assert.equal(raw.length,p);
 return assets
}

module.exports=function(test){
 test('no image assets or samplers outside the isolated WeChat shared leaderboard canvas',()=>{
  const files=fs.readdirSync('mini',{recursive:true}).filter(f=>fs.statSync('mini/'+f).isFile());
  for(const f of files){
   assert(!/\.(png|jpe?g|webp|gif|avif|bmp|svg|ktx2?)$/i.test(f),f);
   const raw=fs.readFileSync('mini/'+f);
   if(f.endsWith('.glb')){
    const g=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)));
    for(const prop of ['images','textures','samplers'])assert(!g[prop]?.length,f+': '+prop);
    assert(!g.meshes.some(m=>m.primitives.some(p=>'TEXCOORD_0' in p.attributes)),f)
   }else if(f.endsWith('.js')){
    assert.doesNotMatch(raw.toString(),/drawImage|createImage\(|data:image|createOffscreenCanvas/);
    if(f==='social.js'){
     assert.match(raw.toString(),/canvas=context.canvas\|\|wx.getSharedCanvas\(\)/);
     assert.deepEqual(raw.toString().match(/gl\.tex(?:Sub)?Image2D\(.+\)/g),['gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas)'])
    }else assert.doesNotMatch(raw.toString(),/createTexture|texImage2D|texSubImage2D|texture2D|sampler2D/)
   }
  }
 });
 test('sculpture indices, original camera windows and wind hinges',()=>{
  const actors=readModel('Cabinet'),stages=readModel('Terraces');
  const jade=readModel('Jade');
  assert.equal(jade.size,2);
  for(const i of [0,1])assert.deepEqual(jade.get('Jade'+i).frame,actors.get('Hero'+i*2).frame);
  assert.equal(actors.size,13);assert.equal(stages.size,4);
  const poses=[[16,11,606,580],[677,2,556,586],[15,599,594,618],[677,600,558,615]];
  for(const [i,frame] of poses.entries()){
   const pose=actors.get('Hero'+i);
   assert.deepEqual(pose.frame,frame);
   if(i<2)assert(pose.motion.has(1)&&pose.motion.has(2)&&pose.motion.has(12),'silk and eyelids')
  }
  for(let i=0;i<9;i++){
   const [x,y,w,h]=actors.get('Medal'+i).frame;
   assert(x>=0&&y>=0&&w>170&&h>160&&x+w<=864&&y+h<=864)
  }
  for(const [name,rigs] of Object.entries({
   Gym:[3,4,5,6,7,8,10,13,14,15,16,17,18],Inn:[4,5,6,7,8,9,13,14],Stage:[4,5,7,8,10,11,13],Dali:[4,5,9,15,16,17,18]
  })){
   const scene=stages.get(name);
   assert.deepEqual(scene.frame,name==='Dali'?[0,0,1672,941]:[0,0,1440,720]);
   for(const rig of rigs)assert(scene.motion.has(rig),name+': '+rig)
   assert.equal(scene.hulls.size,name==='Gym'||name==='Dali'?3:0);
   assert.deepEqual(scene.mirrors,scene.hulls,'one waterline pivot per boat')
  }
 });
 test('font outlines have valid contour and fill indices and cover the shipped labels',()=>{
  const data=fs.readFileSync('mini/Type.bin');
  assert.equal(data.toString('ascii',0,4),'GEO1');
  assert.match(fs.readFileSync('mini/OFL.txt','utf8'),/SIL OPEN FONT LICENSE/i);
  let p=4;
  const u16=()=>data.readUInt16LE((p+=2)-2),chars=new Set();
  while(p<data.length){
   const c=String.fromCharCode(u16()),advance=u16(),n=u16(),rings=u16(),m=u16();
   assert(!chars.has(c)&&advance<=2000&&m%3===0);chars.add(c);
   p+=n*4;
   let last=0;
   for(let i=0;i<rings;i++){
    const end=u16();assert(end>=last+3);last=end
   }
   assert.equal(n,last);
   for(let j=0;j<m;j++)assert((n>256?u16():data.readUInt8(p++))<n,c);
   if(c==='下')assert.equal(rings,1,'overlapping strokes must not be treated as holes')
  }
  assert.equal(p,data.length);
  for(const name of [...fs.readdirSync('mini'),'../server/league.js']){
   if(!name.endsWith('.js')||['sound.js','vector.js','studio.js'].includes(name))continue;
   for(const c of new Set(fs.readFileSync('mini/'+name,'utf8')))
    if(c.codePointAt(0)>=32&&c!=='\ufeff')assert(chars.has(c),name+': '+c)
  }
 });
};
