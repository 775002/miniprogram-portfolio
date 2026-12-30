const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const store = require('../../common/store.js');

Page({
  data: {
    theme: 'light',
    role: 'author',
    st: { read: 0, favs: 0, comments: 0, works: 0 },
    traffic: [],
    weekTotal: 0,
    pending: 0
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 3 });
    }
    theme.apply(this);
    this.setData({ role: store.getRole() });
    this.load();
  },

  load() {
    var self = this;
    Promise.all([api.getStats(), api.getMyComments(), api.getWorks()]).then(function (res) {
      var stats = res[0];
      var mine = res[1];
      var works = res[2];
      var max = 1;
      stats.traffic.forEach(function (t) { if (t.value > max) max = t.value; });
      var total = 0;
      var traffic = stats.traffic.map(function (t) {
        total += t.value;
        return { label: t.label, h: Math.max(8, Math.round((t.value / max) * 100)) };
      });
      self.setData({
        st: { read: stats.readKinds, favs: stats.favs, comments: mine.length, works: works.length },
        traffic: traffic,
        weekTotal: total,
        pending: stats.pending
      });
    }).catch(function () {});
  },

  onThemeTap() {
    theme.toggle(this);
  },

  onThemeSwitch(e) {
    // 以 switch 的值为准，避免与 toggle 反相
    store.setTheme(e.detail.value ? 'dark' : 'light');
    theme.apply(this);
  },

  onRoleSwitch(e) {
    var next = e.detail.value ? 'guest' : 'author';
    store.setRole(next);
    this.setData({ role: next });
    wx.showToast({
      title: next === 'author' ? '已切回作者' : '访客模式：只读可评论',
      icon: 'none'
    });
    this.load();
  },

  onReset() {
    var self = this;
    wx.showModal({
      title: '清除本地数据？',
      content: '文章、评论、收藏会恢复到初始状态，自己写的文章会被清掉。',
      confirmColor: '#BF5636',
      success: function (res) {
        if (!res.confirm) return;
        store.resetContent();
        self.load();
        wx.showToast({ title: '已经恢复初始数据', icon: 'none' });
      }
    });
  },

  goWrite() {
    if (this.data.role !== 'author') {
      wx.showToast({ title: '访客模式不能写，先在设置里切回作者', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/write/write' });
  },

  goManage() {
    if (this.data.role !== 'author') {
      wx.showToast({ title: '后台需要作者身份', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/manage/manage' });
  },

  goFavs() {
    wx.navigateTo({ url: '/pages/collection/collection?tab=fav' });
  },

  goComments() {
    wx.navigateTo({ url: '/pages/collection/collection?tab=comment' });
  },

  goAbout() {
    wx.navigateTo({ url: '/pages/about/about' });
  },

  goMemory() {
    wx.navigateTo({ url: '/pages/memory/memory' });
  }
});
