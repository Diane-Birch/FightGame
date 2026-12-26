'use strict';
// Leave the first canvas for the WebGL renderer.
module.exports=function load(wx,groups,start){
 let index=0;
 function next(){
  if(index===groups.length||!wx.loadSubpackage){
   if(index)wx.hideLoading();
   start();return
  }
  wx.showLoading({title:'加载擂台 '+(index+1)+'/'+groups.length,mask:true});
  wx.loadSubpackage({name:groups[index],
   success(){index++;next()},
   fail(err){
    console.warn('资源加载失败',groups[index],err.errMsg);
    wx.hideLoading();
    wx.showModal({title:'资源加载失败',content:'请检查网络后重试。',showCancel:false,confirmText:'重试',success:next})
   }
  })
 }
 next()
};
