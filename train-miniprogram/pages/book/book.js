const app = getApp();
const CFG = require('../../config');
const util = require('../../utils/util');
const store = require('../../utils/store');

Page({
  data: {
    train: null,
    date: '',
    dateText: '',
    from: '',
    to: '',
    seatType: '',
    price: 0,
    passengers: [],
    selectedIds: [],
    selectedMap: {},
    phone: '',
    insurance: false,
    insuranceFee: 20,
    total: 0,
    count: 0,
    submitting: false
  },

  onLoad(q) {
    const code = q.code || 'G1';
    const date = q.date || util.todayStr();
    const train = CFG.TRAINS.filter(function (t) { return t.code === code; })[0];
    const list = store.getPassengers();

    this.setData({
      train: train,
      date: date,
      dateText: util.mdOf(date) + ' ' + util.weekdayOf(date),
      from: decodeURIComponent(q.from || ''),
      to: decodeURIComponent(q.to || ''),
      seatType: decodeURIComponent(q.seat || '二等座'),
      price: Number(q.price || 0),
      passengers: list,
      phone: (list[0] && list[0].phone) || ''
    });
    this.calc();

    wx.setNavigationBarTitle({ title: '确认订单' });
  },

  onShow() {
    // 从乘客管理页返回时刷新
    const list = store.getPassengers();
    const ids = this.data.selectedIds.filter(function (id) {
      return list.some(function (p) { return p.id === id; });
    });
    const map = {};
    ids.forEach(function (id) { map[id] = true; });
    this.setData({ passengers: list, selectedIds: ids, selectedMap: map });
    this.calc();
  },

  calc() {
    const n = this.data.selectedIds.length;
    const ins = this.data.insurance ? this.data.insuranceFee * n : 0;
    this.setData({
      count: n,
      total: Math.round((this.data.price * n + ins) * 10) / 10
    });
  },

  togglePassenger(e) {
    const id = e.currentTarget.dataset.id;
    let ids = this.data.selectedIds.slice();
    const i = ids.indexOf(id);
    if (i > -1) ids.splice(i, 1);
    else ids.push(id);
    const map = {};
    ids.forEach(function (x) { map[x] = true; });
    this.setData({ selectedIds: ids, selectedMap: map });
    this.calc();
    util.vibrate('light');
  },

  toggleInsurance() {
    this.setData({ insurance: !this.data.insurance });
    this.calc();
    util.vibrate('light');
  },

  onPhone(e) {
    this.setData({ phone: e.detail.value });
  },

  addPassenger() {
    wx.navigateTo({ url: '/pages/passengers/passengers' });
  },

  submit() {
    if (this.data.submitting) return;

    if (!this.data.selectedIds.length) {
      util.toast('请至少选择一位乘客');
      return;
    }
    if (!/^1\d{10}$/.test(this.data.phone)) {
      util.toast('请填写 11 位手机号');
      return;
    }

    const self = this;
    wx.showModal({
      title: '确认支付',
      content: '共 ' + this.data.count + ' 人 · ' + this.data.seatType + '\n合计 ¥' + this.data.total,
      confirmText: '立即支付',
      confirmColor: '#2E6BE6',
      success: function (r) {
        if (r.confirm) self.pay();
      }
    });
  },

  pay() {
    const self = this;
    this.setData({ submitting: true });
    wx.showLoading({ title: '支付中', mask: true });

    setTimeout(function () {
      wx.hideLoading();
      const seatType = self.data.seatType;
      const order = {
        id: util.orderNo(),
        trainCode: self.data.train.code,
        type: self.data.train.type,
        trainset: self.data.train.trainset,
        from: self.data.from || self.data.train.from,
        to: self.data.to || self.data.train.to,
        date: self.data.date,
        dateText: self.data.dateText,
        depart: self.data.train.depart,
        arrive: self.data.train.arrive,
        duration: util.duration(self.data.train.depart, self.data.train.arrive).text,
        seatType: seatType,
        price: self.data.price,
        insurance: self.data.insurance,
        insuranceFee: self.data.insurance ? self.data.insuranceFee * self.data.count : 0,
        count: self.data.count,
        total: self.data.total,
        passengers: self.data.passengers.filter(function (p) {
          return self.data.selectedIds.indexOf(p.id) > -1;
        }),
        phone: self.data.phone,
        status: 'paid',
        createdAt: Date.now(),
        /* 座位信息 */
        carriage: util.pad2(2 + (util.hash(orderSeed(self.data)) % 13)),
        seatNo: makeSeatNo(seatType, util.hash(orderSeed(self.data) + 's')),
        gate: 'A' + (1 + (util.hash(orderSeed(self.data) + 'g') % 9)),
        platform: String(1 + (util.hash(orderSeed(self.data) + 'p') % 12))
      };

      store.addOrder(order);
      self.setData({ submitting: false });
      util.vibrate('heavy');

      wx.redirectTo({
        url: '/pages/ticket/ticket?id=' + order.id + '&new=1'
      });
    }, 1000);
  },

  onShareAppMessage() {
    return { title: '铁路出行', path: '/pages/index/index' };
  }
});

function orderSeed(d) {
  return d.train.code + '|' + d.date + '|' + d.phone + '|' + d.count;
}

/** 生成座位号：商务座 1-3 排 A/C/F；一等 4-6 排；二等 7-16 排 A-F */
function makeSeatNo(seatType, h) {
  let rows, letters;
  if (seatType === '商务座') { rows = 3; letters = ['A', 'C', 'F']; }
  else if (seatType === '一等座') { rows = 4; letters = ['A', 'C', 'D', 'F']; }
  else { rows = 14; letters = ['A', 'B', 'C', 'D', 'F']; }
  const row = 1 + (h % rows);
  const letter = letters[h % letters.length];
  return (row < 10 ? '0' + row : '' + row) + letter;
}
