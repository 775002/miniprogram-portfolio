const api = require('../../common/api.js');
const theme = require('../../common/theme.js');

Page({
  data: {
    theme: 'light',
    tab: 'fav',
    favs: [],
    comments: []
  },

  onLoad(q) {
    if (q && q.tab === 'comment') this.setData({ tab: 'comment' });
  },

  onShow() {
    theme.apply(this);
    this.load();
  },

  load() {
    var self = this;
    api.getFavs().then(function (list) {
      self.setData({ favs: list });
    }).catch(function () {});
    api.getMyComments().then(function (list) {
      self.setData({ comments: list });
    }).catch(function () {});
  },

  onTab(e) {
    this.setData({ tab: e.currentTarget.dataset.t });
  },

  goPost(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.aid });
  }
});
