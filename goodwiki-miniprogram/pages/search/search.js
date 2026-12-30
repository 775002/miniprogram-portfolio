const CFG = require('../../config.js');
const store = require('../../utils/store.js');
const U = require('../../utils/util.js');

/** 把命中片段切成 [{t, hl, k}]，用于逐段高亮 */
function mark(text, kw) {
  const src = String(text || '');
  const out = [];
  if (!kw) return [{ t: src, hl: false, k: 0 }];

  const low = src.toLowerCase();
  const k = kw.toLowerCase();
  let i = 0;
  let n = 0;

  while (i < src.length) {
    const p = low.indexOf(k, i);
    if (p < 0) {
      out.push({ t: src.slice(i), hl: false, k: n++ });
      break;
    }
    if (p > i) out.push({ t: src.slice(i, p), hl: false, k: n++ });
    out.push({ t: src.slice(p, p + kw.length), hl: true, k: n++ });
    i = p + kw.length;
  }

  if (!out.length) out.push({ t: src, hl: false, k: 0 });
  return out;
}

Page({
  data: {
    statusBarHeight: 20,
    autoFocus: true,
    kw: '',
    list: [],
    history: [],
    hot: CFG.HOT
  },

  onLoad() {
    const app = getApp();
    const g = (app && app.globalData) || {};
    this.setData({
      statusBarHeight: g.statusBarHeight || 20,
      history: store.history()
    });
  },

  onInput(e) {
    this.setData({ kw: e.detail.value }, () => this.search(false));
  },

  onConfirm() {
    this.search(true);
  },

  tapWord(e) {
    this.setData({ kw: e.currentTarget.dataset.k, autoFocus: false }, () => this.search(true));
  },

  search(remember) {
    const kw = String(this.data.kw || '').trim();
    if (!kw) {
      this.setData({ list: [] });
      return;
    }

    const low = kw.toLowerCase();
    const list = store.all().filter(function (s) {
      const bag = (s.title + ' ' + s.excerpt + ' ' + s.author + ' ' + s.catName).toLowerCase();
      return bag.indexOf(low) >= 0;
    }).map(function (s) {
      return Object.assign({}, s, {
        titleParts: mark(s.title, kw),
        exParts: mark(s.excerpt, kw)
      });
    });

    this.setData({ list: list });
    if (remember) this.setData({ history: store.addHistory(kw) });
  },

  clearKw() {
    this.setData({ kw: '', list: [] });
  },

  clearHis() {
    this.setData({ history: store.clearHistory() });
    U.toast('清空了');
  },

  back() {
    wx.navigateBack({
      delta: 1,
      fail() { wx.switchTab({ url: '/pages/index/index' }); }
    });
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  goWrite() {
    wx.navigateTo({ url: '/pages/write/write' });
  }
});
