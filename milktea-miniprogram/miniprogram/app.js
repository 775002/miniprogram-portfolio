// app.js
const mockData = require('./utils/mockData.js')

App({
  onLaunch() {
    // 初始化云开发（如果有云环境的话）
    if (wx.cloud) {
      try {
        wx.cloud.init({
          env: "cloud1-d3gcbi7q86604b5ea",
          traceUser: true
        })
      } catch(e) {
        console.log('云开发初始化失败，使用本地模式')
      }
    }
    
    // 初始化本地订单存储
    const orders = wx.getStorageSync('orders') || []
    if (!orders.length) {
      // 添加一些模拟历史订单
      const mockOrders = [
        {
          _id: 'order1',
          cartList: [
            { _id: 'g1', name: '古茗奶茶', price: 12, num: 2, spec: '冰度:正常冰,甜度:正常糖,杯型:大杯' }
          ],
          totalMoney: '24.00',
          packFee: 2,
          payMoney: '26.00',
          remark: '',
          createTime: new Date(Date.now() - 86400000).toISOString(),
          status: 1, // 0待取餐 1已完成
          storeName: '古茗(上海环球广场店)'
        },
        {
          _id: 'order2',
          cartList: [
            { _id: 'g2', name: '杨枝甘露', price: 18, num: 1, spec: '冰度:少冰,甜度:五分糖,杯型:大杯' },
            { _id: 'g3', name: '葡萄冻冻', price: 16, num: 1, spec: '冰度:正常冰,甜度:七分糖,杯型:中杯' }
          ],
          totalMoney: '34.00',
          packFee: 2,
          payMoney: '36.00',
          remark: '少冰，谢谢',
          createTime: new Date(Date.now() - 172800000).toISOString(),
          status: 1,
          storeName: '古茗(上海环球广场店)'
        }
      ]
      wx.setStorageSync('orders', mockOrders)
    }
  },
  
  // 全局数据
  globalData: {
    userInfo: null,
    mockData: mockData,
    storeInfo: mockData.storeInfo
  },
  
  // 购物车操作
  cart: {
    // 获取购物车
    getCart() {
      return wx.getStorageSync('cart') || []
    },
    // 保存购物车
    saveCart(cart) {
      wx.setStorageSync('cart', cart)
    },
    // 清空购物车
    clearCart() {
      wx.removeStorageSync('cart')
    },
    // 计算购物车总价和数量
    calcCart(cart) {
      let total = 0
      let amount = 0
      cart.forEach(item => {
        total += item.num
        amount += item.num * item.price
      })
      return {
        total,
        amount: amount.toFixed(2)
      }
    }
  },
  
  // 订单操作
  order: {
    // 获取订单列表
    getOrders() {
      return wx.getStorageSync('orders') || []
    },
    // 创建订单
    createOrder(orderData) {
      const orders = this.getOrders()
      const newOrder = {
        _id: 'order_' + Date.now(),
        ...orderData,
        createTime: new Date().toISOString(),
        status: 0 // 0待取餐 1已完成
      }
      orders.unshift(newOrder)
      wx.setStorageSync('orders', orders)
      return newOrder
    },
    // 获取订单详情
    getOrderById(id) {
      const orders = this.getOrders()
      return orders.find(item => item._id === id)
    },
    // 更新订单状态
    updateOrderStatus(id, status) {
      const orders = this.getOrders()
      const index = orders.findIndex(item => item._id === id)
      if (index > -1) {
        orders[index].status = status
        wx.setStorageSync('orders', orders)
        return true
      }
      return false
    }
  },
  
  // 时间格式化
  formatTime(dateStr) {
    const date = new Date(dateStr)
    const year = date.getFullYear()
    const month = (date.getMonth() + 1).toString().padStart(2, '0')
    const day = date.getDate().toString().padStart(2, '0')
    const hour = date.getHours().toString().padStart(2, '0')
    const minute = date.getMinutes().toString().padStart(2, '0')
    return `${year}-${month}-${day} ${hour}:${minute}`
  }
})
