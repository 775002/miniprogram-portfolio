// pages/coupon/coupon.js
const mockData = require('../../utils/mockData.js')

Page({
  data: {
    activeTab: 0,
    couponList: [],
    currentList: [],
    availableCount: 0,
    showGetPopup: false,
    canGetList: [
      { _id: 'get1', name: '新人立减券', discount: 10, minAmount: 30, expireDate: '2026-12-31', got: false },
      { _id: 'get2', name: '周末特惠券', discount: 8, minAmount: 25, expireDate: '2026-09-30', got: false },
      { _id: 'get3', name: '下午茶专享', discount: 5, minAmount: 20, expireDate: '2026-10-31', got: false },
      { _id: 'get4', name: '节日限定券', discount: 15, minAmount: 60, expireDate: '2026-10-15', got: true }
    ]
  },

  onLoad() {
    this.loadCoupons()
  },

  // 加载优惠券
  loadCoupons() {
    const couponList = mockData.couponList
    const availableCount = couponList.filter(c => c.status === 'available').length
    
    this.setData({
      couponList,
      availableCount
    })
    
    this.filterCoupons(0)
  },

  // 切换Tab
  switchTab(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ activeTab: index })
    this.filterCoupons(index)
  },

  // 筛选优惠券
  filterCoupons(tabIndex) {
    let list = []
    if (tabIndex === 0) {
      list = this.data.couponList.filter(c => c.status === 'available')
    } else if (tabIndex === 1) {
      // 模拟已使用
      list = [{ 
        ...this.data.couponList[0], 
        status: 'used', 
        _id: 'used1',
        name: '满20减5券'
      }]
    } else {
      list = this.data.couponList.filter(c => c.status === 'expired')
    }
    this.setData({ currentList: list })
  },

  // 使用优惠券
  useCoupon(e) {
    const item = e.currentTarget.dataset.item
    if (item.status !== 'available') return
    
    wx.showModal({
      title: '使用优惠券',
      content: `是否使用"${item.name}"，立即去点单？`,
      confirmText: '去使用',
      success: (res) => {
        if (res.confirm) {
          wx.switchTab({ url: '/pages/menu/menu' })
        }
      }
    })
  },

  // 领券中心
  getMoreCoupon() {
    this.setData({ showGetPopup: true })
  },

  closeGetPopup() {
    this.setData({ showGetPopup: false })
  },

  // 领取优惠券
  getCoupon(e) {
    const id = e.currentTarget.dataset.id
    const list = this.data.canGetList.map(item => {
      if (item._id === id && !item.got) {
        return { ...item, got: true }
      }
      return item
    })
    
    this.setData({ canGetList: list })
    
    wx.showToast({
      title: '领取成功',
      icon: 'success'
    })
    
    // 添加到可使用列表
    const newCoupon = list.find(c => c._id === id)
    if (newCoupon) {
      const updatedList = [...this.data.couponList, {
        ...newCoupon,
        status: 'available',
        type: '领取'
      }]
      this.setData({ 
        couponList: updatedList,
        availableCount: this.data.availableCount + 1
      })
      this.filterCoupons(this.data.activeTab)
    }
  }
})
