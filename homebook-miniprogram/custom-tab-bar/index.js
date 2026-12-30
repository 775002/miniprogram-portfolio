Component({
  data: {
    selected: 0,
    hidden: false,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: 'home' },
      { pagePath: '/pages/ledger/ledger', text: '流水', icon: 'list' },
      { pagePath: '/pages/stats/stats', text: '统计', icon: 'chart' },
      { pagePath: '/pages/family/family', text: '我们家', icon: 'family' }
    ]
  },
  methods: {
    sync: function (index) {
      this.setData({ selected: index, hidden: false });
    },
    select: function (e) {
      const i = e.currentTarget.dataset.i;
      const item = this.data.list[i];
      if (!item) return;
      if (i === this.data.selected) return;
      wx.switchTab({ url: item.pagePath });
    }
  }
});
