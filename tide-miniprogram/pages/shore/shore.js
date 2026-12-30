var api = require('../../common/api.js');
var theme = require('../../common/theme.js');
var util = require('../../common/util.js');

Page({
  data: {
    loading: true,
    shore: null,
    spots: [],
    spotIdx: 0,
    spot: null,
    session: null,
    elapsedText: '00:00:00',
    sheet: '',
    calm: false
  },

  onLoad: function () {
    this._inited = false;
    this.load(true);
  },

  onShow: function () {
    theme.apply(this, 2);
    if (this._inited) this.load(false);
    this._inited = true;
    this.startTimer();
  },

  onHide: function () { this.stopTimer(); },
  onUnload: function () {
    this.stopTimer();
    this.showDock();
  },

  load: function (first) {
    var self = this;
    api.getShore().then(function (res) {
      var idx = self.data.spotIdx;
      var spots = res.spots;
      if (res.session) {
        for (var i = 0; i < spots.length; i++) if (spots[i].id === res.session.spotId) idx = i;
      }
      if (!spots[idx]) idx = 0;
      self.setData({
        loading: false,
        shore: res,
        spots: spots,
        spotIdx: idx,
        spot: spots[idx],
        session: res.session,
        elapsedText: self.fmtElapsed(res.session ? res.session.elapsedSec : 0),
        calm: res.calm
      }, function () { self.startTimer(); });
    });
  },

  startTimer: function () {
    var self = this;
    this.stopTimer();
    this._timer = setInterval(function () {
      var s = self.data.session;
      if (!s) return;
      var sec = Math.max(0, Math.floor((api.now() - s.startAt) / 1000));
      var txt = self.fmtElapsed(sec);
      if (txt !== self.data.elapsedText) self.setData({ elapsedText: txt });
    }, 1000);
  },

  stopTimer: function () {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
  },

  fmtElapsed: function (sec) {
    var s = Math.max(0, Math.floor(sec));
    return util.pad2(Math.floor(s / 3600)) + ':' + util.pad2(Math.floor((s % 3600) / 60)) + ':' + util.pad2(s % 60);
  },

  pickSpot: function (e) {
    var i = Number(e.currentTarget.dataset.i);
    if (this.data.session && this.data.session.spotId !== this.data.spots[i].id) {
      wx.showToast({ title: '先结束这次赶海', icon: 'none' });
      return;
    }
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
    this.setData({ spotIdx: i, spot: this.data.spots[i] });
  },

  toggleGear: function (e) {
    var id = e.currentTarget.dataset.id;
    var self = this;
    api.toggleGear(id).then(function () { self.load(false); });
  },

  openPrep: function () {
    if (this.data.session) return;
    this.hideDock();
    this.setData({ sheet: 'prep' });
  },

  closeSheet: function () {
    this.showDock();
    this.setData({ sheet: '' });
  },

  noop: function () {},

  hideDock: function () {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ hidden: true });
  },

  showDock: function () {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ hidden: false });
  },

  confirmStart: function () {
    var self = this;
    var spot = this.data.spot;
    api.startSession(spot.id).then(function () {
      self.closeSheet();
      wx.showToast({ title: '开始计时，注意涨潮', icon: 'none' });
      self.load(false);
    });
  },

  endSession: function () {
    var self = this;
    api.endSession().then(function (res) {
      self.stopTimer();
      self.load(false);
      wx.navigateTo({
        url: '/pages/logEdit/logEdit?spot=' + res.spotId + '&date=' + self.data.shore.today + '&duration=' + res.durationMin + '&type=forage'
      });
    });
  },

  onShareAppMessage: function () {
    return { title: '潮间 · 今天的退潮窗口与赶海清单', path: '/pages/shore/shore' };
  }
});
