// pages/orderDetail/orderDetail.js
const app = getApp()

Page({
  data: {
    orderInfo: {},
    pickupCode: ''
  },

  onLoad(options) {
    const orderId = options.id
    this.loadOrderDetail(orderId)
  },

  // 加载订单详情
  loadOrderDetail(id) {
    wx.showLoading({ title: '加载中' })
    
    const order = app.order.getOrderById(id)
    
    if (order) {
      order.createTimeStr = app.formatTime(order.createTime)
      
      // 生成取餐码（3位数字）
      const pickupCode = this.generatePickupCode(id)
      
      this.setData({
        orderInfo: order,
        pickupCode
      })
    }
    
    wx.hideLoading()
  },

  // 生成取餐码
  generatePickupCode(orderId) {
    // 简单的哈希生成3位数字取餐码
    let hash = 0
    for (let i = 0; i < orderId.length; i++) {
      hash = ((hash << 5) - hash) + orderId.charCodeAt(i)
      hash = hash & hash
    }
    return Math.abs(hash % 900) + 100
  },

  // 复制订单号
  copyOrderNo() {
    wx.setClipboardData({
      data: this.data.orderInfo._id,
      success: () => {
        wx.showToast({ title: '已复制', icon: 'success' })
      }
    })
  },

  // 确认取餐
  confirmPickup() {
    wx.showModal({
      title: '确认取餐',
      content: '请确认您已取到餐品',
      success: (res) => {
        if (res.confirm) {
          app.order.updateOrderStatus(this.data.orderInfo._id, 1)
          const orderInfo = { ...this.data.orderInfo, status: 1 }
          this.setData({ orderInfo })
          wx.showToast({ title: '取餐成功', icon: 'success' })
        }
      }
    })
  },

  // 联系客服
  contactService() {
    wx.showToast({ title: '客服功能开发中', icon: 'none' })
  },

  // 再来一单
  orderAgain() {
    // 将订单商品加入购物车
    const cartList = this.data.orderInfo.cartList.map(item => ({
      ...item,
      num: item.num
    }))
    app.cart.saveCart(cartList)
    
    wx.switchTab({
      url: '/pages/menu/menu'
    })
  },

  // 去评价
  goEvaluate() {
    wx.showToast({ title: '评价功能开发中', icon: 'none' })
  }
})
