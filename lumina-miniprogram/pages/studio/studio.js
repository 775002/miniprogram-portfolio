/**
 * pages/studio · 灵动画板
 * Canvas 2D 实时绘画：五种粒子笔触 + 四个沉浸场景 + 离屏底稿缓存。
 */
var data = require('../../common/data.js');
var brush = require('../../common/brush.js');
var store = require('../../common/store.js');
var theme = require('../../common/theme.js');
var util = require('../../common/util.js');
var emotion = require('../../common/emotion.js');

var app = getApp();
var TAU = Math.PI * 2;

function sceneOf(id) {
  for (var i = 0; i < data.SCENES.length; i++) if (data.SCENES[i].id === id) return data.SCENES[i];
  return data.SCENES[0];
}

function brushOf(id) {
  for (var i = 0; i < data.BRUSHES.length; i++) if (data.BRUSHES[i].id === id) return data.BRUSHES[i];
  return data.BRUSHES[0];
}

function colorNameOf(hex) {
  var all = data.CHINA.concat(data.MORANDI);
  for (var i = 0; i < all.length; i++) if (all[i].hex.toLowerCase() === (hex || '').toLowerCase()) return all[i].name;
  return '自选';
}

Page({
  data: {
    sceneId: 'paper',
    sceneInfo: sceneOf('paper'),
    dark: false,
    brushes: data.BRUSHES,
    brush: 'flow',
    brushName: '流云',
    color: '#3E9DAE',
    colorName: '青碧',
    size: 26,
    panel: '',
    stroke: 0,
    strokes: 0,
    canUndo: false,
    canRedo: false,
    hint: true,
    alive: false,
    moodChip: '',
    pGroup: 0,
    groups: [],
    scenes: data.SCENES,
    soundOn: true
  },

  onLoad() {
    this._strokes = [];
    this._redo = [];
    this._sparks = [];
    this._cur = null;
    this._down = false;
    this._used = [];
    this._tick = 0;
    this._amb = [];
    this._ready = false;
    this._aliveT = 0;
    this.buildGroups();
  },

  onReady() {
    this.initCanvas();
  },

  onShow() {
    theme.apply(this, 1);
    var bar = typeof this.getTabBar === 'function' ? this.getTabBar() : null;
    if (bar && typeof bar.setData === 'function') bar.setData({ selected: 1, hidden: true });
    this.consumePreset();
    if (this._ready) {
      this.resetAmbient();
      if (!this._raf) this.loop();
      this.playSceneAudio();
    }
  },

  onHide() {
    this.stopLoop();
    this.stopSceneAudio();
  },

  onUnload() {
    this.stopLoop();
    this.stopSceneAudio();
  },

  buildGroups() {
    var groups = [
      { key: 'china', name: '中国传统色', colors: data.CHINA },
      { key: 'morandi', name: '莫兰迪', colors: data.MORANDI }
    ];
    this.setData({ groups: groups, pGroup: 0 });
  },

  /* ---------------- 画布 ---------------- */

  initCanvas() {
    var self = this;
    this.createSelectorQuery().select('#art').fields({ node: true, size: true }).exec(function (res) {
      if (!res || !res[0] || !res[0].node) return;
      var canvas = res[0].node;
      var ctx = canvas.getContext('2d');
      var info = { pixelRatio: 2 };
      try { info = wx.getSystemInfoSync(); } catch (e) {}
      var dpr = Math.min(info.pixelRatio || 2, 3);
      var w = res[0].width, h = res[0].height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.scale(dpr, dpr);
      self._cv = canvas;
      self._ctx = ctx;
      self._w = w;
      self._h = h;
      self._dpr = dpr;
      self._sceneBg = self.data.sceneInfo.bg;

      // 离屏底稿：已完成的笔画烘焙到这里，主画布每帧只贴一次图
      try {
        if (wx.createOffscreenCanvas) {
          var off = wx.createOffscreenCanvas({ type: '2d', width: canvas.width, height: canvas.height });
          var octx = off.getContext('2d');
          octx.scale(dpr, dpr);
          self._base = off;
          self._bctx = octx;
        }
      } catch (e2) {
        self._base = null;
        self._bctx = null;
      }

      self._ready = true;
      self.resetAmbient();
      self.setData({ size: 26 });
      self.loop();
    });
  },

  loop() {
    var self = this;
    if (!this._cv || !this._cv.requestAnimationFrame) return;
    var raf = this._cv.requestAnimationFrame(function () { self.loop(); });
    this._raf = raf;
    this.draw();
  },

  stopLoop() {
    if (this._cv && this._raf && this._cv.cancelAnimationFrame) {
      this._cv.cancelAnimationFrame(this._raf);
    }
    this._raf = null;
  },

  draw() {
    var ctx = this._ctx;
    if (!ctx) return;
    var w = this._w, h = this._h;
    this._tick += 0.016;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = this._sceneBg;
    ctx.fillRect(0, 0, w, h);

    if (this._base) {
      try { ctx.drawImage(this._base, 0, 0, w, h); } catch (e) {}
    } else {
      for (var i = 0; i < this._strokes.length; i++) brush.drawStroke(ctx, this._strokes[i], 1);
    }

    this.drawAmbient(ctx);
    ctx.restore();

    if (this._cur) {
      brush.drawStroke(ctx, this._cur, 1);
    }
    if (this._sparks.length) brush.drawSparks(ctx, this._sparks, 1);

    // 活化：让已画的笔触轻轻呼吸（整幅画做一次柔和缩放）
    if (this.data.alive) {
      this._aliveT += 0.016;
      var k = Math.sin(this._aliveT * 2.2);
      if (k > 0.995) this.setData({ alive: true });
    }
  },

  drawAmbient(ctx) {
    var mode = this.data.sceneId;
    var arr = this._amb;
    if (!arr || !arr.length) return;
    var t = this._tick;
    var i, p;
    ctx.save();
    if (mode === 'rain') {
      ctx.strokeStyle = 'rgba(190, 220, 250, 0.34)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (i = 0; i < arr.length; i++) {
        p = arr[i];
        p.x += p.vx; p.y += p.vy;
        if (p.y > this._h + 20) { p.y = -20; p.x = Math.random() * this._w; }
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 2.2, p.y + p.len);
      }
      ctx.stroke();
    } else {
      if (mode === 'night') ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < arr.length; i++) {
        p = arr[i];
        p.y += p.vy;
        p.x += p.vx + Math.sin(t * 0.5 + p.phase) * 0.14;
        if (p.y < -16) { p.y = this._h + 12; p.x = Math.random() * this._w; }
        if (p.x < -16) p.x = this._w + 12;
        if (p.x > this._w + 16) p.x = -12;
        var tw = mode === 'night' ? (0.35 + 0.65 * Math.abs(Math.sin(t * 1.1 + p.phase))) : (0.6 + 0.4 * Math.sin(t * 0.8 + p.phase));
        ctx.fillStyle = util.rgba(p.hex, (p.alpha * tw).toFixed(3));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.fill();
        if (mode === 'night' || mode === 'dusk') {
          ctx.fillStyle = util.rgba(p.hex, (p.alpha * tw * 0.16).toFixed(3));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 3.2, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  },

  resetAmbient() {
    var sid = this.data.sceneId;
    var motion = store.setting('motion') || 'high';
    var ratio = motion === 'high' ? 1 : (motion === 'mid' ? 0.6 : 0.3);
    var w = this._w || 375, h = this._h || 500;
    var n = Math.max(4, Math.round((sid === 'rain' ? 46 : 22) * ratio));
    var tones = {
      paper: ['#EBD7B8', '#F2E3CC', '#DCEBEF', '#E7D4E0'],
      dusk: ['#F7CE8E', '#F2B27A', '#FFE2B8'],
      night: ['#9BD9C0', '#C9F0DF', '#8FD3E8'],
      rain: ['#BBD9F5', '#8FB9DB']
    };
    var arr = [];
    for (var i = 0; i < n; i++) {
      if (sid === 'rain') {
        arr.push({
          x: Math.random() * w, y: Math.random() * h,
          r: 1, phase: 0,
          vx: -0.9 - Math.random() * 0.6, vy: 5.5 + Math.random() * 3.6,
          len: 8 + Math.random() * 16, hex: '#BBD9F5', alpha: 0.6
        });
      } else {
        arr.push({
          x: Math.random() * w, y: Math.random() * h,
          r: 0.9 + Math.random() * 2.2,
          vx: (Math.random() - 0.5) * 0.14, vy: -(0.1 + Math.random() * (sid === 'night' ? 0.22 : 0.34)),
          phase: Math.random() * TAU,
          hex: tones[sid][i % tones[sid].length],
          alpha: 0.3 + Math.random() * 0.4
        });
      }
    }
    this._amb = arr;
  },

  /* ---------------- 触摸绘制 ---------------- */

  ptOf(e) {
    var t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || {};
    return { x: typeof t.x === 'number' ? t.x : (t.clientX || 0), y: typeof t.y === 'number' ? t.y : (t.clientY || 0) };
  },

  buzz() {
    if (!store.setting('haptic')) return;
    try { wx.vibrateShort({ type: 'light' }); } catch (e) {}
  },

  onDown(e) {
    if (!this._ready) return;
    var p = this.ptOf(e);
    this._down = true;
    this._cur = brush.createStroke(this.data.brush, this.data.color, this.data.size * 0.5);
    brush.addPoint(this._cur, p.x, p.y);
    this.emitSparks(p.x, p.y, 5, 0);
    this.buzz();
    if (this.data.alive) this.setData({ alive: false });
    if (this.data.hint) this.setData({ hint: false });
    if (!this.data.canRedo && this._redo.length) this.setData({ canRedo: false });
  },

  onMove(e) {
    if (!this._down || !this._cur) return;
    var p = this.ptOf(e);
    var added = false, n = 0;
    var pts = this._cur.pts;
    var last = pts[pts.length - 1];
    var step = Math.max(3.2, this._cur.w * 0.3);
    var dx = p.x - last.x, dy = p.y - last.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < step) return;
    added = brush.addPoint(this._cur, p.x, p.y);
    if (added) {
      n = Math.min(3, 1 + Math.floor(dist / 28));
      this.emitSparks(p.x, p.y, n, dist);
    }
  },

  onUp() {
    if (!this._down) return;
    this._down = false;
    var s = this._cur;
    this._cur = null;
    if (!s || !s.pts.length) return;
    this._strokes.push(s);
    this._redo = [];
    this.bake(s);
    if (this._used.indexOf(s.hex) < 0) this._used.push(s.hex);
    if (this._used.length > 6) this._used.shift();
    this.setData({ strokes: this._strokes.length, canUndo: true, canRedo: false });
  },

  emitSparks(x, y, n, dist) {
    var s = this._cur;
    if (!s || this._sparks.length > 140) return;
    for (var i = 0; i < n; i++) {
      var sp = dist || 6;
      var ang = Math.random() * TAU;
      var v = 0.3 + Math.random() * 1.1;
      this._sparks.push(brush.sparkOf(s, x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 8, Math.cos(ang) * v, Math.sin(ang) * v - 0.3));
    }
  },

  bake(s) {
    if (!this._bctx) return;
    try { brush.drawStroke(this._bctx, s, 1); } catch (e) {}
  },

  rebuild() {
    if (!this._bctx) return;
    var c = this._bctx;
    c.save();
    c.clearRect(0, 0, this._w, this._h);
    c.restore();
    for (var i = 0; i < this._strokes.length; i++) brush.drawStroke(c, this._strokes[i], 1);
  },

  /* ---------------- 顶部操作 ---------------- */

  undo() {
    if (!this._strokes.length) return;
    var s = this._strokes.pop();
    this._redo.push(s);
    this.rebuild();
    this.setData({ strokes: this._strokes.length, canUndo: this._strokes.length > 0, canRedo: true, alive: false });
    this.buzz();
  },

  redo() {
    if (!this._redo.length) return;
    var s = this._redo.pop();
    this._strokes.push(s);
    this.bake(s);
    this.setData({ strokes: this._strokes.length, canUndo: true, canRedo: this._redo.length > 0, alive: false });
  },

  clearAll() {
    if (!this._strokes.length) return;
    var self = this;
    wx.showModal({
      title: '清空画布',
      content: '这一幅还没保存，确定要重新开始吗？',
      confirmText: '清空',
      confirmColor: '#D9695F',
      success: function (r) {
        if (!r.confirm) return;
        self._strokes = [];
        self._redo = [];
        self._used = [];
        self._sparks = [];
        self.rebuild();
        self.setData({ strokes: 0, canUndo: false, canRedo: false, alive: false, hint: true });
      }
    });
  },

  /* ---------------- 工具面板 ---------------- */

  togglePanel(e) {
    var k = e.currentTarget.dataset.k;
    this.setData({ panel: this.data.panel === k ? '' : k });
  },

  closePanel() {
    this.setData({ panel: '' });
  },

  pickBrush(e) {
    var id = e.currentTarget.dataset.id;
    var b = brushOf(id);
    this.setData({ brush: id, brushName: b.name, size: b.size });
    this.buzz();
  },

  pickColor(e) {
    var hex = e.currentTarget.dataset.hex;
    this.setData({ color: hex, colorName: colorNameOf(hex) });
    this.buzz();
  },

  pickGroup(e) {
    this.setData({ pGroup: Number(e.currentTarget.dataset.i) });
  },

  onSize(e) {
    this.setData({ size: e.detail.value });
  },

  pickScene(e) {
    this.switchScene(e.currentTarget.dataset.id);
  },

  switchScene(id, silent) {
    var sc = sceneOf(id);
    var dark = sc.id !== 'paper';
    this._sceneBg = sc.bg;
    this.setData({
      sceneId: sc.id,
      sceneInfo: sc,
      dark: dark
    });
    this.resetAmbient();
    if (!silent) {
      this.buzz();
      this.playSceneAudio();
    }
    if (this.data.alive) this.setData({ alive: false });
  },

  /* 让画作“活”一下：画布轻微呼吸 + 光点浮动 */
  toggleAlive() {
    if (!this._strokes.length) {
      wx.showToast({ title: '先画点什么，再让它活起来', icon: 'none' });
      return;
    }
    var next = !this.data.alive;
    this.setData({ alive: next, panel: '' });
    if (next) {
      this.buzz();
      wx.showToast({ title: '画作正在轻轻呼吸', icon: 'none' });
    }
  },

  clearMoodChip() {
    this.setData({ moodChip: '' });
  },

  /* ---------------- 预设（心情画签 / 场景） ---------------- */

  consumePreset() {
    var p = app.globalData.preset;
    if (!p) return;
    app.globalData.preset = null;
    if (p.scene) this.switchScene(p.scene, true);
    if (p.brush) {
      var b = brushOf(p.brush);
      this.setData({ brush: b.id, brushName: b.name, size: b.size });
    }
    if (p.palette && p.palette.length) {
      var cols = p.palette.map(function (hex) { return { hex: hex, name: colorNameOf(hex) }; });
      var groups = this.data.groups.slice();
      var idx = -1;
      for (var i = 0; i < groups.length; i++) if (groups[i].key === 'preset') idx = i;
      if (idx >= 0) groups[idx] = { key: 'preset', name: '本次画签', colors: cols };
      else groups = [{ key: 'preset', name: '本次画签', colors: cols }].concat(groups);
      var hex = cols[Math.min(1, cols.length - 1)].hex;
      this.setData({ groups: groups, pGroup: 0, color: hex, colorName: colorNameOf(hex) });
    }
    if (p.mood) {
      var m = null;
      for (var k = 0; k < data.MOODS.length; k++) if (data.MOODS[k].id === p.mood) m = data.MOODS[k];
      if (m) this.setData({ moodChip: '来自「' + m.name + '」画签 · ' + m.quote });
    }
  },

  /* ---------------- 场景音 ---------------- */

  playSceneAudio() {
    this.stopSceneAudio();
    if (!store.setting('sound')) return;
    var sc = this.data.sceneInfo;
    if (!sc || !sc.audio) return;
    try {
      var a = wx.createInnerAudioContext();
      a.src = sc.audio;
      a.loop = true;
      a.volume = 0.5;
      a.play();
      this._audio = a;
    } catch (e) {}
  },

  stopSceneAudio() {
    if (this._audio) {
      try { this._audio.stop(); this._audio.destroy(); } catch (e) {}
      this._audio = null;
    }
  },

  /* ---------------- 完成：生成草稿并去成画页 ---------------- */

  finish() {
    var self = this;
    if (!this._strokes.length) {
      wx.showToast({ title: '画布还是空的，先画一笔吧', icon: 'none' });
      return;
    }
    if (this.data.alive) this.setData({ alive: false });
    var used = this._used.length ? this._used.slice(-3) : [this.data.color];
    while (used.length < 3) used.push(used[used.length - 1]);
    var emo = emotion.analyze({ colors: used, seed: this._strokes.length });
    var draft = {
      title: '',
      scene: this.data.sceneId,
      sceneName: this.data.sceneInfo.name,
      brush: this.data.brush,
      brushName: this.data.brushName,
      colors: used,
      strokes: this._strokes.length,
      cover: '',
      emotion: emo
    };
    this.makeCover(function (dataUrl) {
      draft.cover = dataUrl || '';
      app.globalData.draft = draft;
      self.stopSceneAudio();
      wx.navigateTo({ url: '/pages/review/review' });
    });
  },

  /** 用 #thumb 小画布压缩一张 360×432 的封面，避免封面把本地存储撑爆 */
  makeCover(cb) {
    var self = this;
    try {
      this.createSelectorQuery().select('#thumb').fields({ node: true, size: true }).exec(function (res) {
        if (!res || !res[0] || !res[0].node || !self._cv) { cb(''); return; }
        try {
          var tc = res[0].node;
          var tctx = tc.getContext('2d');
          tc.width = 360;
          tc.height = 432;
          // 主画布按 cover 裁切后再缩小
          var w = self._w, h = self._h;
          var tw = 360, th = 432;
          var scale = Math.max(tw / w, th / h);
          var sw = tw / scale, sh = th / scale;
          var sx = (w - sw) / 2, sy = (h - sh) / 2;
          tctx.fillStyle = self._sceneBg;
          tctx.fillRect(0, 0, tw, th);
          tctx.drawImage(self._cv, sx * self._dpr, sy * self._dpr, sw * self._dpr, sh * self._dpr, 0, 0, tw, th);
          var url = tc.toDataURL('image/jpeg', 0.62);
          cb(url || '');
        } catch (e1) { cb(''); }
      });
    } catch (e) { cb(''); }
  }
});
