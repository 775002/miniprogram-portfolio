const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');
const canvas = require('../../common/canvas.js');

function buildRoute(pts, w, h) {
  var pad = { l: 22, r: 22, t: 26, b: 26 };
  var raw = pts.map(function (p) {
    return { x: pad.l + p[0] * (w - pad.l - pad.r), y: pad.t + p[1] * (h - pad.t - pad.b) };
  });
  if (raw.length < 2) return raw;
  var out = [raw[0]];
  for (var i = 0; i < raw.length - 1; i++) {
    var p0 = raw[i - 1] || raw[i];
    var p1 = raw[i];
    var p2 = raw[i + 1];
    var p3 = raw[i + 2] || p2;
    for (var k = 1; k <= 12; k++) {
      var t = k / 12;
      var t2 = t * t, t3 = t2 * t;
      var x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      var y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x: x, y: y });
    }
  }
  return out;
}

Page({
  data: {
    loading: true,
    status: 'all',
    tabs: [],
    list: [],
    total: 0,
    active: null,
    hasActive: false,
    showActive: false,
    promptText: ''
  },

  onLoad: function (options) {
    if (options && options.status) this.setData({ status: options.status });
  },

  onShow: function () {
    theme.apply(this, -1);
    this.load();
  },

  onHide: function () {
    this.stopMap();
  },

  onUnload: function () {
    this.stopMap();
  },

  load: function () {
    var that = this;
    var status = this.data.status;
    api.getOrders(status).then(function (res) {
      var showActive = res.hasActive && (status === 'all' || status === 'delivering');
      that.setData({
        loading: false,
        tabs: res.tabs,
        list: res.list,
        total: res.total,
        active: res.active,
        hasActive: res.hasActive,
        showActive: showActive
      }, function () {
        if (showActive) that.startMap(res.active);
        else that.stopMap();
      });
    });
  },

  pickTab: function (e) {
    var k = e.currentTarget.dataset.k;
    if (k === this.data.status) return;
    this.setData({ status: k, list: [], loading: true });
    this.load();
  },

  /* ---------- 配送轨迹 ---------- */
  startMap: function (active) {
    var that = this;
    this._active = active;
    canvas.fit(this, '#routeMap', function (ctx, w, h) {
      that._map = { ctx: ctx, w: w, h: h, pts: buildRoute(active.route || [], w, h), t0: Date.now() };
      that.paintMap();
      if (that._mapTimer) clearInterval(that._mapTimer);
      that._mapTimer = setInterval(function () { that.paintMap(); }, 80);
    });
  },

  paintMap: function () {
    var m = this._map;
    if (!m || !m.pts.length) return;
    var ctx = m.ctx, w = m.w, h = m.h;
    ctx.clearRect(0, 0, w, h);

    // 街区底纹
    ctx.strokeStyle = 'rgba(60, 118, 88, 0.1)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 4; i++) {
      var yy = h * (0.2 + i * 0.2);
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.bezierCurveTo(w * 0.3, yy - 8, w * 0.7, yy + 8, w, yy - 2);
      ctx.stroke();
    }
    for (var j = 0; j < 5; j++) {
      var xx = w * (0.14 + j * 0.18);
      ctx.beginPath();
      ctx.moveTo(xx, 0);
      ctx.lineTo(xx + (j % 2 ? 10 : -8), h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(60, 118, 88, 0.14)';
    for (var gx = 20; gx < w; gx += 30) {
      for (var gy = 18; gy < h; gy += 30) {
        ctx.beginPath(); ctx.arc(gx, gy, 1, 0, Math.PI * 2); ctx.fill();
      }
    }

    var pts = m.pts;
    // 底虚线
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(60, 118, 88, 0.3)';
    ctx.beginPath();
    pts.forEach(function (p, idx) { if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.stroke();
    ctx.setLineDash([]);

    // 流光进度
    var t = ((Date.now() - m.t0) % 4600) / 4600;
    var end = Math.max(1, Math.floor((pts.length - 1) * t));
    var grad = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
    grad.addColorStop(0, '#3C7658');
    grad.addColorStop(0.6, '#8FA850');
    grad.addColorStop(1, '#E5A23A');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(229, 162, 58, 0.45)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    for (var k = 0; k <= end; k++) {
      if (k === 0) ctx.moveTo(pts[k].x, pts[k].y); else ctx.lineTo(pts[k].x, pts[k].y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 起点与终点
    var a = pts[0], b = pts[pts.length - 1];
    ctx.fillStyle = '#FFFDF5';
    ctx.strokeStyle = '#3C7658';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(a.x, a.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#D9A13B';
    ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#FFFDF5';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 骑手光点
    var cur = pts[end];
    ctx.fillStyle = 'rgba(229, 162, 58, 0.24)';
    ctx.beginPath(); ctx.arc(cur.x, cur.y, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#234C3C';
    ctx.beginPath(); ctx.arc(cur.x, cur.y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFF9EA';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('陈', cur.x, cur.y + 0.5);
    ctx.textBaseline = 'alphabetic';

    ctx.font = '10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(23, 39, 31, 0.6)';
    ctx.fillText('西湖前置仓', Math.min(a.x, w - 70), Math.min(h - 8, a.y + 20));
    ctx.textAlign = 'right';
    ctx.fillText('晨光公寓', Math.max(60, b.x + 8), Math.max(14, b.y - 12));
  },

  stopMap: function () {
    if (this._mapTimer) { clearInterval(this._mapTimer); this._mapTimer = null; }
  },

  confirm: function (e) {
    var that = this;
    var id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '收到菜了？',
      content: '确认后订单完成，会再送 20 积分；若有坏果可以走售后。',
      confirmText: '收到了',
      confirmColor: '#1F4636',
      success: function (r) {
        if (!r.confirm) return;
        api.confirmOrder(id).then(function (res) {
          if (!res.ok) {
            wx.showToast({ title: res.msg || '操作失败', icon: 'none' });
            return;
          }
          wx.showToast({ title: '已确认 · +20 积分', icon: 'none' });
          that.load();
        });
      }
    });
  },

  remind: function () {
    wx.showToast({ title: '已向前置仓催了一下', icon: 'none' });
  },

  reorder: function (e) {
    var id = e.currentTarget.dataset.id;
    var order = this.data.list.filter(function (o) { return o.id === id; })[0];
    if (!order) return;
    var ps = order.items.map(function (it) { return api.addToCart(it.id, it.qty); });
    Promise.all(ps).then(function () {
      wx.showToast({ title: '已原样放回菜篮', icon: 'none' });
      setTimeout(function () { wx.switchTab({ url: '/pages/cart/cart' }); }, 500);
    });
  },

  goProduct: function (e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  goHome: function () {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onShareAppMessage: function () {
    return { title: '晨摘鲜果：我的这单正在路上', path: '/pages/index/index' };
  }
});
