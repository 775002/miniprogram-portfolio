// cloudfunctions/createOrder/index.js
const cloud = require('wx-server-sdk')
cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})
const db = cloud.database()

// 云函数入口函数
exports.main = async (event, context) => {
  const { cartList, remark, packFee } = event
  const openid = cloud.getWXContext().OPENID

  try {
    // 校验：去数据库读取真实商品价格，防止前端改价
    let realTotal = 0
    for(let item of cartList){
      const goodsRes = await db.collection("goods").doc(item._id).get()
      const realGoods = goodsRes.data
      realTotal += realGoods.price * item.num
    }
    const payMoney = realTotal + packFee

    // 创建订单
    const orderRes = await db.collection("order").add({
      data:{
        openid, // 记录下单用户openid
        cartList,
        totalMoney: realTotal.toFixed(2),
        packFee,
        payMoney: payMoney.toFixed(2),
        remark,
        createTime: new Date(),
        status:0
      }
    })
    return {
      success:true,
      orderId: orderRes._id
    }
  } catch(err){
    console.error(err)
    return {
      success:false,
      msg:"下单失败"
    }
  }
}
