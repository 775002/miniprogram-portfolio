Component({
  data: {
    selected: 0,
    hidden: false,
    cartCount: 0,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: 'home' },
      { pagePath: '/pages/category/category', text: '分类', icon: 'cat' },
      { pagePath: '/pages/cart/cart', text: '菜篮', icon: 'cart' },
      { pagePath: '/pages/profile/profile', text: '我的', icon: 'me' }
    ]
  },
  methods: {
    sync: function (index, cartCount) {
      var patch = { selected: index, hidden: false };
      if (typeof cartCount === 'number') patch.cartCount = cartCount;
      this.setData(patch);
    },
    select: function (e) {
      var i = e.currentTarget.dataset.i;
      var item = this.data.list[i];
      if (!item) return;
      if (i === this.data.selected) return;
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      wx.switchTab({ url: item.pagePath });
    }
  }
});
