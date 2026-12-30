const app = getApp();
const api = require('../../common/api.js');
const util = require('../../common/util.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    greet: '你好',
    dateLine: '',
    active: null,
    recent: [],
    stats: { orders: 0, km: 0, carbon: 0 },
    loading: true,
    quick: [
      { id: 'urgent', glyph: '急', name: '同城急送', desc: '1 小时直达', color: '#FFB454' },
      { id: 'book', glyph: '约', name: '预约取件', desc: '挑个方便的时间', color: '#23E6FF' },
      { id: 'insure', glyph: '保', name: '保价服务', desc: '贵重物品安心寄', color: '#7A5CFF' },
      { id: 'coupon', glyph: '券', name: '我的优惠券', desc: '下单前先看看', color: '#5CFFC8' }
    ]
  },

  onLoad() {
    var now = new Date();
    this.setData({
      greet: util.greeting(now.getHours()),
      dateLine: util.dateLine(now)
    });
    this.load();
  },

  onShow() {
    theme.apply(this, 0);
    if (!this.data.loading) this.load();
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
    return api.getHome().then(function (res) {
      self.setData({
        active: res.active,
        recent: res.recent,
        stats: res.stats,
        loading: false
      });
    }).catch(function () {
      self.setData({ loading: false });
    });
  },

  goScan() {
    wx.navigateTo({ url: '/pages/scan/scan' });
  },

  goShip() {
    app.globalData.preset = null;
    wx.switchTab({ url: '/pages/ship/ship' });
  },

  goOrders() {
    wx.switchTab({ url: '/pages/orders/orders' });
  },

  goTrack(e) {
    var id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/track/track?id=' + id });
  },

  onQuick(e) {
    var id = e.currentTarget.dataset.id;
    if (id === 'coupon') {
      wx.navigateTo({ url: '/pages/coupon/coupon' });
      return;
    }
    if (id === 'urgent') app.globalData.preset = { slotId: 's2' };
    else if (id === 'book') app.globalData.preset = { slotId: 's4' };
    else app.globalData.preset = null;
    wx.switchTab({ url: '/pages/ship/ship' });
  }
});
