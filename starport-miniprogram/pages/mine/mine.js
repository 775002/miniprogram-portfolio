const app = getApp();
const api = require('../../common/api.js');
const store = require('../../common/store.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    user: {},
    stats: { orders: 0, km: 0, carbon: 0, coupons: 0, addresses: 0 },
    settings: { motion: 'high', haptic: true },
    motions: [
      { key: 'high', name: '高', desc: '粒子全开' },
      { key: 'mid', name: '标准', desc: '省电一些' },
      { key: 'off', name: '关闭', desc: '只留光效' }
    ]
  },

  onLoad() {
    this.setData({ user: app.globalData.user });
  },

  onShow() {
    theme.apply(this, 3);
    this.setData({ settings: store.state().settings });
    this.load();
  },

  load() {
    var self = this;
    api.getMine().then(function (res) {
      self.setData({ stats: res });
    }).catch(function () {});
  },

  onMotion(e) {
    var key = e.currentTarget.dataset.key;
    store.setSetting('motion', key);
    this.setData({ 'settings.motion': key });
    var names = { high: '高 · 粒子全开', mid: '标准 · 省电模式', off: '关闭 · 只留光效' };
    wx.showToast({ title: '动效强度：' + names[key], icon: 'none' });
  },

  onHaptic(e) {
    var on = e.detail.value;
    store.setSetting('haptic', on);
    this.setData({ 'settings.haptic': on });
  },

  goAddress() {
    wx.navigateTo({ url: '/pages/address/address' });
  },

  goCoupons() {
    wx.navigateTo({ url: '/pages/coupon/coupon' });
  },

  goOrders() {
    wx.switchTab({ url: '/pages/orders/orders' });
  },

  goShip() {
    wx.switchTab({ url: '/pages/ship/ship' });
  },

  showService() {
    wx.showModal({
      title: '客服中心',
      content: '演示版没有接入人工客服。真实项目可在这里挂微信客服消息或电话专线。',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#23E6FF'
    });
  },

  showAbout() {
    var s = app.globalData.site;
    wx.showModal({
      title: '关于 ' + s.name,
      content: s.slogan + '。当前版本 ' + s.version + '，全部数据保存在本机，可随时重置演示数据。',
      showCancel: false,
      confirmText: '好的',
      confirmColor: '#23E6FF'
    });
  },

  resetDemo() {
    var self = this;
    wx.showModal({
      title: '重置演示数据？',
      content: '订单、地址簿、优惠券和动效设置都会回到初始状态。',
      confirmText: '重置',
      confirmColor: '#FF5D6C',
      success: function (res) {
        if (!res.confirm) return;
        api.resetDemo().then(function () {
          self.setData({ settings: store.state().settings });
          self.load();
          wx.showToast({ title: '已恢复初始数据', icon: 'none' });
        });
      }
    });
  }
});
