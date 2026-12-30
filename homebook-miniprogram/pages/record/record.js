const api = require('../../common/api.js');
const data = require('../../common/data.js');
const smart = require('../../common/smart.js');
const theme = require('../../common/theme.js');
const store = require('../../common/store.js');
const util = require('../../common/util.js');

Page({
  data: {
    type: 'out',
    cats: [],
    cat: '',
    catName: '',
    amount: '',
    amountText: '0',
    note: '',
    date: '',
    dateLabel: '今天',
    quick: [],
    books: [],
    book: 'b1',
    bookName: '家庭日常',
    smart: '',
    rec: false,
    scanning: false,
    receipt: smart.RECEIPT,
    saving: false,
    editing: false,
    editId: '',
    voiceText: ''
  },

  onLoad(options) {
    const t = util.dateStr(new Date());
    const quick = [0, 1, 2].map(function (i) {
      const d = util.dateStr(new Date(Date.now() - i * 86400000));
      return { date: d, label: i === 0 ? '今天' : i === 1 ? '昨天' : '前天' };
    });
    const books = store.state().books.filter(function (b) { return !b.archived; }).map(function (b) {
      return { id: b.id, name: b.name };
    });
    this.setData({ date: t, dateLabel: '今天', quick: quick, books: books, cats: this.catsOf('out') });
    this._voiceIdx = Math.floor(Math.random() * smart.VOICE.length);

    if (options && options.id) {
      this.loadForEdit(options.id);
    } else if (options && options.voice) {
      const self = this;
      setTimeout(function () { self.recognize(); }, 380);
    } else if (options && options.scan) {
      const self = this;
      setTimeout(function () { self.scan(); }, 380);
    }
  },

  onShow() { theme.apply(this, -1); },

  catsOf(type) {
    return data.CATS.filter(function (c) { return c.kind === type; });
  },

  loadForEdit(id) {
    const self = this;
    api.getBill(id).then(function (r) {
      if (!r.bill) {
        wx.showToast({ title: '这笔账不在了', icon: 'none' });
        setTimeout(function () { wx.navigateBack(); }, 600);
        return;
      }
      const b = r.bill;
      self.setData({
        editing: true, editId: id,
        type: b.type, cats: self.catsOf(b.type), cat: b.cat, catName: b.catName,
        amount: String(b.amount), amountText: String(b.amount),
        note: b.note, date: b.date, dateLabel: util.dayLabel(b.date),
        book: b.book, bookName: b.bookName
      });
      wx.setNavigationBarTitle({ title: '改一笔' });
    });
  },

  setType(e) {
    const v = e.currentTarget.dataset.v;
    if (v === this.data.type) return;
    const keep = this.data.cat && data.catOf(this.data.cat) && data.catOf(this.data.cat).kind === v;
    this.setData({ type: v, cats: this.catsOf(v), cat: keep ? this.data.cat : '', catName: keep ? this.data.catName : '' });
    if (wx.vibrateShort && store.setting('haptic')) wx.vibrateShort({ type: 'light' });
  },

  pickCat(e) {
    const id = e.currentTarget.dataset.id;
    const c = data.catOf(id);
    this.setData({ cat: id, catName: c ? c.name : '' });
    if (wx.vibrateShort && store.setting('haptic')) wx.vibrateShort({ type: 'light' });
  },

  /* ---------- 数字键盘 ---------- */
  key(e) {
    const k = e.currentTarget.dataset.k;
    let a = this.data.amount || '';
    if (k === 'del') a = a.slice(0, -1);
    else if (k === 'clear') a = '';
    else if (k === 'today') {
      const t = util.dateStr(new Date());
      this.setData({ date: t, dateLabel: '今天' });
      return;
    } else if (k === '.') {
      if (a.indexOf('.') >= 0 || a === '') a = a === '' ? '0.' : a;
      else a = a + '.';
    } else {
      const dot = a.indexOf('.');
      if (dot >= 0 && a.length - dot > 2) return;
      if (dot < 0 && a.replace('.', '').length >= 8) return;
      if (a === '0') a = k;
      else a = a + k;
    }
    if (a !== '' && a !== '0.' && Number(a) === 0 && k === '0') a = a;
    this.setData({ amount: a, amountText: a === '' ? '0' : a });
    if (wx.vibrateShort && store.setting('haptic')) wx.vibrateShort({ type: 'light' });
  },

  onNote(e) { this.setData({ note: e.detail.value }); },

  pickDate(e) {
    const d = e.currentTarget.dataset.d;
    this.setData({ date: d, dateLabel: util.dayLabel(d) });
  },

  onDate(e) {
    const d = e.detail.value;
    this.setData({ date: d, dateLabel: util.dayLabel(d) });
  },

  pickBook(e) {
    const id = e.currentTarget.dataset.id;
    const b = data.bookOf(store.state().books, id);
    if (b) this.setData({ book: id, bookName: b.name });
  },

  /* ---------- 智能录入 ---------- */
  applySmart(p, from) {
    const cat = data.catOf(p.cat) || data.catOf(p.type === 'in' ? 'other_in' : 'other');
    this.setData({
      amount: String(p.amount || ''),
      amountText: p.amount ? String(p.amount) : '0',
      cat: cat.id,
      catName: cat.name,
      type: p.type,
      cats: this.catsOf(p.type),
      date: p.date,
      dateLabel: util.dayLabel(p.date),
      note: p.note || '',
      smart: from
    });
    wx.showToast({ title: '已经帮你填好了', icon: 'none', duration: 1200 });
    if (wx.vibrateShort && store.setting('haptic')) wx.vibrateShort({ type: 'light' });
  },

  clearSmart() { this.setData({ smart: '' }); },

  voiceStart() {
    const self = this;
    this.setData({ rec: true });
    if (wx.vibrateShort && store.setting('haptic')) wx.vibrateShort({ type: 'light' });
    this._vTimer = setTimeout(function () {
      if (self.data.rec) self.recognize();
    }, 1100);
  },

  voiceEnd() {
    if (this._vTimer) clearTimeout(this._vTimer);
    if (!this.data.rec) return;
    this.recognize();
  },

  recognize() {
    if (this._done) return;
    this._done = true;
    const self = this;
    const text = smart.VOICE[this._voiceIdx % smart.VOICE.length];
    this._voiceIdx += 1;
    this.setData({ rec: false, voiceText: text });
    const p = smart.parse(text);
    setTimeout(function () {
      self._done = false;
      self.applySmart(p, '语音识别：' + text);
    }, 320);
  },

  /* ---------- 小票识别 ---------- */
  scan() {
    const self = this;
    this.setData({ scanning: true });
    this._scanTimer = setTimeout(function () {
      const r = smart.RECEIPT;
      const now = new Date();
      self.setData({ scanning: false });
      self.applySmart({
        amount: r.total,
        cat: r.cat,
        type: 'out',
        date: util.dateStr(now),
        note: r.shop.replace(' · 中关村店', '') + ' · ' + r.items.length + ' 件商品'
      }, '小票识别：' + r.shop + ' ' + r.items.length + ' 件商品，合计 ¥' + r.total);
      self._done = false;
    }, 1700);
  },

  closeScan() {
    if (this._scanTimer) clearTimeout(this._scanTimer);
    this.setData({ scanning: false });
  },

  /* ---------- 保存 / 删除 ---------- */
  save() {
    const self = this;
    if (this.data.saving) return;
    const amt = Number(this.data.amount);
    if (!(amt > 0)) {
      wx.showToast({ title: '先输入金额', icon: 'none' });
      return;
    }
    if (!this.data.cat) {
      wx.showToast({ title: '选一个分类吧', icon: 'none' });
      return;
    }
    const payload = {
      amount: amt, cat: this.data.cat, date: this.data.date,
      note: this.data.note || this.data.catName, book: this.data.book, by: 'u1'
    };
    const p = this.data.editing ? api.updateBill(this.data.editId, payload) : api.addBill(payload);
    p.then(function (r) {
      if (!r.ok) {
        wx.showToast({ title: r.msg || '保存失败', icon: 'none' });
        return;
      }
      self.setData({ saving: true });
      if (wx.vibrateShort && store.setting('haptic')) wx.vibrateShort({ type: 'medium' });
      setTimeout(function () {
        wx.navigateBack({
          complete: function () {
            self.setData({ saving: false });
          }
        });
      }, 760);
    });
  },

  remove() {
    const self = this;
    wx.showModal({
      title: '删掉这笔账？',
      content: '删除后不可恢复。',
      confirmText: '删除',
      confirmColor: '#C56F63',
      success: function (r) {
        if (!r.confirm) return;
        api.deleteBill(self.data.editId).then(function (res) {
          wx.showToast({ title: res.ok ? '已删除' : '删除失败', icon: 'none' });
          setTimeout(function () { wx.navigateBack(); }, 500);
        });
      }
    });
  }
});
