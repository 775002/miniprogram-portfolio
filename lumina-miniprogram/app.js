const store = require('./common/store.js');

App({
  globalData: {
    site: {
      name: '灵画',
      en: 'LUMINA',
      slogan: '指尖落处，万物生长',
      version: '1.0.0'
    },
    user: {
      name: '刘子琳',
      level: '灵画师',
      initial: '刘',
      since: '2026-11-02'
    },
    // 画板预设：从「今日心情」或「沉浸场景」带进画板的配色 / 笔刷 / 场景
    preset: null,
    // 成画草稿：画板 → 成画页
    draft: null,
    // 画廊预设标签（从「我的」点全部作品时带过去）
    galleryTab: null
  },

  onLaunch() {
    store.init();
  },

  onShow() {
    store.init();
  }
});
