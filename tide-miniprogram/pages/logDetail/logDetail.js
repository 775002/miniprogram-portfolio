var api = require('../../common/api.js');
var theme = require('../../common/theme.js');
var chart = require('../../common/chart.js');

Page({
  data: {
    loading: true,
    missing: false,
    log: null,
    day: null,
    related: []
  },

  onLoad: function (opt) {
    this._id = (opt && opt.id) || '';
    theme.apply(this, -1);
    this.load();
  },

  onReady: function () { this._ready = true; this.draw(); },

  load: function () {
    var self = this;
    api.getLog(this._id).then(function (res) {
      if (!res) {
        self.setData({ loading: false, missing: true });
        return;
      }
      self.setData({ loading: false, missing: false, log: res.log, day: res.day, related: res.related }, function () {
        self.draw();
      });
    });
  },

  draw: function () {
    var self = this;
    if (!this._ready || !this.data.day || !this.data.day.hasCurve) return;
    this.createSelectorQuery().select('#logCurve').fields({ node: true, size: true }).exec(function (res) {
      var item = res && res[0];
      if (!item || !item.node || !item.width) return;
      var canvas = item.node;
      var ctx = canvas.getContext('2d');
      var info = wx.getWindowInfo ? wx.getWindowInfo() : { pixelRatio: 2 };
      var dpr = info.pixelRatio || 2;
      canvas.width = Math.round(item.width * dpr);
      canvas.height = Math.round(item.height * dpr);
      ctx.scale(dpr, dpr);
      chart.drawTide(ctx, item.width, item.height, self.data.day.curve, self.data.day.events);
    });
  },

  goEdit: function () { wx.navigateTo({ url: '/pages/logEdit/logEdit' }); },

  goSpecies: function (e) {
    wx.navigateTo({ url: '/pages/species/species?id=' + e.currentTarget.dataset.id });
  },

  goLog: function (e) {
    wx.redirectTo({ url: '/pages/logDetail/logDetail?id=' + e.currentTarget.dataset.id });
  },

  onShareAppMessage: function () {
    var log = this.data.log;
    return {
      title: log ? '潮间手账 · ' + log.title : '潮间手账',
      path: '/pages/logDetail/logDetail?id=' + this._id
    };
  }
});
