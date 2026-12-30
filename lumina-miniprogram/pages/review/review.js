var api = require('../../common/api.js');
var util = require('../../common/util.js');

var app = getApp();

var TITLES = [
  '未寄出的信', '风经过的地方', '一场小雨', '月亮的背面', '慢慢来', '春天在赶路',
  '安静的下午', '把光收进口袋', '路过人间', '花开的晚上', '看海', '夜里有灯',
  '云的那一边', '不必着急', '给明天的自己', '雨停之前'
];

Page({
  data: {
    draft: null,
    emo: null,
    title: '',
    key: '',
    saving: false
  },

  onLoad() {
    var d = app.globalData.draft;
    if (!d) {
      wx.showToast({ title: '还没有画好的作品', icon: 'none' });
      setTimeout(function () { wx.switchTab({ url: '/pages/studio/studio' }); }, 800);
      return;
    }
    var emo = d.emotion;
    this.setData({
      draft: d,
      emo: emo,
      title: '',
      key: ''
    });
  },

  onTitle(e) {
    this.setData({ title: e.detail.value });
  },

  onKey(e) {
    this.setData({ key: e.detail.value });
  },

  reroll() {
    var cur = this.data.title;
    var next = util.pick(TITLES);
    var guard = 0;
    while (next === cur && guard < 6) { next = util.pick(TITLES); guard++; }
    this.setData({ title: next });
  },

  again() {
    app.globalData.draft = null;
    wx.switchTab({ url: '/pages/studio/studio' });
  },

  save() {
    if (this.data.saving || !this.data.draft) return;
    var self = this;
    var d = this.data.draft;
    var title = (this.data.title || '').trim() || util.pick(TITLES);
    var key = (this.data.key || '').trim();
    this.setData({ saving: true });
    api.saveWork({
      title: title,
      scene: d.scene,
      brush: d.brush,
      mood: d.emotion.moodId,
      colors: d.colors,
      cover: d.cover,
      strokes: d.strokes,
      key: key,
      quote: d.emotion.quote
    }).then(function (res) {
      self.setData({ saving: false });
      app.globalData.draft = null;
      wx.showToast({ title: '已收进画廊', icon: 'success' });
      setTimeout(function () {
        wx.redirectTo({ url: '/pages/art/art?id=' + res.work.id });
      }, 520);
    }).catch(function () {
      self.setData({ saving: false });
    });
  }
});
