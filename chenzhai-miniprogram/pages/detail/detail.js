const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');
const canvas = require('../../common/canvas.js');

function fmtFresh(sec) {
  if (sec <= 0) return '已到赏味期末';
  var h = Math.floor(sec / 3600);
  var m = Math.floor((sec % 3600) / 60);
  if (h >= 1) return h + ' 小时 ' + util.pad(m) + ' 分';
  return Math.max(1, Math.ceil(sec / 60)) + ' 分钟';
}

Page({
  data: {
    loading: true,
    missing: false,
    id: '',
    product: {},
    gallery: [],
    gi: 0,
    scale: 1,
    tx: 0,
    ty: 0,
    pairs: [],
    trace: {},
    reviews: [],
    cartCount: 0,
    countdown: '',
    freshPct: 100,
    freshLevel: 'good',
    freshLevelText: '最佳赏味'
  },

  onLoad: function (options) {
    this.setData({ id: (options && options.id) || 'strawberry' });
    this.load();
  },

  onShow: function () {
    theme.apply(this, -1);
  },

  onHide: function () {
    this.stopTimers();
  },

  onUnload: function () {
    this.stopTimers();
  },

  load: function () {
    var that = this;
    api.getProduct(this.data.id).then(function (res) {
      if (res.missing) {
        that.setData({ loading: false, missing: true });
        return;
      }
      that._fresh = {
        remainSec: res.product.fresh.remainSec,
        shelfSec: res.product.shelfHours * 3600,
        at: Date.now()
      };
      that.setData({
        loading: false,
        missing: false,
        product: res.product,
        gallery: res.gallery,
        pairs: res.pairs,
        trace: res.trace,
        reviews: res.reviews,
        cartCount: res.cartCount
      }, function () {
        that.tickFresh();
        that.startFreshTimer();
        that.startMap();
      });
    });
  },

  /* ---------- 新鲜度倒计时 ---------- */
  tickFresh: function () {
    var f = this._fresh;
    if (!f) return;
    var remain = Math.max(0, f.remainSec - (Date.now() - f.at) / 1000);
    var ratio = remain / f.shelfSec;
    var level = ratio > 0.5 ? 'good' : ratio > 0.2 ? 'warn' : 'urgent';
    this.setData({
      countdown: fmtFresh(remain),
      freshPct: Math.round(Math.max(0, Math.min(1, ratio)) * 100),
      freshLevel: level,
      freshLevelText: level === 'good' ? '最佳赏味' : level === 'warn' ? '尽快食用' : '限时特惠'
    });
  },

  startFreshTimer: function () {
    var that = this;
    if (this._freshTimer) clearInterval(this._freshTimer);
    this._freshTimer = setInterval(function () { that.tickFresh(); }, 20000);
  },

  /* ---------- 溯源地图 ---------- */
  startMap: function () {
    var that = this;
    canvas.fit(this, '#traceMap', function (ctx, w, h) {
      that._map = { ctx: ctx, w: w, h: h, t0: Date.now() };
      that.paintMap();
      if (that._mapTimer) clearInterval(that._mapTimer);
      that._mapTimer = setInterval(function () { that.paintMap(); }, 80);
    });
  },

  paintMap: function () {
    var m = this._map;
    if (!m) return;
    var ctx = m.ctx;
    var w = m.w, h = m.h;
    ctx.clearRect(0, 0, w, h);

    // 等高线与水汽
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(60, 118, 88, 0.14)';
    for (var i = 0; i < 3; i++) {
      ctx.beginPath();
      var y0 = h * (0.24 + i * 0.2);
      ctx.moveTo(-10, y0 + 12);
      ctx.bezierCurveTo(w * 0.25, y0 - 22, w * 0.5, y0 + 26, w + 10, y0 - 8);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(60, 118, 88, 0.16)';
    for (var gx = 24; gx < w; gx += 34) {
      for (var gy = 20; gy < h - 10; gy += 34) {
        ctx.beginPath();
        ctx.arc(gx, gy, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    var A = { x: w * 0.16, y: h * 0.72 };
    var B = { x: w * 0.84, y: h * 0.3 };
    var C1 = { x: w * 0.36, y: h * 0.94 };
    var C2 = { x: w * 0.54, y: h * 0.1 };
    function pt(t) {
      var u = 1 - t;
      return {
        x: u * u * u * A.x + 3 * u * u * t * C1.x + 3 * u * t * t * C2.x + t * t * t * B.x,
        y: u * u * u * A.y + 3 * u * u * t * C1.y + 3 * u * t * t * C2.y + t * t * t * B.y
      };
    }

    // 全程虚线
    ctx.setLineDash([5, 7]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(60, 118, 88, 0.34)';
    ctx.beginPath();
    for (var s = 0; s <= 48; s++) {
      var p = pt(s / 48);
      if (s === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 流光进度
    var t = ((Date.now() - m.t0) % 4200) / 4200;
    var grad = ctx.createLinearGradient(A.x, A.y, B.x, B.y);
    grad.addColorStop(0, '#3C7658');
    grad.addColorStop(0.65, '#8FA850');
    grad.addColorStop(1, '#E5A23A');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    var steps = Math.max(2, Math.round(48 * t));
    for (var k = 0; k <= steps; k++) {
      var q = pt((k / steps) * t);
      if (k === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();

    // 途中的光点
    var head = pt(t);
    ctx.fillStyle = 'rgba(229, 162, 58, 0.26)';
    ctx.beginPath(); ctx.arc(head.x, head.y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#E5A23A';
    ctx.beginPath(); ctx.arc(head.x, head.y, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFF9E8';
    ctx.beginPath(); ctx.arc(head.x - 1.2, head.y - 1.2, 1.6, 0, Math.PI * 2); ctx.fill();

    // 起点
    ctx.fillStyle = '#FFFDF5';
    ctx.strokeStyle = '#3C7658';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(A.x, A.y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3C7658';
    ctx.beginPath(); ctx.arc(A.x, A.y, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.font = '11px sans-serif';
    ctx.fillStyle = 'rgba(23, 39, 31, 0.68)';
    ctx.textAlign = 'left';
    ctx.fillText('临安 · 天目山', A.x - 12, A.y + 26);

    // 终点
    ctx.fillStyle = '#FFFDF5';
    ctx.strokeStyle = '#D9A13B';
    ctx.beginPath(); ctx.arc(B.x, B.y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#D9A13B';
    ctx.beginPath(); ctx.arc(B.x, B.y, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(23, 39, 31, 0.68)';
    ctx.fillText('送到 · 西湖区', B.x + 16, B.y - 16);
  },

  stopTimers: function () {
    if (this._freshTimer) { clearInterval(this._freshTimer); this._freshTimer = null; }
    if (this._mapTimer) { clearInterval(this._mapTimer); this._mapTimer = null; }
  },

  /* ---------- 图片缩放与切换 ---------- */
  dist: function (t) {
    var dx = t[0].clientX - t[1].clientX;
    var dy = t[0].clientY - t[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  },

  gStart: function (e) {
    var t = e.touches || [];
    if (t.length >= 2) {
      this._t = { mode: 2, dist: this.dist(t), scale: this.data.scale };
    } else if (t.length === 1) {
      this._t = { mode: 1, sx: t[0].clientX, sy: t[0].clientY, tx: this.data.tx, ty: this.data.ty };
    }
  },

  gMove: function (e) {
    var t = e.touches || [];
    var z = this._t;
    if (!z) return;
    if (t.length >= 2 && z.mode === 2) {
      var d = this.dist(t);
      if (z.dist > 0) {
        var ns = util.clamp(z.scale * d / z.dist, 1, 2.6);
        ns = Math.round(ns * 100) / 100;
        if (ns <= 1.02) this.setData({ scale: 1, tx: 0, ty: 0 });
        else this.setData({ scale: ns });
      }
      return;
    }
    if (z.mode === 1 && t.length === 1) {
      var dx = t[0].clientX - z.sx;
      var dy = t[0].clientY - z.sy;
      if (this.data.scale > 1.02) {
        this.setData({
          tx: util.clamp(z.tx + dx, -110 * this.data.scale, 110 * this.data.scale),
          ty: util.clamp(z.ty + dy, -90 * this.data.scale, 90 * this.data.scale)
        });
      } else {
        this.setData({ tx: dx * 0.28 });
      }
    }
  },

  gEnd: function () {
    var z = this._t;
    this._t = null;
    if (!z) return;
    if (z.mode === 1 && this.data.scale <= 1.02) {
      var dx = this.data.tx;
      if (Math.abs(dx) > 46 && this.data.gallery.length > 1) {
        var n = this.data.gallery.length;
        var gi = (this.data.gi + (dx < 0 ? 1 : n - 1)) % n;
        this.setData({ gi: gi, tx: 0, ty: 0 });
      } else {
        this.setData({ tx: 0, ty: 0 });
      }
    }
  },

  tapZoom: function () {
    var now = Date.now();
    if (now - (this._lastTap || 0) < 300) {
      if (this.data.scale > 1.02) this.setData({ scale: 1, tx: 0, ty: 0 });
      else this.setData({ scale: 2, tx: 0, ty: 0 });
      this._lastTap = 0;
    } else {
      this._lastTap = now;
    }
  },

  pickImg: function (e) {
    this.setData({ gi: e.currentTarget.dataset.i, scale: 1, tx: 0, ty: 0 });
  },

  /* ---------- 操作 ---------- */
  onFav: function () {
    var that = this;
    api.toggleFav(this.data.product.id).then(function (r) {
      if (!r.ok) return;
      that.setData({ 'product.fav': r.fav });
      wx.showToast({ title: r.msg, icon: 'none' });
    });
  },

  onAdd: function () {
    var that = this;
    api.addToCart(this.data.product.id, 1).then(function (r) {
      if (!r.ok) return;
      that.setData({ cartCount: r.count });
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      wx.showToast({ title: '已放进菜篮', icon: 'none' });
    });
  },

  onBuy: function () {
    var that = this;
    api.buyNow(this.data.product.id, 1).then(function (r) {
      if (!r.ok) return;
      that.setData({ cartCount: r.count });
      wx.navigateTo({ url: '/pages/checkout/checkout' });
    });
  },

  goCart: function () {
    wx.switchTab({ url: '/pages/cart/cart' });
  },

  goPair: function (e) {
    var id = e.currentTarget.dataset.id;
    wx.redirectTo({ url: '/pages/detail/detail?id=' + id });
  },

  goHome: function () {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onShareAppMessage: function () {
    var p = this.data.product || {};
    return {
      title: (p.name || '晨摘鲜果') + ' · 今晨采摘，晚饭前到',
      path: '/pages/detail/detail?id=' + (p.id || 'strawberry'),
      imageUrl: p.img || ''
    };
  }
});
