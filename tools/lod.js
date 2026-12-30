// Offline-only LOD bake. Keep Blender's original vertices, colors, rig and UV-free shading.
// From the repository root: npm ci --prefix tools && node tools/lod.js
const fs=require('node:fs');
async function bake(){
 const {MeshoptSimplifier:s}=await import('meshoptimizer');
 await s.ready;
 const chunks=[Buffer.from('LOD1')];
 function mesh(index,pos,attr,ratio,error,locks=null){
  const [ids]=index.length<1200?[index]:s.simplifyWithAttributes(
   Uint32Array.from(index),pos,3,attr,6,[.018,.018,.018,.09,.09,.09],locks,
   3*Math.floor(index.length*ratio/3),error,['Permissive']);
  const n=ids.length<index.length*.94?ids.length:0;
  const header=Buffer.alloc(8);
  header.writeUInt32LE(index.length);header.writeUInt32LE(n,4);
  chunks.push(header);
  if(n)chunks.push(Buffer.from(Uint16Array.from(ids).buffer));
  return n||index.length
 }
 for(const name of ['Bolete','Jade','Morel','Hotpot']){
  const b=fs.readFileSync('mini/'+name+'.glb'),base=28+b.readUInt32LE(12);
  const doc=JSON.parse(b.subarray(20,base-8));
  function field(i){
   const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
   const ArrayType=a.componentType===5126?Float32Array:Uint16Array;
   return new ArrayType(b.buffer,b.byteOffset+base+(v.byteOffset||0)+(a.byteOffset||0),
    a.count*({VEC4:4,VEC3:3,SCALAR:1}[a.type]))
  }
  let before=0,after=0;
  for(const m of doc.meshes){
   const {indices,attributes:a}=m.primitives[0];
   const index=field(indices),pos=field(a.POSITION),norm=field(a.NORMAL),color=field(a.COLOR_0);
   const attr=new Float32Array(pos.length*2);
   for(let i=0;i<pos.length/3;i++)for(let j=0;j<3;j++){
    attr[i*6+j]=norm[i*3+j];attr[i*6+j+3]=color[i*4+j]/65535
   }
   // A millimetre of depth distinguishes the enamel layers. Preserve
   // these tiny disconnected profiles instead of collapsing their edges
   // onto the floor. Take the savings from smooth copper and broth.
   const chasing=name==='Hotpot'&&m.name.includes('copper');
   const locks=chasing?new Uint8Array(pos.length/3):null;
   if(locks)for(let i=0;i<pos.length;i+=3){
    const r=Math.hypot(pos[i],pos[i+2]);
    if(pos[i+1]>.006&&((r>3.48&&r<3.71)||(r>3.84&&r<4.02)))locks[i/3]=1
   }
   before+=index.length;
   after+=mesh(index,pos,attr,chasing?.45:index.length>18000?.27:.45,name==='Hotpot'?.009:.02,locks)
  }
  console.log(name,before/3,'->',after/3)
 }
 const b=fs.readFileSync('mini/Gallery.bin');
 let off=4;
 for(let k=0;k<3;k++){
  const n=b.readUInt32LE(off),count=b.readUInt32LE(off+4);off+=8;
  const pos=new Float32Array(n*3),attr=new Float32Array(n*6),locks=k===2?null:new Uint8Array(n);
  for(let i=0;i<n;i++,off+=20){
   // Keep the smile, lightning pennant and headband silhouette legible.
   if(locks&&[5,6,10,11].includes(b[off+18]))locks[i]=1;
   for(let j=0;j<3;j++){
    pos[i*3+j]=b.readFloatLE(off+4*j);
    attr[i*6+j]=b.readInt8(off+12+j)/127;
    attr[i*6+j+3]=b[off+15+j]/255
   }
  }
  const index=new Uint16Array(b.buffer,b.byteOffset+off,count);off+=count*2;
  console.log('Gallery',count/3,'->',mesh(index,pos,attr,k===2?.32:.47,.015,locks)/3)
 }
 fs.writeFileSync('mini/Detail.bin',Buffer.concat(chunks))
}
bake().catch(e=>{console.error(e);process.exitCode=1});
