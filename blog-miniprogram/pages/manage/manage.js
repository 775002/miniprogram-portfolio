const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const store = require('../../common/store.js');
const chart = require('../../common/chart.js');

Page({
  data: {
    theme: 'light',
    isAuthor: true,
    stats: { totalViews: 0, published: 0, pending: 0, comments: 0, traffic: [], catDist: [] },
    pending: [],
    published: [],
    comments: [],
    tab: 'pending'
  },

  onLoad() {
    this.setData({ isAuthor: store.isAuthor() });
    if (store.isAuthor()) this.load();
  },

  onShow() {
    theme.apply(this, 'tech');
    var now = store.isAuthor();
    if (now !== this.data.isAuthor) this.setData({ isAuthor: now });
    if (now) this.load();
  },

  onUnload() {
    if (this._stopChart) this._stopChart();
  },

  load() {
    var self = this;
    Promise.all([api.getStats(), api.getManage()]).then(function (res) {
      var stats = res[0];
      var mg = res[1];
      self.setData({
        pending: mg.pending,
        published: mg.published,
        comments: mg.comments
      });
      self.countUp(stats);
    }).catch(function () {});
  },

  countUp(stats) {
    var self = this;
    var target = {
      totalViews: stats.totalViews,
      published: stats.published,
      pending: stats.pending,
      comments: stats.comments
    };
    this.setData({ stats: stats });
    var start = Date.now();
    var dur = 620;

    function step() {
      var t = Math.min(1, (Date.now() - start) / dur);
      var e = 1 - Math.pow(1 - t, 3);
      var patch = {};
      Object.keys(target).forEach(function (k) {
        patch['stats.' + k] = Math.round(target[k] * e);
      });
      self.setData(patch);
      if (t < 1) setTimeout(step, 32);
    }
    step();

    setTimeout(function () { self.drawChart(stats.traffic); }, 120);
  },

  drawChart(points) {
    var self = this;
    if (!points || !points.length) return;
    wx.createSelectorQuery().in(this).select('#trend').fields({ node: true, size: true }).exec(function (res) {
      if (!res || !res[0] || !res[0].node) return;
      var canvas = res[0].node;
      var ctx = canvas.getContext('2d');
      var dpr = (wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : 2) || 2;
      canvas.width = res[0].width * dpr;
      canvas.height = res[0].height * dpr;
      ctx.scale(dpr, dpr);
      if (self._stopChart) self._stopChart();
      self._stopChart = chart.trend(canvas, ctx, res[0].width, res[0].height, points);
    });
  },

  onTab(e) {
    this.setData({ tab: e.currentTarget.dataset.t });
  },

  onApprove(e) {
    var self = this;
    var id = e.currentTarget.dataset.id;
    api.approve(id).then(function () {
      wx.showToast({ title: '已通过，文章已发布', icon: 'none' });
      self.load();
    }).catch(function () {});
  },

  onReject(e) {
    var self = this;
    var id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '退回这篇投稿？',
      content: '退回后投稿会从待审核里移除。',
      confirmColor: '#3AD9F5',
      success: function (res) {
        if (!res.confirm) return;
        api.reject(id).then(function () {
          wx.showToast({ title: '已退回', icon: 'none' });
          self.load();
        }).catch(function () {});
      }
    });
  },

  onRemove(e) {
    var self = this;
    var id = e.currentTarget.dataset.id;
    var title = e.currentTarget.dataset.title;
    wx.showModal({
      title: '删除《' + title + '》？',
      content: '文章连同它的评论、收藏会一起消失，无法恢复。',
      confirmColor: '#BF5636',
      success: function (res) {
        if (!res.confirm) return;
        api.removePost(id).then(function () {
          wx.showToast({ title: '已删除', icon: 'none' });
          self.load();
        }).catch(function () {});
      }
    });
  },

  onDelComment(e) {
    var self = this;
    var id = e.currentTarget.dataset.id;
    api.delComment(id).then(function () {
      self.load();
    }).catch(function () {});
  },

  backToAuthor() {
    store.setRole('author');
    this.setData({ isAuthor: true });
    wx.showToast({ title: '已切回作者', icon: 'none' });
    this.load();
  }
});
