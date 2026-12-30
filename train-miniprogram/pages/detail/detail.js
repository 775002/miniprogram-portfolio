const app = getApp();
const CFG = require('../../config');
const util = require('../../utils/util');

Page({
  data: {
    train: null,
    from: '',
    to: '',
    date: '',
    dateText: '',
    seats: [],
    picked: '',
    pickedSeat: null,
    showStops: true,
    durationText: ''
  },

  onLoad(q) {
    const code = q.code || 'G1';
    const date = q.date || util.todayStr();
    const train = CFG.TRAINS.filter(function (t) { return t.code === code; })[0];
    if (!train) {
      util.toast('车次不存在');
      return;
    }
    const seats = util.buildSeats(train, date);
    const du = util.duration(train.depart, train.arrive);

    // 经停站加工：停留时长
    const stops = train.stops.map(function (s, i) {
      const isFirst = i === 0;
      const isLast = i === train.stops.length - 1;
      let stay = '';
      if (!isFirst && !isLast && s[1] && s[2]) {
        const m = util.timeToMin(s[2]) - util.timeToMin(s[1]);
        stay = m > 0 ? '停 ' + m + ' 分' : '';
      }
      return {
        name: s[0],
        arrive: s[1],
        depart: s[2],
        isFirst: isFirst,
        isLast: isLast,
        stay: stay
      };
    });

    wx.setNavigationBarTitle({ title: train.code + ' 次' });

    this.setData({
      train: Object.assign({}, train, { stops: stops }),
      from: decodeURIComponent(q.from || train.from),
      to: decodeURIComponent(q.to || train.to),
      date: date,
      dateText: util.mdOf(date) + ' ' + util.weekdayOf(date),
      seats: seats,
      durationText: du.text
    });
  },

  pickSeat(e) {
    const type = e.currentTarget.dataset.type;
    const seat = this.data.seats.filter(function (s) { return s.type === type; })[0];
    if (!seat || !seat.available) {
      util.toast('该席别已售完');
      return;
    }
    this.setData({ picked: type, pickedSeat: seat });
    util.vibrate('light');
  },

  toggleStops() {
    this.setData({ showStops: !this.data.showStops });
  },

  book() {
    if (!this.data.picked || !this.data.pickedSeat) {
      util.toast('请先选择席别');
      return;
    }
    const t = this.data.train;
    const seat = this.data.pickedSeat;
    wx.navigateTo({
      url: '/pages/book/book?code=' + t.code +
        '&date=' + this.data.date +
        '&seat=' + encodeURIComponent(seat.type) +
        '&price=' + seat.price +
        '&from=' + encodeURIComponent(this.data.from) +
        '&to=' + encodeURIComponent(this.data.to)
    });
  },

  onShareAppMessage() {
    return {
      title: this.data.train ? this.data.train.code + ' ' + this.data.from + '→' + this.data.to : '车次详情',
      path: '/pages/index/index'
    };
  }
});
