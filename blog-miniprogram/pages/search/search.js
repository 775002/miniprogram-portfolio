const api = require('../../common/api.js');
const util = require('../../common/util.js');
const theme = require('../../common/theme.js');
const store = require('../../common/store.js');

Page({
  data: {
    theme: 'light',
    kw: '',
    lastKw: '',
    searched: false,
    loading: false,
    list: [],
    total: 0,
    history: [],
    hot: ['包体积', '图书馆', 'Canvas', '复盘', '暗黑模式', '旧书店']
  },

  onLoad(q) {
    this.setData({ history: store.state().history || [] });
    if (q && q.kw) {
      var kw = decodeURIComponent(q.kw);
      this.setData({ kw: kw });
      this.doSearch(kw);
    }
  },

  onShow() {
    theme.apply(this);
  },

  onInput(e) {
    var v = e.detail.value;
    this.setData({ kw: v });
    if (!v) {
      this.setData({ searched: false, list: [], total: 0 });
      return;
    }
    this.debounced = this.debounced || util.debounce('search', function (val) {
      this.doSearch(val);
    }, 260);
    this.debounced(v);
  },

  onConfirm(e) {
    this.doSearch(e.detail.value);
  },

  doSearch(kw) {
    var self = this;
    var k = String(kw || '').trim();
    if (!k) return;
    this.setData({ loading: true, searched: true, lastKw: k });
    this.pushHistory(k);

    api.getPosts({ kw: k, pageSize: 30 }).then(function (res) {
      self.setData({ list: res.list, total: res.total, loading: false });
    }).catch(function () {
      self.setData({ loading: false });
    });
  },

  pushHistory(k) {
    var s = store.state();
    var h = (s.history || []).filter(function (x) { return x !== k; });
    h.unshift(k);
    if (h.length > 8) h = h.slice(0, 8);
    s.history = h;
    store.persist();
    this.setData({ history: h });
  },

  clearHistory() {
    var s = store.state();
    s.history = [];
    store.persist();
    this.setData({ history: [] });
  },

  onTag(e) {
    var k = e.currentTarget.dataset.k;
    this.setData({ kw: k });
    this.doSearch(k);
  },

  onClear() {
    this.setData({ kw: '', searched: false, list: [], total: 0 });
  },

  goBack() {
    wx.navigateBack({ fail: function () { wx.switchTab({ url: '/pages/index/index' }); } });
  }
});
