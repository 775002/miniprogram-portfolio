const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const store = require('../../common/store.js');
const util = require('../../common/util.js');

Page({
  data: {
    loading: true,
    name: '刘子琳的家',
    en: 'OUR HOME',
    members: [],
    totalText: '0',
    count: 0,
    monthTitle: '',
    syncText: '已同步 · 刚刚',
    rev: 0
  },

  onLoad() { this._rev = 0; },

  onShow() {
    theme.apply(this, 3);
    this.load();
    const self = this;
    if (this._timer) clearInterval(this._timer);
    // 用 6 秒轮询模拟“多人实时同步”：真实项目里换成 WebSocket 推送
    this._timer = setInterval(function () { self.poll(); }, 6000);
  },

  onHide() { if (this._timer) clearInterval(this._timer); },
  onUnload() { if (this._timer) clearInterval(this._timer); },

  load() {
    const self = this;
    return api.getFamily().then(function (d) {
      self._rev = d.sync.rev;
      self.setData({
        loading: false, name: d.name, en: d.en, members: d.members,
        totalText: d.totalText, count: d.count, monthTitle: d.monthTitle, rev: d.sync.rev
      });
    });
  },

  poll() {
    const self = this;
    api.getFamily().then(function (d) {
      if (d.sync.rev !== self._rev) {
        self._rev = d.sync.rev;
        self.setData({
          members: d.members, totalText: d.totalText, count: d.count, rev: d.sync.rev,
          syncText: '刚刚有更新'
        });
        wx.showToast({ title: '家人更新了账本', icon: 'none' });
      }
    });
  },

  onRole(e) {
    const self = this;
    const id = e.currentTarget.dataset.id;
    const cur = e.currentTarget.dataset.role;
    if (cur === 'owner') {
      wx.showToast({ title: '你是管理员，权限最高', icon: 'none' });
      return;
    }
    wx.showActionSheet({
      itemList: ['设为可编辑', '设为只读'],
      success: function (r) {
        const role = r.tapIndex === 0 ? 'edit' : 'read';
        api.setRole(id, role).then(function (res) {
          if (!res.ok) {
            wx.showToast({ title: res.msg, icon: 'none' });
            return;
          }
          wx.showToast({ title: role === 'edit' ? '已设为可编辑' : '已设为只读', icon: 'none' });
          self.load();
        });
      }
    });
  },

  goBooks() { wx.navigateTo({ url: '/pages/books/books' }); },
  goBudget() { wx.navigateTo({ url: '/pages/budget/budget' }); },

  exportCsv() {
    const csv = api.csvText(util.monthStr(new Date()));
    const lines = csv.split('\n').length - 1;
    wx.setClipboardData({
      data: csv,
      success: function () {
        wx.showModal({
          title: '已复制 ' + lines + ' 条账单',
          content: 'CSV 已放进剪贴板，粘贴到 Excel / WPS 表格即可按列查看；接真实后端时换成文件流下载。',
          showCancel: false,
          confirmText: '知道了'
        });
      }
    });
  },

  resetDemo() {
    const self = this;
    wx.showModal({
      title: '重置演示数据？',
      content: '会清掉你新增、修改过的账目，回到最初的样子。',
      confirmText: '重置',
      confirmColor: '#C56F63',
      success: function (r) {
        if (!r.confirm) return;
        api.resetDemo().then(function () {
          wx.showToast({ title: '已重置', icon: 'none' });
          self.load();
        });
      }
    });
  },

  about() {
    wx.showModal({
      title: '关于合记 HOMEBOOK',
      content: '家庭账本演示：多账本、周期账、成员权限、预算预警与图表分析都在本地完成；语音与小票识别用内置语料演示解析流程。',
      showCancel: false,
      confirmText: '好'
    });
  },

  onShareAppMessage() {
    return {
      title: '来一起记家里的账吧 · 合记 HOMEBOOK',
      path: '/pages/family/family?invite=1'
    };
  }
});
