/**
 * components/aura-bg · 灵光背景
 * 画布上漂浮着缓慢上升的光尘与花瓣，密度跟随「动效强度」设置。
 */
var store = require('../../common/store.js');

var TAU = Math.PI * 2;

Component({
  properties: {
    density: { type: Number, value: 22 },
    tone: { type: String, value: 'warm' }
  },

  lifetimes: {
    attached() { this._ps = []; this._ready = false; this._tick = 0; },
    ready() { this.init(); },
    detached() { this.stop(); }
  },

  pageLifetimes: {
    show() { if (this._ready && !this._raf) this.loop(); },
    hide() { this.stop(); }
  },

  methods: {
    init() {
      var self = this;
      this.createSelectorQuery()
        .select('#aura')
        .fields({ node: true, size: true })
        .exec(function (res) {
          if (!res || !res[0] || !res[0].node) return;
          var canvas = res[0].node;
          var ctx = canvas.getContext('2d');
          var info = null;
          try { info = wx.getSystemInfoSync(); } catch (e) { info = { pixelRatio: 2 }; }
          var dpr = Math.min(info.pixelRatio || 2, 3);
          canvas.width = res[0].width * dpr;
          canvas.height = res[0].height * dpr;
          ctx.scale(dpr, dpr);
          self._cv = canvas;
          self._ctx = ctx;
          self._w = res[0].width;
          self._h = res[0].height;
          self._ready = true;
          self.build();
          self.loop();
        });
    },

    build() {
      var motion = store.setting('motion') || 'high';
      var ratio = motion === 'high' ? 1 : (motion === 'mid' ? 0.62 : 0.3);
      var n = Math.max(5, Math.round(this.data.density * ratio));
      var ps = [];
      var tones = this.data.tone === 'cool'
        ? ['#A8D3DC', '#DCEBEF', '#9BD9C0', '#C9DCE8']
        : ['#F3D3C4', '#F7E3C4', '#DCEBEF', '#E7D4E0', '#C9E3D5'];
      for (var i = 0; i < n; i++) {
        ps.push({
          x: Math.random() * this._w,
          y: Math.random() * this._h,
          r: 1.2 + Math.random() * 4.2,
          vx: (Math.random() - 0.5) * 0.12,
          vy: -(0.12 + Math.random() * 0.34),
          phase: Math.random() * TAU,
          sway: 0.3 + Math.random() * 0.7,
          hex: tones[i % tones.length],
          petal: i % 4 === 0,
          alpha: 0.25 + Math.random() * 0.45
        });
      }
      this._ps = ps;
    },

    loop() {
      var self = this;
      if (!this._cv) return;
      var raf = this._cv.requestAnimationFrame(function () { self.loop(); });
      this._raf = raf;
      this.draw();
    },

    draw() {
      var ctx = this._ctx;
      if (!ctx) return;
      var w = this._w, h = this._h;
      this._tick += 0.016;
      ctx.clearRect(0, 0, w, h);
      var ps = this._ps;
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i];
        p.y += p.vy;
        p.x += p.vx + Math.sin(this._tick * p.sway + p.phase) * 0.16;
        if (p.y < -12) { p.y = h + 10; p.x = Math.random() * w; }
        if (p.x < -12) p.x = w + 10;
        if (p.x > w + 12) p.x = -10;
        var a = p.alpha * (0.72 + 0.28 * Math.sin(this._tick * 1.3 + p.phase));
        ctx.save();
        if (p.petal) {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.phase + this._tick * 0.3);
          ctx.scale(1, 0.58);
          ctx.fillStyle = this.hexA(p.hex, a * 0.7);
          ctx.beginPath();
          ctx.arc(0, 0, p.r * 1.5, 0, TAU);
          ctx.fill();
        } else {
          ctx.fillStyle = this.hexA(p.hex, a);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    },

    hexA(hex, a) {
      hex = (hex || '#ffffff').replace('#', '');
      var n = parseInt(hex.length === 3 ? hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2] : hex, 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(2) + ')';
    },

    stop() {
      if (this._cv && this._raf && this._cv.cancelAnimationFrame) {
        this._cv.cancelAnimationFrame(this._raf);
      }
      this._raf = null;
    }
  }
});
