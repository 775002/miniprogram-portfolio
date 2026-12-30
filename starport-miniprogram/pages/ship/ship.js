const app = getApp();
const api = require('../../common/api.js');
const data = require('../../common/data.js');
const util = require('../../common/util.js');
const theme = require('../../common/theme.js');

function buildSlots(cur) {
  return data.SLOTS.map(function (s, i) {
    var d = i - cur;
    var style;
    if (d === 0) {
      style = 'transform: translateZ(40rpx) rotateY(0deg) scale(1); opacity:1;';
    } else if (Math.abs(d) === 1) {
      style = 'transform: translateZ(-60rpx) rotateY(' + (d > 0 ? -42 : 42) + 'deg) scale(0.86); opacity:0.72;';
    } else if (Math.abs(d) === 2) {
      style = 'transform: translateZ(-120rpx) rotateY(' + (d > 0 ? -56 : 56) + 'deg) scale(0.76); opacity:0.36;';
    } else {
      style = 'transform: translateZ(-180rpx) rotateY(' + (d > 0 ? -64 : 64) + 'deg) scale(0.7); opacity:0.14;';
    }
    return {
      id: s.id, day: s.day, range: s.range, tag: s.tag, fee: s.fee, note: s.note, style: style
    };
  });
}

Page({
  data: {
    source: 'manual',
    cats: data.CATEGORIES,
    packs: data.PACKS,
    slotsView: buildSlots(0),
    slotIndex: 0,
    slotId: 's1',
    dims: null,
    form: {
      from: null,
      to: null,
      kind: 'digital',
      kindName: '数码电子',
      itemName: '',
      weight: 1,
      value: 0,
      packaging: 'box',
      packagingName: '标准纸箱',
      insured: false,
      insuredValue: 0,
      note: ''
    },
    quote: null,
    linesView: [],
    subtotalText: '0',
    chargeText: '1',
    priceText: '--',
    quoteLoading: false
  },

  onLoad(query) {
    this._seq = 0;
    if (query && query.source) this.setData({ source: query.source });
    this.loadAddresses();
    this.refreshQuote();
  },

  onShow() {
    theme.apply(this, 1);
    this.loadAddresses();

    // 从 AR 扫描页带回来的识别结果
    var t = app.globalData.tempOrder;
    if (t) {
      app.globalData.tempOrder = null;
      this.setData({
        source: 'ar',
        dims: t.dims || null,
        'form.kind': t.kind,
        'form.kindName': t.kindName,
        'form.itemName': t.itemName,
        'form.weight': t.weight,
        'form.value': t.value,
        'form.packaging': t.packaging,
        'form.packagingName': t.packagingName,
        'form.insured': true,
        'form.insuredValue': t.value
      });
      wx.showToast({ title: '已按 AR 识别结果填好', icon: 'none', duration: 1500 });
      this.refreshQuote();
    }

    // 从首页快捷入口带过来的时段
    var p = app.globalData.preset;
    if (p && p.slotId) {
      app.globalData.preset = null;
      var idx = 0;
      for (var i = 0; i < data.SLOTS.length; i++) {
        if (data.SLOTS[i].id === p.slotId) idx = i;
      }
      this.setData({ slotIndex: idx, slotId: p.slotId, slotsView: buildSlots(idx) });
      this.refreshQuote();
    }
  },

  loadAddresses() {
    var self = this;
    api.getAddresses().then(function (list) {
      if (!self.data.form.from && list.length) {
        var def = list[0];
        for (var i = 0; i < list.length; i++) {
          if (list[i].isDefault) def = list[i];
        }
        self.setData({ 'form.from': def });
        self.refreshQuote();
      }
    });
  },

  refreshQuote() {
    var self = this;
    var f = this.data.form;
    var seq = ++this._seq;
    this.setData({ quoteLoading: true });
    api.getQuote({
      fromCity: f.from ? f.from.city : '广州市',
      toCity: f.to ? f.to.city : '深圳市',
      weight: f.weight,
      dims: this.data.dims,
      packaging: f.packaging,
      insuredValue: f.insured ? f.insuredValue : 0,
      slotId: this.data.slotId
    }).then(function (res) {
      if (seq !== self._seq) return;
      var lines = res.lines.map(function (l) {
        return { k: l.k, note: l.note, vText: util.price(l.v) };
      });
      self.setData({
        quote: res,
        linesView: lines,
        subtotalText: util.price(res.subtotal),
        chargeText: util.price(res.chargeWeight),
        priceText: util.price(res.total),
        quoteLoading: false
      });
    }).catch(function () {
      if (seq !== self._seq) return;
      self.setData({ quoteLoading: false });
    });
  },

  pickAddr(type) {
    var self = this;
    var url = '/pages/address/address?pick=1&title=' + encodeURIComponent(type === 'from' ? '选择寄件人' : '选择收件人');
    wx.navigateTo({
      url: url,
      events: {
        select: function (addr) {
          var patch = {};
          patch['form.' + type] = addr;
          self.setData(patch);
          self.refreshQuote();
        }
      }
    });
  },

  pickFrom() {
    this.pickAddr('from');
  },

  pickTo() {
    this.pickAddr('to');
  },

  onKind(e) {
    var id = e.currentTarget.dataset.id;
    var name = e.currentTarget.dataset.name;
    this.setData({ 'form.kind': id, 'form.kindName': name });
  },

  onItemInput(e) {
    this.setData({ 'form.itemName': e.detail.value });
  },

  onMinus() {
    var w = this.data.form.weight;
    if (w <= 0.5) {
      wx.showToast({ title: '最小 0.5kg', icon: 'none' });
      return;
    }
    this.setData({ 'form.weight': Math.round((w - 0.5) * 10) / 10 });
    this.refreshQuote();
  },

  onPlus() {
    var w = this.data.form.weight;
    if (w >= 30) {
      wx.showToast({ title: '超过 30kg 请联系客服', icon: 'none' });
      return;
    }
    this.setData({ 'form.weight': Math.round((w + 0.5) * 10) / 10 });
    this.refreshQuote();
  },

  onPack(e) {
    var id = e.currentTarget.dataset.id;
    var name = e.currentTarget.dataset.name;
    this.setData({ 'form.packaging': id, 'form.packagingName': name });
    this.refreshQuote();
  },

  onInsured(e) {
    var on = e.detail.value;
    var patch = { 'form.insured': on };
    if (on && !this.data.form.insuredValue) {
      patch['form.insuredValue'] = 200;
    }
    this.setData(patch);
    this.refreshQuote();
  },

  onInsuredInput(e) {
    var v = Number(e.detail.value) || 0;
    if (v > 50000) v = 50000;
    this.setData({ 'form.insuredValue': v });
    this.refreshQuote();
  },

  onNoteInput(e) {
    this.setData({ 'form.note': e.detail.value });
  },

  onSlotChange(e) {
    var idx = e.detail.current;
    this.setData({
      slotIndex: idx,
      slotId: data.SLOTS[idx].id,
      slotsView: buildSlots(idx)
    });
    this.refreshQuote();
    try {
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
    } catch (err) {}
  },

  next() {
    var f = this.data.form;
    if (!f.from) {
      wx.showToast({ title: '请选择寄件人', icon: 'none' });
      return;
    }
    if (!f.to) {
      wx.showToast({ title: '请选择收件人', icon: 'none' });
      return;
    }
    if (!this.data.quote) {
      wx.showToast({ title: '费用计算中，请稍候', icon: 'none' });
      return;
    }
    var slot = data.SLOTS[this.data.slotIndex];
    app.globalData.quotePayload = {
      from: {
        name: f.from.name, phone: f.from.phone, city: f.from.city, detail: f.from.detail
      },
      to: {
        name: f.to.name, phone: f.to.phone, city: f.to.city, detail: f.to.detail
      },
      item: {
        kind: f.kind,
        kindName: f.kindName,
        name: (f.itemName || '').trim() || f.kindName + '包裹',
        weight: f.weight,
        value: f.value || (f.insured ? f.insuredValue : 0),
        packaging: f.packaging,
        packagingName: f.packagingName,
        insured: f.insured ? f.insuredValue : 0,
        dims: this.data.dims,
        dimsText: this.data.quote && this.data.dims ? (this.data.dims.l + '×' + this.data.dims.w + '×' + this.data.dims.h + 'cm') : ''
      },
      slot: { id: slot.id, day: slot.day, range: slot.range, tag: slot.tag, fee: slot.fee },
      note: f.note
    };
    wx.navigateTo({ url: '/pages/confirm/confirm' });
  }
});
