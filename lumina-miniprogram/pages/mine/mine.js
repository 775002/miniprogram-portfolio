var api = require('../../common/api.js');
var store = require('../../common/store.js');
var theme = require('../../common/theme.js');

var app = getApp();

Page({
  data: {
    user: app.globalData.user,
    works: [],
    stats: { works: 0, days: 0, strokes: 0 },
    likes: 0,
    sound: true,
    haptic: true,
    motion: 'high',
    motions: [
      { key: 'high', name: '饱满', sub: '粒子全开' },
      { key: 'mid', name: '标准', sub: '省电一些' },
      { key: 'off', name: '安静', sub: '只留笔触' }
    ],
    loading: true
  },

  onShow() {
    theme.apply(this, 3);
    this.load();
  },

  load() {
    var self = this;
    api.getMine().then(function (res) {
      var s = res.settings || {};
      self.setData({
        loading: false,
        works: res.works,
        stats: res.stats,
        likes: res.likes,
        sound: s.sound !== false,
        haptic: s.haptic !== false,
        motion: s.motion || 'high'
      });
    });
  },

  openArt(e) {
    wx.navigateTo({ url: '/pages/art/art?id=' + e.currentTarget.dataset.id });
  },

  goAll() {
    app.globalData.galleryTab = '我的';
    wx.switchTab({ url: '/pages/gallery/gallery' });
  },

  goStudio() {
    wx.switchTab({ url: '/pages/studio/studio' });
  },

  goEmotion() {
    wx.navigateTo({ url: '/pages/emotion/emotion' });
  },

  goScene() {
    wx.navigateTo({ url: '/pages/scene/scene' });
  },

  onSound(e) {
    var v = e.detail.value;
    store.setSetting('sound', v);
    this.setData({ sound: v });
    wx.showToast({ title: v ? '环境音已打开' : '环境音已关闭', icon: 'none' });
  },

  onHaptic(e) {
    var v = e.detail.value;
    store.setSetting('haptic', v);
    this.setData({ haptic: v });
    if (v) { try { wx.vibrateShort({ type: 'light' }); } catch (err) {} }
  },

  onMotion(e) {
    var key = e.currentTarget.dataset.k;
    store.setSetting('motion', key);
    this.setData({ motion: key });
    var name = key === 'high' ? '饱满' : (key === 'mid' ? '标准' : '安静');
    wx.showToast({ title: '动效已切到「' + name + '」', icon: 'none' });
  },

  about() {
    wx.showModal({
      title: '关于灵画 LUMINA',
      content: '灵画是一间随身的小画室：五种粒子笔触、四个沉浸场景、一张今日心情画签。画完会自动读一遍你用的颜色，写一句只属于这幅画的寄语。版本 1.0.0',
      showCancel: false,
      confirmText: '知道了'
    });
  },

  tips() {
    wx.showModal({
      title: '三个小提示',
      content: '① 画板底部四个按钮都能点开面板：笔刷、颜色、粗细、场景。② 「完成」会把画收进画廊，再给画上锁。③ 让画活起来：成画页或作品页点一下，它会轻轻呼吸。',
      showCancel: false,
      confirmText: '去画画'
    });
  },

  resetDemo() {
    var self = this;
    wx.showModal({
      title: '重置演示数据',
      content: '会清掉你画的画，回到最初的两幅示例作品。确定重置吗？',
      confirmText: '重置',
      confirmColor: '#D9695F',
      success: function (r) {
        if (!r.confirm) return;
        api.resetDemo().then(function () {
          wx.showToast({ title: '已重置', icon: 'success' });
          self.load();
        });
      }
    });
  }
});
