const store = require('./common/store.js');

App({
  globalData: {
    site: {
      name: '星驿',
      en: 'STARPORT',
      slogan: '每一次寄件，都是一次时空签署',
      version: '1.0.0'
    },
    user: {
      name: '刘子琳',
      phone: '13800006021',
      level: '星际寄件人',
      initial: '刘'
    },
    // AR 识别结果与确认页草稿：跨页面传递的一次性数据
    tempOrder: null,
    quote: null,
    pickedAddress: null,
    pickedCoupon: null
  },

  onLaunch() {
    store.init();
  },

  onShow() {
    store.init();
  }
});
