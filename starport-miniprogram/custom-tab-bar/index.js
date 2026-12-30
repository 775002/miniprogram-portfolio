Component({
  data: {
    selected: 0,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: 'home' },
      { pagePath: '/pages/ship/ship', text: '寄件', icon: 'ship' },
      { pagePath: '/pages/orders/orders', text: '订单', icon: 'order' },
      { pagePath: '/pages/mine/mine', text: '我的', icon: 'me' }
    ]
  },
  methods: {
    sync(index) {
      this.setData({ selected: index });
    },
    select(e) {
      var index = e.currentTarget.dataset.index;
      if (index === this.data.selected) return;
      wx.switchTab({ url: this.data.list[index].pagePath });
    }
  }
});
