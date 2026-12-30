const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

Page({
  data: {
    theme: 'light',
    list: [],
    cur: {},
    total: 0,
    cardIn: false
  },

  onLoad() {
    this.load();
  },

  onShow() {
    theme.apply(this);
  },

  load() {
    var self = this;
    api.getMemories().then(function (list) {
      var arr = list.map(function (m) {
        return {
          id: m.id,
          dateText: util.formatDate(m.date, 'YYYY.MM.DD'),
          title: m.title,
          text: m.text,
          mood: m.mood || '记得',
          img: m.img || ''
        };
      });
      self.setData({ list: arr, total: arr.length });
      self.show(arr[Math.floor(Math.random() * arr.length)]);
    }).catch(function () {});
  },

  show(m) {
    var self = this;
    this.setData({ cur: m, cardIn: false });
    setTimeout(function () {
      self.setData({ cardIn: true });
    }, 40);
  },

  shuffle() {
    var list = this.data.list;
    if (list.length < 2) return;
    var curId = this.data.cur.id;
    var next = this.data.cur;
    while (next.id === curId) {
      next = list[Math.floor(Math.random() * list.length)];
    }
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light', fail: function () {} });
    this.show(next);
  },

  pick(e) {
    var id = e.currentTarget.dataset.id;
    var m = this.data.list.filter(function (x) { return x.id === id; })[0];
    if (!m || m.id === this.data.cur.id) return;
    this.show(m);
    wx.pageScrollTo({ scrollTop: 0, duration: 260 });
  }
});
