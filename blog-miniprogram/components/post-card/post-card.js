const util = require('../../common/util.js');

Component({
  properties: {
    item: { type: Object, value: {} },
    kw: { type: String, value: '' },
    showCover: { type: Boolean, value: true }
  },
  data: {
    tSeg: [],
    sSeg: []
  },
  observers: {
    'item, kw': function (item, kw) {
      if (!item || !item.title) return;
      this.setData({
        tSeg: util.segments(item.title, kw),
        sSeg: util.segments(item.summary, kw)
      });
    }
  },
  methods: {
    go: function () {
      if (!this.data.item || !this.data.item.id) return;
      wx.navigateTo({ url: '/pages/detail/detail?id=' + this.data.item.id });
    }
  }
});
