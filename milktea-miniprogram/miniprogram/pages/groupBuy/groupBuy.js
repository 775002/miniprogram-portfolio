// pages/groupBuy/groupBuy.js
const mockData = require('../../utils/mockData.js')

Page({
  data: {
    groupList: [],
    showJoinPopup: false,
    currentGroup: {}
  },

  onLoad() {
    this.setData({
      groupList: mockData.groupOrderList
    })
  },

  // 发起拼单
  createGroup() {
    wx.showModal({
      title: '发起拼单',
      content: '是否前往菜单页选择商品发起拼单？',
      confirmText: '去选品',
      success: (res) => {
        if (res.confirm) {
          wx.switchTab({ url: '/pages/menu/menu' })
        }
      }
    })
  },

  // 加入拼单
  joinGroup(e) {
    const item = e.currentTarget.dataset.item
    this.setData({
      showJoinPopup: true,
      currentGroup: item
    })
  },

  closeJoinPopup() {
    this.setData({ showJoinPopup: false })
  },

  // 确认参与拼单
  confirmJoin() {
    wx.showLoading({ title: '参与中...' })
    
    setTimeout(() => {
      wx.hideLoading()
      this.setData({ showJoinPopup: false })
      
      wx.showModal({
        title: '拼单成功',
        content: '您已成功加入拼单，请在规定时间内完成支付',
        showCancel: false,
        success: () => {
          wx.showToast({
            title: '参与成功',
            icon: 'success'
          })
        }
      })
    }, 1000)
  }
})
