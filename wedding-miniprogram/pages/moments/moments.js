const app = getApp();
const WEDDING = require('../../config');
const util = require('../../utils/util');

Page({
  data: {
    statusBarHeight: 20,
    videoSrc: WEDDING.videoSrc,
    poster: '/images/cover.jpg',
    duration: WEDDING.videoDuration,
    durationText: util.formatClock(WEDDING.videoDuration),
    currentTime: 0,
    currentText: '00:00',
    progress: 0,
    playing: false,
    started: false,
    ended: false,
    seeking: false,
    chapters: WEDDING.chapters,
    activeChapter: 0,
    activeDesc: WEDDING.chapters[0].desc
  },

  onLoad() {
    this.setData({ statusBarHeight: app.globalData.statusBarHeight });
    this.handleTimeUpdate = util.throttle(this.syncProgress.bind(this), 200);
  },

  onReady() {
    this.videoCtx = wx.createVideoContext('story', this);
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().init(2, true);
    }
  },

  onHide() {
    if (this.videoCtx && this.data.playing) {
      this.videoCtx.pause();
    }
  },

  onUnload() {
    if (this.videoCtx) this.videoCtx.pause();
  },

  /* ---------------- 播放控制 ---------------- */
  togglePlay() {
    if (!this.videoCtx) this.videoCtx = wx.createVideoContext('story', this);
    if (this.data.playing) {
      this.videoCtx.pause();
      return;
    }
    if (this.data.ended) {
      this.videoCtx.seek(0);
      this.setData({ ended: false, currentTime: 0, progress: 0, currentText: '00:00' });
    }
    this.videoCtx.play();
  },

  onPlay() {
    this.setData({ playing: true, started: true, ended: false });
  },

  onPause() {
    this.setData({ playing: false });
  },

  onEnded() {
    this.setData({ playing: false, ended: true, progress: 100 });
  },

  onWaiting() {
    this.setData({ playing: false });
  },

  onTimeUpdate(e) {
    this.handleTimeUpdate(e.detail.currentTime, e.detail.duration);
  },

  syncProgress(currentTime, duration) {
    if (this.data.seeking) return;
    const total = duration || this.data.duration || 1;
    const progress = Math.min(100, (currentTime / total) * 100);
    let idx = 0;
    const chapters = this.data.chapters;
    for (let i = 0; i < chapters.length; i++) {
      if (currentTime + 0.15 >= chapters[i].time) idx = i;
    }
    const patch = {
      currentTime: currentTime,
      currentText: util.formatClock(currentTime),
      progress: progress
    };
    if (idx !== this.data.activeChapter) {
      patch.activeChapter = idx;
      patch.activeDesc = chapters[idx].desc;
    }
    this.setData(patch);
  },

  /* ---------------- 进度拖动 ---------------- */
  onSeeking(e) {
    const v = e.detail.value;
    this.setData({
      seeking: true,
      currentTime: v,
      currentText: util.formatClock(v),
      progress: (v / (this.data.duration || 1)) * 100
    });
  },

  onSeek(e) {
    const v = e.detail.value;
    this.setData({ seeking: false, currentTime: v, currentText: util.formatClock(v) });
    if (this.videoCtx) this.videoCtx.seek(v);
  },

  /* ---------------- 章节跳转 ---------------- */
  jumpChapter(e) {
    const index = e.currentTarget.dataset.index;
    const ch = this.data.chapters[index];
    if (!ch) return;
    if (!this.videoCtx) this.videoCtx = wx.createVideoContext('story', this);
    wx.vibrateShort && wx.vibrateShort({ type: 'light' });

    this.setData({
      activeChapter: index,
      activeDesc: ch.desc,
      currentTime: ch.time,
      currentText: util.formatClock(ch.time),
      progress: (ch.time / (this.data.duration || 1)) * 100,
      started: true,
      ended: false
    });
    this.videoCtx.seek(ch.time + 0.05);
    this.videoCtx.play();
  },

  replay() {
    if (!this.videoCtx) this.videoCtx = wx.createVideoContext('story', this);
    this.videoCtx.seek(0);
    this.videoCtx.play();
    this.setData({ ended: false, started: true });
  },

  goGuest() {
    wx.switchTab({ url: '/pages/guest/guest' });
  },

  onShareAppMessage() {
    return {
      title: '我们的相爱历程 · ' + WEDDING.groom.name + ' & ' + WEDDING.bride.name,
      path: '/pages/moments/moments',
      imageUrl: '/images/share.jpg'
    };
  }
});
