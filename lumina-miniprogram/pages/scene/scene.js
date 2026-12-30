var data = require('../../common/data.js');
var store = require('../../common/store.js');

var app = getApp();

Page({
  data: {
    scenes: data.SCENES,
    playing: '',
    soundOn: true
  },

  onLoad() {
    this.setData({ soundOn: !!store.setting('sound') });
  },

  onHide() { this.stop(); },
  onUnload() { this.stop(); },

  preview(e) {
    var id = e.currentTarget.dataset.id;
    if (this.data.playing === id) {
      this.stop();
      this.setData({ playing: '' });
      return;
    }
    if (!store.setting('sound')) {
      wx.showToast({ title: '你关了环境音，去「我的」里打开', icon: 'none' });
      return;
    }
    var sc = null;
    for (var i = 0; i < data.SCENES.length; i++) if (data.SCENES[i].id === id) sc = data.SCENES[i];
    if (!sc || !sc.audio) {
      wx.showToast({ title: '这个场景很安静，没有环境音', icon: 'none' });
      return;
    }
    this.stop();
    try {
      var a = wx.createInnerAudioContext();
      a.src = sc.audio;
      a.loop = true;
      a.volume = 0.6;
      a.play();
      this._audio = a;
    } catch (err) {}
    this.setData({ playing: id });
    try { wx.vibrateShort({ type: 'light' }); } catch (e2) {}
  },

  stop() {
    if (this._audio) {
      try { this._audio.stop(); this._audio.destroy(); } catch (e) {}
      this._audio = null;
    }
  },

  enter(e) {
    var id = e.currentTarget.dataset.id;
    this.stop();
    this.setData({ playing: '' });
    app.globalData.preset = { scene: id, from: 'scene' };
    wx.switchTab({ url: '/pages/studio/studio' });
  }
});
