const app = getApp();
const api = require('../../common/api.js');
const util = require('../../common/util.js');
const theme = require('../../common/theme.js');

function makeSparks() {
  var arr = [];
  for (var i = 0; i < 18; i++) {
    arr.push({
      id: i,
      left: Math.round(Math.random() * 100),
      top: Math.round(Math.random() * 100),
      size: 6 + Math.round(Math.random() * 10),
      delay: (Math.random() * 1.2).toFixed(2),
      dur: (1.4 + Math.random() * 1.4).toFixed(2)
    });
  }
  return arr;
}

Page({
  data: {
    payload: null,
    quote: null,
    linesView: [],
    subtotalText: '0',
    discountText: '0',
    totalText: '0',
    coupon: null,
    note: '',
    paying: false,
    success: false,
    paidOrder: null,
    sparks: []
  },

  onLoad() {
    var p = app.globalData.quotePayload;
    if (!p) {
      wx.showToast({ title: '订单信息已失效，请重新填写', icon: 'none' });
      setTimeout(function () { wx.navigateBack(); }, 900);
      return;
    }
    p.from.phoneMask = util.maskPhone(p.from.phone);
    p.to.phoneMask = util.maskPhone(p.to.phone);
    this.setData({ payload: p });
    this.loadQuote();
  },

  onShow() {
    theme.apply(this);
  },

  loadQuote() {
    var p = this.data.payload;
    if (!p) return;
    var self = this;
    api.getQuote({
      fromCity: p.from.city,
      toCity: p.to.city,
      weight: p.item.weight,
      dims: p.item.dims,
      packaging: p.item.packaging,
      insuredValue: p.item.insured,
      slotId: p.slot.id,
      couponId: this.data.coupon ? this.data.coupon.id : ''
    }).then(function (q) {
      var lines = q.lines.map(function (l) {
        return { k: l.k, note: l.note, vText: util.price(l.v) };
      });
      if (q.discount > 0) {
        lines.push({ k: '优惠券抵扣', note: q.coupon ? q.coupon.title : '', vText: '-' + util.price(q.discount) });
      }
      self.setData({
        quote: q,
        linesView: lines,
        subtotalText: util.price(q.subtotal),
        discountText: util.price(q.discount),
        totalText: util.price(q.total)
      });
    }).catch(function () {});
  },

  pickCoupon() {
    var self = this;
    var subtotal = this.data.quote ? this.data.quote.subtotal : 0;
    wx.navigateTo({
      url: '/pages/coupon/coupon?pick=1&subtotal=' + subtotal,
      events: {
        select: function (coupon) {
          if (!coupon) return;
          self.setData({ coupon: coupon });
          self.loadQuote();
        }
      }
    });
  },

  onNote(e) {
    this.setData({ note: e.detail.value });
  },

  pay() {
    if (this.data.paying || this.data.success) return;
    var self = this;
    var p = this.data.payload;
    if (!p || !this.data.quote) {
      wx.showToast({ title: '费用还在计算中', icon: 'none' });
      return;
    }
    this.setData({ paying: true });
    try {
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
    } catch (e) {}

    api.createOrder({
      from: p.from,
      to: p.to,
      item: p.item,
      slot: p.slot,
      couponId: this.data.coupon ? this.data.coupon.id : '',
      note: this.data.note
    }).then(function (order) {
      setTimeout(function () {
        self.setData({
          paying: false,
          success: true,
          paidOrder: order,
          sparks: makeSparks()
        });
        try {
          if (wx.vibrateShort) wx.vibrateShort({ type: 'heavy' });
        } catch (e2) {}
        self.playSound();
      }, 620);
    }).catch(function (err) {
      self.setData({ paying: false });
      wx.showToast({ title: (err && err.message) || '支付没有完成，请再试一次', icon: 'none' });
    });
  },

  playSound() {
    try {
      if (!this._audio) this._audio = wx.createInnerAudioContext();
      this._audio.src = '/images/audio/success.mp3';
      this._audio.play();
    } catch (e) {}
  },

  onUnload() {
    if (this._audio) {
      try { this._audio.destroy(); } catch (e) {}
      this._audio = null;
    }
  },

  goTrack() {
    var o = this.data.paidOrder;
    if (!o) return;
    wx.redirectTo({ url: '/pages/track/track?id=' + o.id });
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' });
  }
});
