const store = require('../../utils/store');
const util = require('../../utils/util');

Page({
  data: {
    tab: 'upcoming',
    tabs: [
      { k: 'upcoming', n: '待出行' },
      { k: 'done', n: '已完成' },
      { k: 'canceled', n: '已退票' }
    ],
    upcoming: [],
    done: [],
    canceled: [],
    current: [],
    stat: { count: 0, km: 0 },
    empty: false
  },

  onShow() {
    this.load();
  },

  load() {
    const now = Date.now();
    const orders = store.getOrders();
    const upcoming = [];
    const done = [];
    const canceled = [];
    let km = 0;

    orders.forEach(function (o) {
      const d = util.parseDate(o.date);
      const t = String(o.depart).split(':').map(Number);
      d.setHours(t[0], t[1], 0, 0);
      const departed = d.getTime() < now - 60000;

      const item = Object.assign({}, o);
      item.dateShort = util.mdOf(o.date);
      item.week = util.weekdayOf(o.date);

      if (o.status === 'canceled') {
        canceled.push(item);
      } else if (departed || o.status === 'finished') {
        item.statusText = '已完成';
        done.push(item);
      } else {
        item.countdown = util.untilDeparture(o.date, o.depart);
        upcoming.push(item);
        km += 1200;
      }
    });

    upcoming.sort(function (a, b) {
      return util.parseDate(a.date).getTime() - util.parseDate(b.date).getTime();
    });
    done.reverse();

    this.setData({
      upcoming: upcoming,
      done: done,
      canceled: canceled,
      stat: { count: upcoming.length, km: km },
      current: this.pick(this.data.tab, upcoming, done, canceled),
      empty: this.pick(this.data.tab, upcoming, done, canceled).length === 0
    });
  },

  pick(tab, up, done, cancel) {
    if (tab === 'done') return done;
    if (tab === 'canceled') return cancel;
    return up;
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.k;
    const current = this.pick(tab, this.data.upcoming, this.data.done, this.data.canceled);
    this.setData({ tab: tab, current: current, empty: current.length === 0 });
    util.vibrate('light');
  },

  openTicket(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/ticket/ticket?id=' + id });
  },

  goSearch() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  onShareAppMessage() {
    return { title: '我的火车行程', path: '/pages/index/index' };
  }
});
