const store = require('../../utils/store');
const util = require('../../utils/util');

Page({
  data: {
    filter: 'all',
    filters: [
      { k: 'all', n: '全部' },
      { k: 'paid', n: '已支付' },
      { k: 'canceled', n: '已退票' }
    ],
    all: [],
    current: [],
    empty: false
  },

  onShow() {
    this.load();
  },

  load() {
    const all = store.getOrders().map(function (o) {
      return Object.assign({}, o, {
        dateShort: util.mdOf(o.date) + ' ' + util.weekdayOf(o.date),
        statusText: o.status === 'paid' ? '已支付' : o.status === 'canceled' ? '已退票' : '待支付',
        statusClass: o.status === 'paid' ? 'ok' : o.status === 'canceled' ? 'mute' : 'warn'
      });
    });
    this.setData({ all: all });
    this.apply(all, this.data.filter);
  },

  apply(all, filter) {
    let list = all;
    if (filter === 'paid') list = all.filter(function (o) { return o.status === 'paid'; });
    if (filter === 'canceled') list = all.filter(function (o) { return o.status === 'canceled'; });
    this.setData({ current: list, empty: list.length === 0 });
  },

  switchFilter(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ filter: k });
    this.apply(this.data.all, k);
    util.vibrate('light');
  },

  open(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/ticket/ticket?id=' + id });
  },

  goSearch() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onShareAppMessage() {
    return { title: '我的火车票订单', path: '/pages/index/index' };
  }
});
