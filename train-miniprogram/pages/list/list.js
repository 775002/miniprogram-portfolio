const app = getApp();
const CFG = require('../../config');
const util = require('../../utils/util');

Page({
  data: {
    from: '',
    to: '',
    date: '',
    dateText: '',
    days: [],
    type: '全部',
    typeOptions: ['全部', '高铁', '动车'],
    period: 'all',
    periodOptions: [
      { k: 'all', n: '全天' },
      { k: 'am', n: '上午' },
      { k: 'pm', n: '下午' },
      { k: 'night', n: '晚间' }
    ],
    onlyAvail: false,
    sortBy: 'time',
    list: [],
    empty: false,
    showFilter: false
  },

  onLoad(q) {
    const from = decodeURIComponent(q.from || '北京南');
    const to = decodeURIComponent(q.to || '上海虹桥');
    const date = q.date || util.todayStr();
    const days = util.dateList(15).map(function (d) {
      return Object.assign({}, d, { active: d.date === date });
    });
    this.setData({
      from: from,
      to: to,
      date: date,
      dateText: util.mdOf(date) + ' ' + util.weekdayOf(date),
      days: days
    });
    this.compute();
  },

  /* ---------- 核心：构建 + 筛选 + 排序 ---------- */
  compute() {
    const date = this.data.date;
    const from = this.data.from;
    const to = this.data.to;

    let list = CFG.TRAINS.filter(function (t) {
      return t.from === from && t.to === to;
    }).map(function (t) {
      const seats = util.buildSeats(t, date);
      const du = util.duration(t.depart, t.arrive);
      const sellable = seats.filter(function (s) { return s.type !== '无座'; });
      const avail = sellable.filter(function (s) { return s.available; });
      const cheapest = (avail.length ? avail : sellable).reduce(function (m, s) {
        return Number(s.price) < Number(m.price) ? s : m;
      }, sellable[0]);
      return {
        code: t.code,
        type: t.type,
        depart: t.depart,
        arrive: t.arrive,
        from: t.from,
        to: t.to,
        trainset: t.trainset,
        duration: du.text,
        minutes: du.minutes,
        seats: seats,
        cheapest: cheapest ? cheapest.type + ' ¥' + cheapest.price : '',
        hasTicket: avail.length > 0,
        stockText: avail.length ? (avail[0].left < 10 ? '余票紧张' : '有票') : '无票',
        startMin: util.timeToMin(t.depart)
      };
    });

    // 车型
    if (this.data.type !== '全部') {
      list = list.filter(function (t) { return t.type === this.data.type; }.bind(this));
    }
    // 时段
    const p = this.data.period;
    if (p !== 'all') {
      list = list.filter(function (t) {
        if (p === 'am') return t.startMin < 720;
        if (p === 'pm') return t.startMin >= 720 && t.startMin < 1080;
        return t.startMin >= 1080;
      });
    }
    // 只看有票
    if (this.data.onlyAvail) {
      list = list.filter(function (t) { return t.hasTicket; });
    }
    // 排序
    const sortBy = this.data.sortBy;
    list.sort(function (a, b) {
      if (sortBy === 'price') {
        const pa = Number((a.cheapest.match(/¥([\d.]+)/) || [0, 9999])[1]);
        const pb = Number((b.cheapest.match(/¥([\d.]+)/) || [0, 9999])[1]);
        return pa - pb;
      }
      if (sortBy === 'duration') return a.minutes - b.minutes;
      return a.startMin - b.startMin;
    });

    list.forEach(function (t, i) { t.index = i; });

    this.setData({ list: list, empty: list.length === 0 });
  },

  /* ---------- 交互 ---------- */
  chooseDate(e) {
    const date = e.currentTarget.dataset.date;
    if (date === this.data.date) return;
    const days = util.dateList(15).map(function (d) {
      return Object.assign({}, d, { active: d.date === date });
    });
    this.setData({
      date: date,
      dateText: util.mdOf(date) + ' ' + util.weekdayOf(date),
      days: days
    });
    this.compute();
    util.vibrate('light');
  },

  setType(e) {
    this.setData({ type: e.currentTarget.dataset.v });
    this.compute();
  },

  setPeriod(e) {
    this.setData({ period: e.currentTarget.dataset.k });
    this.compute();
  },

  toggleAvail() {
    this.setData({ onlyAvail: !this.data.onlyAvail });
    this.compute();
    util.vibrate('light');
  },

  setSort(e) {
    this.setData({ sortBy: e.currentTarget.dataset.v });
    this.compute();
  },

  swapOD() {
    const from = this.data.to;
    const to = this.data.from;
    this.setData({ from: from, to: to });
    this.compute();
    util.vibrate('medium');
  },

  openDetail(e) {
    const code = e.currentTarget.dataset.code;
    wx.navigateTo({
      url: '/pages/detail/detail?code=' + code +
        '&from=' + encodeURIComponent(this.data.from) +
        '&to=' + encodeURIComponent(this.data.to) +
        '&date=' + this.data.date
    });
  },

  backHome() {
    wx.navigateBack({
      fail: function () { wx.switchTab({ url: '/pages/index/index' }); }
    });
  },

  onShareAppMessage() {
    return {
      title: this.data.from + ' → ' + this.data.to + ' 车票查询',
      path: '/pages/index/index'
    };
  }
});
