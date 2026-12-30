Component({
  data: {
    selected: 0,
    visible: true,
    list: [
      { pagePath: '/pages/index/index', text: '请柬', icon: '/images/tab/invite-off.png', active: '/images/tab/invite-on.png' },
      { pagePath: '/pages/photos/photos', text: '照片', icon: '/images/tab/photos-off.png', active: '/images/tab/photos-on.png' },
      { pagePath: '/pages/moments/moments', text: '时光', icon: '/images/tab/moments-off.png', active: '/images/tab/moments-on.png' },
      { pagePath: '/pages/map/map', text: '地点', icon: '/images/tab/map-off.png', active: '/images/tab/map-on.png' },
      { pagePath: '/pages/guest/guest', text: '祝福', icon: '/images/tab/guest-off.png', active: '/images/tab/guest-on.png' }
    ]
  },

  attached() {
    // 首屏若停留在封面（未开启请柬），先隐藏导航，避免闪出
    try {
      const app = getApp();
      const pages = getCurrentPages();
      const cur = pages[pages.length - 1];
      const isHome = cur && cur.route === 'pages/index/index';
      if (isHome && !app.globalData.invitationOpened) {
        this.setData({ visible: false });
      }
    } catch (e) {}
  },

  methods: {
    /** 由各页面 onShow 调用 */
    init(selected, visible) {
      this.setData({
        selected: typeof selected === 'number' ? selected : 0,
        visible: visible !== false
      });
    },

    onTap(e) {
      const index = e.currentTarget.dataset.index;
      if (index === this.data.selected) return;
      const item = this.data.list[index];
      if (!item) return;
      wx.vibrateShort && wx.vibrateShort({ type: 'light' });
      wx.switchTab({ url: item.pagePath });
    }
  }
});
