const store = require('./common/store.js');

App({
  globalData: {
    site: { name: '合记', en: 'HOMEBOOK', slogan: '一家人的钱，一起记得轻', version: '1.0.0' },
    user: { id: 'u1', name: '刘子琳', role: '管理员' },
    editId: '',
    toast: ''
  },
  onLaunch() {
    store.init();
  },
  onShow() {
    store.init();
  }
});
