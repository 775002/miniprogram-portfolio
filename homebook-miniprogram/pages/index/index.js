const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const store = require('../../common/store.js');
const canvas = require('../../common/canvas.js');
const chart = require('../../common/chart.js');

Page({
  data: {
    loading: true,
    greeting: '',
    dateLine: '',
    monthTitle: '',
    summary: { balanceParts: { int: '0', dec: '00' }, incomeText: '0', expenseText: '0', count: 0 },
    budget: { pct: 0, leftText: '0', over: false, near: false },
    books: [],
    today: { spent: 0, count: 0 },
    recent: [],
    week: [],
    tip: '',
    syncText: '刚刚'
  },

  onLoad() {
    this.setData({ greeting: require('../../common/util.js').greeting() });
    this.load();
  },

  onShow() {
    theme.apply(this, 0);
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(function () { wx.stopPullDownRefresh(); });
  },

  load() {
    const self = this;
    return api.getHome().then(function (d) {
      self.setData({
        loading: false,
        greeting: d.greeting,
        dateLine: d.dateLine,
        monthTitle: d.monthTitle,
        summary: d.summary,
        budget: d.budget,
        books: d.books,
        today: d.today,
        todayText: api.moneySmart(d.today.spent),
        recent: d.recent,
        week: d.week,
        weekMax: api.moneySmart(d.weekMax),
        tip: require('../../common/data.js').TIPS[(new Date().getDate()) % 6]
      });
      self.drawSpark();
    });
  },

  drawSpark() {
    const values = (this.data.week || []).map(function (w) { return w.value; });
    if (!values.length) return;
    const motion = store.setting('motion');
    canvas.fit(this, '#spark', function (ctx, w, h) {
      const n = values.length;
      const gap = 7;
      const bw = (w - gap * (n - 1)) / n;
      let max = 1;
      values.forEach(function (v) { if (v > max) max = v; });
      const prog = motion === 'off' ? 1 : 1;
      for (let i = 0; i < n; i++) {
        const bh = Math.max(4, (values[i] / max) * (h - 8) * prog);
        const x = i * (bw + gap);
        const y = h - bh;
        chart.roundRect(ctx, x, y, bw, bh, Math.min(bw / 2, 5));
        ctx.fillStyle = i === n - 1 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.42)';
        ctx.fill();
      }
    });
  },

  goRecordVoice() { wx.navigateTo({ url: '/pages/record/record?voice=1' }); },
  goRecordScan() { wx.navigateTo({ url: '/pages/record/record?scan=1' }); },
  goRecord() { wx.navigateTo({ url: '/pages/record/record' }); },
  goLedger() { wx.switchTab({ url: '/pages/ledger/ledger' }); },
  goStats() { wx.switchTab({ url: '/pages/stats/stats' }); },
  goFamily() { wx.switchTab({ url: '/pages/family/family' }); },
  goBooks() { wx.navigateTo({ url: '/pages/books/books' }); },
  goBudget() { wx.navigateTo({ url: '/pages/budget/budget' }); },
  goDetail(e) { wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id }); },

  onShareAppMessage() {
    return { title: '合记 · 一家人的钱，一起记得轻', path: '/pages/index/index' };
  }
});
