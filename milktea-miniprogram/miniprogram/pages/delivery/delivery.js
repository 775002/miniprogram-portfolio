// pages/delivery/delivery.js
const app = getApp()
const mockData = require('../../utils/mockData.js')

Page({
  data: {
    currentAddress: {},
    categoryList: [],
    activeIndex: 0,
    currentCateName: '',
    currentGoodsList: [],
    cart: [],
    cartTotal: 0,
    cartAmount: '0.00',
    showCart: false,
    deliveryFee: 3,
    minOrder: 20,
    canCheckout: false,
    needMore: 20,
    
    // 规格弹窗
    showSpec: false,
    currentGoods: {},
    currentPrice: 0,
    buyNum: 1,
    selectedCup: 0,
    selectedIce: 2,
    selectedSugar: 4,
    cupList: [],
    iceList: [],
    sugarList: []
  },

  onLoad() {
    const addressList = mockData.addressList
    const defaultAddr = addressList.find(a => a.isDefault) || addressList[0]
    
    this.setData({
      currentAddress: defaultAddr,
      categoryList: mockData.categoryList,
      cupList: mockData.cupList,
      iceList: mockData.iceList,
      sugarList: mockData.sugarList
    })
    
    this.loadCategoryGoods(0)
    this.loadCart()
  },

  onShow() {
    this.loadCart()
  },

  // 加载分类商品
  loadCategoryGoods(index) {
    const category = this.data.categoryList[index]
    const goodsList = mockData.goodsList.filter(item => item.categoryId === category._id)
    this.setData({
      activeIndex: index,
      currentCateName: category.name,
      currentGoodsList: goodsList
    })
  },

  // 切换分类
  switchCategory(e) {
    const index = e.currentTarget.dataset.index
    this.loadCategoryGoods(index)
  },

  // 加载购物车
  loadCart() {
    const cart = wx.getStorageSync('deliveryCart') || []
    const calc = this.calcCart(cart)
    this.setData({
      cart,
      cartTotal: calc.total,
      cartAmount: calc.amount,
      canCheckout: calc.totalAmount >= this.data.minOrder,
      needMore: Math.max(0, (this.data.minOrder - calc.totalAmount).toFixed(2))
    })
  },

  // 计算购物车
  calcCart(cart) {
    let total = 0
    let amount = 0
    cart.forEach(item => {
      total += item.num
      amount += item.num * item.price
    })
    return {
      total,
      amount: amount.toFixed(2),
      totalAmount: amount
    }
  },

  // 保存购物车
  saveCart(cart) {
    wx.setStorageSync('deliveryCart', cart)
  },

  // 选择地址
  selectAddress() {
    const addrList = mockData.addressList
    const addrNames = addrList.map(a => `${a.name} ${a.phone} - ${a.address}`)
    
    wx.showActionSheet({
      itemList: addrNames,
      success: (res) => {
        this.setData({ currentAddress: addrList[res.tapIndex] })
      }
    })
  },

  // 打开规格
  openSpec(e) {
    const goods = e.currentTarget.dataset.goods
    this.setData({
      showSpec: true,
      currentGoods: goods,
      currentPrice: goods.price,
      buyNum: 1,
      selectedCup: 0,
      selectedIce: 2,
      selectedSugar: 4
    })
  },

  // 关闭规格
  closeSpec() {
    this.setData({ showSpec: false })
  },

  selectCup(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ selectedCup: index })
    this.calcCurrentPrice()
  },

  selectIce(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ selectedIce: index })
  },

  selectSugar(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ selectedSugar: index })
  },

  calcCurrentPrice() {
    const basePrice = this.data.currentGoods.price
    const cupPrice = this.data.cupList[this.data.selectedCup].price
    this.setData({ currentPrice: (basePrice + cupPrice).toFixed(2) })
  },

  minusNum() {
    if (this.data.buyNum > 1) {
      this.setData({ buyNum: this.data.buyNum - 1 })
    }
  },

  plusNum() {
    this.setData({ buyNum: this.data.buyNum + 1 })
  },

  // 确认加入购物车
  confirmAdd() {
    const goods = this.data.currentGoods
    const cupName = this.data.cupList[this.data.selectedCup].name
    const iceName = this.data.iceList[this.data.selectedIce]
    const sugarName = this.data.sugarList[this.data.selectedSugar]
    const spec = `杯型:${cupName},冰度:${iceName},甜度:${sugarName}`
    const specId = `${goods._id}_delivery_${cupName}_${iceName}_${sugarName}`
    
    const cartItem = {
      specId,
      ...goods,
      price: parseFloat(this.data.currentPrice),
      spec,
      num: this.data.buyNum
    }
    
    let cart = [...this.data.cart]
    const existIndex = cart.findIndex(item => item.specId === specId)
    
    if (existIndex > -1) {
      cart[existIndex].num += this.data.buyNum
    } else {
      cart.push(cartItem)
    }
    
    this.saveCart(cart)
    const calc = this.calcCart(cart)
    
    this.setData({
      cart,
      cartTotal: calc.total,
      cartAmount: calc.amount,
      showSpec: false,
      canCheckout: calc.totalAmount >= this.data.minOrder,
      needMore: Math.max(0, (this.data.minOrder - calc.totalAmount).toFixed(2))
    })
    
    wx.showToast({ title: '已加入购物车', icon: 'success' })
  },

  // 切换购物车展开
  toggleCart() {
    if (this.data.cartTotal === 0) return
    this.setData({ showCart: !this.data.showCart })
  },

  // 清空购物车
  clearCart() {
    wx.showModal({
      title: '提示',
      content: '确定清空购物车吗？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('deliveryCart')
          this.setData({
            cart: [],
            cartTotal: 0,
            cartAmount: '0.00',
            showCart: false,
            canCheckout: false,
            needMore: this.data.minOrder
          })
        }
      }
    })
  },

  minusItem(e) {
    const index = e.currentTarget.dataset.index
    let cart = [...this.data.cart]
    
    if (cart[index].num > 1) {
      cart[index].num -= 1
    } else {
      cart.splice(index, 1)
    }
    
    this.saveCart(cart)
    const calc = this.calcCart(cart)
    
    this.setData({
      cart,
      cartTotal: calc.total,
      cartAmount: calc.amount,
      canCheckout: calc.totalAmount >= this.data.minOrder,
      needMore: Math.max(0, (this.data.minOrder - calc.totalAmount).toFixed(2))
    })
    
    if (calc.total === 0) {
      this.setData({ showCart: false })
    }
  },

  plusItem(e) {
    const index = e.currentTarget.dataset.index
    let cart = [...this.data.cart]
    cart[index].num += 1
    
    this.saveCart(cart)
    const calc = this.calcCart(cart)
    
    this.setData({
      cart,
      cartTotal: calc.total,
      cartAmount: calc.amount,
      canCheckout: calc.totalAmount >= this.data.minOrder,
      needMore: Math.max(0, (this.data.minOrder - calc.totalAmount).toFixed(2))
    })
  },

  // 去结算
  goCheckout() {
    if (!this.data.canCheckout) {
      wx.showToast({ title: `还差¥${this.data.needMore}起送`, icon: 'none' })
      return
    }
    
    wx.showToast({ title: '外卖结算功能开发中', icon: 'none' })
  }
})
