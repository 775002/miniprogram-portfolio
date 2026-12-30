const app = getApp();
const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

// 同目录私有逻辑（问候语、统计文案、置顶筛选）。
// 正常情况下走 my-index.js；万一导入时漏了这个文件，用同等实现兜底，保证首页不白屏。
var localLogic;
try {
  localLogic = require('./my-index.js');
} catch (e) {
  localLogic = {
    hero: function (now) {
      return {
        greet: util.greeting(now.getHours()),
        dateLine: util.formatDate(now, 'MM 月 DD 日') + ' · ' + util.weekday(now)
      };
    },
    statText: function (stats) {
      var words = stats.totalWords >= 10000 ? (stats.totalWords / 10000).toFixed(1) + ' 万' : stats.totalWords;
      var views = stats.totalViews >= 10000 ? (stats.totalViews / 10000).toFixed(1) + ' 万' : stats.totalViews;
      return { posts: stats.published, words: words, views: views };
    },
    pickFeatured: function (list) {
      var f = list.filter(function (a) { return a.featured; });
      return f.length ? f.slice(0, 3) : list.slice(0, 3);
    }
  };
}

const PAGE_SIZE = 6;

Page({
  data: {
    theme: 'light',
    greet: '你好',
    dateLine: '',
    motto: '把日子过成可以回看的句子',
    featured: [],
    cats: [],
    activeCat: '',
    list: [],
    total: 0,
    page: 1,
    hasMore: true,
    loading: true,
    loadingMore: false,
    swiperCur: 0,
    stat: { posts: 0, words: 0, views: 0 }
  },

  onLoad() {
    // 同目录模块：抬头文案；跨目录模块：接口与主题；全局模块：站点配置
    this.setData(localLogic.hero(new Date()));
    this.setData({ motto: app.globalData.site.slogan });
    this.loadMeta();
    this.loadList(true);
  },

  onShow() {
    var bar = typeof this.getTabBar === 'function' ? this.getTabBar() : null;
    if (bar && typeof bar.setData === 'function') bar.setData({ selected: 0 });
    theme.apply(this);
  },

  onPullDownRefresh() {
    var self = this;
    Promise.all([this.loadMeta(), this.loadList(true)]).then(function () {
      wx.stopPullDownRefresh();
      wx.showToast({ title: '已经是最新的了', icon: 'none', duration: 1200 });
      self.setData({ swiperCur: 0 });
    }).catch(function () {
      wx.stopPullDownRefresh();
    });
  },

  onReachBottom() {
    this.loadMore();
  },

  loadMeta() {
    var self = this;
    return Promise.all([api.getCats(), api.getStats(), api.getPosts({ page: 1, pageSize: 10, sort: 'new' })]).then(function (res) {
      self.setData({
        cats: res[0],
        featured: localLogic.pickFeatured(res[2].list),
        stat: localLogic.statText(res[1])
      });
    });
  },

  loadList(reset) {
    var self = this;
    var page = reset ? 1 : this.data.page + 1;

    if (reset) this.setData({ loading: true, list: [] });
    else this.setData({ loadingMore: true });

    return api.getPosts({
      page: page,
      pageSize: PAGE_SIZE,
      cat: this.data.activeCat
    }).then(function (res) {
      self.setData({
        list: reset ? res.list : self.data.list.concat(res.list),
        total: res.total,
        page: res.page,
        hasMore: res.hasMore,
        loading: false,
        loadingMore: false
      });
    }).catch(function () {
      self.setData({ loading: false, loadingMore: false });
    });
  },

  loadMore() {
    if (this.data.loading || this.data.loadingMore || !this.data.hasMore) return;
    this.loadList(false);
  },

  onCat(e) {
    var id = e.currentTarget.dataset.id;
    if (id === this.data.activeCat) return;
    this.setData({ activeCat: id });
    this.loadList(true);
    wx.pageScrollTo({ scrollTop: 0, duration: 200 });
  },

  onSwiper(e) {
    this.setData({ swiperCur: e.detail.current });
  },

  goSearch() {
    wx.navigateTo({ url: '/pages/search/search' });
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  }
});
