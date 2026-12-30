const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

Page({
  data: { loading: true, bill: null, missing: false },

  onLoad(options) {
    this._id = (options && options.id) || '';
  },

  onShow() {
    theme.apply(this, -1);
    this.load();
  },

  load() {
    const self = this;
    if (!this._id) { this.setData({ loading: false, missing: true }); return; }
    api.getBill(this._id).then(function (r) {
      if (!r.bill) {
        self.setData({ loading: false, missing: true });
        return;
      }
      const b = r.bill;
      b.weekText = util.weekday(b.date);
      b.fullDate = b.date + ' · ' + b.weekText;
      self.setData({ loading: false, bill: b, missing: false });
    });
  },

  edit() { wx.navigateTo({ url: '/pages/record/record?id=' + this._id }); },

  remove() {
    const self = this;
    wx.showModal({
      title: '删掉这笔账？',
      content: '删除后预算与统计会一起更新，且不可恢复。',
      confirmText: '删除',
      confirmColor: '#C56F63',
      success: function (r) {
        if (!r.confirm) return;
        api.deleteBill(self._id).then(function (res) {
          if (!res.ok) {
            wx.showToast({ title: res.msg, icon: 'none' });
            return;
          }
          wx.showToast({ title: '已删除', icon: 'none' });
          setTimeout(function () { wx.navigateBack(); }, 480);
        });
      }
    });
  },

  goBack() { wx.navigateBack(); }
});
