const CFG = require('../../config.js');
const store = require('../../utils/store.js');

Page({
  data: {
    cats: [],
    active: 'all',
    sort: 'new',
    list: [],
    desc: '所有收进来的好事，都在这里。'
  },

  onLoad() {
    this.setData({ cats: CFG.CATS });
    this.load();
  },

  onShow() {
    const app = getApp();
    const pending = app && app.globalData ? app.globalData.pendingCat : '';
    if (pending) {
      app.globalData.pendingCat = '';
      this.setData({ active: pending });
    }
    this.load();
  },

  setCat(e) {
    const k = e.currentTarget.dataset.k;
    if (k === this.data.active) return;
    this.setData({ active: k }, () => this.load());
  },

  setSort(e) {
    const s = e.currentTarget.dataset.s;
    if (s === this.data.sort) return;
    this.setData({ sort: s }, () => this.load());
  },

  load() {
    const list = store.byCat(this.data.active, this.data.sort);
    let desc = '所有收进来的好事，都在这里。';
    for (let i = 0; i < CFG.CATS.length; i++) {
      if (CFG.CATS[i].key === this.data.active) desc = CFG.CATS[i].desc;
    }
    this.setData({ list: list, desc: desc });
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  onShareAppMessage() {
    return {
      title: '佳事百科 · 六个抽屉里的好事',
      path: '/pages/index/index',
      imageUrl: '/images/share.jpg'
    };
  }
});
