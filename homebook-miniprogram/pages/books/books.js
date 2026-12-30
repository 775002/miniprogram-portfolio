const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

Page({
  data: {
    loading: true,
    books: [],
    rules: [],
    monthTitle: '',
    creating: false,
    newName: '',
    newBudget: '',
    doneCount: 0
  },

  onShow() {
    theme.apply(this, -1);
    this.load();
  },

  load() {
    const self = this;
    return Promise.all([api.getBooks(), api.getRules()]).then(function (r) {
      self.setData({
        loading: false, books: r[0].list, rules: r[1].rules, monthTitle: r[1].monthTitle
      });
    });
  },

  archive(e) {
    const self = this;
    const id = e.currentTarget.dataset.id;
    const flag = e.currentTarget.dataset.arch === 'true' || e.currentTarget.dataset.arch === true;
    wx.showModal({
      title: flag ? '恢复这个账本？' : '归档这个账本？',
      content: flag ? '恢复后重新参与统计与预算。' : '归档后不再计入总览，但记录都还在，可以随时恢复。',
      confirmText: flag ? '恢复' : '归档',
      success: function (r) {
        if (!r.confirm) return;
        api.setArchive(id, !flag).then(function (res) {
          if (!res.ok) return;
          wx.showToast({ title: flag ? '已恢复' : '已归档', icon: 'none' });
          self.load();
        });
      }
    });
  },

  toggleRule(e) {
    const self = this;
    const id = e.currentTarget.dataset.id;
    const on = e.detail.value;
    api.toggleRule(id, on).then(function () {
      wx.showToast({ title: on ? '已开启，本月会自动补记' : '已关闭', icon: 'none' });
      self.load();
    });
  },

  runRecurring() {
    const self = this;
    api.runRecurring().then(function (r) {
      if (r.count > 0) {
        wx.showModal({
          title: '补记了 ' + r.count + ' 笔',
          content: '已按规则生成：' + r.names.join('、') + '。账单里标了「周期」。',
          showCancel: false,
          confirmText: '好'
        });
      } else {
        wx.showToast({ title: '本月周期账都齐了', icon: 'none' });
      }
      self.load();
    });
  },

  openNew() { this.setData({ creating: true, newName: '', newBudget: '' }); },
  closeNew() { this.setData({ creating: false }); },
  onName(e) { this.setData({ newName: e.detail.value }); },
  onBudget(e) { this.setData({ newBudget: e.detail.value }); },

  create() {
    const self = this;
    const name = (this.data.newName || '').trim();
    if (!name) {
      wx.showToast({ title: '给账本起个名字', icon: 'none' });
      return;
    }
    api.addBook({ name: name, budget: this.data.newBudget, desc: '自己新建的临时账本' }).then(function (r) {
      if (!r.ok) {
        wx.showToast({ title: r.msg, icon: 'none' });
        return;
      }
      self.setData({ creating: false });
      wx.showToast({ title: '账本建好了', icon: 'none' });
      self.load();
    });
  },

  noop() {},

  goAdd() { wx.navigateTo({ url: '/pages/record/record' }); }
});
