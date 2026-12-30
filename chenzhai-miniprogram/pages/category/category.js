const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

Page({
  data: {
    loading: true,
    q: '',
    cat: 'all',
    sort: 'default',
    filter: 'all',
    autoFocus: false,
    cats: [],
    counts: {},
    list: [],
    total: 0,
    hotWords: [],
    recent: [],
    suggestions: [],
    showSuggest: false,
    cartCount: 0,
    empty: false
  },

  onLoad: function () {
    var that = this;
    this._deb = util.debounce(function (v) { that.fetchSuggest(v); }, 300);
    this.load();
  },

  onShow: function () {
    var patch = {};
    var cat = wx.getStorageSync('chenzhai:cat');
    if (cat) {
      patch.cat = cat;
      wx.removeStorageSync('chenzhai:cat');
    }
    if (wx.getStorageSync('chenzhai:focus')) {
      patch.autoFocus = true;
      wx.removeStorageSync('chenzhai:focus');
    }
    theme.apply(this, 1, this.data.cartCount);
    if (Object.keys(patch).length) this.setData(patch);
    this.load();
  },

  load: function () {
    var that = this;
    api.getCategory({
      q: this.data.q,
      cat: this.data.cat,
      sort: this.data.sort,
      filter: this.data.filter
    }).then(function (res) {
      that.setData({
        loading: false,
        cats: res.cats,
        counts: res.counts,
        list: res.list,
        total: res.total,
        hotWords: res.hotWords,
        recent: res.recent,
        cartCount: res.cartCount,
        empty: res.total === 0
      });
      theme.apply(that, 1, res.cartCount);
    });
  },

  onInput: function (e) {
    var v = e.detail.value;
    this.setData({ q: v, showSuggest: true });
    if (!v.trim()) {
      this.setData({ suggestions: [], showSuggest: false });
      return;
    }
    this._deb(v);
  },

  fetchSuggest: function (v) {
    var that = this;
    api.suggest(v).then(function (list) {
      if (that.data.q.trim() !== v.trim()) return;
      that.setData({ suggestions: list, showSuggest: true });
    });
  },

  onConfirm: function (e) {
    var v = (e.detail.value || this.data.q || '').trim();
    if (!v) return;
    this.commit(v);
  },

  pickSuggest: function (e) {
    var item = this.data.suggestions[e.currentTarget.dataset.i];
    if (!item) return;
    this.commit(item.name);
  },

  pickWord: function (e) {
    this.commit(e.currentTarget.dataset.w);
  },

  pickRecent: function (e) {
    this.commit(e.currentTarget.dataset.w);
  },

  commit: function (word) {
    var that = this;
    this.setData({ q: word, showSuggest: false, suggestions: [], autoFocus: false });
    api.addRecent(word).then(function (r) {
      if (r.ok) that.setData({ recent: r.recent });
    });
    this.load();
  },

  clearQ: function () {
    this.setData({ q: '', suggestions: [], showSuggest: false, autoFocus: false });
    this.load();
  },

  clearRecent: function () {
    var that = this;
    api.clearRecent().then(function () { that.setData({ recent: [] }); });
  },

  hideSuggest: function () {
    this.setData({ showSuggest: false });
  },

  pickCat: function (e) {
    var id = e.currentTarget.dataset.id;
    if (id === this.data.cat) return;
    this.setData({ cat: id, showSuggest: false });
    this.load();
  },

  pickSort: function (e) {
    var s = e.currentTarget.dataset.s;
    if (s === this.data.sort) return;
    this.setData({ sort: s });
    this.load();
  },

  pickFilter: function (e) {
    var f = e.currentTarget.dataset.f;
    this.setData({ filter: this.data.filter === f ? 'all' : f });
    this.load();
  },

  goDetail: function (e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  onAdd: function (e) {
    var that = this;
    api.addToCart(e.currentTarget.dataset.id).then(function (r) {
      if (!r.ok) return;
      that.setData({ cartCount: r.count });
      theme.apply(that, 1, r.count);
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      wx.showToast({ title: '已放进菜篮', icon: 'none' });
    });
  },

  goHome: function () {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onShareAppMessage: function () {
    return { title: '晨摘鲜果：今晨的菜都在这里', path: '/pages/category/category' };
  }
});
