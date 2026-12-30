// pages/index/index.js
const app = getApp()
const mockData = require('../../utils/mockData.js')

Page({
  data: {
    storeInfo: {},
    hotGoods: [],
    newGoods: []
  },

  onLoad() {
    this.setData({
      storeInfo: mockData.storeInfo
    })

    // 获取爆款推荐（销量最高的前 6 个）
    const hotGoods = [...mockData.goodsList]
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 6)

    // 获取新品（取鲜果茶和咖啡类）
    const newGoods = mockData.goodsList
      .filter(item => item.categoryId === 'c2' || item.categoryId === 'c6')
      .slice(0, 4)

    this.setData({ hotGoods, newGoods })
  },

  onShow() {
    // 刷新门店信息
    this.setData({
      storeInfo: mockData.storeInfo
    })
  },

  // 选择门店
  selectStore() {
    wx.navigateTo({ url: '/pages/storeList/storeList' })
  },

  // 搜索
  goSearch() {
    wx.showToast({ title: '搜索功能开发中', icon: 'none' })
  },

  // 到店取
  goStorePickup() {
    wx.switchTab({ url: '/pages/menu/menu' })
  },

  // 外卖送
  goDelivery() {
    wx.navigateTo({ url: '/pages/delivery/delivery' })
  },

  // 优惠券（优惠购）
  goCoupon() {
    wx.navigateTo({ url: '/pages/coupon/coupon' })
  },

  // 送心意（多人拼单）
  goGift() {
    wx.navigateTo({ url: '/pages/groupBuy/groupBuy' })
  },

  // 周边好物
  goPeripheral() {
    wx.navigateTo({ url: '/pages/peripheral/peripheral' })
  },

  // 多人拼单
  goGroupBuy() {
    wx.navigateTo({ url: '/pages/groupBuy/groupBuy' })
  },

  // 会员中心
  goMember() {
    wx.switchTab({ url: '/pages/my/my' })
  },

  // 去菜单页
  goMenu() {
    wx.switchTab({ url: '/pages/menu/menu' })
  },

  // 商品详情
  goGoodsDetail(e) {
    const goods = e.currentTarget.dataset.goods
    // 跳转到菜单页并打开规格弹窗
    wx.switchTab({
      url: '/pages/menu/menu',
      success: () => {
        // 由于 switchTab 无法传参，这里用全局变量或者其他方式
        // 简单处理：直接跳转到菜单页
      }
    })
  },

  // 快速加购
  quickAdd(e) {
    const goods = e.currentTarget.dataset.goods
    const cart = app.cart.getCart()

    // 检查是否已存在
    const specId = `${goods._id}_default`
    const existIndex = cart.findIndex(item => item.specId === specId)

    if (existIndex > -1) {
      cart[existIndex].num += 1
    } else {
      cart.push({
        specId,
        ...goods,
        spec: '杯型：中杯，冰度：正常冰，甜度：正常糖',
        num: 1
      })
    }

    app.cart.saveCart(cart)
    wx.showToast({ title: '已加入购物车', icon: 'success' })
  }
})
