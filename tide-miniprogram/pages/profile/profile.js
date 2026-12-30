var api = require('../../common/api.js');
var theme = require('../../common/theme.js');

Page({
  data: {
    loading: true,
    p: null,
    sheet: '',
    badge: null,
    day: null,
    calm: false
  },

  onLoad: function () {
    this._inited = false;
    this.load(true);
  },

  onShow: function () {
    theme.apply(this, 4);
    if (this._inited) this.load(false);
    this._inited = true;
  },

  onUnload: function () { this.showDock(); },

  load: function (first) {
    var self = this;
    api.getProfile().then(function (res) {
      self.setData({ loading: false, p: res, calm: !!res.settings.calm });
    });
  },

  hideDock: function () {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ hidden: true });
  },

  showDock: function () {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().setData({ hidden: false });
  },

  closeSheet: function () {
    this.showDock();
    this.setData({ sheet: '', badge: null, day: null });
  },

  noop: function () {},

  toggleSetting: function (e) {
    var key = e.currentTarget.dataset.key;
    var self = this;
    var next = !this.data.p.settings[key];
    var patch = {};
    patch[key] = next;
    api.saveSettings(patch).then(function (settings) {
      var p = self.data.p;
      p.settings = settings;
      self.setData({ p: p, calm: !!settings.calm });
    });
  },

  toggleUnit: function () {
    var self = this;
    var next = this.data.p.settings.unit === 'm' ? 'cm' : 'm';
    api.saveSettings({ unit: next }).then(function (settings) {
      var p = self.data.p;
      p.settings = settings;
      self.setData({ p: p });
      wx.showToast({ title: next === 'm' ? '潮高单位：米' : '潮高单位：厘米', icon: 'none' });
    });
  },

  openBadge: function (e) {
    var id = e.currentTarget.dataset.id;
    var badge = this.data.p.badges.filter(function (b) { return b.id === id; })[0];
    if (!badge) return;
    this.hideDock();
    this.setData({ sheet: 'badge', badge: badge, day: null });
  },

  tapDay: function (e) {
    var ds = e.currentTarget.dataset.date;
    if (!ds) return;
    var self = this;
    api.getDayDetail(ds).then(function (day) {
      self.hideDock();
      self.setData({ sheet: 'day', day: day, badge: null });
    });
  },

  goLog: function (e) {
    var id = e.currentTarget.dataset.id;
    this.showDock();
    this.setData({ sheet: '', day: null });
    wx.navigateTo({ url: '/pages/logDetail/logDetail?id=' + id });
  },

  goEditDay: function () {
    var day = this.data.day;
    if (!day) return;
    this.showDock();
    var ds = day.dateStr;
    this.setData({ sheet: '', day: null });
    wx.navigateTo({ url: '/pages/logEdit/logEdit?date=' + ds });
  },

  goEdit: function () {
    this.showDock();
    this.setData({ sheet: '', badge: null });
    wx.navigateTo({ url: '/pages/logEdit/logEdit' });
  },

  goSpecies: function (e) {
    wx.navigateTo({ url: '/pages/species/species?id=' + e.currentTarget.dataset.id });
  },

  goAbout: function () {
    wx.navigateTo({ url: '/pages/about/about' });
  },

  goAtlas: function () {
    wx.switchTab({ url: '/pages/atlas/atlas' });
  },

  resetDemo: function () {
    var self = this;
    wx.showModal({
      title: '重置演示数据',
      content: '会把 7 篇预置手账、遇见记录、清单与设置恢复到初始状态。',
      confirmText: '重置',
      confirmColor: '#D9533A',
      success: function (res) {
        if (!res.confirm) return;
        api.resetDemo().then(function () {
          self.closeSheet();
          self.load(false);
          wx.showToast({ title: '已恢复初始数据', icon: 'none' });
        });
      }
    });
  },

  onShareAppMessage: function () {
    return { title: '潮间 TIDELINE · 我的潮间手账', path: '/pages/index/index' };
  }
});
