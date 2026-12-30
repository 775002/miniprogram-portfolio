const store = require('./utils/store.js');

App({
  globalData: {
    statusBarHeight: 20,
    navBarHeight: 44,
    menuRight: 0,
    windowWidth: 375
  },

  onLaunch() {
    this.measure();
    store.init();
  },

  /** 自定义导航栏需要自己算状态栏和胶囊高度，各页面统一从这里取 */
  measure() {
    let info = {};
    try {
      info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    } catch (e) {
      info = {};
    }
    const statusBarHeight = info.statusBarHeight || 20;
    let navBarHeight = 44;
    try {
      const menu = wx.getMenuButtonBoundingClientRect();
      if (menu && menu.height && menu.top) {
        navBarHeight = (menu.top - statusBarHeight) * 2 + menu.height;
      }
    } catch (e) {}

    this.globalData.statusBarHeight = statusBarHeight;
    this.globalData.navBarHeight = Math.round(navBarHeight);
    this.globalData.windowWidth = info.windowWidth || 375;
  }
});
