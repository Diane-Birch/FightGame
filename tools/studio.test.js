'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');

function readModel(name){
 const raw=fs.readFileSync('mini/'+name+'.bin');
 assert.equal(raw.toString('ascii',0,4),'OBJ2');
 let p=4;
 const byte=()=>raw.readUInt8(p++),word=()=>raw.readUInt16LE((p+=2)-2);
 const num=()=>{const n=raw.readFloatLE(p);p+=4;assert(Number.isFinite(n));return n};
 const n=word(),count=word(),shapes=[],assets=new Map(),unique=new Set();
 for(let j=0;j<n;j++){
  const start=p,vertices=word(),indices=raw.readUInt32LE(p);p+=4;
  const flags=byte();
  assert(vertices>=3&&indices>=3&&indices%3===0&&flags<2);
  num();num();num();assert(num()>0&&num()>0&&num()>0);
  p+=(flags?9:13)*vertices;
  for(let i=0;i<indices;i++)assert((vertices>256?word():byte())<vertices);
  const bytes=raw.toString('base64',start,p);
  assert(!unique.has(bytes),name+': exact mesh duplicate');unique.add(bytes);
  shapes.push(indices/3)
 }
 for(let i=0;i<count;i++){
  const length=byte(),key=raw.toString('ascii',p,p+length);p+=length;
  const frame=[num(),num(),num(),num()],parts=word(),motion=new Set();
  let triangles=0;
  const hulls=new Set(),mirrors=new Set();
  for(let k=0;k<parts;k++){
   const mesh=word(),finish=byte()&127,rig=byte();
   assert(mesh<n&&finish<=13&&rig<=(name==='Jubilee'?20:18),key);
   motion.add(rig);triangles+=shapes[mesh];p+=4;
   const a=Array.from({length:12},num);
   const [x,y,z,,u,v,w,,r,s,t]=a;
   assert(Math.abs(x*(v*t-w*s)+y*(w*r-u*t)+z*(u*s-v*r))>1e-9,key);
   const pivot=[num(),num()].join(',');
   if(rig===17)hulls.add(pivot);
   if(rig===18)mirrors.add(pivot)
  }
  assert(!assets.has(key)&&triangles>100&&parts>5,key);
  assets.set(key,{frame,motion,hulls,mirrors,parts})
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
  const festival=readModel('Jubilee');
  assert.equal(festival.size,2);
  for(const [name,hinge,parts] of [['Foil',19,53],['Curl',20,28]]){
   const layer=festival.get(name);
   assert.equal(layer.parts,parts);
   assert.deepEqual(layer.frame,[0,0,1440,720]);
   assert.deepEqual([...layer.motion],[hinge])
  }
  const actors=readModel('Cabinet'),stages=readModel('Terraces');
  const jade=readModel('Jade');
  assert.equal(jade.size,2);
  for(const i of [0,1])assert.deepEqual(jade.get('Jade'+i).frame,actors.get('Hero'+i*2).frame);
  assert.equal(actors.size,16);assert.equal(stages.size,4);
  for(let i=0;i<3;i++)assert.deepEqual(actors.get('Seal'+i).frame,[288*i,0,288,288]);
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
 test('Blender wardrobe: 23 complete socket meshes, one lazy library for all roles',()=>{
  const catalog=readModel('Finery');
  assert.equal(catalog.size,23);
  let reads=0;
  const outfit=require('../mini/studio').finery(name=>{
   assert.equal(name,'Finery.bin');reads++;
   return Uint8Array.from(fs.readFileSync('mini/'+name)).buffer
  });
  assert.equal(reads,0);
  const seen=new Set();
  function inspect(mesh,name){
   assert(catalog.has(name));assert(!seen.has(mesh));seen.add(mesh);
   const {xyz,nor,idx,rgb,vertices,count}=mesh;
   assert.equal(xyz.length,vertices*3);assert.equal(nor.length,vertices*3);
   assert.equal(rgb.length,vertices*4);assert.equal(idx.length,count);
   assert(idx.every(x=>x<vertices)&&xyz.every(x=>Math.abs(x)<1.92),name);
   for(let i=0;i<nor.length;i+=3){
    assert(Math.abs(Math.hypot(nor[i],nor[i+1],nor[i+2])-1)<.012,name)
   }
  }
  for(let role=0;role<3;role++)for(let i=3;i<=5;i++){
   inspect(outfit(role,i),'Hat'+role+i);
   inspect(outfit(role,i,0,true),'Coat'+role+i);
   assert.equal(outfit(role,i),outfit(role,i))
  }
  for(let j=1;j<=5;j++){
   const cuff=outfit(0,0,j);inspect(cuff,'Cuff'+j);
   assert.equal(outfit(2,5,j),cuff)
  }
  assert.equal(reads,1)
 });
 test('ink pen cancels internal edges, retains the wind hinge and skips translucent wisps',()=>{
  const {pen}=require('../mini/ink'),pool={},gl={ELEMENT_ARRAY_BUFFER:34963};
  const base=3,src=new Float32Array((base+7)*7),packed=new Uint8Array(src.buffer),idx=[];
  for(let i=0;i<6;i++){
   const angle=Math.PI*i/3,p=base+i+1;
   src[p*7]=26*Math.cos(angle);src[p*7+1]=26*Math.sin(angle);src[p*7+2]=5;
   for(let j=20;j<28;j++)packed[28*p+j]=i*10+j;
   idx.push(base,p,base+1+(i+1)%6)
  }
  const plot=(flip,finish,motion)=>{
   const brush=pen(array=>array.slice(),gl,false,false,pool);
   const mesh={vertices:7,count:idx.length};
   brush.trace({mesh,finish,motion},src,flip?idx.slice().reverse():idx,base,0);
   return brush.finish()
  };
  for(const flip of [false,true]){
   const batches=plot(flip,3,1);
   assert.equal(batches.length,1);
   const {vb,ib,count}=batches[0],pos=new Float32Array(vb.buffer);
   assert.equal(vb.length,12*28);assert.equal(count,6*6);
   assert(ib.every(i=>i<12));
   for(let i=0;i<12;i++){
    const q=28*(base+1+(i>>1));
    assert.deepEqual(vb.slice(28*i+20,28*i+28),packed.slice(q+20,q+28));
    const radius=Math.hypot(pos[7*i],pos[7*i+1]);
    assert(i%2?radius>26:radius<26,'outward pressure on both windings')
   }
  }
  assert.deepEqual(plot(false,128+3,0),[]);
  assert.deepEqual(plot(true,1,2),[])
 });
 test('backdrop masks only complete triangles inside the opaque deck; gestures and wind can reveal the rest',()=>{
  const {covered,horizon}=require('../mini/ink');
  const camera={x:0,y:1.12,z:0,s:.466,c:Math.sqrt(1-.466**2),dist:18,zoom:105,sx:-2,sy:3};
  assert.ok(covered(camera,1440,4.42));
  for(const update of [{x:3.3},{z:-3.1},{s:.01},{zoom:62},{sx:470},{sy:161}])
   assert.ok(!covered({...camera,...update},1440,4.42));
  assert.ok(!covered(camera,2470,4.42));
  const vertices=new Uint8Array(28*15),xy=new Float32Array(vertices.buffer),rig=new Int16Array(vertices.buffer);
  const group=[[450,650,0],[-85,440,0],[30,630,0],[-5,-5,4],[340,-110,5]];
  for(const [j,[x,y,m]] of group.entries())for(let k=0;k<3;k++){
   const i=j*3+k;
   xy[i*7]=x+(k===2?3:0);xy[i*7+1]=y+(k===1?4:0);rig[i*14+12]=m
  }
  const pool={},all=Uint16Array.from([...Array(15).keys(),0,1,6]);
  const clip=(alpha,stroke)=>{
   const ids=all.slice(),{count,prefix,omit}=horizon(vertices,ids,alpha,stroke,[0,0,1000,1000],pool);
   return [[...ids.slice(0,prefix)],[...ids.slice(prefix,count)],omit]
  };
  assert.deepEqual(clip(false,false),[[6,7,8,9,10,11,12,13,14,0,1,6],[0,1,2],1]);
  assert.deepEqual(clip(true,false),[[0,1,2,6,7,8,9,10,11,12,13,14,0,1,6],[],1]);
  assert.deepEqual(clip(false,true),[[0,1,2,6,7,8,12,13,14,0,1,6],[9,10,11],2])
 });
 test('ink hull keeps connected large surfaces, not seams, rivets or unused LOD points',()=>{
  const {shell}=require('../mini/ink');
  const points=new Float32Array([0,0,0,.3,0,0,0,.2,0,.55,.4,0,0,0,0,.01,0,0,0,.01,0,10,0,0]);
  const idx=new Uint16Array([0,1,2,4,5,6,1,3,2]),copy=idx.slice();
  assert.deepEqual([...shell(points,idx,.5)],[0,1,2,1,3,2]);
  assert.equal(shell(points,idx,.001),idx);
  assert.equal(shell(points,idx,1).length,0);assert.deepEqual(idx,copy)
 });
 test('comic die cuts: all calls fit in a single indexed draw, including long ingredient names',()=>{
  const {compose,dies}=require('../mini/comic');
  const {dishes}=require('../mini/duel');
  const dieset=dies(Uint8Array.from(fs.readFileSync('mini/Strike.bin')).buffer);
  for(const [code,parts] of dieset){
   assert(parts.length>0);
   for(const {xy,idx,ink} of parts){
    assert(xy.length>=6&&idx.length>=3&&idx.length%3===0&&ink<=17);
    assert(idx.every(i=>2*i<xy.length),'index '+code)
   }
  }
  const cases={
   ko:['K.O.'],headline:['胜利','平局','惜败','开锅！','下锅！','时间到'],
   guard:['精准格挡！','精准闪避！','防御！','弹反！','精准反击！','旋踢处决'],
   art:['赤焰幻影拳','苍岚无影腿','翠旋破风拳','烈焰崩拳','苍风回旋踢','翠叶旋风','爆炎寸劲','迅雷穿心','翠岚回旋'],
   meal:['掉出来了，快抢！',...dishes.map(([name])=>name+'出锅啦！')],
   small:['护盾碎裂！','蒸汽救场！','闪取消','气力不足','陪练归位'],
   combo:['2连击','13连击'],amount:['破防−42','反击−17',...Array.from({length:10},(_,i)=>'−'+i)]
  };
  for(const [kind,labels] of Object.entries(cases))for(const [i,label] of labels.entries()){
   const {data,idx,count,w,h}=compose(dieset,label,kind,i%3);
   const verts=data.length/16,p=new Float32Array(data.buffer);
   assert.equal(idx.length,count);
   assert(verts<65536&&idx.every(v=>v<verts)&&w>0&&h>0,label);
   for(let j=0;j<verts;j++){
    assert(Math.abs(p[4*j])<w/2+.002&&Math.abs(p[4*j+1])<h/2+.002,label);
    const phase=p[4*j+3];
    assert(phase===-1||phase>0&&phase<1,label)
   }
  }
 });
 test('combat typography uses elapsed time, including a continuous exit on a second event',()=>{
  const {motion}=require('../mini/comic');
  for(const [kind,life] of [['ko',1.15],['guard',.51],['amount',.64],['headline',.49],['meal',1.2]]){
   for(const hz of [30,60,120]){
    let start=0,out=0;
    for(let i=0;i<=Math.ceil(hz*life);i++){
     const [u,v,play,sweep]=motion(i/hz,life,false,kind);
     assert(u>=start&&v>=out&&play===1&&sweep>=0&&sweep<=1);
     assert(u===1||v===0);start=u;out=v
    }
    assert.equal(start,1);assert.equal(out,1)
   }
   assert.equal(motion(.21,life,true,kind)[2],0);
   assert.deepEqual(motion(.056,life,false,kind,.056),motion(.056,life,false,kind));
   assert(Math.abs(motion(.104,life,false,kind,.056)[1]-.5)<1e-6);
   assert.equal(motion(.16,life,false,kind,.056)[1],1)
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
