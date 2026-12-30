const store = require('../../utils/store');
const util = require('../../utils/util');

Page({
  data: {
    profile: {},
    avatarLetter: '旅',
    stats: { trips: 0, km: 0, coupons: 3 },
    menus: [
      { k: 'passengers', icon: '人', title: '常用乘客', desc: '购票时快速选择' },
      { k: 'trips', icon: '程', title: '我的行程', desc: '查看待出行车票' },
      { k: 'orders', icon: '单', title: '全部订单', desc: '含已退票订单' },
      { k: 'invoice', icon: '票', title: '报销凭证', desc: '电子发票与行程单' },
      { k: 'service', icon: '服', title: '客服中心', desc: '12306 在线客服' },
      { k: 'about', icon: 'i', title: '关于本小程序', desc: '版本与说明' }
    ]
  },

  onShow() {
    const profile = store.getProfile();
    const orders = store.getOrders();
    const paid = orders.filter(function (o) { return o.status === 'paid'; });
    this.setData({
      profile: profile,
      avatarLetter: (profile.nickname || '旅').charAt(0),
      stats: {
        trips: paid.length,
        km: paid.length * 1200,
        coupons: 3
      }
    });
  },

  tapMenu(e) {
    const k = e.currentTarget.dataset.k;
    util.vibrate('light');
    if (k === 'passengers') {
      wx.navigateTo({ url: '/pages/passengers/passengers' });
    } else if (k === 'trips') {
      wx.switchTab({ url: '/pages/trips/trips' });
    } else if (k === 'orders') {
      wx.switchTab({ url: '/pages/orders/orders' });
    } else if (k === 'invoice') {
      wx.showModal({
        title: '报销凭证',
        content: '电子发票可在开车前 180 天内申请；\n纸质报销凭证请到车站自助机或窗口打印。\n\n演示版暂未开放线上开票。',
        showCancel: false,
        confirmText: '知道了',
        confirmColor: '#2E6BE6'
      });
    } else if (k === 'service') {
      wx.showModal({
        title: '客服中心',
        content: '铁路客服热线：12306（7×24 小时）\n遗失物品、改签退票均可致电咨询。',
        confirmText: '拨打 12306',
        confirmColor: '#2E6BE6',
        success: function (r) {
          if (r.confirm) {
            wx.makePhoneCall({ phoneNumber: '12306', fail: function () {} });
          }
        }
      });
    } else if (k === 'about') {
      wx.showModal({
        title: '关于本小程序',
        content: '铁路出行 · 火车票预订演示\n版本 1.0.0\n\n车次与价格为演示数据，实际以 12306 为准。',
        showCancel: false,
        confirmText: '好的',
        confirmColor: '#2E6BE6'
      });
    }
  },

  clearData() {
    const self = this;
    wx.showModal({
      title: '清除本地数据',
      content: '将删除本机保存的订单、搜索记录和常用乘客，用于重新演示。',
      confirmText: '清除',
      confirmColor: '#E5484D',
      success: function (r) {
        if (!r.confirm) return;
        store.clearAll();
        util.toast('已恢复初始状态', 'success');
        self.onShow();
      }
    });
  },

  onShareAppMessage() {
    return { title: '铁路出行 · 查票订票', path: '/pages/index/index' };
  }
});
