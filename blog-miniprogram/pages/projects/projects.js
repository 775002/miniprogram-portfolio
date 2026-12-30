const api = require('../../common/api.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    theme: 'light',
    works: [],
    total: 0
  },

  onLoad() {
    this.load();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 });
    }
    theme.apply(this, 'tech');
    this.load();
  },

  onReady() {
    this.initCanvas();
  },

  onUnload() {
    this.stopCanvas();
  },

  load() {
    var self = this;
    api.getWorks().then(function (list) {
      self.setData({ works: list, total: list.length });
    }).catch(function () {});
  },

  goWork(e) {
    wx.navigateTo({ url: '/pages/work/work?id=' + e.currentTarget.dataset.id });
  },

  goAdd() {
    wx.navigateTo({ url: '/pages/write/write?type=work' });
  },

  /* ---------- 背景：粒子网络 ---------- */
  initCanvas() {
    var self = this;
    var q = wx.createSelectorQuery().in(this);
    q.select('#net').fields({ node: true, size: true }).exec(function (res) {
      if (!res || !res[0] || !res[0].node) return; // 低版本基础库：直接不画，页面照常可用
      var canvas = res[0].node;
      var ctx = canvas.getContext('2d');
      var dpr = (wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : 2) || 2;
      var w = res[0].width;
      var h = res[0].height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.scale(dpr, dpr);

      var N = Math.min(30, Math.max(14, Math.round(w * h / 15000)));
      var dots = [];
      for (var i = 0; i < N; i++) {
        dots.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.22,
          vy: (Math.random() - 0.5) * 0.22,
          r: 0.8 + Math.random() * 1.4
        });
      }

      self._canvas = canvas;

      function tick() {
        ctx.clearRect(0, 0, w, h);

        for (var a = 0; a < dots.length; a++) {
          var d = dots[a];
          d.x += d.vx;
          d.y += d.vy;
          if (d.x < 0 || d.x > w) d.vx *= -1;
          if (d.y < 0 || d.y > h) d.vy *= -1;

          for (var b = a + 1; b < dots.length; b++) {
            var o = dots[b];
            var dx = d.x - o.x;
            var dy = d.y - o.y;
            var dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 100) {
              ctx.beginPath();
              ctx.strokeStyle = 'rgba(58, 217, 245, ' + (0.16 * (1 - dist / 100)).toFixed(3) + ')';
              ctx.lineWidth = 0.6;
              ctx.moveTo(d.x, d.y);
              ctx.lineTo(o.x, o.y);
              ctx.stroke();
            }
          }

          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fillStyle = a % 5 === 0 ? 'rgba(126, 107, 255, 0.75)' : 'rgba(58, 217, 245, 0.65)';
          ctx.fill();
        }

        self._raf = next(canvas, tick);
      }

      tick();
    });
  },

  stopCanvas() {
    if (this._canvas && typeof this._canvas.cancelAnimationFrame === 'function' && this._raf) {
      this._canvas.cancelAnimationFrame(this._raf);
    }
    this._raf = null;
  }
});

/** 优先用 canvas 自带的 rAF，降级用定时器 */
function next(canvas, fn) {
  if (canvas && typeof canvas.requestAnimationFrame === 'function') {
    return canvas.requestAnimationFrame(fn);
  }
  return setTimeout(fn, 33);
}
