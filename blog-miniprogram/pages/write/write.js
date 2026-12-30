const api = require('../../common/api.js');
const util = require('../../common/util.js');
const theme = require('../../common/theme.js');
const store = require('../../common/store.js');
const fs = require('../../common/fs.js');
const seed = require('../../common/posts.js');

Page({
  data: {
    theme: 'light',
    type: 'post',
    isAuthor: true,
    cats: [],
    cat: 'code',
    title: '',
    summary: '',
    body: '',
    tags: '',
    chars: 0,
    mins: 1,
    blocks: [],
    preview: false,
    cover: '',
    wName: '',
    wBrief: '',
    wStack: '',
    wYear: '2026',
    wHighlights: ''
  },

  onLoad(q) {
    this.setData({
      cats: seed.CATS,
      type: q && q.type === 'work' ? 'work' : 'post',
      isAuthor: store.isAuthor()
    });
    var draft = store.state().draft;
    if (draft && !(q && q.type)) this.restore(draft);
  },

  onShow() {
    theme.apply(this);
  },

  restore(d) {
    var self = this;
    var data = {};
    ['type', 'cat', 'title', 'summary', 'body', 'tags', 'cover', 'wName', 'wBrief', 'wStack', 'wYear', 'wHighlights'].forEach(function (k) {
      if (d[k] !== undefined) data[k] = d[k];
    });
    this.setData(data, function () {
      if (self.data.body) self.recalc(self.data.body);
    });
  },

  onType(e) {
    this.setData({ type: e.currentTarget.dataset.t });
  },

  onCat(e) {
    this.setData({ cat: e.currentTarget.dataset.id });
  },

  onTitle(e) { this.setData({ title: e.detail.value }); },
  onSummary(e) { this.setData({ summary: e.detail.value }); },
  onTags(e) { this.setData({ tags: e.detail.value }); },

  onBody(e) {
    var v = e.detail.value;
    this.setData({ body: v });
    this.recalc(v);
  },

  recalc(v) {
    var blocks = util.parseBody(v);
    var text = util.blocksToText(blocks);
    this.setData({
      blocks: blocks,
      chars: util.wordCount(text),
      mins: util.readMinutes(text)
    });
  },

  togglePreview() {
    if (!this.data.preview) this.recalc(this.data.body);
    this.setData({ preview: !this.data.preview });
  },

  chooseCover() {
    var self = this;
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: function (res) {
        var f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        var old = self.data.cover;
        var saved = fs.save(f.tempFilePath, 'cover');
        self.setData({ cover: saved });
        if (old && fs.isLocal(old)) fs.remove(old);
      },
      fail: function () {}
    });
  },

  delCover() {
    var old = this.data.cover;
    if (old && fs.isLocal(old)) fs.remove(old);
    this.setData({ cover: '' });
  },

  onWName(e) { this.setData({ wName: e.detail.value }); },
  onWBrief(e) { this.setData({ wBrief: e.detail.value }); },
  onWStack(e) { this.setData({ wStack: e.detail.value }); },
  onWYear(e) { this.setData({ wYear: e.detail.value }); },
  onWHighlights(e) { this.setData({ wHighlights: e.detail.value }); },

  saveDraft() {
    var d = this.data;
    store.state().draft = {
      type: d.type, cat: d.cat, title: d.title, summary: d.summary, body: d.body,
      tags: d.tags, cover: d.cover, wName: d.wName, wBrief: d.wBrief,
      wStack: d.wStack, wYear: d.wYear, wHighlights: d.wHighlights
    };
    store.persist();
    wx.showToast({ title: '草稿存好了', icon: 'none' });
  },

  submit() {
    var d = this.data;
    var self = this;

    if (d.type === 'post') {
      if (!d.title.trim()) return this.warn('先起个标题');
      if (d.chars < 20) return this.warn('正文太短了，至少写 20 个字');
      var blocks = util.parseBody(d.body);
      api.submitPost({
        title: d.title.trim(),
        summary: d.summary.trim() || util.blocksToText(blocks).slice(0, 58),
        cat: d.cat,
        tags: d.tags.split(/[\s,，]+/).filter(function (x) { return x; }),
        blocks: blocks,
        cover: d.cover
      }).then(function (res) {
        self.done(res, '文章');
      }).catch(function () {});
    } else {
      if (!d.wName.trim()) return this.warn('作品叫什么');
      if (!d.wBrief.trim()) return this.warn('写一句介绍吧');
      api.submitWork({
        name: d.wName.trim(),
        brief: d.wBrief.trim(),
        year: d.wYear.trim() || '2026',
        stack: d.wStack.split(/[\s,，]+/).filter(function (x) { return x; }),
        highlights: d.wHighlights.split('\n').map(function (x) { return x.trim(); }).filter(function (x) { return x; }),
        cover: d.cover
      }).then(function () {
        store.state().draft = null;
        store.persist();
        wx.showToast({ title: '作品已加入作品集', icon: 'none' });
        setTimeout(function () { wx.navigateBack(); }, 800);
      }).catch(function () {});
    }
  },

  done(res, label) {
    store.state().draft = null;
    store.persist();
    var pending = res && res.status === 'pending';
    wx.showToast({
      title: pending ? '已提交，等待作者审核' : label + '已发布',
      icon: 'none',
      duration: 1400
    });
    setTimeout(function () {
      if (pending) {
        wx.redirectTo({ url: '/pages/manage/manage' });
      } else {
        wx.navigateBack({
          fail: function () { wx.switchTab({ url: '/pages/index/index' }); }
        });
      }
    }, 900);
  },

  warn(msg) {
    wx.showToast({ title: msg, icon: 'none' });
  }
});
