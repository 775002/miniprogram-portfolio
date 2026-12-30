const api = require('../../common/api.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    loading: true,
    totalText: '0', spentText: '0', leftText: '0', pct: 0, over: false, near: false,
    cats: [], history: [], monthTitle: '',
    editing: false, inputTotal: '', presets: ['5000', '6000', '8000']
  },

  onShow() {
    theme.apply(this, -1);
    this.load();
  },

  load() {
    const self = this;
    return api.getBudget().then(function (d) {
      self.setData({
        loading: false, totalText: d.totalText, spentText: d.spentText, leftText: d.leftText,
        pct: d.pct, over: d.over, near: d.near, cats: d.cats, history: d.history,
        monthTitle: d.monthTitle
      });
    });
  },

  openEdit() { this.setData({ editing: true, inputTotal: String(this.data.totalText).replace(/,/g, '') }); },
  closeEdit() { this.setData({ editing: false }); },
  noop() {},
  onTotal(e) { this.setData({ inputTotal: e.detail.value }); },
  pickPreset(e) { this.setData({ inputTotal: e.currentTarget.dataset.v }); },

  save() {
    const self = this;
    const v = Number(this.data.inputTotal);
    if (!(v > 0)) {
      wx.showToast({ title: '预算要大于 0', icon: 'none' });
      return;
    }
    api.setBudget({ total: v }).then(function (r) {
      if (!r.ok) {
        wx.showToast({ title: r.msg, icon: 'none' });
        return;
      }
      self.setData({ editing: false });
      wx.showToast({ title: '预算已更新', icon: 'none' });
      self.load();
    });
  },

  goRecord() { wx.navigateTo({ url: '/pages/record/record' }); }
});
