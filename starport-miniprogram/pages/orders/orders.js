const api = require('../../common/api.js');
const util = require('../../common/util.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    tabs: [
      { key: 'all', name: '全部' },
      { key: 'pending', name: '待揽收' },
      { key: 'transit', name: '运输中' },
      { key: 'delivering', name: '派送中' },
      { key: 'signed', name: '已签收' }
    ],
    active: 'all',
    kw: '',
    list: [],
    total: 0,
    loading: true,
    loaded: false
  },

  onLoad() {
    var self = this;
    this.searchLater = util.debounce('ordersSearch', function () {
      self.load();
    }, 240);
  },

  onShow() {
    theme.apply(this, 2);
    this.load();
  },

  onPullDownRefresh() {
    var self = this;
    this.load().then(function () {
      wx.stopPullDownRefresh();
    }).catch(function () {
      wx.stopPullDownRefresh();
    });
  },

  load() {
    var self = this;
    this.setData({ loading: true });
    return api.getOrders({ status: this.data.active, kw: this.data.kw }).then(function (res) {
      self.setData({
        list: res.list,
        total: res.total,
        loading: false,
        loaded: true
      });
    }).catch(function () {
      self.setData({ loading: false, loaded: true });
    });
  },

  onTab(e) {
    var key = e.currentTarget.dataset.key;
    if (key === this.data.active) return;
    this.setData({ active: key });
    this.load();
  },

  onSearchInput(e) {
    this.setData({ kw: e.detail.value });
    this.searchLater();
  },

  onClear() {
    this.setData({ kw: '' });
    this.load();
  },

  openTrack(e) {
    wx.navigateTo({ url: '/pages/track/track?id=' + e.detail.id });
  },

  goShip() {
    wx.switchTab({ url: '/pages/ship/ship' });
  }
});
