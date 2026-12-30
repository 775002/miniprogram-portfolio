const api = require('../../common/api.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    theme: 'light',
    loading: true,
    work: null,
    shift: 0
  },

  onLoad(q) {
    this.id = q.id || 'w1';
    this.load();
  },

  onShow() {
    theme.apply(this, 'tech');
  },

  load() {
    var self = this;
    api.getWork(this.id).then(function (w) {
      self.setData({ work: w, loading: false });
      wx.setNavigationBarTitle({ title: w.name + ' · 作品' });
    }).catch(function () {
      self.setData({ loading: false });
      wx.showToast({ title: '作品不存在', icon: 'none' });
    });
  },

  onPageScroll(e) {
    var v = Math.min(120, Math.max(0, Math.round(e.scrollTop * 0.32)));
    if (v !== this.data.shift) this.setData({ shift: v });
  },

  goNext(e) {
    var id = e.currentTarget.dataset.id;
    if (!id) return;
    this.setData({ loading: true, shift: 0 });
    this.id = id;
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    this.load();
  },

  onShareAppMessage() {
    return {
      title: (this.data.work ? this.data.work.name : '作品') + ' · 页间',
      path: '/pages/work/work?id=' + this.id
    };
  }
});
