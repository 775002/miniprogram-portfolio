var api = require('../../common/api.js');
var theme = require('../../common/theme.js');
var chart = require('../../common/chart.js');
var util = require('../../common/util.js');

Page({
  data: {
    loading: true,
    calm: false,
    home: null,
    days: [],
    dayIdx: 0,
    activeDay: null,
    countdown: '--:--:--',
    cursor: null,
    ripples: []
  },

  onLoad: function () {
    this._seq = 0;
    this._ripSeq = 0;
    this._timers = [];
    this._curveRect = null;
    this.load(true);
  },

  onReady: function () {
    this._ready = true;
    this.measure();
    this.drawCurve();
  },

  onShow: function () {
    theme.apply(this, 0);
    if (!this._first) { this._first = true; return; }
    this.load(false);
  },

  onHide: function () { this.stopTick(); },
  onUnload: function () {
    this.stopTick();
    (this._timers || []).forEach(function (t) { clearTimeout(t); });
  },

  onPullDownRefresh: function () {
    var self = this;
    this.load(false, function () {
      if (wx.stopPullDownRefresh) wx.stopPullDownRefresh();
    });
  },

  load: function (first, done) {
    var self = this;
    var seq = ++this._seq;
    if (first) this.setData({ loading: true });
    api.getHome().then(function (res) {
      if (seq !== self._seq) { if (done) done(); return; }
      var idx = self.data.dayIdx;
      if (!res.days[idx]) idx = 0;
      self.setData({
        loading: false,
        calm: res.calm,
        home: res,
        days: res.days,
        dayIdx: idx,
        activeDay: res.days[idx],
        countdown: res.countdown
      }, function () {
        self.drawCurve();
        self.measure();
        self.startTick();
        if (done) done();
      });
    }).catch(function () {
      if (done) done();
    });
  },

  startTick: function () {
    var self = this;
    this.stopTick();
    this._tick = setInterval(function () { self.tick(); }, 1000);
  },

  stopTick: function () {
    if (this._tick) { clearInterval(this._tick); this._tick = null; }
  },

  tick: function () {
    var home = this.data.home;
    if (!home) return;
    var ts = api.now();
    var ns = api.nowState(ts);
    if (!ns.next || !home.next || ns.next.key !== home.next.key) {
      this.load(false);
      return;
    }
    var patch = {
      'home.countdown': ns.countdown,
      'home.status': ns.status.text,
      'home.nowHeightText': ns.nowHeightText,
      'home.levelPct': ns.levelPct,
      countdown: ns.countdown
    };
    if (this.data.dayIdx === 0 && this.data.activeDay) {
      var p = util.parts(ts);
      var hour = (ts - util.dayStart(home.date)) / util.HOUR;
      var pt = api.pointAt(home.date, Math.max(0, Math.min(24, hour)));
      patch['activeDay.nowX'] = Math.round(Math.max(0, Math.min(24, hour)) / 24 * 1000) / 10;
      patch['activeDay.nowY'] = pt.yPct;
    }
    this.setData(patch);
  },

  measure: function () {
    var self = this;
    if (!this._ready) return;
    this.createSelectorQuery().select('#curveBox').boundingClientRect(function (r) {
      if (r) self._curveRect = r;
    }).select('#hero').boundingClientRect(function (r) {
      if (r) self._heroRect = r;
    }).exec();
  },

  drawCurve: function () {
    var self = this;
    var day = this.data.activeDay;
    if (!this._ready || !day) return;
    this.createSelectorQuery().select('#tideCurve').fields({ node: true, size: true }).exec(function (res) {
      var item = res && res[0];
      if (!item || !item.node || !item.width) return;
      var canvas = item.node;
      var ctx = canvas.getContext('2d');
      var info = wx.getWindowInfo ? wx.getWindowInfo() : { pixelRatio: 2 };
      var dpr = info.pixelRatio || 2;
      canvas.width = Math.round(item.width * dpr);
      canvas.height = Math.round(item.height * dpr);
      ctx.scale(dpr, dpr);
      chart.drawTide(ctx, item.width, item.height, day.curve, day.events);
    });
  },

  pickDay: function (e) {
    var i = Number(e.currentTarget.dataset.i);
    var d = this.data.days[i];
    if (!d) return;
    var self = this;
    this.setData({ dayIdx: i, activeDay: d, cursor: null }, function () {
      self.drawCurve();
    });
  },

  setCursorByX: function (clientX) {
    var day = this.data.activeDay;
    var r = this._curveRect;
    if (!day || !r || !r.width) return;
    var hour = util.clamp((clientX - r.left) / r.width * 24, 0, 24);
    var pt = api.pointAt(day.dateStr, hour);
    var x = Math.round(hour / 24 * 1000) / 10;
    var y = Math.round(pt.yPct * 10) / 10;
    var tipX = util.clamp(x, 22, 78);
    var below = y > 70;
    this.setData({
      cursor: {
        x: x,
        y: y,
        time: pt.time,
        heightText: pt.heightText,
        state: pt.state,
        tipX: tipX,
        below: below,
        tipStyle: 'left:' + tipX + '%;' + (below ? 'top:' + (Math.round((100 - y) * 10) / 10) + '%' : 'bottom:' + y + '%')
      }
    });
  },

  curveStart: function (e) {
    if (!this._curveRect) { this.measure(); return; }
    var t = e.touches && e.touches[0];
    if (t) this.setCursorByX(t.clientX);
  },

  curveMove: function (e) {
    var t = e.touches && e.touches[0];
    if (t) this.setCursorByX(t.clientX);
  },

  curveEnd: function () { /* 保留游标，方便读数 */ },

  tapHero: function (e) {
    var d = e.detail || {};
    if (typeof d.x !== 'number') return;
    var r = this._heroRect;
    var x = d.x - (r ? r.left : 0);
    var y = d.y - (r ? r.top : 0);
    var w = r ? r.width : 375;
    var h = r ? r.height : 200;
    var ripple = {
      id: 'r' + (++this._ripSeq),
      x: Math.round(util.clamp(x / w * 100, 4, 96)),
      y: Math.round(util.clamp(y / h * 100, 6, 94))
    };
    var list = this.data.ripples.concat([ripple]).slice(-3);
    var self = this;
    this.setData({ ripples: list });
    var timer = setTimeout(function () {
      self.setData({ ripples: self.data.ripples.filter(function (it) { return it.id !== ripple.id; }) });
    }, 780);
    this._timers.push(timer);
  },

  goShore: function () { wx.switchTab({ url: '/pages/shore/shore' }); },
  goAtlas: function () { wx.switchTab({ url: '/pages/atlas/atlas' }); },
  goJournal: function () { wx.switchTab({ url: '/pages/journal/journal' }); },
  goSpecies: function (e) {
    wx.navigateTo({ url: '/pages/species/species?id=' + e.currentTarget.dataset.id });
  },
  goLog: function (e) {
    wx.navigateTo({ url: '/pages/logDetail/logDetail?id=' + e.currentTarget.dataset.id });
  },

  onShareAppMessage: function () {
    return {
      title: '潮间 TIDELINE · 潮水每天退两次，赶海只有四十分钟',
      path: '/pages/index/index'
    };
  }
});
