// Independently reconstruct both hands from the GLB socket translations.
// Targets come from valid joint poses under non-uniform torso/root scaling.
module.exports=`
 const bones=['Bolete','Morel'].map(name=>{
  const b=assetBytes(name+'.glb'),size=new DataView(b).getUint32(12,true);
  const nodes=JSON.parse(String.fromCharCode.apply(null,new Uint8Array(b,20,size))).nodes;
  return part=>mat(...nodes.find(n=>n.name===name+'_'+part).translation)
 });
 let worst=0,squared=0,count=0;
 for(const skin of [0,1])for(const side of [-1,1]){
  const rig=bones[skin],arm='Arm'+(side===1?'L':'R'),tip=rig('Glove'+arm.slice(-1));
  for(const angle of [0,1.2,3.2,4.6])for(const scale of [.82,.97,1.04])
  for(const twist of [-.55,0,.55])for(const bend of [-.32,.06,.38])for(const size of [1,1.57,2.54]){
   const root=mat(.8,.21,-.44,angle,.07,-.08,.97,scale,.97);
   const pose={Torso:mat(0,.018,0,twist,.15,bend,1.035,1.014,1)};
   const base=mul(mul(mul(root,rig('Torso')),pose.Torso),rig(arm));
   const digit=m=>Array.from(mul(mul(base,m),tip).subarray(12,15));
   const target=digit(mat(0,0,0,-side*.27,0,bend,1,1,size));
   targetArm(pose,root,side,skin,target,.1);
   const error=hypot(...digit(pose[arm]).map((v,i)=>v-target[i]));
   worst=max(worst,error);squared+=error*error;count++
  }
 }
 console.log('GLB rigs',count,'max error (mm)',1000*worst,'RMS (mm)',1000*sqrt(squared/count));
 if(!(worst<.00001))throw Error('Glove target drift');
`;
