const CFG = require('../../config.js');
const store = require('../../utils/store.js');
const U = require('../../utils/util.js');
const FS = require('../../utils/fs.js');

const MAX_PHOTO = 3;
const MAX_SECOND = 30;

Page({
  data: {
    title: '',
    text: '',
    cat: '',
    cats: CFG.CATS,
    moods: CFG.MOODS.map(function (n) { return { name: n, on: false }; }),
    anon: false,
    canSubmit: false,
    media: [],
    canAdd: true,
    mediaTip: '可以不加。加了会出现在影像流里，有人滑到就能看见。'
  },

  onUnload() {
    // 没提交就退出，把已经存下来的文件删掉，不留垃圾
    if (this.committed) return;
    const media = this.data.media || [];
    media.forEach(function (m) {
      FS.remove(m.src);
      if (m.poster && m.poster !== m.src) FS.remove(m.poster);
    });
  },

  check(next) {
    const d = Object.assign({}, this.data, next || {});
    const picked = d.moods.filter(function (m) { return m.on; }).length;
    const ok = d.title.trim().length >= 2 && !!d.cat && d.text.trim().length >= 10;
    this.setData(Object.assign({ canSubmit: ok, moodCount: picked }, next || {}));
  },

  onTitle(e) {
    this.check({ title: e.detail.value });
  },

  onText(e) {
    this.check({ text: e.detail.value });
  },

  pickCat(e) {
    U.haptic('light');
    this.check({ cat: e.currentTarget.dataset.k });
  },

  pickMood(e) {
    const i = Number(e.currentTarget.dataset.i);
    const moods = this.data.moods.map(function (m, idx) {
      return idx === i ? { name: m.name, on: !m.on } : m;
    });
    U.haptic('light');
    this.check({ moods: moods });
  },

  /* ---------------- 照片 / 视频 ---------------- */

  refreshMedia(media) {
    const hasVideo = media.some(function (m) { return m.kind === 'video'; });
    const photos = media.filter(function (m) { return m.kind === 'image'; }).length;

    let tip = '可以不加。加了会出现在影像流里，有人滑到就能看见。';
    if (hasVideo) tip = '一段视频就够，' + MAX_SECOND + ' 秒以内最耐看。';
    else if (photos === 1) tip = '还能再加 ' + (MAX_PHOTO - 1) + ' 张照片。';
    else if (photos > 1) tip = '还能再加 ' + (MAX_PHOTO - photos) + ' 张照片。';
    else if (photos >= MAX_PHOTO) tip = '照片最多 ' + MAX_PHOTO + ' 张。';

    this.setData({
      media: media,
      canAdd: media.length < MAX_PHOTO && !hasVideo,
      mediaTip: tip
    });
  },

  addMedia() {
    const media = this.data.media || [];
    if (!this.data.canAdd) {
      return U.toast(media.length >= MAX_PHOTO ? '照片最多 3 张' : '已经有一段视频了');
    }

    const photos = media.filter(function (m) { return m.kind === 'image'; }).length;
    const list = photoOnly(media, photos);

    wx.showActionSheet({
      itemList: list,
      success: (res) => {
        const pick = list[res.tapIndex];
        if (pick.indexOf('视频') >= 0) {
          this.chooseVideo(pick.indexOf('相册') >= 0 ? 'album' : 'camera');
        } else {
          this.choosePhoto(pick.indexOf('相册') >= 0 ? 'album' : 'camera');
        }
      }
    });

    function photoOnly(arr, n) {
      if (arr.length === 0) return ['拍一张照片', '从相册选照片', '拍一段视频', '从相册选视频'];
      const left = MAX_PHOTO - n;
      const out = ['从相册选照片'];
      if (left > 1) out.push('拍一张照片');
      return out;
    }
  },

  choosePhoto(source) {
    const left = MAX_PHOTO - this.data.media.length;
    wx.chooseMedia({
      count: left,
      mediaType: ['image'],
      sourceType: [source],
      sizeType: ['compressed'],
      success: (res) => this.saveFiles(res.tempFiles || [], 'image'),
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') < 0) U.toast('没能读取照片');
      }
    });
  },

  chooseVideo(source) {
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType: [source],
      maxDuration: MAX_SECOND,
      camera: 'back',
      success: (res) => this.saveFiles(res.tempFiles || [], 'video'),
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') < 0) U.toast('没能读取视频');
      }
    });
  },

  saveFiles(files, kind) {
    if (!files.length) return;
    wx.showLoading({ title: '存一下', mask: true });

    const jobs = files.map((f, i) => {
      const stamp = Date.now() + '_' + i;
      if (kind === 'image') {
        return FS.save(f.tempFilePath, 'img').then((p) => ({
          key: 'm' + stamp,
          kind: 'image',
          src: p || f.tempFilePath,
          poster: p || f.tempFilePath,
          w: f.width || 0,
          h: f.height || 0,
          dur: 0,
          durText: ''
        }));
      }
      const sec = Math.max(1, Math.round(f.duration || 0));
      return Promise.all([
        FS.save(f.tempFilePath, 'vid'),
        f.thumbTempFilePath ? FS.save(f.thumbTempFilePath, 'thm') : Promise.resolve('')
      ]).then((r) => {
        const src = r[0] || f.tempFilePath;
        return {
          key: 'm' + stamp,
          kind: 'video',
          src: src,
          poster: r[1] || src,
          w: f.width || 0,
          h: f.height || 0,
          dur: sec,
          durText: '00:' + U.pad2(sec > 99 ? 99 : sec)
        };
      });
    });

    Promise.all(jobs).then((list) => {
      wx.hideLoading();
      this.refreshMedia(this.data.media.concat(list));
      U.haptic('light');
    }).catch(() => {
      wx.hideLoading();
      U.toast('保存失败了，换一张试试');
    });
  },

  delMedia(e) {
    const i = Number(e.currentTarget.dataset.i);
    const media = this.data.media.slice();
    const m = media[i];
    if (!m) return;
    FS.remove(m.src);
    if (m.poster && m.poster !== m.src) FS.remove(m.poster);
    media.splice(i, 1);
    U.haptic('light');
    this.refreshMedia(media);
  },

  toggleAnon() {
    U.haptic('light');
    this.setData({ anon: !this.data.anon });
  },

  submit() {
    const d = this.data;
    if (!d.canSubmit) {
      if (d.title.trim().length < 2) return U.toast('先给它起个名字吧');
      if (!d.cat) return U.toast('选一个抽屉放进去');
      if (d.text.trim().length < 10) return U.toast('再多写一点点');
      return;
    }

    const picked = d.moods.filter(function (m) { return m.on; }).map(function (m) { return m.name; });

    store.addStory({
      title: d.title.trim(),
      cat: d.cat,
      text: d.text.trim(),
      moods: picked,
      anonymous: d.anon,
      media: d.media.map(function (m) {
        return {
          kind: m.kind,
          src: m.src,
          poster: m.poster,
          w: m.w || 0,
          h: m.h || 0,
          dur: m.dur || 0,
          tag: m.kind === 'video' ? '我拍的' : ''
        };
      })
    });
    this.committed = true;

    U.haptic('medium');
    wx.showToast({ title: '收好了，谢谢你', icon: 'none', duration: 1400 });

    setTimeout(function () {
      wx.navigateBack({
        delta: 1,
        fail() { wx.switchTab({ url: '/pages/index/index' }); }
      });
    }, 900);
  }
});
