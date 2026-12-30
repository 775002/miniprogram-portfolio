var api = require('../../common/api.js');
var theme = require('../../common/theme.js');
var util = require('../../common/util.js');
var store = require('../../common/store.js');

Page({
  data: {
    loading: true,
    query: '',
    cat: 'all',
    onlySeen: false,
    cats: [],
    species: [],
    list: [],
    total: 24,
    seenCount: 0,
    wishCount: 0,
    resultText: '',
    peek: null
  },

  onLoad: function () {
    this._deb = util.debounce(this.apply, 280);
    this.load(true);
  },

  onShow: function () {
    theme.apply(this, 1);
    if (this._inited) this.load(false);
    this._inited = true;
  },

  onUnload: function () {
    if (this._deb && this._deb.cancel) this._deb.cancel();
  },

  load: function (first) {
    var self = this;
    api.getAtlas().then(function (res) {
      self.setData({
        loading: false,
        cats: res.cats,
        species: res.species,
        total: res.total,
        seenCount: res.seenCount,
        wishCount: res.wishCount
      }, function () { self.apply(); });
    });
  },

  apply: function () {
    var q = (this.data.query || '').trim().toLowerCase();
    var cat = this.data.cat;
    var only = this.data.onlySeen;
    var out = [];
    this.data.species.forEach(function (s) {
      if (cat !== 'all' && s.cat !== cat) return;
      if (only && !s.seen) return;
      if (q) {
        var hay = [s.name, s.alias, s.latin, s.zone, s.habitat, s.use].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return;
      }
      var item = Object.assign({}, s);
      if (q && s.name.toLowerCase().indexOf(q) >= 0) {
        var i = s.name.toLowerCase().indexOf(q);
        item.parts = [
          { t: s.name.slice(0, i), hit: false },
          { t: s.name.slice(i, i + q.length), hit: true },
          { t: s.name.slice(i + q.length), hit: false }
        ];
      } else {
        item.parts = [{ t: s.name, hit: false }];
      }
      out.push(item);
    });
    var text = '共 ' + out.length + ' 种';
    if (q) text = '“' + this.data.query.trim() + '” 找到 ' + out.length + ' 种';
    else if (cat !== 'all' || only) text = '筛选出 ' + out.length + ' 种';
    this.setData({ list: out, resultText: text, peek: null });
  },

  onInput: function (e) {
    this.setData({ query: e.detail.value || '' });
    this._deb();
  },

  clearQuery: function () {
    this.setData({ query: '' }, this.apply.bind(this));
  },

  pickCat: function (e) {
    var id = e.currentTarget.dataset.id;
    if (id === this.data.cat) return;
    this.setData({ cat: id }, this.apply.bind(this));
  },

  toggleSeen: function () {
    this.setData({ onlySeen: !this.data.onlySeen }, this.apply.bind(this));
  },

  clearFilters: function () {
    this.setData({ cat: 'all', onlySeen: false, query: '' }, this.apply.bind(this));
  },

  onPeek: function (e) {
    var id = e.currentTarget.dataset.id;
    var item = this.data.species.filter(function (s) { return s.id === id; })[0];
    if (!item) return;
    this._peekAt = Date.now();
    var haptic = true;
    try { haptic = !!store.get().settings.haptic; } catch (err) { haptic = true; }
    if (haptic && wx.vibrateShort) wx.vibrateShort({ type: 'medium' });
    this.setData({ peek: item });
  },

  unpeek: function () {
    var self = this;
    if (this._peekTimer) clearTimeout(this._peekTimer);
    this._peekTimer = setTimeout(function () { self.setData({ peek: null }); }, 120);
  },

  onCardTap: function (e) {
    if (Date.now() - (this._peekAt || 0) < 420) return;
    var id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/species/species?id=' + id });
  },

  goPeekDetail: function () {
    var p = this.data.peek;
    if (!p) return;
    this.setData({ peek: null });
    wx.navigateTo({ url: '/pages/species/species?id=' + p.id });
  },

  onShareAppMessage: function () {
    return { title: '海错图鉴 · 24 种潮间带常见生物', path: '/pages/atlas/atlas' };
  }
});
