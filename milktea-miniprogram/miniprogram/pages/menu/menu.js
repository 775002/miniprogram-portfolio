// pages/menu/menu.js
const app = getApp()
const mockData = require('../../utils/mockData.js')

Page({
  data: {
    // 门店信息
    storeInfo: {},
    // 分类列表
    categoryList: [],
    // 当前选中分类索引
    activeIndex: 0,
    // 当前分类名称
    currentCateName: '',
    // 当前分类商品列表
    currentGoodsList: [],
    // 滚动定位
    scrollIntoView: '',
    
    // 购物车相关
    cart: [],
    cartTotal: 0,
    cartAmount: '0.00',
    showCartList: false,
    
    // 规格弹窗相关
    showSpecPopup: false,
    currentGoods: {},
    currentPrice: 0,
    buyNum: 1,
    selectedCup: 0,
    selectedIce: 2,
    selectedSugar: 4,
    selectedToppings: [],
    
    // 规格选项
    cupList: [],
    iceList: [],
    sugarList: [],
    toppingList: []
  },

  onLoad() {
    // 初始化数据
    this.setData({
      storeInfo: mockData.storeInfo,
      categoryList: mockData.categoryList,
      cupList: mockData.cupList,
      iceList: mockData.iceList,
      sugarList: mockData.sugarList,
      toppingList: mockData.toppingList
    })
    
    // 加载第一个分类的商品
    this.loadCategoryGoods(0)
    
    // 加载购物车
    this.loadCart()
  },

  onShow() {
    // 页面显示时刷新购物车
    this.loadCart()
  },

  // 加载购物车
  loadCart() {
    const cart = app.cart.getCart()
    const calc = app.cart.calcCart(cart)
    this.setData({
      cart,
      cartTotal: calc.total,
      cartAmount: calc.amount
    })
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

  // 选择门店
  selectStore() {
    wx.showToast({ title: '门店选择功能开发中', icon: 'none' })
  },

  // 搜索
  showSearch() {
    wx.showToast({ title: '搜索功能开发中', icon: 'none' })
  },

  // 打开规格弹窗
  openSpec(e) {
    const goods = e.currentTarget.dataset.goods
    this.setData({
      showSpecPopup: true,
      currentGoods: goods,
      currentPrice: goods.price,
      buyNum: 1,
      selectedCup: 0,
      selectedIce: 2,
      selectedSugar: 4,
      selectedToppings: []
    })
  },

  // 关闭规格弹窗
  closeSpec() {
    this.setData({ showSpecPopup: false })
  },

  // 选择杯型
  selectCup(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ selectedCup: index })
    this.calculatePrice()
  },

  // 选择冰度
  selectIce(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ selectedIce: index })
  },

  // 选择甜度
  selectSugar(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ selectedSugar: index })
  },

  // 切换小料
  toggleTopping(e) {
    const name = e.currentTarget.dataset.name
    const price = e.currentTarget.dataset.price
    let toppings = [...this.data.selectedToppings]
    const index = toppings.indexOf(name)
    
    if (index > -1) {
      toppings.splice(index, 1)
    } else {
      toppings.push(name)
    }
    
    this.setData({ selectedToppings: toppings })
    this.calculatePrice()
  },

  // 计算当前价格
  calculatePrice() {
    const basePrice = this.data.currentGoods.price
    const cupPrice = this.data.cupList[this.data.selectedCup].price
    let toppingPrice = 0
    this.data.selectedToppings.forEach(name => {
      const topping = this.data.toppingList.find(t => t.name === name)
      if (topping) toppingPrice += topping.price
    })
    const totalPrice = (basePrice + cupPrice + toppingPrice).toFixed(2)
    this.setData({ currentPrice: totalPrice })
  },

  // 减少数量
  minusNum() {
    if (this.data.buyNum > 1) {
      this.setData({ buyNum: this.data.buyNum - 1 })
    }
  },

  // 增加数量
  plusNum() {
    this.setData({ buyNum: this.data.buyNum + 1 })
  },

  // 确认加入购物车
  confirmAddCart() {
    const goods = this.data.currentGoods
    const cupName = this.data.cupList[this.data.selectedCup].name
    const iceName = this.data.iceList[this.data.selectedIce]
    const sugarName = this.data.sugarList[this.data.selectedSugar]
    const toppingsStr = this.data.selectedToppings.length > 0 
      ? `,小料:${this.data.selectedToppings.join('/')}` 
      : ''
    
    const spec = `杯型:${cupName},冰度:${iceName},甜度:${sugarName}${toppingsStr}`
    const specId = `${goods._id}_${cupName}_${iceName}_${sugarName}_${this.data.selectedToppings.join(',')}`
    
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
    
    // 保存购物车
    app.cart.saveCart(cart)
    
    // 更新页面数据
    const calc = app.cart.calcCart(cart)
    this.setData({
      cart,
      cartTotal: calc.total,
      cartAmount: calc.amount,
      showSpecPopup: false
    })
    
    wx.showToast({ title: '已加入购物车', icon: 'success' })
  },

  // 切换购物车列表显示
  toggleCartList() {
    if (this.data.cartTotal === 0) return
    this.setData({ showCartList: !this.data.showCartList })
  },

  // 清空购物车
  clearCart() {
    wx.showModal({
      title: '提示',
      content: '确定清空购物车吗？',
      success: (res) => {
        if (res.confirm) {
          app.cart.clearCart()
          this.setData({
            cart: [],
            cartTotal: 0,
            cartAmount: '0.00',
            showCartList: false
          })
        }
      }
    })
  },

  // 减少购物车商品
  minusCartItem(e) {
    const index = e.currentTarget.dataset.index
    let cart = [...this.data.cart]
    
    if (cart[index].num > 1) {
      cart[index].num -= 1
    } else {
      cart.splice(index, 1)
    }
    
    app.cart.saveCart(cart)
    const calc = app.cart.calcCart(cart)
    
    this.setData({
      cart,
      cartTotal: calc.total,
      cartAmount: calc.amount
    })
    
    // 如果购物车为空，关闭展开
    if (calc.total === 0) {
      this.setData({ showCartList: false })
    }
  },

  // 增加购物车商品
  plusCartItem(e) {
    const index = e.currentTarget.dataset.index
    let cart = [...this.data.cart]
    cart[index].num += 1
    
    app.cart.saveCart(cart)
    const calc = app.cart.calcCart(cart)
    
    this.setData({
      cart,
      cartTotal: calc.total,
      cartAmount: calc.amount
    })
  },

  // 去结算
  goCheckout() {
    if (this.data.cartTotal === 0) {
      wx.showToast({ title: '购物车是空的', icon: 'none' })
      return
    }
    
    wx.navigateTo({
      url: '/pages/order/order'
    })
  },

  // 阻止冒泡
  stopPropagation() {}
})
