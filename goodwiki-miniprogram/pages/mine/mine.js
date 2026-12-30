const CFG = require('../../config.js');
const store = require('../../utils/store.js');
const U = require('../../utils/util.js');

Page({
  data: {
    profile: {},
    letter: '子',
    days: 1,
    total: 0,
    stats: { collect: 0, written: 0, warm: 0 },
    mine: []
  },

  onShow() {
    this.load();
  },

  load() {
    const p = store.profile();
    const start = U.parseDate(p.since).getTime();
    const now = new Date();
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let days = Math.floor((today0 - start) / 86400000) + 1;
    if (!(days > 0)) days = 1;

    this.setData({
      profile: p,
      letter: U.initial(p.nickname),
      days: days,
      total: store.all().length,
      stats: store.stats(),
      mine: store.myStories()
    });
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  goJar() {
    wx.switchTab({ url: '/pages/jar/jar' });
  },

  goExplore() {
    wx.switchTab({ url: '/pages/explore/explore' });
  },

  goWrite() {
    wx.navigateTo({ url: '/pages/write/write' });
  },

  about() {
    wx.showModal({
      title: '关于佳事百科',
      content: CFG.ABOUT.join('\n\n'),
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#C0703F'
    });
  },

  clearAll() {
    const self = this;
    wx.showModal({
      title: '清除本机数据',
      content: '收藏、回声、投稿都会被清掉，写过的字不会再回来。',
      confirmText: '清除',
      confirmColor: '#C0703F',
      success(res) {
        if (!res.confirm) return;
        store.clearAll();
        store.init();
        self.load();
        U.toast('已经清空了');
      }
    });
  },

  onShareAppMessage() {
    return {
      title: '佳事百科 · 把生活里的好事一页页收好',
      path: '/pages/index/index',
      imageUrl: '/images/share.jpg'
    };
  }
});
