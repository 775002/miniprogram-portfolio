const api = require('../../common/api.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    loading: true,
    user: {},
    orderCounts: {},
    orderTotal: 0,
    couponsCount: 0,
    favCount: 0,
    unread: 0,
    groupCount: 0,
    coupons: [],
    addresses: [],
    flip: false,
    sheet: '',
    benefits: ['每周三 生鲜 88 折', '生日月积分双倍', '到货优先配送', '坏果拍照即赔，不用寄回'],
    bars: [8, 4, 10, 6, 12, 4, 8, 4, 12, 6, 4, 10, 8, 4, 12, 6, 4, 8]
  },

  onShow: function () {
    theme.apply(this, 3, this.data.cartCount);
    this.load();
  },

  load: function () {
    var that = this;
    api.getProfile().then(function (res) {
      that.setData({
        loading: false,
        user: res.user,
        orderCounts: res.orderCounts,
        orderTotal: res.orderCounts.waiting + res.orderCounts.delivering + res.orderCounts.done,
        couponsCount: res.couponsCount,
        favCount: res.favCount,
        unread: res.unread,
        groupCount: res.groupCount,
        coupons: res.coupons,
        addresses: res.addresses,
        cartCount: res.cartCount
      });
      theme.apply(that, 3, res.cartCount);
    });
  },

  flipCard: function () {
    this.setData({ flip: !this.data.flip });
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
  },

  goOrders: function (e) {
    var status = e.currentTarget.dataset.status || 'all';
    wx.navigateTo({ url: '/pages/orders/orders?status=' + status });
  },

  onMenu: function (e) {
    var k = e.currentTarget.dataset.k;
    if (k === 'coupon') {
      this.setData({ sheet: 'coupon' });
    } else if (k === 'addr') {
      this.setData({ sheet: 'addr' });
    } else if (k === 'group') {
      wx.navigateTo({ url: '/pages/group/group' });
    } else if (k === 'kitchen') {
      wx.navigateTo({ url: '/pages/kitchen/kitchen' });
    } else if (k === 'msg') {
      this.goMessages();
    } else if (k === 'reset') {
      this.resetDemo();
    } else if (k === 'about') {
      wx.showModal({
        title: '关于晨摘',
        content: '晨摘鲜果 v1.0.0\n天亮前摘，晚饭前到。\n\n演示数据保存在本机缓存，重置即回到初始状态；插画与图标均为项目自绘，放在 images 目录。',
        showCancel: false,
        confirmText: '知道了',
        confirmColor: '#1F4636'
      });
    }
  },

  closeSheet: function () {
    this.setData({ sheet: '' });
  },

  noop: function () {},

  goMessages: function () {
    wx.navigateTo({ url: '/pages/messages/messages' });
  },

  goKitchen: function () {
    wx.navigateTo({ url: '/pages/kitchen/kitchen' });
  },

  resetDemo: function () {
    var that = this;
    wx.showModal({
      title: '重置演示数据？',
      content: '菜篮、订单、积分和消息都会回到初始状态。',
      confirmText: '重置',
      confirmColor: '#B8442C',
      success: function (r) {
        if (!r.confirm) return;
        api.resetDemo().then(function () {
          wx.showToast({ title: '已回到初始状态', icon: 'none' });
          that.load();
        });
      }
    });
  },

  onShareAppMessage: function () {
    return { title: '晨摘鲜果：天亮前摘，晚饭前到', path: '/pages/index/index' };
  }
});
