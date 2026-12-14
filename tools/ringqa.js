// Render only the actual ring so both halves can be sampled without a fighter
// obscuring the far side. No changes to the playable HTML.
const fs=require('node:fs');
function sampleRing(){
 function check(ok,why){if(!ok)throw Error(why)}
 pref.skin=0;pref.audio=false;reduced=true;
 home();start();change('play');duel.cpu=false;
 const [a,b]=duel.p;a.x=0;b.x=6;a.z=b.z=0;
 const cameraTest={x:0,y:0,z:0,s:1,c:0,zoom:236,dist:20,sx:0,sy:0};
 const w=640,h=360,raw=new Uint8Array(w*h*4);
 check(screen.width>=w&&screen.height>=h,'Use a landscape viewport');
 gl.viewport(0,0,w,h);
 for(const dir of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  for(const chi of [0,15,45,100]){
   a.dir=dir;a.chi=chi;
   gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   drawCharge(a,b,cameraTest);
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,raw);
   check(gl.getError()===gl.NO_ERROR,'readback');
   const circle=[];
   for(let i=0;i<20;i++){
    const phi=dir+i*Math.PI/10;
    const r=.911*cameraTest.zoom/(1-.0716/cameraTest.dist);
    const x=Math.floor(w/2+r*Math.sin(phi)*w/(2*C));
    const y=Math.floor(h/2-r*Math.cos(phi)*h/720);
    const offset=(x+y*w)*4;
    const [red,green,blue]=raw.subarray(offset,offset+3);
    circle.push(.2126*red+.7152*green+.0722*blue);
    const lit=chi>0&&(chi===100||Math.min(i,20-i)<chi/10);
    check(lit?green>64:green<57||!i,'coverage '+[dir,chi,i,red,green,blue])
   }
   check(circle[0]>circle[1]+20,'forward '+[dir,chi,circle]);
   if(dir===0)console.log('CHI '+chi+' '+circle.map(Math.round).join(' '));
   for(let j=1;j<=10;j++){
    check(Math.abs(circle[j]-circle[20-j])<5,'mirror '+[dir,chi,j,circle]);
    if(chi===100||j<chi/10)for(let side of [1,-1]){
     check(circle[(20+j*side)%20]<circle[(20+(j-1)*side)%20]-.8,'gradient '+[dir,chi,j,side,circle])
    }
   }
  }
 }
 console.log('SMOKE PASS ring pixels')
}
const html=fs.readFileSync('Play.html','utf8');
fs.mkdirSync('work',{recursive:true});
fs.writeFileSync('work/ringQA.html',html.replaceAll("'pot2'","'pot2-test-ring'").replace('function frame(ms){','('+sampleRing.toString()+')(); function frame(ms){return;'))
