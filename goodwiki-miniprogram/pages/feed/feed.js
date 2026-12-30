const store = require('../../utils/store.js');
const U = require('../../utils/util.js');

Page({
  data: {
    items: [],
    cur: 0,
    muted: true,
    paused: false,
    prog: 0,
    statusBarHeight: 20,
    heartAt: -1,
    heartOn: false,
    hint: true
  },

  onLoad(query) {
    const app = getApp();
    const g = (app && app.globalData) || {};
    const items = this.decorate(store.feeds());

    let cur = 0;
    const start = query && (query.i || query.id);
    if (start) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].key === start || items[i].sid === start) { cur = i; break; }
      }
    }

    this.setData({
      items: items,
      cur: cur,
      statusBarHeight: g.statusBarHeight || 20,
      hint: items.length > 1
    });

    setTimeout(() => this.setData({ hint: false }), 3600);
  },

  onShow() {
    this.syncState();
    if (this.data.items.length) this.play();
  },

  onHide() {
    this.pause();
  },

  onUnload() {
    this.pause();
  },

  /* ---------------- 数据 ---------------- */

  decorate(list) {
    return (list || []).map(function (it) {
      return Object.assign({}, it, {
        warmed: store.hasWarm(it.sid),
        collected: store.isCollected(it.sid)
      });
    });
  },

  /** 从详情页回来时，暖 / 收藏状态可能变了 */
  syncState() {
    const items = this.data.items;
    if (!items.length) return;
    const patch = {};
    let changed = false;
    items.forEach(function (it, i) {
      const w = store.hasWarm(it.sid);
      const c = store.isCollected(it.sid);
      if (w !== it.warmed) { patch['items[' + i + '].warmed'] = w; changed = true; }
      if (c !== it.collected) { patch['items[' + i + '].collected'] = c; changed = true; }
    });
    if (changed) this.setData(patch);
  },

  /** 同一个词条可能有好几张图，状态要一起变 */
  updateBySid(sid, field, value) {
    const patch = {};
    this.data.items.forEach(function (it, i) {
      if (it.sid === sid) patch['items[' + i + '].' + field] = value;
    });
    this.setData(patch);
  },

  /* ---------------- 播放控制 ---------------- */

  ctxOf(i) {
    return wx.createVideoContext('v' + i, this);
  },

  play() {
    const i = this.data.cur;
    const it = this.data.items[i];
    if (!it || it.kind !== 'video') {
      this.setData({ paused: false });
      return;
    }
    const ctx = this.ctxOf(i);
    if (ctx && ctx.play) ctx.play();
    this.setData({ paused: false });
  },

  pause() {
    const i = this.data.cur;
    const ctx = this.ctxOf(i);
    if (ctx && ctx.pause) ctx.pause();
  },

  togglePlay() {
    if (this.data.paused) {
      this.play();
    } else {
      this.pause();
      this.setData({ paused: true });
    }
  },

  toggleMute() {
    U.haptic('light');
    const muted = !this.data.muted;
    this.setData({ muted: muted }, () => {
      if (!muted) this.play();
    });
  },

  onPlay() {
    if (this.data.paused) this.setData({ paused: false });
  },

  onPause() {},

  onTime(e) {
    const d = e.detail || {};
    if (!d.duration) return;
    const now = Date.now();
    if (this._t && now - this._t < 260) return;
    this._t = now;
    this.setData({ prog: Math.min(100, (d.currentTime / d.duration) * 100) });
  },

  onSwipe(e) {
    const cur = e.detail.current;
    if (cur === this.data.cur) return;
    U.haptic('light');
    this.setData({ cur: cur, prog: 0, paused: false, hint: false, heartAt: -1 }, () => {
      // 新节点渲染要一帧，等它挂上再播
      setTimeout(() => this.play(), 90);
    });
  },

  /* ---------------- 交互 ---------------- */

  noop() {},

  onTap(e) {
    const now = Date.now();
    const i = Number(e.currentTarget.dataset.i);
    if (i !== this.data.cur) return;

    if (now - (this._last || 0) < 300) {
      this._last = 0;
      this.doubleWarm(i);
      return;
    }
    this._last = now;
    setTimeout(() => {
      if (this._last === now) this.togglePlay();
    }, 300);
  },

  doubleWarm(i) {
    const it = this.data.items[i];
    if (!it) return;

    this.setData({ heartAt: i });
    setTimeout(() => this.setData({ heartOn: true }), 20);
    setTimeout(() => this.setData({ heartAt: -1, heartOn: false }), 900);

    this.doWarm(it.sid);
  },

  onWarm(e) {
    const key = e.currentTarget.dataset.key;
    const it = this.data.items.find(function (x) { return x.key === key; });
    if (!it) return;
    this.doWarm(it.sid);
  },

  doWarm(sid) {
    const r = store.warm(sid);
    if (!r.added) {
      U.haptic('light');
      this.updateBySid(sid, 'warmed', true);
      U.toast('已经暖过了，它会记得');
      return;
    }

    U.haptic('medium');
    const it = this.data.items.find(function (x) { return x.sid === sid; });
    const next = (it && it.warmth ? it.warmth : 0) + 1;

    const patch = {};
    this.data.items.forEach(function (x, i) {
      if (x.sid !== sid) return;
      patch['items[' + i + '].warmed'] = true;
      patch['items[' + i + '].warmth'] = next;
      patch['items[' + i + '].warmthText'] = U.warmText(next);
    });
    this.setData(patch);
  },

  onCollect(e) {
    const key = e.currentTarget.dataset.key;
    const it = this.data.items.find(function (x) { return x.key === key; });
    if (!it) return;

    const r = store.toggleCollect(it.sid);
    U.haptic('light');
    this.updateBySid(it.sid, 'collected', r.on);
    U.toast(r.on ? '收进拾光罐了' : '从罐子里取出来了');
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/detail/detail?id=' + id });
  },

  goBack() {
    wx.navigateBack({
      delta: 1,
      fail() { wx.switchTab({ url: '/pages/index/index' }); }
    });
  },

  onShareAppMessage(e) {
    const id = (e && e.target && e.target.dataset && e.target.dataset.id) || '';
    let it = this.data.items[this.data.cur];
    if (id) {
      const hit = this.data.items.find(function (x) { return x.sid === id; });
      if (hit) it = hit;
    }
    if (!it) {
      return { title: '佳事百科 · 今天也有一条好事发生', path: '/pages/index/index', imageUrl: '/images/share.jpg' };
    }
    return {
      title: it.title + ' · 佳事百科影像',
      path: '/pages/detail/detail?id=' + it.sid,
      imageUrl: it.mine ? '/images/share.jpg' : it.poster
    };
  }
});
