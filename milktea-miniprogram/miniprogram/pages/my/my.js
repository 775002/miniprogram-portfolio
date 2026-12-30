// pages/my/my.js
const app = getApp()

Page({
  data: {
    userInfo: null,
    orderList: [],
    recentOrders: [],
    pendingCount: 0
  },

  onShow() {
    // 加载用户信息
    const userInfo = wx.getStorageSync('userInfo')
    if (userInfo) {
      this.setData({ userInfo })
    }
    
    // 加载订单列表
    this.loadOrders()
  },

  // 加载订单
  loadOrders() {
    const orders = app.order.getOrders()
    
    // 格式化时间
    const list = orders.map(item => {
      item.createTimeStr = app.formatTime(item.createTime)
      return item
    })
    
    // 待取餐数量
    const pendingCount = list.filter(item => item.status === 0).length
    
    // 最近3条订单
    const recentOrders = list.slice(0, 3)
    
    this.setData({
      orderList: list,
      recentOrders,
      pendingCount
    })
  },

  // 登录
  goLogin() {
    if (this.data.userInfo) {
      wx.showToast({ title: '已登录', icon: 'none' })
      return
    }
    
    wx.getUserProfile({
      desc: '用于完善会员资料',
      success: (res) => {
        const userInfo = res.userInfo
        wx.setStorageSync('userInfo', userInfo)
        this.setData({ userInfo })
        wx.showToast({ title: '登录成功', icon: 'success' })
      },
      fail: () => {
        // 模拟登录（用于预览）
        const mockUser = {
          nickName: '古茗用户',
          avatarUrl: '/images/icons/avatar.png'
        }
        wx.setStorageSync('userInfo', mockUser)
        this.setData({ userInfo: mockUser })
        wx.showToast({ title: '登录成功', icon: 'success' })
      }
    })
  },

  // 全部订单
  goAllOrders() {
    wx.showToast({ title: '订单列表开发中', icon: 'none' })
  },

  // 订单状态跳转
  goOrders(e) {
    const status = e.currentTarget.dataset.status
    wx.showToast({ 
      title: status !== undefined ? (status == 0 ? '待取餐订单' : '已完成订单') : '售后订单', 
      icon: 'none' 
    })
  },

  // 功能跳转
  goFunction(e) {
    const type = e.currentTarget.dataset.type
    const funcMap = {
      wallet: '我的钱包',
      coupon: '优惠券',
      points: '积分商城',
      address: '地址管理',
      giftcard: '礼品卡',
      invite: '邀请好友',
      business: '企业合作',
      service: '联系客服',
      help: '帮助中心',
      setting: '设置'
    }
    wx.showToast({ title: funcMap[type] + '功能开发中', icon: 'none' })
  },

  // 订单详情
  goOrderDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/orderDetail/orderDetail?id=${id}`
    })
  }
})
