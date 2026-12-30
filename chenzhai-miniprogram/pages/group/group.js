const api = require('../../common/api.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    loading: true,
    list: [],
    mine: [],
    count: 0,
    activeCount: 0,
    sheet: false,
    burst: false,
    burstName: '',
    burstPrice: '',
    burstPid: ''
  },

  onShow: function () {
    theme.apply(this, -1);
    this.load();
  },

  load: function () {
    var that = this;
    return api.getGroup().then(function (res) {
      that.setData({
        loading: false,
        list: res.list,
        mine: res.mine,
        count: res.count,
        activeCount: res.activeCount
      });
      return res;
    });
  },

  join: function (e) {
    var that = this;
    var id = e.currentTarget.dataset.id;
    var g = this.data.list.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    if (g.joinedByMe) {
      wx.showToast({ title: '你已经在团里了，等成团', icon: 'none' });
      return;
    }
    api.joinGroup(id).then(function (res) {
      if (!res.ok) {
        wx.showToast({ title: res.msg || '没参上', icon: 'none' });
        return;
      }
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      that.load().then(function () {
        if (res.success) {
          that.setData({
            burst: true,
            burstName: res.productName,
            burstPrice: res.priceText,
            burstPid: g.pid
          });
        } else {
          wx.showToast({ title: res.msg, icon: 'none' });
        }
      });
    });
  },

  openSheet: function () {
    this.setData({ sheet: true });
  },

  closeSheet: function () {
    this.setData({ sheet: false });
  },

  noop: function () {},

  start: function (e) {
    var that = this;
    var pid = e.currentTarget.dataset.pid;
    api.startGroup(pid).then(function (res) {
      if (!res.ok) {
        wx.showToast({ title: res.msg || '开团失败', icon: 'none' });
        return;
      }
      that.setData({ sheet: false });
      wx.showToast({ title: '开团成功，还差 2 人', icon: 'none' });
      that.load();
    });
  },

  closeBurst: function () {
    this.setData({ burst: false });
  },

  goDetail: function (e) {
    if (this.data.burst) return;
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.pid });
  },

  goOrders: function () {
    this.setData({ burst: false });
    wx.navigateTo({ url: '/pages/orders/orders' });
  },

  onShareAppMessage: function () {
    var g = this.data.list[0];
    return {
      title: g ? '我正在拼 ' + g.product.name + '，¥' + g.priceText + '，还差 ' + g.need + ' 人' : '晨摘拼团：三个人分一箱',
      path: '/pages/group/group'
    };
  }
});
