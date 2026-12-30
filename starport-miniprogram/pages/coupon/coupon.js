const api = require('../../common/api.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    tab: 'usable',
    pickMode: false,
    subtotal: 0,
    usable: [],
    used: [],
    viewList: [],
    loading: true,
    usableCount: 0
  },

  onLoad(query) {
    this.setData({
      pickMode: !!(query && query.pick === '1'),
      subtotal: Number((query && query.subtotal) || 0)
    });
    if (query && query.pick === '1') {
      wx.setNavigationBarTitle({ title: '选择优惠券' });
    }
  },

  onShow() {
    theme.apply(this);
    this.load();
  },

  load() {
    var self = this;
    api.getCoupons(this.data.subtotal).then(function (res) {
      var usable = [];
      var used = [];
      res.list.forEach(function (c) {
        if (c.used) used.push(c);
        else if (!c.expired) usable.push(c);
      });
      self.setData({
        usable: usable,
        used: used,
        usableCount: res.usable,
        loading: false
      });
      self.applyTab(self.data.tab, usable, used);
    }).catch(function () {
      self.setData({ loading: false });
    });
  },

  applyTab(tab, usable, used) {
    this.setData({
      tab: tab,
      viewList: tab === 'usable' ? (usable || this.data.usable) : (used || this.data.used)
    });
  },

  onTab(e) {
    this.applyTab(e.currentTarget.dataset.tab);
  },

  select(e) {
    if (!this.data.pickMode) return;
    var id = e.currentTarget.dataset.id;
    var target = null;
    var list = this.data.usable;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) target = list[i];
    }
    if (!target) return;
    if (!target.usable) {
      wx.showToast({ title: target.reason || '这张券本单不可用', icon: 'none' });
      return;
    }
    var ch = this.getOpenerEventChannel();
    if (ch && ch.emit) ch.emit('select', target);
    wx.navigateBack();
  },

  goShip() {
    wx.switchTab({ url: '/pages/ship/ship' });
  }
});
