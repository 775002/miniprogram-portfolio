const WEDDING = require('./config');

App({
  globalData: {
    statusBarHeight: 20,
    navBarHeight: 44,
    menuWidth: 87,
    tabbarHeight: 0,
    wedding: WEDDING,
    // 首页封面是否已开启，用于控制 tabBar 显隐
    invitationOpened: false
  },

  onLaunch() {
    // iOS 静音键打开时也让背景音乐正常播放（请柬场景通常需要）
    try {
      if (wx.setInnerAudioOption) {
        wx.setInnerAudioOption({ obeyMuteSwitch: false });
      }
    } catch (e) {}

    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      this.globalData.statusBarHeight = info.statusBarHeight || 20;
      this.globalData.windowWidth = info.windowWidth;
      this.globalData.windowHeight = info.windowHeight;
      this.globalData.safeBottom = (info.screenHeight || 0) - (info.safeArea ? info.safeArea.bottom : info.screenHeight || 0);
    } catch (e) {
      this.globalData.statusBarHeight = 20;
    }

    try {
      const rect = wx.getMenuButtonBoundingClientRect();
      if (rect && rect.height) {
        this.globalData.navBarHeight = (rect.top - this.globalData.statusBarHeight) * 2 + rect.height;
        this.globalData.menuWidth = rect.width;
      }
    } catch (e) {
      this.globalData.navBarHeight = 44;
    }

    // 预置留言墙示例数据（仅首次）
    const key = 'wedding_wishes_v1';
    if (!wx.getStorageSync(key)) {
      wx.setStorageSync(key, WEDDING.defaultWishes);
    }
  },

  onShow() {
    // 从后台回来时恢复音乐（若用户此前是开启状态）
    const audio = require('./utils/audio');
    if (audio.wasPlaying()) audio.play();
  },

  onHide() {
    require('./utils/audio').pause({ silent: true });
  }
});
