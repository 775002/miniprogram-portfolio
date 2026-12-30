Page({
  data:{
    msg:"未测试"
  },
  async testCloud(){
    try{
      const db = wx.cloud.database();
      const res = await db.collection("shop").get();
      this.setData({msg:`读取成功，共${res.data.length}条门店`})
    }catch(err){
      this.setData({msg:"读取失败："+err.errMsg})
      console.error(err)
    }
  }
})
