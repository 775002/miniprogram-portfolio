const api = require('../../common/api.js');
const util = require('../../common/util.js');
const theme = require('../../common/theme.js');

function bez(p0, c1, c2, p1, t) {
  var u = 1 - t;
  var a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return {
    x: a * p0.x + b * c1.x + c * c2.x + d * p1.x,
    y: a * p0.y + b * c1.y + c * c2.y + d * p1.y
  };
}

function etaLine(o) {
  if (!o) return '';
  if (o.status === 'signed') return '已签收，时空任务完成';
  if (o.status === 'canceled') return '订单已取消，费用原路退回';
  if (o.status === 'pending') return '等待揽收 · ' + o.etaText + '内上门';
  if (o.status === 'delivering') return '正在派送 · ' + o.etaText + '后送达';
  return '运输中 · 预计 ' + o.etaText + '后送达';
}

Page({
  data: {
    order: null,
    etaLine: '',
    loading: true
  },

  onLoad(query) {
    this._id = (query && query.id) || '';
    this._raf = 0;
    this._running = false;
    this._t = 0;
    this.load();
  },

  onShow() {
    theme.apply(this);
  },

  onHide() {
    this.stopMap();
  },

  onUnload() {
    this.stopMap();
  },

  load() {
    var self = this;
    api.getOrder(this._id).then(function (res) {
      self.setData({ order: res, etaLine: etaLine(res), loading: false }, function () {
        self.stopMap();
        self.initMap();
      });
    }).catch(function () {
      self.setData({ loading: false });
      wx.showToast({ title: '没有找到这张运单', icon: 'none' });
      setTimeout(function () { wx.navigateBack(); }, 900);
    });
  },

  initMap() {
    var self = this;
    var q = wx.createSelectorQuery();
    q.select('#route').fields({ node: true, size: true }).exec(function (res) {
      if (!res || !res[0] || !res[0].node) return;
      var canvas = res[0].node;
      var w = res[0].width;
      var h = res[0].height;
      if (!w || !h) return;
      var ctx = canvas.getContext('2d');
      var dpr = (wx.getSystemInfoSync().pixelRatio) || 2;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.scale(dpr, dpr);
      self._c = { canvas: canvas, ctx: ctx, w: w, h: h };
      self.startMap();
    });
  },

  startMap() {
    if (!this._c || this._running) return;
    this._running = true;
    var self = this;
    var loop = function () {
      if (!self._running) return;
      self._t += 1;
      self.drawMap();
      self._raf = self._c.canvas.requestAnimationFrame(loop);
    };
    this._raf = this._c.canvas.requestAnimationFrame(loop);
  },

  stopMap() {
    this._running = false;
    if (this._raf && this._c && this._c.canvas && this._c.canvas.cancelAnimationFrame) {
      this._c.canvas.cancelAnimationFrame(this._raf);
    }
    this._raf = 0;
  },

  drawMap() {
    var c = this._c;
    if (!c) return;
    var ctx = c.ctx, w = c.w, h = c.h, t = this._t;
    var o = this.data.order;
    if (!o) return;
    var progress = o.status === 'canceled' ? 0 : Math.max(0, Math.min(1, o.progress || 0));

    ctx.clearRect(0, 0, w, h);

    // 底
    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#071223');
    bg.addColorStop(1, '#040A14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 网格
    ctx.strokeStyle = 'rgba(90, 180, 255, 0.07)';
    ctx.lineWidth = 1;
    var gx, gy;
    for (gx = 0; gx < w; gx += 42) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (gy = 0; gy < h; gy += 42) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // 街区
    var blocks = [
      [0.05, 0.12, 0.16, 0.2], [0.26, 0.08, 0.19, 0.16], [0.52, 0.1, 0.14, 0.22],
      [0.73, 0.1, 0.19, 0.15], [0.07, 0.56, 0.17, 0.2], [0.61, 0.62, 0.2, 0.17],
      [0.3, 0.72, 0.15, 0.17], [0.8, 0.72, 0.13, 0.13]
    ];
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      ctx.fillStyle = 'rgba(35, 110, 190, 0.1)';
      ctx.strokeStyle = 'rgba(90, 200, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.fillRect(b[0] * w, b[1] * h, b[2] * w, b[3] * h);
      ctx.strokeRect(b[0] * w, b[1] * h, b[2] * w, b[3] * h);
    }

    // 河道
    ctx.beginPath();
    ctx.moveTo(-10, h * 0.36);
    ctx.quadraticCurveTo(w * 0.42, h * 0.22, w * 0.56, h * 0.46);
    ctx.quadraticCurveTo(w * 0.68, h * 0.64, w + 10, h * 0.42);
    ctx.strokeStyle = 'rgba(40, 130, 220, 0.16)';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 路线
    var P0 = { x: w * 0.12, y: h * 0.78 };
    var C1 = { x: w * 0.32, y: h * 0.2 };
    var C2 = { x: w * 0.64, y: h * 0.9 };
    var P1 = { x: w * 0.88, y: h * 0.24 };

    // 未走完的虚线
    ctx.beginPath();
    ctx.moveTo(P0.x, P0.y);
    ctx.bezierCurveTo(C1.x, C1.y, C2.x, C2.y, P1.x, P1.y);
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = 'rgba(110, 180, 235, 0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    // 已走完的发光路线
    if (progress > 0.01) {
      var steps = 64;
      var end = Math.max(1, Math.round(steps * progress));
      ctx.beginPath();
      var p = bez(P0, C1, C2, P1, 0);
      ctx.moveTo(p.x, p.y);
      for (var s = 1; s <= end; s++) {
        p = bez(P0, C1, C2, P1, (s / steps) * progress);
        ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = 'rgba(35, 230, 255, 0.18)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = '#37E8FF';
      ctx.lineWidth = 2.6;
      ctx.shadowColor = 'rgba(35, 230, 255, 0.9)';
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // 起终点
    function marker(pt, color) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(5, 12, 22, 0.9)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    marker(P0, '#5CFFC8');
    marker(P1, '#FFB454');

    // 行进中的包裹
    var pp = bez(P0, C1, C2, P1, Math.max(0.015, progress));
    var ph = (t % 90) / 90;
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 6 + ph * 22, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(35, 230, 255, ' + (0.5 * (1 - ph)).toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.stroke();

    var halo = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, 24);
    halo.addColorStop(0, 'rgba(35, 230, 255, 0.55)');
    halo.addColorStop(1, 'rgba(35, 230, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#EAFEFF';
    ctx.shadowColor = 'rgba(35, 230, 255, 0.95)';
    ctx.shadowBlur = 16;
    ctx.fill();
    ctx.shadowBlur = 0;

    // 角标刻度
    ctx.strokeStyle = 'rgba(35, 230, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  },

  copyNo() {
    var o = this.data.order;
    if (!o) return;
    wx.setClipboardData({
      data: o.no,
      success: function () {
        wx.showToast({ title: '运单号已复制', icon: 'none' });
      }
    });
  },

  callCourier() {
    var o = this.data.order;
    if (!o) return;
    wx.showModal({
      title: '联系 ' + o.courier.name,
      content: '星驿专送员 · ' + o.courier.phone,
      confirmText: '拨打',
      confirmColor: '#23E6FF',
      success: function (res) {
        if (res.confirm) {
          wx.makePhoneCall({
            phoneNumber: o.courier.phone,
            fail: function () {
              wx.showToast({ title: '当前环境不支持拨号', icon: 'none' });
            }
          });
        }
      }
    });
  },

  advance() {
    var self = this;
    api.advanceOrder(this._id).then(function (res) {
      self.setData({ order: res, etaLine: etaLine(res) });
      try {
        if (wx.vibrateShort) wx.vibrateShort({ type: 'medium' });
      } catch (e) {}
      wx.showToast({ title: '已推进至「' + res.statusText + '」', icon: 'none' });
    }).catch(function () {
      wx.showToast({ title: '推进失败，请稍后重试', icon: 'none' });
    });
  },

  cancel() {
    var self = this;
    wx.showModal({
      title: '取消这一单？',
      content: '包裹还未揽收，取消后费用会原路退回。',
      confirmText: '取消订单',
      confirmColor: '#FF5D6C',
      cancelText: '再想想',
      success: function (res) {
        if (!res.confirm) return;
        api.cancelOrder(self._id).then(function (r) {
          self.setData({ order: r, etaLine: etaLine(r) });
          wx.showToast({ title: '订单已取消', icon: 'none' });
        }).catch(function (err) {
          wx.showToast({ title: (err && err.message) || '取消失败', icon: 'none' });
        });
      }
    });
  },

  goShip() {
    wx.switchTab({ url: '/pages/ship/ship' });
  }
});
