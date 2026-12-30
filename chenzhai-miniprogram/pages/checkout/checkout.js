const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

const CONFETTI_COLORS = ['#E5A23A', '#3C7658', '#BFD27A', '#D2553B', '#F3EFDF', '#8FA850'];

Page({
  data: {
    loading: true,
    empty: false,
    items: [],
    summary: {},
    address: {},
    addresses: [],
    slots: [],
    coupons: [],
    usableCount: 0,
    note: '',
    sheet: '',
    payStep: 0,
    payTotal: '',
    paidTotal: '',
    paidOrderId: '',
    paidPoints: 0,
    paidSlot: '',
    confetti: []
  },

  onLoad: function () {
    this.load();
  },

  onShow: function () {
    theme.apply(this, -1);
  },

  load: function () {
    var that = this;
    api.getCheckout().then(function (res) {
      if (res.empty) {
        that.setData({ loading: false, empty: true });
        return;
      }
      var usable = res.coupons.filter(function (c) { return c.usable && !c.used; }).length;
      that.setData({
        loading: false,
        empty: false,
        items: res.items,
        summary: res.summary,
        address: res.address,
        addresses: res.addresses,
        slots: res.slots,
        coupons: res.coupons,
        usableCount: usable
      });
    });
  },

  pickSlot: function (e) {
    var id = e.currentTarget.dataset.id;
    var elseWhere = this.data.slots.filter(function (s) { return s.id === id; })[0];
    if (!elseWhere) return;
    if (elseWhere.soldOut) {
      wx.showToast({ title: '这个时段约满了', icon: 'none' });
      return;
    }
    if (elseWhere.selected) return;
    api.selectSlot(id).then(() => this.load());
  },

  openAddr: function () {
    this.setData({ sheet: 'addr' });
  },

  openCoupon: function () {
    this.setData({ sheet: 'coupon' });
  },

  closeSheet: function () {
    this.setData({ sheet: '' });
  },

  pickAddr: function (e) {
    var id = e.currentTarget.dataset.id;
    api.selectAddress(id).then(() => {
      this.setData({ sheet: '' });
      this.load();
    });
  },

  pickCoupon: function (e) {
    var id = e.currentTarget.dataset.id;
    var c = this.data.coupons.filter(function (x) { return x.id === id; })[0];
    if (id !== 'none' && c && (!c.usable || c.used)) {
      wx.showToast({ title: '这张券还用不了', icon: 'none' });
      return;
    }
    api.selectCoupon(id).then((r) => {
      if (!r.ok) {
        wx.showToast({ title: r.msg || '用不了', icon: 'none' });
        return;
      }
      this.setData({ sheet: '' });
      this.load();
    });
  },

  onNote: function (e) {
    this.setData({ note: e.detail.value.slice(0, 40) });
  },

  openPay: function () {
    if (!this.data.summary.canCheckout) return;
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
    this.setData({ payStep: 1, payTotal: this.data.summary.totalText });
  },

  closePay: function () {
    if (this.data.payStep === 2) return;
    this.setData({ payStep: 0 });
  },

  confirmPay: function () {
    var that = this;
    if (this.data.payStep !== 1) return;
    this.setData({ payStep: 2 });
    var slot = this.data.slots.filter(function (s) { return s.selected; })[0] || {};
    var started = Date.now();
    api.placeOrder({
      slotId: slot.id,
      couponId: this.data.summary.couponId || 'noop',
      note: this.data.note
    }).then(function (res) {
      var wait = Math.max(0, 720 - (Date.now() - started));
      setTimeout(function () {
        if (!res.ok) {
          that.setData({ payStep: 0 });
          wx.showToast({ title: res.msg || '没付成，再试一次', icon: 'none' });
          return;
        }
        var pieces = [];
        for (var i = 0; i < 26; i++) {
          pieces.push({
            id: i,
            left: 4 + Math.floor(Math.random() * 92),
            delay: Math.floor(Math.random() * 420),
            dur: 1500 + Math.floor(Math.random() * 900),
            w: 10 + Math.floor(Math.random() * 8),
            h: 16 + Math.floor(Math.random() * 14),
            rot: Math.floor(Math.random() * 360),
            spin: 240 + Math.floor(Math.random() * 360),
            color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]
          });
        }
        that.setData({
          payStep: 3,
          paidTotal: res.totalText,
          paidOrderId: res.orderId,
          paidPoints: res.points,
          paidSlot: slot.day ? slot.day + ' ' + slot.time : '',
          confetti: pieces
        });
        if (wx.vibrateShort) wx.vibrateShort({ type: 'medium' });
      }, wait);
    });
  },

  goOrders: function () {
    wx.redirectTo({ url: '/pages/orders/orders' });
  },

  goHome: function () {
    wx.switchTab({ url: '/pages/index/index' });
  },

  goCart: function () {
    wx.switchTab({ url: '/pages/cart/cart' });
  },

  noop: function () {},

  onShareAppMessage: function () {
    return { title: '晨摘鲜果：天亮前摘，晚饭前到', path: '/pages/index/index' };
  }
});
