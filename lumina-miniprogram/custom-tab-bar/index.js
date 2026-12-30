Component({
  data: {
    selected: 0,
    hidden: false,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: 'home' },
      { pagePath: '/pages/studio/studio', text: '画板', icon: 'brush' },
      { pagePath: '/pages/gallery/gallery', text: '画廊', icon: 'gallery' },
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
