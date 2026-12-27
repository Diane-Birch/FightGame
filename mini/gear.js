'use strict';
// Stable indices 0..2 are the original outfits. Keep loadouts independent
// of combat state. A wire value is purely visual (tens = outfit, ones = glove).
const styles=[
 [['赤焰原色'],['苍山夜雪',.12,.49,1],['紫霞流光',.74,.18,1],
  ['橘子汽水',1,.37,.09],['巡夜飞行员',.09,.63,1],['赤金龙王',1,.13,.07]],
 [['苍岚原色'],['落日丹霞',1,.25,.09],['青竹新芽',.34,1,.28],
  ['蜜糖小蜂',1,.55,.04],['极地音浪',.27,.91,1],['星月祭司',.68,.31,1]],
 [['青玉原色'],['金桂秋风',1,.63,.08],['紫云春雨',.77,.36,1],
  ['桃花春信',1,.28,.42],['霜雪剑客',.18,.54,1],['翡翠孔雀',.08,.99,.61]]
];
const caps=[
 ['#ff9024','#263577','#c11d31'],
 ['#fda629','#098fb7','#6232bc'],
 ['#ff829b','#3796ed','#057972']
];
const gloves=[
 ['原装拳套','#ffffff','#ffffff',0,'基础属性'],
 ['海盐缠带','#176eb3','#c8faff',10,'基础属性'],
 ['黑金护腕','#302345','#ffbe51',15,'护盾恢复 +3%'],
 ['冰晶之心','#1450bd','#66ffff',20,'移速 +2%'],
 ['熔岩狮爪','#d42516','#ffad27',25,'回气 +4%'],
 ['星河脉冲','#661bb6','#ff91fe',30,'回气 +5%']
];
const prices=[0,0,0,10,20,30];
function valid(code){
 return Number.isInteger(code)&&code>=0&&code<60&&code%10<6
}
const cache=new Map();
function appearance(role,code){
 if(!valid(code))code=0;
 const key=role*100+code;
 if(cache.has(key))return cache.get(key);
 const look=Math.floor(code/10),hand=code%10,style=styles[role][look];
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const cap=look>=3?rgb(caps[role][look-3]):null;
 const glove=hand?rgb(gloves[hand][1]):null;
 const light=gloves[hand][2];
 const kit={role,look,hand,style,cap,glove,light,code,accent:rgb(light),
  aura:look>=4?[['#64daff','#ff973a'],['#60faff','#ffcbff'],['#adfaff','#68ffb5']][role][look-4]:null};
 cache.set(key,kit);return kit
}

// Parametric accessories, in the local coordinates of Cap / GloveL / GloveR.
// Each attachment is a single indexed mesh shared by both cameras.
const meshes=new Map();
function ornament(role,look,hand=0,coat=false){
 const key=coat?'c'+role+look:hand?'g'+hand:role*10+look;
 if(meshes.has(key))return meshes.get(key);
 const xyz=[],nor=[],rgb=[],idx=[],{cos,sin,PI}=Math;
 const gold='#ffc347',pale='#fff2b6',ink='#352041',ice='#aafaff';
 function surface(col,x,y,z,rx,ry,rz,roll=0,tube=0,n=12,rings=7,yaw=0){
  const color=[1,3,5].map(i=>Math.round((parseInt(col.slice(i,i+2),16)/255)**2.2*65535));
  const c=cos(roll),s=sin(roll),a=cos(yaw),b=sin(yaw);
  const first=xyz.length/3;
  for(let j=0;j<=rings;j++){
   const v=PI*(tube?j*2/rings:j/rings-.5),r=tube?1+tube*cos(v):cos(v);
   for(let i=0;i<n;i++){
    const u=i*2*PI/n,X=cos(u),Y=sin(u);
    const dx=X*r*rx,dy=Y*r*ry,dz=sin(v)*rz;
    const px=c*dx-s*dy;
    xyz.push(x+a*px+b*dz,y+s*dx+c*dy,z-b*px+a*dz);
    const nx=X*cos(v)/rx,ny=Y*cos(v)/ry,nz=sin(v)*(tube||1)/rz;
    const k=1/(Math.hypot(nx,ny,nz)||1),mx=c*nx-s*ny;
    nor.push((a*mx+b*nz)*k,(s*nx+c*ny)*k,(a*nz-b*mx)*k);
    rgb.push(...color,65535);
    if(j){
     const h=first+(j-1)*n+i,l=first+(j-1)*n+(i+1)%n;
     idx.push(h,l,h+n,h+n,l,l+n)
    }
   }
  }
 }
 const gem=(col,x,y,z,w,h,roll=0)=>surface(col,x,y,z,w,h,w*.76,roll,0,6,2);
 const rim=(col,x,y,z,w,h,d=.028)=>surface(col,x,y,z,w,h,d,0,d/w,24,6);
 function flower(x,y,z,r,col){
  for(let j=0;j<5;j++){
   const a=j*PI*.4;
   surface(col,x-sin(a)*r*.55,y+cos(a)*r*.55,z,r*.39,r*.56,r*.2,a)
  }
  surface(gold,x,y,z+r*.16,r*.34,r*.34,r*.26)
 }
 if(coat){
  // A fitted jacket, with two piped seams and a clasp. Flatten the
  // skirt at the back so the scarf remains visible from behind.
  const x=[.711,.585,.656][role],z=[.656,.566,.634][role];
  const fabric=[['#218692','#204683','#911432'],['#612e21','#5232a0','#402174'],['#bd3061','#153680','#08595a']][role][look-3];
  const edge=look===4?ice:gold;
  const jewel=[['#ffbf19','#26c9ff','#ff4412'],['#ffb929','#db80ff','#f792ff'],['#ff99bd','#77deff','#09fb9a']][role][look-3];
  surface(fabric,0,-.012,0,x,.39,z,0,0,30,14);
  for(const y of [-.195,.098]){
   const k=Math.sqrt(1-((y+.012)/.39)**2);
   for(let j=0;j<20;j++){
    const a=j*PI*.1;
    surface(edge,sin(a)*x*k,y,cos(a)*z*k,.124,.019,.021,0,0,8,4,a)
   }
  }
  for(const side of [-1,1]){
   surface(look===3?jewel:edge,side*.194,.044,z-.021,.034,.22,.027,-side*1.025,0,10,5,side*.32);
   if(look===5)for(let j=0;j<3;j++)gem(j===1?jewel:gold,side*(.246+j*.094),-.099+j*.036,z-.072-j*.052,.036,.059,side*.47)
  }
  const y=role===2?.142:-.025,d=role===2?.77:z;
  if(role===2&&look===3)flower(0,y,d,.139,pale);
  else{
   surface(edge,0,y,d,.138,.141,.061);
   gem(jewel,0,y,d+.046,.096,.128);
   gem(pale,-.016,y+.034,d+.107,.025,.05)
  }
 }else if(hand){
  const [,base,edge]=gloves[hand];
  rim(ink,0,-.012,-.145,.268,.28,.042);
  rim(edge,0,-.012,-.118,.277,.29,.022);
  rim(edge,0,-.012,-.193,.25,.262,.016);
  if(hand===1){
   for(let j=0;j<3;j++)rim(j===1?base:edge,0,0,j*.047,.266,.27,.02)
  }else{
   for(const side of [-1,1]){
    const x=side*.251;
    surface(gold,x,0,0,.046,.143,.14);
    surface(base,x*1.09,0,0,.043,.113,.113);
    gem(edge,x*1.24,0,0,.043,.106);
    if(side===1)for(let j=0;j<3;j++){
     const t=j-1;
     if(hand===2)surface(gold,t*.122,.189,.156,.044,.045,.047);
     if(hand===3)gem(j===1?ice:edge,t*.149,.246,-.056,.074,j===1?.2:.132,-t*.48);
     if(hand===4)surface(j===1?pale:edge,t*.125,.197,.142,.045,.07,.165,-t*.32);
    }
    if(hand===5){
     if(side===1)rim(edge,0,0,.032,.31,.319,.012);
     for(let j=0;j<3;j++)gem(j===1?pale:edge,side*(.191+.082*j),.279-.052*j,-.04,.05,.153-.02*j,-side*1.02)
    }
   }
   rim(gold,0,0,.254,.121,.124,.018);gem(edge,0,0,.27,.098,.13);gem(pale,0,.02,.327,.037,.059)
  }
 }else if(role===0){
  if(look===3){
   surface('#65bb32',-.19,.829,.02,.324,.096,.145,.4);
   surface('#487220',.015,.829,0,.048,.132,.045,.1);
   surface('#fff9ce',.53,.436,.818,.233,.233,.04);
   for(let j=0;j<8;j++){
    const a=j*PI/4;
    surface('#ff7d12',.53-.116*sin(a),.436+.116*cos(a),.859,.036,.086,.022,a)
   }
  }else if(look===4){
   for(const s of [-1,1]){
    const x=s*.35;
    surface(ink,x,.345,.818,.358,.278,.09);
    rim(gold,x,.345,.902,.288,.222,.04);
    surface('#169fd8',x,.345,.916,.263,.197,.087);
    surface(ice,x-.062,.416,.999,.109,.031,.014,.37);
    surface(gold,s*.974,.26,.22,.151,.206,.194);
    for(let j=0;j<3;j++)surface(j===1?ice:pale,s*(1.09+j*.074),.322+j*.075,.21,.265-.037*j,.064,.086,s*.44)
   }
  }else{
   rim('#e08b18',0,.37,.93,.32,.255,.023);
   for(const s of [-1,1]){
    for(let j=0;j<6;j++){
     const t=j/5;
     surface(j<2?'#ed7622':gold,s*(.577+.398*t),.55+.51*t,.06,.152-.096*t,.172-.038*t,.154-.11*t,-s*(1.1-.98*t))
    }
    gem(pale,s*.779,.943,.068,.07,.204,s*.24);
    for(let j=0;j<4;j++)gem(j%2?gold:'#ff7628',s*(.18+j*.213),.3+j*.057,1-.079*j,.118,.264,-s*(.48+j*.163))
   }
   rim(gold,0,.35,1.024,.184,.219,.039);gem('#ff471c',0,.35,1.05,.162,.216);gem(pale,0,.38,1.14,.07,.13)
  }
 }else if(role===1){
  if(look===3){
   for(const s of [-1,1]){
    surface(ink,s*.28,1.259,.04,.034,.315,.036,-s*.49);
    surface(gold,s*.43,1.534,.04,.122,.119,.109);
    surface(pale,s*.684,.51,.11,.185,.36,.128,-s*.64)
   }
   flower(.38,.345,.67,.198,'#fffde8')
  }else if(look===4){
   for(const s of [-1,1]){
    surface(ink,s*.71,.302,.057,.203,.342,.308);
    surface('#7941ea',s*.807,.3,.093,.178,.28,.277);
    rim(ice,s*.73,.297,.323,.169,.195,.028);
    for(let j=0;j<3;j++)surface(ice,s*(.73+(j-1)*.084),.3,.352,.019,j===1?.134:.072,.019)
   }
   for(let j=-3;j<=3;j++)surface(j%2?ice:'#ed89ff',j*.129,.56,.74-.011*j*j,.038,.118+.107*cos(j*1.7),.032)
  }else{
   rim('#be77ff',0,.668,-.19,.94,.865,.031);
   for(let j=0;j<13;j++){
    const a=(.18+j*.137)*PI;
    surface(gold,.94*cos(a),.668+.865*sin(a),-.18,.093,.184,.073,a)
   }
   for(const s of [-1,1]){
    gem(pale,s*.795,1.274,-.163,.073,.25,-s*.418);
    for(let j=0;j<5;j++)surface(gold,s*(.706+j*.024),.49-.125*j,.48,.043,.071,.041);
    gem('#ff8eff',s*.805,-.153,.48,.084,.166)
   }
   rim(gold,0,.487,.747,.222,.225,.027);
   gem('#ffaeff',0,.487,.765,.118,.286);gem(pale,0,.49,.833,.054,.153)
  }
 }else{
  if(look===3){
   for(const s of [-1,1])surface('#358961',.67+s*.17,.436,.75,.094,.268,.061,-s*.92);
   flower(.63,.406,.84,.271,'#fff0ed');flower(.91,.23,.658,.133,'#ff4e6b')
  }else if(look===4){
   for(const s of [-1,1])for(let j=0;j<3;j++){
    gem(j===1?'#58cfff':ice,s*(.71+j*.163),.31+.069*j,.39,.094,.493-.047*j,-s*(.75+j*.27))
   }
   for(let j=0;j<6;j++)gem(ice,0,.287,1.039,.054,.3,j*PI/6);
   gem('#148aff',0,.287,1.092,.114,.136)
  }else{
   for(let j=-3;j<=3;j++){
    const a=j*.456,x=sin(a),y=cos(a);
    surface('#128673',x*.897,.44+y*.508,-.264,.203,.658,.062,-a);
    surface(gold,x*1.341,.44+y*.952,-.191,.157,.205,.048,-a);
    surface('#194cc1',x*1.341,.44+y*.952,-.145,.121,.162,.045,-a);
    gem('#55ffcb',x*1.341,.44+y*.952,-.101,.068,.1,-a)
   }
   for(let j=-2;j<=2;j++)gem(gold,j*.197,.327,1.037-j*j*.028,.088,.254,-j*.475);
   gem('#0cffbb',0,.346,1.104,.131,.238)
  }
 }
 const result={xyz:new Float32Array(xyz),nor:new Float32Array(nor),rgb:new Uint16Array(rgb),idx:new Uint16Array(idx),vertices:xyz.length/3,count:idx.length};
 meshes.set(key,result);return result
}
module.exports={styles,gloves,prices,appearance,ornament,valid};
