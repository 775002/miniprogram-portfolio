Component({
  options: {
    addGlobalClass: false
  },

  properties: {
    title: { type: String, value: '' },
    back: { type: Boolean, value: false }
  },

  data: {
    statusBarHeight: 20,
    navBarHeight: 44,
    total: 64
  },

  lifetimes: {
    attached() {
      const app = getApp();
      const g = (app && app.globalData) || {};
      const sb = g.statusBarHeight || 20;
      const nh = g.navBarHeight || 44;
      this.setData({
        statusBarHeight: sb,
        navBarHeight: nh,
        total: sb + nh
      });
    }
  },

  methods: {
    onBack() {
      wx.navigateBack({
        delta: 1,
        fail() {
          wx.switchTab({ url: '/pages/index/index' });
        }
      });
    }
  }
});
