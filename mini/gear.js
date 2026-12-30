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
const {career}=require('./duel.js');
const gloves=[
 ['原装拳套','#ffffff','#ffffff',0,'基础属性'],
 ['海盐缠带','#176eb3','#c8faff',career.gloves[1],'基础属性'],
 ['黑金护腕','#302345','#ffbe51',career.gloves[2],'护盾恢复 +3%'],
 ['冰晶之心','#1450bd','#66ffff',career.gloves[3],'移速 +2%'],
 ['熔岩狮爪','#d42516','#ffad27',career.gloves[4],'回气 +4%'],
 ['星河脉冲','#661bb6','#ff91fe',career.gloves[5],'回气 +5%']
];
const prices=career.skins;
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

// Meshes live in Finery.blend. Only stable wallet and wire data belong here.
module.exports={styles,gloves,prices,appearance,valid};
