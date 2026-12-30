const CFG = require('../../config.js');
const store = require('../../utils/store.js');
const U = require('../../utils/util.js');

const TAU = Math.PI * 2;

Page({
  data: {
    statusBarHeight: 20,
    greet: '你好',
    dateLine: '',
    daily: { body: [], title: '', excerpt: '', no: '', catName: '' },
    dailyOpen: false,
    featured: [],
    films: [],
    cats: [],
    recent: [],
    total: 0
  },

  onLoad() {
    const app = getApp();
    const g = (app && app.globalData) || {};
    const hour = new Date().getHours();
    let greet = '晚上好';
    if (hour < 5) greet = '夜深了';
    else if (hour < 11) greet = '早上好';
    else if (hour < 13) greet = '中午好';
    else if (hour < 18) greet = '下午好';

    const now = U.today();
    this.setData({
      statusBarHeight: g.statusBarHeight || 20,
      greet: greet,
      dateLine: U.cnDate(now) + ' · ' + U.weekday(now) + ' · 今天也有好事发生'
    });

    this.load();
    this.initMotes();
  },

  onShow() {
    this.load();
    if (this.moteNode && !this.moteRunning) this.startMotes();
  },

  onHide() {
    this.moteRunning = false;
  },

  onUnload() {
    this.moteRunning = false;
    this.moteNode = null;
  },

  /* ---------------- 数据 ---------------- */

  load() {
    const list = store.all();
    const counts = store.catCount();

    const daily = this.data.daily && this.data.daily.id
      ? store.get(this.data.daily.id) || this.pickDaily(list)
      : this.pickDaily(list);

    this.setData({
      daily: daily,
      featured: list.filter(function (s) { return !!s.img; }).slice(0, 4),
      films: store.filmCovers(),
      cats: CFG.CATS.map(function (c) {
        return { key: c.key, name: c.name, count: counts[c.key] || 0 };
      }),
      recent: list.slice(0, 5),
      total: list.length
    });
  },

  pickDaily(list) {
    list = list || store.all();
    const seed = U.hash(U.today() + '|daily');
    return list[seed % list.length];
  },

  shuffleDaily() {
    const list = store.all();
    const cur = this.data.daily.id;
    let next = cur;
    let guard = 0;
    while (next === cur && guard < 12 && list.length > 1) {
      next = list[Math.floor(Math.random() * list.length)].id;
      guard++;
    }
    U.haptic('light');
    this.setData({
      daily: store.get(next) || this.data.daily,
      dailyOpen: false
    });
  },

  toggleDaily() {
    U.haptic('light');
    this.setData({ dailyOpen: !this.data.dailyOpen });
  },

  goDaily() {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + this.data.daily.id });
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  goCat(e) {
    const app = getApp();
    app.globalData.pendingCat = e.currentTarget.dataset.key;
    wx.switchTab({ url: '/pages/explore/explore' });
  },

  goExplore() {
    const app = getApp();
    app.globalData.pendingCat = 'all';
    wx.switchTab({ url: '/pages/explore/explore' });
  },

  goWrite() {
    wx.navigateTo({ url: '/pages/write/write' });
  },

  openFilm(e) {
    wx.navigateTo({ url: '/pages/feed/feed?i=' + e.currentTarget.dataset.key });
  },

  goFeed() {
    wx.navigateTo({ url: '/pages/feed/feed' });
  },

  goSearch() {
    wx.navigateTo({ url: '/pages/search/search' });
  },

  /* ---------------- 光尘 ---------------- */

  initMotes() {
    const q = wx.createSelectorQuery().in(this);
    q.select('#mote').fields({ node: true, size: true }).exec((res) => {
      const item = res && res[0];
      if (!item || !item.node || !item.width) {
        if ((this.moteRetry = (this.moteRetry || 0) + 1) < 6) {
          setTimeout(() => this.initMotes(), 260);
        }
        return;
      }

      const dpr = Math.min(
        (wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : 2) || 2,
        2
      );
      const w = item.width;
      const h = item.height;
      const canvas = item.node;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);

      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);

      const N = 22;
      const ps = [];
      for (let i = 0; i < N; i++) {
        ps.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 0.8 + Math.random() * 2.1,
          vy: 0.1 + Math.random() * 0.3,
          vx: (Math.random() - 0.5) * 0.16,
          a: 0.1 + Math.random() * 0.36,
          ph: Math.random() * TAU
        });
      }

      this.moteNode = canvas;
      this.moteCtx = ctx;
      this.moteW = w;
      this.moteH = h;
      this.motes = ps;
      this.startMotes();
    });
  },

  startMotes() {
    if (!this.moteNode || !this.moteCtx) return;
    if (this.moteRunning) return;
    this.moteRunning = true;

    const step = () => {
      if (!this.moteRunning) return;
      const ctx = this.moteCtx;
      const w = this.moteW;
      const h = this.moteH;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < this.motes.length; i++) {
        const p = this.motes[i];
        p.y -= p.vy;
        p.ph += 0.012;
        p.x += p.vx + Math.sin(p.ph) * 0.16;

        if (p.y < -6) {
          p.y = h + 6;
          p.x = Math.random() * w;
        }
        if (p.x < -6) p.x = w + 6;
        if (p.x > w + 6) p.x = -6;

        const alpha = p.a * (0.62 + 0.38 * Math.sin(p.ph * 1.3));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 2.8, 0, TAU);
        ctx.fillStyle = 'rgba(255, 248, 232, ' + (alpha * 0.22).toFixed(3) + ')';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.fillStyle = 'rgba(255, 252, 244, ' + alpha.toFixed(3) + ')';
        ctx.fill();
      }

      this.moteNode.requestAnimationFrame(step);
    };

    this.moteNode.requestAnimationFrame(step);
  },

  onShareAppMessage() {
    return {
      title: '佳事百科 · 今天也有一条好事发生',
      path: '/pages/index/index',
      imageUrl: '/images/share.jpg'
    };
  },

  onShareTimeline() {
    return { title: '佳事百科 · 把生活里的好事一页页收好' };
  }
});
