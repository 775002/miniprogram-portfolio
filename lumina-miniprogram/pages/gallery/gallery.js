var api = require('../../common/api.js');
var theme = require('../../common/theme.js');

Page({
  data: {
    tabs: [],
    active: '全部',
    list: [],
    total: 0,
    loading: true
  },

  onLoad() {
    this.load('全部');
  },

  onShow() {
    theme.apply(this, 2);
    var app = getApp();
    var want = app.globalData.galleryTab;
    if (want) {
      app.globalData.galleryTab = null;
      if (want !== this.data.active) {
        this.setData({ active: want, loading: true, list: [] });
        this.load(want);
        return;
      }
    }
    this.load(this.data.active);
  },

  onPullDownRefresh() {
    this.load(this.data.active, true);
  },

  onTab(e) {
    var key = e.currentTarget.dataset.key;
    if (key === this.data.active) return;
    this.setData({ active: key, loading: true, list: [] });
    this.load(key);
  },

  load(cat, fromPull) {
    var self = this;
    api.getGallery(cat || '全部').then(function (res) {
      self.setData({
        loading: false,
        tabs: res.tabs,
        list: res.list,
        total: res.total,
        active: res.tag
      });
      if (fromPull) wx.stopPullDownRefresh();
    }).catch(function () {
      self.setData({ loading: false });
      if (fromPull) wx.stopPullDownRefresh();
    });
  },

  open(e) {
    wx.navigateTo({ url: '/pages/art/art?id=' + e.currentTarget.dataset.id });
  },

  goStudio() {
    wx.switchTab({ url: '/pages/studio/studio' });
  },

  onShareAppMessage() {
    return { title: '灵画 LUMINA · 看看这些治愈的画', path: '/pages/gallery/gallery' };
  }
});
