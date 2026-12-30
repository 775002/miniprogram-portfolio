const app = getApp();
const api = require('../../common/api.js');
const data = require('../../common/data.js');
const util = require('../../common/util.js');
const store = require('../../common/store.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    samples: data.SCAN_SAMPLES,
    sampleId: 'digital',
    scanning: false,
    progress: 0,
    result: null
  },

  onLoad() {
    this._timer = null;
  },

  onShow() {
    theme.apply(this);
  },

  onUnload() {
    this.clearTimer();
    if (this._audio) {
      try { this._audio.destroy(); } catch (e) {}
      this._audio = null;
    }
  },

  clearTimer() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  },

  buzz() {
    if (!store.setting('haptic')) return;
    try {
      if (wx.vibrateShort) wx.vibrateShort({ type: 'medium' });
    } catch (e) {}
  },

  play(file) {
    try {
      if (!this._audio) this._audio = wx.createInnerAudioContext();
      this._audio.src = file;
      this._audio.play();
    } catch (e) {}
  },

  onSample(e) {
    if (this.data.scanning) return;
    var id = e.currentTarget.dataset.id;
    this.setData({ sampleId: id, result: null, progress: 0 });
  },

  onShoot() {
    if (this.data.scanning) return;
    this.startScan();
  },

  onAlbum() {
    if (this.data.scanning) return;
    var self = this;
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: function () {
        self.startScan();
      },
      fail: function (err) {
        // 用户取消不提示，其它错误给出降级提示
        if (err && /cancel/.test(err.errMsg || '')) return;
        wx.showToast({ title: '没有取到图片，可直接用快门演示', icon: 'none' });
      }
    });
  },

  startScan() {
    var self = this;
    this.clearTimer();
    this.setData({ scanning: true, progress: 0, result: null });
    this.play('/images/audio/scan.mp3');

    this._timer = setInterval(function () {
      var p = self.data.progress + 3;
      if (p > 94) p = 94;
      self.setData({ progress: p });
    }, 48);

    api.scanPackage(this.data.sampleId).then(function (res) {
      self.clearTimer();
      self.setData({ progress: 100 });
      setTimeout(function () {
        self.setData({ scanning: false, result: res });
        self.buzz();
        self.play('/images/audio/success.mp3');
      }, 200);
    }).catch(function () {
      self.clearTimer();
      self.setData({ scanning: false, progress: 0 });
      wx.showToast({ title: '识别没有成功，请再试一次', icon: 'none' });
    });
  },

  onRescan() {
    this.setData({ result: null, progress: 0, scanning: false });
  },

  onAdopt() {
    var r = this.data.result;
    if (!r) return;
    app.globalData.tempOrder = {
      kind: r.kind,
      kindName: r.kindName,
      itemName: r.itemName,
      weight: r.weight,
      value: r.value,
      packaging: r.packaging,
      packagingName: r.packagingName,
      dims: r.dims
    };
    wx.switchTab({ url: '/pages/ship/ship' });
  },

  onManual() {
    wx.switchTab({ url: '/pages/ship/ship' });
  },

  goBack() {
    wx.navigateBack({
      fail: function () {
        wx.switchTab({ url: '/pages/index/index' });
      }
    });
  }
});
