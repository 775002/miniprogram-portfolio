const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const store = require('../../common/store.js');

Page({
  data: {
    theme: 'light',
    loading: true,
    notFound: false,
    post: { body: { blocks: [] }, tags: [], author: { name: '' }, likes: 0, views: 0, faved: false, liked: false },
    comments: [],
    text: '',
    progress: 0,
    isAuthor: true
  },

  onLoad(q) {
    this.id = q.id || 'a01';
    this.total = 0;
    this.load();
  },

  onShow() {
    theme.apply(this);
  },

  onReady() {
    this.measure();
  },

  load() {
    var self = this;
    api.getPost(this.id).then(function (p) {
      self.setData({ post: p, loading: false, notFound: false, isAuthor: store.isAuthor() });
      api.view(self.id).then(function (r) {
        self.setData({ 'post.views': r.views });
      }).catch(function () {});
      return api.getComments(self.id);
    }).then(function (list) {
      self.setData({ comments: list });
      setTimeout(function () { self.measure(); }, 300);
    }).catch(function () {
      self.setData({ loading: false, notFound: true });
    });
  },

  measure() {
    var self = this;
    wx.createSelectorQuery().in(this).select('.d-page').boundingClientRect(function (r) {
      if (r) self.total = r.height;
    }).exec();
  },

  onPageScroll(e) {
    var info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    var max = Math.max(1, (this.total || 0) - info.windowHeight);
    var p = Math.min(100, Math.max(0, Math.round((e.scrollTop / max) * 100)));
    if (p !== this.data.progress) this.setData({ progress: p });
  },

  onInput(e) {
    this.setData({ text: e.detail.value });
  },

  sendComment() {
    var self = this;
    var text = (this.data.text || '').trim();
    if (text.length < 2) {
      wx.showToast({ title: '至少写两个字', icon: 'none' });
      return;
    }
    api.addComment(this.id, text).then(function (c) {
      var list = self.data.comments.slice();
      list.unshift({
        id: c.id, name: c.name, initial: c.initial, color: c.color,
        text: c.text, date: c.date, fromNow: '刚刚', mine: true
      });
      self.setData({ comments: list, text: '' });
      wx.showToast({ title: '说出来了', icon: 'none' });
    }).catch(function () {});
  },

  onDelComment(e) {
    var self = this;
    var id = e.detail.id;
    wx.showModal({
      title: '删除这条评论？',
      content: '删掉之后就找不回来了',
      confirmColor: '#BF5636',
      success: function (res) {
        if (!res.confirm) return;
        api.delComment(id).then(function () {
          self.setData({
            comments: self.data.comments.filter(function (c) { return c.id !== id; })
          });
        }).catch(function () {});
      }
    });
  },

  onLike() {
    var self = this;
    api.toggleLike(this.id).then(function (r) {
      self.setData({ 'post.liked': r.liked, 'post.likes': r.likes });
      if (r.liked) wx.vibrateShort && wx.vibrateShort({ type: 'light', fail: function () {} });
    }).catch(function () {});
  },

  onFav() {
    var self = this;
    api.toggleFav(this.id).then(function (r) {
      self.setData({ 'post.faved': r.faved });
      wx.showToast({ title: r.faved ? '收进书架了' : '已从书架取出', icon: 'none' });
    }).catch(function () {});
  },

  goTag(e) {
    var t = e.currentTarget.dataset.t;
    wx.navigateTo({ url: '/pages/search/search?kw=' + encodeURIComponent(t) });
  },

  goAbout() {
    wx.navigateTo({ url: '/pages/about/about' });
  },

  goPrev() {
    var p = this.data.post.prev;
    if (p) wx.redirectTo({ url: '/pages/detail/detail?id=' + p.id });
  },

  goNext() {
    var n = this.data.post.next;
    if (n) wx.redirectTo({ url: '/pages/detail/detail?id=' + n.id });
  },

  onShareAppMessage() {
    return {
      title: this.data.post.title || '页间',
      path: '/pages/detail/detail?id=' + this.id
    };
  }
});
