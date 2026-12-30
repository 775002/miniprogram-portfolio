/**
 * 页间 · 全局入口
 * globalData 保存站点配置与当前用户，页面通过 getApp() 取用；
 * 本地数据（文章、评论、收藏、主题、角色）统一由 common/store.js 托管。
 */
const store = require('./common/store.js');

App({
  globalData: {
    site: {
      name: '页间',
      en: 'YEBLOG',
      slogan: '把日子过成可以回看的句子',
      author: '刘子琳',
      major: '软件技术',
      school: '计算机与人工智能学院',
      since: 2024,
      version: '1.0.0'
    },
    user: {
      name: '刘子琳',
      role: '作者',
      initial: '琳',
      bio: '软件技术专业在读，写页面，也写日子'
    },
    launchAt: 0
  },

  onLaunch() {
    store.init();
    this.globalData.launchAt = Date.now();
  },

  onShow() {
    // 预留：从后台切回时刷新主题（例如用户在系统里改了深色模式）
    store.init();
  }
});
