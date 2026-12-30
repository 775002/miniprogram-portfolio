const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const canvas = require('../../common/canvas.js');
const chart = require('../../common/chart.js');
const store = require('../../common/store.js');

Page({
  data: {
    loading: true,
    range: 'month',
    ranges: [
      { k: 'week', n: '周' },
      { k: 'month', n: '月' },
      { k: 'year', n: '年' }
    ],
    totalText: '0',
    count: 0,
    cats: [],
    active: -1,
    activeCat: null,
    months: [],
    assetText: '0',
    assetHi: { show: false, label: '', value: '' },
    insight: '',
    rangeText: '本月'
  },

  onLoad() {
    this._donutProg = 0;
    this.load(true);
  },

  onShow() {
    theme.apply(this, 2);
  },

  setRange(e) {
    const k = e.currentTarget.dataset.k;
    if (k === this.data.range) return;
    this.setData({ range: k, active: -1, activeCat: null });
    this.load(true);
  },

  load(animate) {
    const self = this;
    return api.getStats(this.data.range).then(function (d) {
      const labels = { week: '近 7 天', month: '本月', year: '近半年' };
      self.setData({
        loading: false, totalText: d.totalText, count: d.count, cats: d.cats,
        months: d.months.map(function (m, i) { return { label: m.label, value: m.asset, text: api.moneySmart(m.asset), i: i }; }),
        assetText: api.moneySmart(d.months[d.months.length - 1].asset),
        insight: d.insight, rangeText: labels[self.data.range] || '本月',
        assetHi: { show: false, label: '', value: '' }
      });
      self._segs = chart.segments(d.cats.map(function (c) { return c.amount; }));
      self._catData = d.cats;
      if (animate && store.setting('motion') !== 'off') {
        self.animateDonut();
      } else {
        self._donutProg = 1;
        self.drawDonut();
      }
      self.drawLine(-1);
    });
  },

  animateDonut() {
    const self = this;
    const start = Date.now();
    const dur = 700;
    function step() {
      const t = Math.min(1, (Date.now() - start) / dur);
      self._donutProg = 1 - Math.pow(1 - t, 3);
      self.drawDonut();
      if (t < 1) setTimeout(step, 16);
    }
    step();
  },

  drawDonut() {
    const self = this;
    const cats = this.data.cats;
    if (!cats.length) return;
    canvas.fit(this, '#donut', function (ctx, w, h, node, rect) {
      self._rect = rect;
      const data = cats.map(function (c) { return { value: c.amount, color: c.color }; });
      const r = Math.min(w, h) / 2 - 10;
      chart.donut(ctx, w, h, {
        data: data, active: self.data.active, progress: self._donutProg,
        r: r, inner: r * 0.64, hole: '#FBF7F1'
      });
      // 中心文字
      const cx = w / 2;
      const cy = h / 2;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7C898D';
      ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
      const act = self.data.active;
      if (act >= 0 && cats[act]) {
        ctx.fillText(cats[act].name, cx, cy - 16);
        ctx.fillStyle = '#333B40';
        ctx.font = '600 20px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(cats[act].amountText, cx, cy + 8);
        ctx.fillStyle = '#7C898D';
        ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(cats[act].pct + '% · ' + cats[act].count + ' 笔', cx, cy + 28);
      } else {
        ctx.fillText('总支出（元）', cx, cy - 16);
        ctx.fillStyle = '#333B40';
        ctx.font = '600 22px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(self.data.totalText, cx, cy + 10);
        ctx.fillStyle = '#A6B0B2';
        ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(self.data.count + ' 笔', cx, cy + 30);
      }
    });
  },

  /* ---------- 环形图触摸 ---------- */
  donutTouch(e) {
    if (!this._rect) return;
    const t = e.touches[0];
    const x = t.clientX - this._rect.left;
    const y = t.clientY - this._rect.top;
    const w = this._rect.width;
    const h = this._rect.height;
    const cx = w / 2;
    const cy = h / 2;
    const dist = Math.sqrt(Math.pow(x - cx, 2) + Math.pow(y - cy, 2));
    const R = Math.min(w, h) / 2 - 10;
    if (dist > R + 14 || dist < R * 0.58) {
      if (this.data.active !== -1) {
        this.setData({ active: -1, activeCat: null });
        this.drawDonut();
      }
      return;
    }
    const idx = chart.pick(this._segs, x, y, cx, cy);
    if (idx < 0 || idx === this.data.active) return;
    const cats = this.data.cats;
    this.setData({ active: idx, activeCat: cats[idx] || null });
    this.drawDonut();
    if (wx.vibrateShort && store.setting('haptic')) wx.vibrateShort({ type: 'light' });
  },

  donutEnd() { /* 松手保留选中，便于读数；再点空白处收起 */ },

  pickLegend(e) {
    const idx = e.currentTarget.dataset.i;
    const cats = this.data.cats;
    if (!cats[idx]) return;
    this.setData({ active: idx, activeCat: cats[idx] });
    this.drawDonut();
  },

  /* ---------- 净资产折线 ---------- */
  drawLine(hi) {
    const self = this;
    const ms = this.data.months;
    if (ms.length < 2) return;
    const values = ms.map(function (m) { return m.value; });
    canvas.fit(this, '#line', function (ctx, w, h, node, rect) {
      self._lrect = rect;
      ctx.clearRect(0, 0, w, h);
      chart.line(ctx, w, h, values, {
        padL: 6, padR: 16, padT: 16, padB: 18,
        color: '#6F9C8E', width: 2.4, hi: hi,
        fill1: 'rgba(111,156,142,0.26)', fill2: 'rgba(111,156,142,0.01)'
      });
    });
  },

  lineTouch(e) {
    const r = this._lrect;
    const ms = this.data.months;
    if (!r || !ms.length) return;
    const x = e.touches[0].clientX - r.left;
    const padL = 6;
    const padR = 16;
    const step = r.width - padL - padR;
    let idx = Math.round(((x - padL) / step) * (ms.length - 1));
    idx = Math.max(0, Math.min(ms.length - 1, idx));
    if (idx === this._hi) return;
    this._hi = idx;
    const m = ms[idx];
    this.setData({ assetHi: { show: true, label: m.label + ' 净资产', value: '¥' + m.text } });
    this.drawLine(idx);
    if (wx.vibrateShort && store.setting('haptic')) wx.vibrateShort({ type: 'light' });
  },

  lineEnd() {
    this._hi = -1;
    this.setData({ assetHi: { show: false, label: '', value: '' } });
    this.drawLine(-1);
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  goLedger() { wx.switchTab({ url: '/pages/ledger/ledger' }); }
});
