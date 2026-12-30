// pages/storeList/storeList.js
const mockData = require('../../utils/mockData.js')
const app = getApp()

Page({
  data: {
    storeList: [],
    filteredStores: [],
    searchKey: '',
    currentStoreId: ''
  },

  onLoad() {
    const storeList = mockData.storeList
    const currentStore = wx.getStorageSync('currentStore') || mockData.storeInfo
    
    this.setData({
      storeList,
      filteredStores: storeList,
      currentStoreId: this.findStoreIdByName(currentStore.name)
    })
  },

  // 根据名称查找门店ID
  findStoreIdByName(name) {
    const store = this.data.storeList.find(s => s.name === name)
    return store ? store._id : 's1'
  },

  // 搜索输入
  onSearchInput(e) {
    const key = e.detail.value
    const filtered = this.data.storeList.filter(store => 
      store.name.includes(key) || store.address.includes(key)
    )
    this.setData({
      searchKey: key,
      filteredStores: filtered
    })
  },

  // 重新定位
  refreshLocation() {
    wx.showLoading({ title: '定位中...' })
    setTimeout(() => {
      wx.hideLoading()
      wx.showToast({ title: '定位成功', icon: 'success' })
    }, 1000)
  },

  // 选择门店
  selectStore(e) {
    const store = e.currentTarget.dataset.store
    
    if (store.status !== '营业中') {
      wx.showToast({ title: '该门店暂未营业', icon: 'none' })
      return
    }
    
    wx.setStorageSync('currentStore', store)
    app.globalData.storeInfo = store
    
    this.setData({ currentStoreId: store._id })
    
    wx.showToast({
      title: '已切换门店',
      icon: 'success',
      duration: 1000
    })
    
    setTimeout(() => {
      wx.navigateBack()
    }, 1000)
  },

  // 导航
  navigateTo(e) {
    const store = e.currentTarget.dataset.store
    wx.showModal({
      title: '导航到店',
      content: `是否打开地图导航到${store.name}？`,
      success: (res) => {
        if (res.confirm) {
          wx.showToast({ title: '正在打开地图...', icon: 'none' })
        }
      }
    })
  }
})
