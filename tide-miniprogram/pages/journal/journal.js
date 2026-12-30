var api = require('../../common/api.js');
var theme = require('../../common/theme.js');

Page({
  data: {
    loading: true,
    journal: null,
    logs: [],
    filter: 'all'
  },

  onLoad: function () { this.load(true); },

  onShow: function () {
    theme.apply(this, 3);
    if (this._inited) this.load(false);
    this._inited = true;
  },

  load: function (first) {
    var self = this;
    api.getJournal().then(function (res) {
      self.setData({ loading: false, journal: res }, function () { self.apply(); });
    });
  },

  apply: function () {
    var f = this.data.filter;
    var all = (this.data.journal && this.data.journal.logs) || [];
    var list = f === 'all' ? all : all.filter(function (l) { return l.type === f; });
    this.setData({ logs: list });
  },

  pickFilter: function (e) {
    var id = e.currentTarget.dataset.id;
    if (id === this.data.filter) return;
    this.setData({ filter: id }, this.apply.bind(this));
  },

  goEdit: function () { wx.navigateTo({ url: '/pages/logEdit/logEdit' }); },

  goLog: function (e) {
    wx.navigateTo({ url: '/pages/logDetail/logDetail?id=' + e.currentTarget.dataset.id });
  },

  onShareAppMessage: function () {
    return { title: '潮间手账 · 把退潮的几个钟头记下来', path: '/pages/journal/journal' };
  }
});
