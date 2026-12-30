// pages/peripheral/peripheral.js
const mockData = require('../../utils/mockData.js')

Page({
  data: {
    tabs: ['全部', '杯子系列', '文创周边', '茶叶礼盒'],
    activeTab: 0,
    peripheralGoods: [],
    showBuyPopup: false,
    currentGoods: {},
    buyNum: 1,
    buyTotal: 0
  },

  onLoad() {
    this.setData({
      peripheralGoods: mockData.peripheralGoods
    })
  },

  // 切换Tab
  switchTab(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ activeTab: index })
    
    // 模拟筛选
    let goods = mockData.peripheralGoods
    if (index === 1) {
      goods = goods.filter(item => ['保温杯', '吸管杯'].some(k => item.name.includes(k)))
    } else if (index === 2) {
      goods = goods.filter(item => ['帆布包', '雨伞', '公仔'].some(k => item.name.includes(k)))
    } else if (index === 3) {
      goods = goods.filter(item => item.name.includes('茶叶'))
    }
    
    this.setData({ peripheralGoods: goods })
  },

  // 商品详情
  goDetail(e) {
    const item = e.currentTarget.dataset.item
    wx.showToast({ title: '查看' + item.name, icon: 'none' })
  },

  // 立即购买
  buyNow(e) {
    const item = e.currentTarget.dataset.item
    this.setData({
      showBuyPopup: true,
      currentGoods: item,
      buyNum: 1,
      buyTotal: item.price
    })
  },

  // 关闭购买弹窗
  closeBuyPopup() {
    this.setData({ showBuyPopup: false })
  },

  minusBuyNum() {
    if (this.data.buyNum > 1) {
      const num = this.data.buyNum - 1
      this.setData({
        buyNum: num,
        buyTotal: (this.data.currentGoods.price * num).toFixed(2)
      })
    }
  },

  plusBuyNum() {
    const num = this.data.buyNum + 1
    this.setData({
      buyNum: num,
      buyTotal: (this.data.currentGoods.price * num).toFixed(2)
    })
  },

  // 确认购买
  confirmBuy() {
    wx.showModal({
      title: '确认购买',
      content: `确定购买${this.data.buyNum}件${this.data.currentGoods.name}吗？`,
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '下单中...' })
          setTimeout(() => {
            wx.hideLoading()
            this.setData({ showBuyPopup: false })
            wx.showToast({
              title: '购买成功',
              icon: 'success'
            })
          }, 1000)
        }
      }
    })
  }
})
