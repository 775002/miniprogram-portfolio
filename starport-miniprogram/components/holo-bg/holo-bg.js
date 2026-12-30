/**
 * components/holo-bg · 全息粒子背景
 * Canvas 2D 绘制流动粒子与连线网络；粒子数按“动效强度”设置分级，页面隐藏时停帧。
 */
var store = require('../../common/store.js');

Component({
  properties: {
    density: { type: Number, value: 26 },
    tone: { type: String, value: 'cyan' }
  },

  lifetimes: {
    attached() {
      this._ready = false;
      this._running = false;
      this._raf = 0;
      this._t = 0;
    },
    ready() {
      this.init();
    },
    detached() {
      this.stop();
    }
  },

  pageLifetimes: {
    show() {
      this.start();
    },
    hide() {
      this.stop();
    }
  },

  methods: {
    init() {
      var self = this;
      var q = this.createSelectorQuery();
      q.select('#holo').fields({ node: true, size: true }).exec(function (res) {
        if (!res || !res[0] || !res[0].node) return;
        var canvas = res[0].node;
        var w = res[0].width;
        var h = res[0].height;
        if (!w || !h) return;
        var ctx = canvas.getContext('2d');
        var info = wx.getSystemInfoSync();
        var dpr = info.pixelRatio || 2;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        ctx.scale(dpr, dpr);
        self._canvas = canvas;
        self._ctx = ctx;
        self._w = w;
        self._h = h;
        self._ready = true;
        self.buildParticles();
        self.start();
      });
    },

    buildParticles() {
      var motion = store.setting('motion') || 'high';
      var factor = motion === 'off' ? 0.22 : (motion === 'mid' ? 0.6 : 1);
      var total = Math.max(6, Math.round(this.data.density * factor));
      var w = this._w;
      var h = this._h;
      var violet = this.data.tone === 'violet';
      var list = [];
      for (var i = 0; i < total; i++) {
        list.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.32,
          vy: (Math.random() - 0.5) * 0.32,
          r: Math.random() * 1.8 + 0.9,
          phase: Math.random() * 6.28,
          speed: 0.6 + Math.random() * 0.9,
          hot: Math.random() > 0.78,
          violet: violet ? Math.random() > 0.35 : Math.random() > 0.8
        });
      }
      this._ps = list;
      this._streaks = [];
      for (var j = 0; j < 2; j++) {
        this._streaks.push({
          x: Math.random() * w,
          y: Math.random() * h,
          len: 90 + Math.random() * 120,
          speed: 0.6 + Math.random() * 0.8,
          alpha: 0.05 + Math.random() * 0.06
        });
      }
    },

    start() {
      if (!this._ready || this._running) return;
      this._running = true;
      var self = this;
      var loop = function () {
        if (!self._running) return;
        self.draw();
        self._raf = self._canvas.requestAnimationFrame(loop);
      };
      this._raf = this._canvas.requestAnimationFrame(loop);
    },

    stop() {
      this._running = false;
      if (this._raf && this._canvas && this._canvas.cancelAnimationFrame) {
        this._canvas.cancelAnimationFrame(this._raf);
      }
    },

    draw() {
      var ctx = this._ctx;
      if (!ctx) return;
      var w = this._w;
      var h = this._h;
      this._t += 0.016;
      var t = this._t;
      ctx.clearRect(0, 0, w, h);

      // 数据光柱：竖向缓慢移动的细线
      var self = this;
      this._streaks.forEach(function (s) {
        s.y -= s.speed;
        if (s.y + s.len < 0) {
          s.y = h + 20;
          s.x = Math.random() * w;
        }
        var g = ctx.createLinearGradient(s.x, s.y, s.x, s.y + s.len);
        g.addColorStop(0, 'rgba(35,230,255,0)');
        g.addColorStop(0.5, 'rgba(35,230,255,' + s.alpha + ')');
        g.addColorStop(1, 'rgba(35,230,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(s.x, s.y, 1, s.len);
      });

      var ps = this._ps;
      if (!ps) return;
      var i, j, p;
      for (i = 0; i < ps.length; i++) {
        p = ps[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10;
        if (p.y > h + 10) p.y = -10;

        var tw = 0.5 + 0.5 * Math.sin(t * p.speed + p.phase);
        var base = p.violet ? '122,92,255' : '35,230,255';
        var alpha = p.hot ? 0.75 : 0.28 + tw * 0.3;

        for (j = i + 1; j < ps.length; j++) {
          var q = ps[j];
          var dx = p.x - q.x;
          var dy = p.y - q.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 104) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = 'rgba(70,190,255,' + (0.2 * (1 - dist / 104)) + ')';
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }

        if (p.hot) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 3.4, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(' + base + ',0.09)';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + base + ',' + alpha.toFixed(2) + ')';
        ctx.fill();
      }
    }
  }
});
