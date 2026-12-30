var api = require('../../common/api.js');
var theme = require('../../common/theme.js');
var util = require('../../common/util.js');
var data = require('../../common/data.js');

var app = getApp();

Page({
  data: {
    greeting: '你好',
    dateLine: '',
    userName: '子琳',
    loading: true,
    featured: [],
    pick: null,
    scenes: [],
    moods: [],
    works: [],
    stats: { works: 0, likes: 0, days: 0 },
    sceneBg: {}
  },

  onLoad() {
    this.setData({
      greeting: util.greeting(),
      dateLine: util.dateLine(),
      scenes: data.SCENES,
      moods: data.MOODS
    });
  },

  onShow() {
    theme.apply(this, 0);
    this.load();
  },

  onPullDownRefresh() {
    this.load(true);
  },

  load(fromPull) {
    var self = this;
    api.getHome().then(function (res) {
      var bg = {};
      for (var i = 0; i < res.scenes.length; i++) bg[res.scenes[i].id] = res.scenes[i];
      self.setData({
        loading: false,
        featured: res.featured,
        pick: res.pick,
        works: res.works,
        stats: res.stats,
        sceneBg: bg,
        greeting: res.greeting,
        dateLine: res.dateLine
      });
      if (fromPull) wx.stopPullDownRefresh();
    }).catch(function () {
      self.setData({ loading: false });
      if (fromPull) wx.stopPullDownRefresh();
    });
  },

  /* 主按钮：带着默认场景进画板 */
  goStudio() {
    app.globalData.preset = null;
    wx.switchTab({ url: '/pages/studio/studio' });
  },

  goEmotion() {
    wx.navigateTo({ url: '/pages/emotion/emotion' });
  },

  goScene() {
    wx.navigateTo({ url: '/pages/scene/scene' });
  },

  goGallery() {
    wx.switchTab({ url: '/pages/gallery/gallery' });
  },

  goMine() {
    wx.switchTab({ url: '/pages/mine/mine' });
  },

  goArt(e) {
    var id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/art/art?id=' + id });
  },

  /* 选中的场景直接带进画板 */
  onScene(e) {
    var id = e.currentTarget.dataset.id;
    app.globalData.preset = { scene: id, from: 'scene' };
    wx.switchTab({ url: '/pages/studio/studio' });
  },

  /* 选中的心情直接带进画板 */
  onMood(e) {
    var id = e.currentTarget.dataset.id;
    var m = null;
    for (var i = 0; i < data.MOODS.length; i++) if (data.MOODS[i].id === id) m = data.MOODS[i];
    if (!m) return;
    app.globalData.preset = {
      mood: m.id,
      palette: m.palette,
      brush: m.brush,
      scene: m.scene,
      from: 'mood'
    };
    wx.switchTab({ url: '/pages/studio/studio' });
  }
});
