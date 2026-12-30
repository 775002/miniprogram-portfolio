const api = require('../../common/api.js');
const theme = require('../../common/theme.js');
const util = require('../../common/util.js');

function greetingOf(h) {
  if (h < 6) return '天还没亮，棚里的灯已经开了';
  if (h < 11) return '早上好，今晨的菜刚卸车';
  if (h < 14) return '中午好，今天想吃点什么';
  if (h < 18) return '下午好，晚饭的菜还来得及';
  return '晚上好，明早的菜先订上';
}

Page({
  data: {
    loading: true,
    greeting: '',
    dateLine: '',
    cats: [],
    banners: [],
    picks: [],
    groups: [],
    flow: [],
    stats: {},
    cartCount: 0,
    bannerIdx: 0,
    particles: [],
    loaded: false
  },

  onLoad: function () {
    var now = new Date();
    this.setData({
      greeting: greetingOf(now.getHours()),
      dateLine: util.monthDay(now) + ' · ' + util.weekText(now)
    });
  },

  onShow: function () {
    this.load();
  },

  load: function () {
    var that = this;
    theme.apply(this, 0, this.data.cartCount);
    api.getHome().then(function (res) {
      that.setData({
        loading: false,
        loaded: true,
        cats: res.cats,
        banners: res.banners,
        picks: res.picks,
        groups: res.groups,
        flow: res.flow,
        stats: res.stats,
        cartCount: res.cartCount,
        bannerIdx: that.data.bannerIdx % (res.banners.length || 1)
      });
      theme.apply(that, 0, res.cartCount);
    });
  },

  onPullDownRefresh: function () {
    var that = this;
    var list = [];
    for (var i = 0; i < 12; i++) {
      list.push({
        id: i,
        left: 6 + Math.floor(Math.random() * 88),
        top: 30 + Math.floor(Math.random() * 50),
        size: 6 + Math.floor(Math.random() * 8),
        delay: Math.floor(Math.random() * 260),
        dur: 700 + Math.floor(Math.random() * 500),
        gold: i % 3 === 0
      });
    }
    this.setData({ particles: list });
    setTimeout(function () {
      that.setData({ particles: [] });
      that.load();
      wx.stopPullDownRefresh();
      wx.showToast({ title: '换了一批今晨的货', icon: 'none' });
    }, 620);
  },

  onBanner: function (e) {
    this.setData({ bannerIdx: e.detail.current });
  },

  goBanner: function (e) {
    var b = this.data.banners[e.currentTarget.dataset.i];
    if (!b || !b.go) return;
    if (b.go.type === 'product') {
      wx.navigateTo({ url: '/pages/detail/detail?id=' + b.go.id });
    } else {
      wx.setStorageSync('chenzhai:cat', b.go.id);
      wx.switchTab({ url: '/pages/category/category' });
    }
  },

  goSearch: function () {
    wx.setStorageSync('chenzhai:focus', 1);
    wx.switchTab({ url: '/pages/category/category' });
  },

  goCat: function (e) {
    wx.setStorageSync('chenzhai:cat', e.currentTarget.dataset.id);
    wx.switchTab({ url: '/pages/category/category' });
  },

  goDetail: function (e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id });
  },

  goGroup: function () {
    wx.navigateTo({ url: '/pages/group/group' });
  },

  goKitchen: function () {
    wx.navigateTo({ url: '/pages/kitchen/kitchen' });
  },

  goAll: function () {
    wx.setStorageSync('chenzhai:cat', 'all');
    wx.switchTab({ url: '/pages/category/category' });
  },

  onAdd: function (e) {
    var that = this;
    api.addToCart(e.detail.id).then(function (r) {
      if (!r.ok) {
        wx.showToast({ title: r.msg || '没加上', icon: 'none' });
        return;
      }
      that.setData({ cartCount: r.count });
      theme.apply(that, 0, r.count);
      if (wx.vibrateShort) wx.vibrateShort({ type: 'light' });
      wx.showToast({ title: '已放进菜篮', icon: 'none' });
    });
  },

  onShareAppMessage: function () {
    return {
      title: '晨摘鲜果：天亮前摘，晚饭前到',
      path: '/pages/index/index'
    };
  }
});
