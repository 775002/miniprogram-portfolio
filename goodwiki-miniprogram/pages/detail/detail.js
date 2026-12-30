const store = require('../../utils/store.js');
const U = require('../../utils/util.js');

Page({
  data: {
    story: {},
    paras: [],
    echoes: [],
    warmed: false,
    collected: false,
    warmth: 0,
    pct: 0,
    prev: null,
    next: null,
    bump: false,
    media: []
  },

  onLoad(query) {
    const id = (query && query.id) || '';
    this.open(id);
  },

  open(id) {
    const list = store.all();
    const story = store.get(id) || list[0];
    if (!story) return;

    const idx = list.findIndex(function (s) { return s.id === story.id; });
    let max = 1;
    list.forEach(function (s) { if (s.warmth > max) max = s.warmth; });

    const warmed = store.hasWarm(story.id);
    const warmth = story.warmth + (warmed ? 1 : 0);

    this.setData({
      story: story,
      media: story.media || [],
      paras: story.body || [],
      echoes: store.echoes(story.id),
      warmed: warmed,
      collected: store.isCollected(story.id),
      warmth: warmth,
      pct: Math.max(6, Math.round((warmth / max) * 100)),
      prev: idx > 0 ? list[idx - 1] : null,
      next: idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null
    });

    wx.setNavigationBarTitle && wx.setNavigationBarTitle({ title: story.catName });
  },

  /** 全屏浏览：图片左右滑，视频直接播，都是系统级的预览 */
  openMedia(e) {
    const media = this.data.media || [];
    if (!media.length) return;
    const i = Number(e.currentTarget.dataset.i) || 0;

    const sources = media.map(function (m) {
      if (m.kind === 'video') {
        return { url: m.src, type: 'video', poster: m.poster || '' };
      }
      return { url: m.src, type: 'image' };
    });

    if (wx.previewMedia) {
      wx.previewMedia({
        sources: sources,
        current: i,
        showmenu: true,
        fail() { U.toast('预览打开失败了'); }
      });
      return;
    }

    // 老版本基础库：至少把图片预览出来
    const imgs = media.filter(function (m) { return m.kind !== 'video'; }).map(function (m) { return m.src; });
    if (imgs.length) {
      wx.previewImage({ urls: imgs, current: imgs[0] });
    } else {
      U.toast('当前微信版本不支持预览视频');
    }
  },

  onWarm() {
    const story = this.data.story;
    if (!story.id) return;

    if (this.data.warmed) {
      U.toast('已经暖过了，它会记得');
      return;
    }

    const r = store.warm(story.id);
    if (!r.added) {
      this.setData({ warmed: true });
      return;
    }

    U.haptic('medium');
    const warmth = this.data.warmth + 1;
    this.setData({
      warmed: true,
      warmth: warmth,
      pct: Math.min(100, this.data.pct + 3),
      bump: true
    });
    setTimeout(() => this.setData({ bump: false }), 700);
  },

  toggleCollect() {
    const id = this.data.story.id;
    if (!id) return;
    const r = store.toggleCollect(id);
    U.haptic('light');
    this.setData({ collected: r.on });
    U.toast(r.on ? '已收进拾光罐' : '已从罐里取出');
  },

  writeEcho() {
    const self = this;
    wx.showModal({
      title: '写一句回声',
      editable: true,
      placeholderText: '说点什么吧，短一点也没关系',
      confirmText: '送出',
      cancelText: '算了',
      confirmColor: '#C0703F',
      success(res) {
        if (!res.confirm) return;
        const text = String(res.content || '').trim();
        if (text.length < 2) {
          U.toast('再多写两个字吧');
          return;
        }
        const list = store.addEcho(self.data.story.id, text);
        self.setData({ echoes: list });
        U.haptic('light');
        U.toast('说出口了，谢谢');
      }
    });
  },

  goPrev() {
    if (this.data.prev) {
      wx.redirectTo({ url: '/pages/detail/detail?id=' + this.data.prev.id });
    }
  },

  goNext() {
    if (this.data.next) {
      wx.redirectTo({ url: '/pages/detail/detail?id=' + this.data.next.id });
    }
  },

  onShareAppMessage() {
    const s = this.data.story;
    return {
      title: s.title ? '「' + s.title + '」· 佳事百科' : '佳事百科',
      path: '/pages/detail/detail?id=' + s.id,
      imageUrl: s.img || '/images/share.jpg'
    };
  },

  onShareTimeline() {
    const s = this.data.story;
    return {
      title: s.title ? '「' + s.title + '」· 佳事百科' : '佳事百科',
      query: 'id=' + s.id
    };
  }
});
