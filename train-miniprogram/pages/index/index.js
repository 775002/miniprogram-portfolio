const app = getApp();
const CFG = require('../../config');
const util = require('../../utils/util');
const store = require('../../utils/store');

Page({
  data: {
    from: '北京南',
    to: '上海虹桥',
    date: '',
    dateLabel: '',
    days: [],
    swapped: false,
    pickerShow: false,
    pickerType: 'from',
    keyword: '',
    stationList: [],
    hotLines: [],
    trip: null,
    quickEntries: CFG.quickEntries,
    services: CFG.services,
    greet: '你好'
  },

  onLoad() {
    const h = new Date().getHours();
    const greet = h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
    this.setData({ greet: greet });
    const days = util.dateList(15);
    this.setData({
      date: days[0].date,
      dateLabel: days[0].md + ' ' + days[0].week,
      stationList: CFG.STATIONS
    });
    this.refreshDays();
    this.buildHotLines();
  },

  onShow() {
    this.loadTrip();
    // 从列表页返回时，同步上次查询条件
    if (app.globalData.lastSearch) {
      const s = app.globalData.lastSearch;
      if (s.from !== this.data.from || s.to !== this.data.to || s.date !== this.data.date) {
        this.setData({ from: s.from, to: s.to, date: s.date });
        this.refreshDays();
      }
    }
  },

  /* ---------- 日期条（带每日最低价） ---------- */
  refreshDays() {
    const from = this.data.from;
    const to = this.data.to;
    const list = CFG.TRAINS.filter(function (t) { return t.from === from && t.to === to; });
    const days = util.dateList(15).map(function (d) {
      let min = 0;
      let count = list.length;
      if (list.length) {
        let m = 99999;
        list.forEach(function (t) {
          const p = util.lowestPrice(t, d.date);
          if (p < m) m = p;
        });
        min = m;
      }
      return Object.assign({}, d, {
        minPrice: min ? util.money(min) : '',
        count: count,
        active: d.date === this.data.date
      });
    }.bind(this));
    this.setData({ days: days });
  },

  /* ---------- 最近一段行程 ---------- */
  loadTrip() {
    const now = Date.now();
    const list = store.getOrders().filter(function (o) { return o.status === 'paid'; });
    let pick = null;
    list.forEach(function (o) {
      const d = util.parseDate(o.date);
      const t = String(o.depart).split(':').map(Number);
      d.setHours(t[0], t[1], 0, 0);
      if (d.getTime() > now - 3600000) {
        if (!pick || d.getTime() < util.parseDate(pick.date).getTime()) pick = o;
      }
    });
    if (pick) {
      pick.countdown = util.untilDeparture(pick.date, pick.depart);
      pick.dateText = util.mdOf(pick.date) + ' ' + util.weekdayOf(pick.date);
    }
    this.setData({ trip: pick });
  },

  /* ---------- 热门线路 ---------- */
  buildHotLines() {
    const today = util.todayStr();
    const pairs = [
      ['北京南', '上海虹桥'],
      ['上海虹桥', '杭州东'],
      ['广州南', '深圳北'],
      ['成都东', '重庆北'],
      ['北京西', '西安北'],
      ['上海虹桥', '南京南']
    ];
    const lines = pairs.map(function (p) {
      const list = CFG.TRAINS.filter(function (t) { return t.from === p[0] && t.to === p[1]; });
      let min = 0;
      list.forEach(function (t) {
        const v = util.lowestPrice(t, today);
        if (!min || v < min) min = v;
      });
      return {
        from: p[0],
        to: p[1],
        price: min ? util.money(min) : '--',
        count: list.length
      };
    });
    this.setData({ hotLines: lines });
  },

  /* ---------- 选择车站 ---------- */
  openPicker(e) {
    const type = e.currentTarget.dataset.type;
    this.setData({ pickerShow: true, pickerType: type, keyword: '', stationList: CFG.STATIONS });
    util.vibrate('light');
  },

  closePicker() {
    this.setData({ pickerShow: false });
  },

  onKeyword(e) {
    const kw = (e.detail.value || '').trim().toLowerCase();
    const list = CFG.STATIONS.filter(function (s) {
      if (!kw) return true;
      return s.name.indexOf(kw) > -1 || s.city.indexOf(kw) > -1 || s.full.indexOf(kw) === 0;
    });
    this.setData({ keyword: kw, stationList: list });
  },

  chooseStation(e) {
    const name = e.currentTarget.dataset.name;
    const type = this.data.pickerType;
    const patch = { pickerShow: false };
    if (type === 'from') {
      patch.from = name;
      if (name === this.data.to) patch.to = this.data.from;
    } else {
      patch.to = name;
      if (name === this.data.from) patch.from = this.data.to;
    }
    this.setData(patch);
    this.refreshDays();
    util.vibrate('light');
  },

  swapStation() {
    this.setData({
      from: this.data.to,
      to: this.data.from,
      swapped: !this.data.swapped
    });
    this.refreshDays();
    util.vibrate('medium');
  },

  chooseDate(e) {
    const date = e.currentTarget.dataset.date;
    this.setData({
      date: date,
      dateLabel: util.mdOf(date) + ' ' + util.weekdayOf(date)
    });
    this.refreshDays();
    util.vibrate('light');
  },

  /* ---------- 查询 ---------- */
  search() {
    if (!this.data.from || !this.data.to) {
      util.toast('请选择出发和到达车站');
      return;
    }
    if (this.data.from === this.data.to) {
      util.toast('出发站和到达站不能相同');
      return;
    }
    const payload = { from: this.data.from, to: this.data.to, date: this.data.date };
    app.globalData.lastSearch = payload;
    store.addHistory(payload);
    util.vibrate('medium');
    wx.navigateTo({
      url: '/pages/list/list?from=' + encodeURIComponent(payload.from) +
        '&to=' + encodeURIComponent(payload.to) + '&date=' + payload.date
    });
  },

  tapHotLine(e) {
    const i = e.currentTarget.dataset.index;
    const line = this.data.hotLines[i];
    this.setData({ from: line.from, to: line.to });
    this.refreshDays();
    this.search();
  },

  /* ---------- 跳转 ---------- */
  goTrips() {
    wx.switchTab({ url: '/pages/trips/trips' });
  },

  openTrip() {
    if (!this.data.trip) return;
    wx.navigateTo({ url: '/pages/ticket/ticket?id=' + this.data.trip.id });
  },

  tapQuick(e) {
    const key = e.currentTarget.dataset.key;
    const map = {
      single: '单程购票已为你选好，直接查询即可',
      return: '往返功能演示版：请先购去程，再购返程',
      transfer: '中转推荐：建议在郑州东或南京南换乘',
      student: '学生票需在「我的－乘客」中把乘客类型改为学生票'
    };
    util.toast(map[key] || '');
  },

  tapService(e) {
    const key = e.currentTarget.dataset.key;
    const tips = {
      gt: '开车前 30 分钟以上可改签，改签不收手续费',
      tk: '开车前 8 天以上退票收 5%，48 小时以上 5%，24-48 小时 10%',
      ps: '可在车站派出所办理临时身份证明，或使用 12306 App 临时身份证明',
      sw: '拨打 12306 转人工，或在小程序内提交遗失物品登记'
    };
    wx.showModal({
      title: e.currentTarget.dataset.title || '出行服务',
      content: tips[key] || '',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#2E6BE6'
    });
  },

  onShareAppMessage() {
    return {
      title: '铁路出行 · 查票订票一站搞定',
      path: '/pages/index/index',
      imageUrl: '/images/hero.jpg'
    };
  }
});
