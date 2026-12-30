const store = require('../common/store.js');

Component({
  data: {
    selected: 0,
    mode: 'paper',
    dark: false,
    list: [
      { page: '/pages/index/index', text: '页间', icon: 'home' },
      { page: '/pages/category/category', text: '分类', icon: 'cat' },
      { page: '/pages/projects/projects', text: '作品', icon: 'work' },
      { page: '/pages/mine/mine', text: '我的', icon: 'me' }
    ]
  },
  methods: {
    /** 由页面 onShow 调用：跟随纸感 / 深色 / 科技 三种外观 */
    sync: function (mode) {
      this.setData({
        mode: mode || 'paper',
        dark: store.getTheme() === 'dark'
      });
    },
    select: function (e) {
      var i = e.currentTarget.dataset.i;
      var item = this.data.list[i];
      if (!item) return;
      if (i === this.data.selected) return;
      wx.switchTab({ url: item.page });
    }
  }
});
