const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

Page({
  data: {
    loading: true,
    items: [],
    summary: {},
    count: 0,
    empty: false,
    editing: false,
    rec: [],
    displayTotal: '0.00',
    cartCount: 0
  },

  onShow: function () {
    theme.apply(this, 2, this.data.cartCount);
    this.load();
  },

  onHide: function () {
    if (this._rollTimer) { clearInterval(this._rollTimer); this._rollTimer = null; }
  },

  load: function () {
    var that = this;
    api.getCart().then(function (res) {
      that.setData({
        loading: false,
        items: res.items,
        summary: res.summary,
        count: res.count,
        empty: res.empty,
        rec: res.recommend,
        cartCount: res.count
      });
      theme.apply(that, 2, res.count);
      that.rollTo(res.summary.total);
    });
  },

  rollTo: function (target) {
    var that = this;
    var from = this._curTotal || 0;
    this._curTotal = target;
    if (this._rollTimer) clearInterval(this._rollTimer);
    if (Math.abs(target - from) < 0.005) {
      this.setData({ displayTotal: util.amount(target) });
      return;
    }
    var start = Date.now();
    this._rollTimer = setInterval(function () {
      var k = Math.min(1, (Date.now() - start) / 360);
      var e = 1 - Math.pow(1 - k, 3);
      var v = from + (target - from) * e;
      if (k >= 1) {
        clearInterval(that._rollTimer);
        that._rollTimer = null;
        that.setData({ displayTotal: util.amount(target) });
      } else {
        that.setData({ displayTotal: util.amount(v) });
      }
    }, 24);
  },

  toggleEdit: function () {
    this.setData({ editing: !this.data.editing });
  },

  onToggle: function (e) {
    var id = e.currentTarget.dataset.id;
    var item = this.data.items.filter(function (i) { return i.id === id; })[0];
    if (!item) return;
    api.toggleItem(id, !item.checked).then(() => this.load());
  },

  onToggleAll: function () {
    var allChecked = this.data.items.length > 0 && this.data.items.every(function (i) { return i.checked; });
    api.toggleAll(!allChecked).then(() => this.load());
  },

  onQty: function (e) {
    var id = e.currentTarget.dataset.id;
    var d = Number(e.currentTarget.dataset.d);
    var item = this.data.items.filter(function (i) { return i.id === id; })[0];
    if (!item) return;
    var next = item.qty + d;
    if (next < 1) {
      wx.showToast({ title: '最少一份，想删点“管理”', icon: 'none' });
      return;
    }
    if (next > 20) {
      wx.showToast({ title: '一次最多 20 份', icon: 'none' });
      return;
    }
    api.setQty(id, next).then(() => this.load());
  },

  onDelete: function (e) {
    var that = this;
    var id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '从菜篮里拿走？',
      content: '拿走后库存不会保留，明早可能就没了。',
      confirmText: '拿走',
      confirmColor: '#B8442C',
      success: function (r) {
        if (!r.confirm) return;
        api.removeItems([id]).then(function () {
          wx.showToast({ title: '已拿走', icon: 'none' });
          that.load();
        });
      }
    });
  },

  goDetail: function (e) {
    if (this.data.editing) return;
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  onAddRec: function (e) {
    var that = this;
    api.addToCart(e.currentTarget.dataset.id).then(function (r) {
      if (!r.ok) return;
      wx.showToast({ title: '已放进菜篮', icon: 'none' });
      that.load();
    });
  },

  goCheckout: function () {
    if (!this.data.summary.canCheckout) {
      wx.showToast({ title: '先勾选要买的菜', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/checkout/checkout' });
  },

  goIndex: function () {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onShareAppMessage: function () {
    return { title: '晨摘鲜果：今晨的菜刚卸车', path: '/pages/index/index' };
  }
});
