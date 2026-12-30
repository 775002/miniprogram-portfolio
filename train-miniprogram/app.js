const store = require('./utils/store');

App({
  globalData: {
    // 上一次查询条件，返回首页时回填
    lastSearch: null,
    // 下单暂存（book → ticket）
    pendingOrder: null
  },

  onLaunch() {
    store.init();

    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      this.globalData.statusBarHeight = info.statusBarHeight || 20;
      this.globalData.windowWidth = info.windowWidth;
      this.globalData.pixelRatio = info.pixelRatio || 2;
    } catch (e) {
      this.globalData.statusBarHeight = 20;
    }
  }
});
