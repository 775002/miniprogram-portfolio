const store = require('./common/store.js');

App({
  globalData: {
    site: {
      name: '晨摘',
      en: 'CHENZHAI',
      slogan: '天亮前摘，晚饭前到',
      version: '1.0.0'
    },
    lastProductId: ''
  },
  onLaunch: function () {
    store.init();
  },
  onShow: function () {
    store.init();
  }
});
