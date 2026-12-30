var data = require('../../common/data.js');
var api = require('../../common/api.js');
var util = require('../../common/util.js');

var app = getApp();

Page({
  data: {
    moods: data.MOODS,
    mood: data.MOODS[0],
    colors: [],
    colorNames: '',
    brushName: '',
    sceneName: '',
    swapping: false
  },

  onLoad() {
    this.pick({ currentTarget: { dataset: { id: util.pick(data.MOODS).id } } });
  },

  pick(e) {
    var self = this;
    var id = e.currentTarget.dataset.id;
    if (this.data.mood && this.data.mood.id === id && this.data.colors.length) return;
    api.getEmotion(id).then(function (res) {
      var names = res.colors.map(function (c) { return c.name; });
      var b = data.BRUSHES.filter(function (x) { return x.id === res.brush; })[0];
      self.setData({
        mood: res.mood,
        colors: res.colors,
        colorNames: names.join(' · '),
        brushName: b ? b.name : '流云',
        sceneName: res.scene.name,
        swapping: false
      });
    });
  },

  /* 随机再抽一张 */
  draw() {
    var cur = this.data.mood.id;
    var next = util.pick(data.MOODS);
    var guard = 0;
    while (next.id === cur && guard < 8) { next = util.pick(data.MOODS); guard++; }
    try { wx.vibrateShort({ type: 'light' }); } catch (e) {}
    this.setData({ swapping: true });
    this.pick({ currentTarget: { dataset: { id: next.id } } });
  },

  go() {
    var m = this.data.mood;
    app.globalData.preset = {
      mood: m.id,
      palette: m.palette,
      brush: m.brush,
      scene: m.scene,
      from: 'mood'
    };
    wx.switchTab({ url: '/pages/studio/studio' });
  },

  onShareAppMessage() {
    return { title: '抽一张今日心情画签 · 灵画 LUMINA', path: '/pages/emotion/emotion' };
  }
});
