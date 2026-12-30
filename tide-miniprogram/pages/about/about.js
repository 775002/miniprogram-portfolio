var api = require('../../common/api.js');
var theme = require('../../common/theme.js');

Page({
  data: { loading: true, about: null },

  onLoad: function () {
    var self = this;
    theme.apply(this, -1);
    api.getAbout().then(function (res) {
      self.setData({ loading: false, about: res });
    });
  },

  onShareAppMessage: function () {
    return { title: '关于潮间 TIDELINE', path: '/pages/about/about' };
  }
});
