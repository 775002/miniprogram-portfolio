const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

const app = getApp();

Page({
  data: {
    theme: 'light',
    shift: 0,
    quoteIdx: 0,
    quoteIn: true,
    quotes: [
      '把日子过成可以回看的句子。',
      '慢一点也没关系，你又不是在赶路。',
      '生活，是很好玩的。',
      '一个人也要好好吃饭。',
      '有些书不是被读完的，是被传给下一个人的。'
    ],
    tags: ['微信小程序', '写代码', '旧书店', '夜跑', '摄影', '散文'],
    memories: [],
    memoryTotal: 0,
    site: {},
    year: 2026
  },

  onLoad() {
    this.setData({
      site: app.globalData.site,
      year: new Date().getFullYear()
    });
    this.load();
  },

  onShow() {
    theme.apply(this);
    this.startQuotes();
  },

  onHide() {
    this.stopQuotes();
  },

  onUnload() {
    this.stopQuotes();
    this.stopCanvas();
  },

  onReady() {
    this.initMotes();
  },

  load() {
    var self = this;
    api.getMemories().then(function (list) {
      var sorted = list.slice().sort(function (a, b) {
        return a.date < b.date ? 1 : -1;
      });
      var top = sorted.slice(0, 4).map(function (m) {
        return {
          id: m.id, dateText: util.formatDate(m.date, 'YYYY.MM.DD'),
          title: m.title, text: m.text
        };
      });
      self.setData({ memories: top, memoryTotal: list.length });
    }).catch(function () {});
  },

  startQuotes() {
    var self = this;
    this.stopQuotes();
    this._qt = setInterval(function () {
      self.setData({ quoteIn: false });
      setTimeout(function () {
        if (!self._qt) return;
        self.setData({
          quoteIdx: (self.data.quoteIdx + 1) % self.data.quotes.length,
          quoteIn: true
        });
      }, 420);
    }, 4800);
  },

  stopQuotes() {
    if (this._qt) {
      clearInterval(this._qt);
      this._qt = null;
    }
  },

  onPageScroll(e) {
    var v = Math.min(90, Math.max(-40, Math.round(e.scrollTop * 0.3)));
    if (v !== this.data.shift) this.setData({ shift: v });
  },

  goMemory() {
    wx.navigateTo({ url: '/pages/memory/memory' });
  },

  /* ---------- 背景：缓慢上浮的光尘 ---------- */
  initMotes() {
    var self = this;
    wx.createSelectorQuery().in(this).select('#motes').fields({ node: true, size: true }).exec(function (res) {
      if (!res || !res[0] || !res[0].node) return;
      var canvas = res[0].node;
      var ctx = canvas.getContext('2d');
      var dpr = (wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : 2) || 2;
      var w = res[0].width;
      var h = res[0].height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.scale(dpr, dpr);

      self._canvas = canvas;

      var N = 18;
      var motes = [];
      for (var i = 0; i < N; i++) {
        motes.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.2 + Math.random() * 2.6,
          vx: (Math.random() - 0.5) * 0.14,
          vy: -(0.05 + Math.random() * 0.16),
          a: 0.14 + Math.random() * 0.26,
          ph: Math.random() * 6.28
        });
      }

      var start = Date.now();

      function tick() {
        var t = Date.now() - start;
        ctx.clearRect(0, 0, w, h);

        for (var i = 0; i < motes.length; i++) {
          var m = motes[i];
          m.x += m.vx + Math.sin(t * 0.0006 + m.ph) * 0.09;
          m.y += m.vy;
          if (m.y < -20) { m.y = h + 10; m.x = Math.random() * w; }
          if (m.x < -20) m.x = w + 10;
          if (m.x > w + 20) m.x = -10;

          var pulse = 0.75 + Math.sin(t * 0.0012 + m.ph) * 0.25;
          var g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 6);
          g.addColorStop(0, 'rgba(255, 226, 184, ' + (m.a * pulse).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(255, 226, 184, 0)');
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 6, 0, Math.PI * 2);
          ctx.fillStyle = g;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 0.55, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 240, 214, ' + (m.a * 1.4).toFixed(3) + ')';
          ctx.fill();
        }

        self._raf = frame(canvas, tick);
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

function frame(canvas, fn) {
  if (canvas && typeof canvas.requestAnimationFrame === 'function') {
    return canvas.requestAnimationFrame(fn);
  }
  return setTimeout(fn, 40);
}
