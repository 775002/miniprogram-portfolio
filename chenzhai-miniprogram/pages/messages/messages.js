var api = require('../../common/api.js');

var KIND_ORDER = ['logistics', 'group', 'promo', 'system', 'order'];
var KIND_SEAL = { logistics: '配', group: '团', promo: '新', system: '醒', order: '单' };
var NAV = {
  logistics: { url: '/pages/orders/orders?status=delivering' },
  group: { url: '/pages/group/group' },
  promo: { url: '/pages/detail/detail?id=strawberry' },
  order: { url: '/pages/orders/orders?status=all' }
};

function clone(o) {
  var n = {};
  for (var k in o) n[k] = o[k];
  return n;
}

function markRead(list, id) {
  return list.map(function (m) {
    if (id && m.id !== id) return m;
    if (!m.unread) return m;
    var o = clone(m);
    o.unread = false;
    return o;
  });
}

Page({
  data: {
    loading: true,
    all: [],
    list: [],
    kinds: [],
    kind: 'all',
    unread: 0,
    total: 0,
    sweepId: ''
  },

  onLoad: function () {
    this.load();
  },

  onShow: function () {
    if (!this.data.loading) this.load();
  },

  onHide: function () {
    if (this._nav) {
      clearTimeout(this._nav);
      this._nav = null;
      this.setData({ sweepId: '' });
    }
  },

  onUnload: function () {
    if (this._nav) {
      clearTimeout(this._nav);
      this._nav = null;
    }
  },

  load: function () {
    var that = this;
    api.getMessages().then(function (res) {
      var all = res.list.map(function (m) {
        var o = clone(m);
        o.seal = KIND_SEAL[m.kind] || '信';
        return o;
      });
      var kinds = [{ key: 'all', label: '全部', count: all.length }];
      KIND_ORDER.forEach(function (k) {
        var items = all.filter(function (m) { return m.kind === k; });
        if (items.length) kinds.push({ key: k, label: items[0].kindLabel, count: items.length });
      });
      that.setData({
        loading: false,
        all: all,
        kinds: kinds,
        unread: res.unread,
        total: res.total
      }, function () {
        var k = that.data.kind;
        if (k !== 'all' && !kinds.some(function (x) { return x.key === k; })) {
          that.setData({ kind: 'all' });
        }
        that.applyFilter();
      });
    });
  },

  applyFilter: function () {
    var k = this.data.kind;
    var list = k === 'all' ? this.data.all : this.data.all.filter(function (m) { return m.kind === k; });
    this.setData({ list: list });
  },

  pickKind: function (e) {
    var that = this;
    this.setData({ kind: e.currentTarget.dataset.k }, function () { that.applyFilter(); });
  },

  pickAll: function () {
    var that = this;
    this.setData({ kind: 'all' }, function () { that.applyFilter(); });
  },

  readAll: function () {
    var that = this;
    if (!this.data.unread) {
      wx.showToast({ title: '没有未读消息', icon: 'none' });
      return;
    }
    api.readAll().then(function () {
      that.setData({ all: markRead(that.data.all), unread: 0 }, function () { that.applyFilter(); });
      wx.showToast({ title: '都看过了', icon: 'none' });
    });
  },

  openMsg: function (e) {
    var id = e.currentTarget.dataset.id;
    var item = null;
    this.data.all.forEach(function (m) { if (m.id === id) item = m; });
    if (!item) return;

    var that = this;
    function sweep(patch) {
      patch.sweepId = id;
      that.setData(patch, function () { that.applyFilter(); });
    }
    if (item.unread) {
      api.readMessage(id).then(function (res) {
        sweep({ all: markRead(that.data.all, id), unread: res.unread });
      });
    } else {
      sweep({});
    }

    var target = NAV[item.kind];
    if (this._nav) clearTimeout(this._nav);
    this._nav = setTimeout(function () {
      that._nav = null;
      that.setData({ sweepId: '' });
      if (!target) return;
      wx.navigateTo({
        url: target.url,
        fail: function () { wx.switchTab({ url: '/pages/index/index' }); }
      });
    }, 460);
  },

  goHome: function () {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onShareAppMessage: function () {
    return { title: '晨摘鲜果：天亮前摘，晚饭前到', path: '/pages/index/index' };
  }
});
