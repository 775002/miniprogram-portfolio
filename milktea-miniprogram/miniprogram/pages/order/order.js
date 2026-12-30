// pages/order/order.js
const app = getApp()
const mockData = require('../../utils/mockData.js')

Page({
  data: {
    storeInfo: {},
    cartList: [],
    totalMoney: '0.00',
    packFee: 2,
    discount: 0,
    payMoney: '0.00',
    remark: '',
    pickupTime: '尽快取餐',
    selectedCoupon: false,
    
    // 支付相关
    showPayPopup: false,
    payMethod: 'wechat',
    tempOrder: null
  },

  onLoad() {
    this.setData({
      storeInfo: mockData.storeInfo
    })
    
    // 从全局读取购物车
    const cart = app.cart.getCart()
    this.setData({ cartList: cart })
    this.calcTotal()
  },

  // 计算金额
  calcTotal() {
    let total = 0
    this.data.cartList.forEach(item => {
      total += item.price * item.num
    })
    
    const discount = this.data.selectedCoupon ? 5 : 0
    const pay = total + this.data.packFee - discount
    
    this.setData({
      totalMoney: total.toFixed(2),
      discount: discount,
      payMoney: pay.toFixed(2)
    })
  },

  // 选择取餐时间
  selectTime() {
    const timeOptions = ['尽快取餐', '15分钟后', '30分钟后', '1小时后']
    wx.showActionSheet({
      itemList: timeOptions,
      success: (res) => {
        this.setData({ pickupTime: timeOptions[res.tapIndex] })
      }
    })
  },

  // 选择优惠券
  selectCoupon() {
    wx.showModal({
      title: '选择优惠券',
      content: '是否使用5元优惠券？',
      confirmText: '使用',
      success: (res) => {
        if (res.confirm) {
          this.setData({ selectedCoupon: true })
          this.calcTotal()
        }
      }
    })
  },

  // 备注输入
  inputRemark(e) {
    this.setData({ remark: e.detail.value })
  },

  // 提交订单
  submitOrder() {
    if (this.data.cartList.length === 0) {
      wx.showToast({ title: '购物车为空', icon: 'none' })
      return
    }
    
    // 打开支付弹窗
    this.setData({ showPayPopup: true })
  },

  // 关闭支付弹窗
  closePayPopup() {
    this.setData({ showPayPopup: false })
  },

  // 选择支付方式
  selectPayMethod(e) {
    const method = e.currentTarget.dataset.method
    this.setData({ payMethod: method })
  },

  // 确认支付
  confirmPay() {
    wx.showLoading({ title: '支付中...' })
    
    // 模拟支付过程
    setTimeout(() => {
      wx.hideLoading()
      
      // 创建订单
      const orderData = {
        cartList: this.data.cartList,
        totalMoney: this.data.totalMoney,
        packFee: this.data.packFee,
        payMoney: this.data.payMoney,
        remark: this.data.remark,
        storeName: this.data.storeInfo.name,
        pickupTime: this.data.pickupTime,
        payMethod: this.data.payMethod,
        discount: this.data.discount
      }
      
      const newOrder = app.order.createOrder(orderData)
      
      // 清空购物车
      app.cart.clearCart()
      
      this.setData({ showPayPopup: false })
      
      wx.showToast({ 
        title: '支付成功', 
        icon: 'success',
        duration: 1500
      })
      
      // 跳转到订单详情
      setTimeout(() => {
        wx.redirectTo({
          url: `/pages/orderDetail/orderDetail?id=${newOrder._id}`
        })
      }, 1500)
    }, 1500)
  }
})
