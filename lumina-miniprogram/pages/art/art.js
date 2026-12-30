var api = require('../../common/api.js');
var theme = require('../../common/theme.js');
var util = require('../../common/util.js');

Page({
  data: {
    id: '',
    art: null,
    related: [],
    locked: false,
    unlocked: false,
    guess: '',
    keyErr: false,
    alive: false,
    loading: true
  },

  onLoad(query) {
    this.setData({ id: query.id || '' });
    this.load();
  },

  onShow() {
    theme.apply(this, -1);
    if (this._dirty) { this._dirty = false; this.load(); }
  },

  onHide() { this.stopAudio(); },
  onUnload() { this.stopAudio(); },

  load() {
    var self = this;
    api.getArt(this.data.id).then(function (res) {
      if (!res.art) {
        self.setData({ loading: false });
        wx.showToast({ title: '这幅画已经不在了', icon: 'none' });
        setTimeout(function () { wx.navigateBack({ fail: function () { wx.switchTab({ url: '/pages/gallery/gallery' }); } }); }, 700);
        return;
      }
      var art = res.art;
      self.setData({
        loading: false,
        art: art,
        related: res.related,
        locked: !!art.key
      });
    });
  },

  back() {
    wx.navigateBack({
      fail: function () { wx.switchTab({ url: '/pages/gallery/gallery' }); }
    });
  },

  like() {
    var self = this;
    if (this._liking) return;
    this._liking = true;
    api.toggleLike(this.data.id).then(function (res) {
      self._liking = false;
      var art = self.data.art;
      art.liked = res.liked;
      art.likes = res.likes;
      self.setData({ art: art });
      if (res.liked) {
        try { wx.vibrateShort({ type: 'light' }); } catch (e) {}
        wx.showToast({ title: '已心动', icon: 'none' });
      }
    }).catch(function () { self._liking = false; });
  },

  onGuess(e) {
    this.setData({ guess: e.detail.value, keyErr: false });
  },

  unlock() {
    var art = this.data.art;
    if (!art) return;
    var g = (this.data.guess || '').replace(/\s/g, '');
    if (g && g === art.key) {
      var self = this;
      this.setData({ unlocked: true, keyErr: false });
      try { wx.vibrateShort({ type: 'medium' }); } catch (e) {}
      wx.showToast({ title: '密钥正确，全彩打开了', icon: 'none' });
      this.setData({ alive: true });
      var sc = api.sceneById(art.scene);
      if (sc && sc.audio) this.playAudio(sc.audio);
      setTimeout(function () { self._dirty = false; }, 100);
    } else {
      this.setData({ keyErr: true });
    }
  },

  playAudio(src) {
    try {
      this.stopAudio();
      var a = wx.createInnerAudioContext();
      a.src = src;
      a.loop = false;
      a.volume = 0.6;
      a.play();
      this._audio = a;
    } catch (e) {}
  },

  stopAudio() {
    if (this._audio) {
      try { this._audio.stop(); this._audio.destroy(); } catch (e) {}
      this._audio = null;
    }
  },

  toggleAlive() {
    if (this.data.locked && !this.data.unlocked) {
      wx.showToast({ title: '先解开情感密钥，它才会动起来', icon: 'none' });
      return;
    }
    var next = !this.data.alive;
    this.setData({ alive: next });
    try { wx.vibrateShort({ type: 'light' }); } catch (e) {}
    if (next) {
      var sc = api.sceneById(this.data.art.scene);
      if (sc && sc.audio) this.playAudio(sc.audio);
    } else {
      this.stopAudio();
    }
  },

  openRel(e) {
    var id = e.currentTarget.dataset.id;
    wx.redirectTo({ url: '/pages/art/art?id=' + id });
  },

  remove() {
    var self = this;
    wx.showModal({
      title: '移除画作',
      content: '这幅画会从你的画廊里消失，确定吗？',
      confirmText: '移除',
      confirmColor: '#D9695F',
      success: function (r) {
        if (!r.confirm) return;
        api.deleteWork(self.data.id).then(function () {
          wx.showToast({ title: '已移除', icon: 'none' });
          setTimeout(function () { wx.switchTab({ url: '/pages/gallery/gallery' }); }, 500);
        });
      }
    });
  },

  onShareAppMessage() {
    var art = this.data.art;
    return {
      title: art ? ('《' + art.title + '》· 猜猜我的情感密钥是什么') : '灵画 LUMINA',
      path: '/pages/art/art?id=' + this.data.id
    };
  }
});
