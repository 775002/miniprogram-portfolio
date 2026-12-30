var api = require('../../common/api.js');
var theme = require('../../common/theme.js');

Page({
  data: {
    loading: true,
    missing: false,
    sp: null
  },

  onLoad: function (opt) {
    this._id = (opt && opt.id) || 'fiddler';
    theme.apply(this, -1);
    this.load();
  },

  load: function () {
    var self = this;
    api.getSpecies(this._id).then(function (sp) {
      if (!sp) {
        self.setData({ loading: false, missing: true });
        return;
      }
      if (wx.setNavigationBarTitle) wx.setNavigationBarTitle({ title: sp.name + ' · 图鉴' });
      self.setData({ loading: false, missing: false, sp: sp });
    });
  },

  toggleWish: function () {
    var self = this;
    api.toggleWish(this._id).then(function (res) {
      var sp = self.data.sp;
      sp.wish = res.wish;
      self.setData({ sp: sp });
      wx.showToast({ title: res.wish ? '已放进想遇见' : '已移出想遇见', icon: 'none' });
    });
  },

  goEdit: function () {
    wx.navigateTo({ url: '/pages/logEdit/logEdit?species=' + this._id });
  },

  goLog: function (e) {
    wx.navigateTo({ url: '/pages/logDetail/logDetail?id=' + e.currentTarget.dataset.id });
  },

  back: function () {
    var pages = getCurrentPages ? getCurrentPages() : [];
    if (pages.length > 1) wx.navigateBack();
    else wx.switchTab({ url: '/pages/atlas/atlas' });
  },

  onShareAppMessage: function () {
    var sp = this.data.sp;
    return {
      title: sp ? '潮间图鉴 · ' + sp.name + '：' + sp.points[0] : '潮间图鉴',
      path: '/pages/species/species?id=' + this._id
    };
  }
});
